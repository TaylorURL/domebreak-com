// Direct links between players over WebRTC data channels. Two players find each other by passing one offer and one
// answer through db-lobby, which checks that both are seated in the lobby and names the sender, so a host knows who
// it is talking to. Public STUN servers tell each player their own outside address; nothing relays game traffic.
import {supabase} from "../supabase/SupabaseService.js";
import {fetchInbox, sendSignal} from "../lobbies/LobbyService.js";
import {createJoiner, inflate, toFrames} from "../../utils/matches/WireUtility.js";

const ICE_SERVERS = [{urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"]}];
// Long enough for a STUN answer. A blocked STUN server would otherwise hold gathering open for much longer.
const GATHER_MS = 3000;
const INBOX_MS = 10_000;
const LINK_MS = 15_000;
// The host reads only short commands and chat from players.
const MAX_TEXT = 64 * 1024;

function timeout(ms, what) {
    let timer;
    const late = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${what} timed out after ${ms}ms`)), ms);
    });
    return {late, clear: () => clearTimeout(timer)};
}

// This player's private mailbox for offers and answers in one lobby.
export async function openInbox(lobbyId) {
    const {topic, error} = await fetchInbox(lobbyId);
    if (error || !topic) throw new Error(`no inbox: ${error || "no topic"}`);
    const listeners = new Set();
    const channel = supabase.channel(topic).on("broadcast", {event: "signal"}, ({payload}) => {
        for (const fn of [...listeners]) fn(payload);
    });
    const {late, clear} = timeout(INBOX_MS, "inbox");
    try {
        const joined = new Promise((resolve) => {
            channel.subscribe((status) => status === "SUBSCRIBED" && resolve());
        });
        await Promise.race([joined, late]);
    } catch (e) {
        supabase.removeChannel(channel);
        throw e;
    } finally {
        clear();
    }
    return {
        listen(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        },
        async send(to, data) {
            const r = await sendSignal(lobbyId, to, data);
            if (r?.error) throw new Error(`signal failed: ${r.error}`);
        },
        close() {
            listeners.clear();
            supabase.removeChannel(channel);
        },
    };
}

// The description with every address found, so one message each way is enough.
async function described(pc) {
    await pc.setLocalDescription();
    if (pc.iceGatheringState !== "complete") {
        await new Promise((resolve) => {
            const timer = setTimeout(resolve, GATHER_MS);
            pc.addEventListener("icegatheringstatechange", () => {
                if (pc.iceGatheringState !== "complete") return;
                clearTimeout(timer);
                resolve();
            });
        });
    }
    return pc.localDescription.sdp;
}

const opened = (channel) =>
    channel.readyState === "open"
        ? Promise.resolve()
        : new Promise((resolve) => channel.addEventListener("open", resolve, {once: true}));

// Wraps an open channel. A guest reads packed messages and sends text; the host does the reverse.
function wrap(pc, channel) {
    let closed = false;
    const join = createJoiner();
    let tail = Promise.resolve();
    const link = {
        onmessage: null, // parsed message from the host
        ontext: null, // raw text from a player
        onbuffered: null, // bytes still waiting to leave
        onclose: null,
        send(msg) {
            if (channel.readyState === "open") channel.send(JSON.stringify(msg));
        },
        sendBytes(bytes) {
            if (channel.readyState !== "open") return;
            try {
                for (const frame of toFrames(bytes)) channel.send(frame);
            } catch {
                // The queue is full, so the link is as good as dead; closing it lets the player reconnect.
                link.close();
            }
            link.onbuffered?.(channel.bufferedAmount);
        },
        close() {
            // Closing the channel lets queued messages leave first; the connection follows.
            channel.close();
            setTimeout(() => pc.close(), 2000);
            ended();
        },
    };
    const ended = () => {
        if (closed) return;
        closed = true;
        link.onclose?.();
    };
    channel.binaryType = "arraybuffer";
    channel.bufferedAmountLowThreshold = 64 * 1024;
    channel.addEventListener("bufferedamountlow", () => link.onbuffered?.(channel.bufferedAmount));
    channel.addEventListener("message", ({data}) => {
        if (typeof data === "string") {
            if (data.length <= MAX_TEXT) link.ontext?.(data);
            return;
        }
        if (!link.onmessage) return;
        const whole = join(data);
        if (!whole) return;
        tail = tail
            .then(async () => {
                const text = await inflate(whole);
                if (!closed) link.onmessage?.(JSON.parse(text), text);
            })
            .catch(() => link.close());
    });
    channel.addEventListener("close", () => {
        pc.close();
        // Messages already received, such as a refusal, are read before the close is reported.
        tail = tail.then(ended);
    });
    pc.addEventListener("connectionstatechange", () => {
        if (pc.connectionState === "failed") link.close();
    });
    return link;
}

// Connects to the player hosting the match.
export async function dialPeer(inbox, hostId) {
    const pc = new RTCPeerConnection({iceServers: ICE_SERVERS});
    const id = crypto.randomUUID();
    const {late, clear} = timeout(LINK_MS, "link to host");
    let unlisten = null;
    try {
        const channel = pc.createDataChannel("match");
        const answer = new Promise((resolve) => {
            unlisten = inbox.listen(({from, data}) => {
                if (from === hostId && data?.kind === "answer" && data.id === id) resolve(data.sdp);
            });
        });
        const link = wrap(pc, channel);
        const connect = async () => {
            await inbox.send(hostId, {kind: "offer", id, sdp: await described(pc)});
            await pc.setRemoteDescription({type: "answer", sdp: await answer});
            await opened(channel);
        };
        await Promise.race([connect(), late]);
        return link;
    } catch (e) {
        e.details = `ice: ${pc.iceConnectionState}\nanswered: ${pc.remoteDescription ? "yes" : "no"}`;
        pc.close();
        throw e;
    } finally {
        clear();
        unlisten?.();
    }
}

// Answers every offer that reaches this player while they host. onLink gets each open link and its owner.
export function acceptPeers(inbox, onLink) {
    return inbox.listen(async ({from, data}) => {
        if (data?.kind !== "offer") return;
        const pc = new RTCPeerConnection({iceServers: ICE_SERVERS});
        const {late, clear} = timeout(LINK_MS, "link to player");
        let link = null;
        try {
            // Handed over at once: the player's first message can arrive before the answer's send returns.
            const incoming = new Promise((resolve) => {
                const onChannel = ({channel}) => {
                    link = wrap(pc, channel);
                    onLink(link, from);
                    resolve(channel);
                };
                pc.addEventListener("datachannel", onChannel, {once: true});
            });
            const connect = async () => {
                await pc.setRemoteDescription({type: "offer", sdp: data.sdp});
                await inbox.send(from, {kind: "answer", id: data.id, sdp: await described(pc)});
                await opened(await incoming);
            };
            await Promise.race([connect(), late]);
        } catch {
            // The player tries again with a new offer.
            if (link) link.close();
            else pc.close();
        } finally {
            clear();
        }
    });
}
