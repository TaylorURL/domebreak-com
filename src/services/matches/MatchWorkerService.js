// Runs a match on the host player's computer, in a worker so the sim never stutters the game and keeps its pace
// while the window is in the background. MatchHostService.js owns the links and passes their traffic through here.
import {Match} from "./MatchService.js";
import {deflate} from "../../utils/matches/WireUtility.js";
import {clientAllowed} from "../../utils/versions/VersionUtility.js";
import {HOST_BEAT_MS} from "../../constants/matches/MatchConstants.js";

let match = null;
let version = null;
const players = new Map(); // link id -> PlayerLink

// One message usually goes to every player, so it is packed once.
let lastText = null;
let lastPacked = null;
function pack(text) {
    if (text !== lastText) {
        lastText = text;
        lastPacked = deflate(text);
    }
    return lastPacked;
}

// The link shape Match sends through. Packing takes a moment, so sends queue up to stay in order.
class PlayerLink {
    OPEN = 1;
    readyState = 1;
    bufferedAmount = 0;
    slot = null;
    tail = Promise.resolve();

    constructor(id, userId) {
        this.id = id;
        this.userId = userId;
    }

    send(text) {
        const packed = pack(text);
        this.tail = this.tail.then(async () => {
            const bytes = await packed;
            if (this.readyState === this.OPEN) postMessage({t: "data", id: this.id, bytes});
        });
    }

    close() {
        this.tail = this.tail.then(() => {
            this.readyState = 3;
            postMessage({t: "drop", id: this.id});
        });
    }
}

// Every player runs the same sim to predict motion, so a different build is turned away first. The error names
// the needed version so the player can be asked to update.
function hello(link, msg) {
    const refuse = (error, extra) => {
        link.send(JSON.stringify({t: "err", error, ...extra}));
        link.close();
    };
    if (!clientAllowed(msg.v, version)) return refuse("version", {required: version, got: msg.v ?? null});
    if (msg.matchId && msg.matchId !== match.id) return refuse("no such match");
    const p = match.attach(link.userId, link);
    if (!p) return refuse("not in this match");
    link.slot = p.slot;
    link.send(match.initPayload(p.slot));
}

function receive(link, msg) {
    if (msg?.t === "hello") return hello(link, msg);
    if (link.slot == null) return;
    if (msg?.t === "cmd") {
        const r = match.command(link.slot, msg.name, msg.args);
        // Ack even on rejection: the client drops its prediction from the pending buffer either way, and the
        // next snapshot carries the authoritative truth.
        match.recordAck(link.slot, msg.seq);
        if (r?.error && msg.seq != null) link.send(JSON.stringify({t: "nack", seq: msg.seq, error: r.error}));
    } else if (msg?.t === "chat") {
        match.chat(link.slot, msg.text);
    }
}

const HANDLERS = {
    start({setup, version: v}) {
        version = v;
        match = new Match({
            ...setup,
            onFinished: (m) => postMessage({t: "finished", rows: m.resultRows()}),
        });
        setInterval(() => postMessage({t: "beat"}), HOST_BEAT_MS);
        postMessage({t: "ready", matchId: match.id});
    },
    open({id, userId}) {
        players.set(id, new PlayerLink(id, userId));
    },
    text({id, text}) {
        const link = players.get(id);
        if (!link) return;
        let msg;
        try {
            msg = JSON.parse(text);
        } catch {
            return;
        }
        receive(link, msg);
    },
    buffered({id, bytes}) {
        const link = players.get(id);
        if (link) link.bufferedAmount = bytes;
    },
    closed({id}) {
        const link = players.get(id);
        if (!link) return;
        players.delete(id);
        link.readyState = 3;
        // A player who came back on a new link may close the old one afterward.
        if (link.slot != null && match.links.get(link.slot) === link) match.detach(link.slot);
    },
    // The host is leaving. With others still connected one of them takes the match over; alone, it ends here.
    leave({userId}) {
        const others = [...match.links.values()].some((l) => l.userId !== userId);
        const handover = others && !match.reported;
        if (!others) match.abandon();
        postMessage({t: "left", handover});
    },
};

onmessage = ({data}) => HANDLERS[data.t]?.(data);
