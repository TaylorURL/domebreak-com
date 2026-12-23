// Message packing for the links between players: JSON is deflated, then cut into frames small enough for any
// data channel. The first byte of a frame is 1 on the last one of a message.
const FRAME_BYTES = 60 * 1024;

const through = (data, stream) => new Response(new Blob([data]).stream().pipeThrough(stream));

export async function deflate(text) {
    return new Uint8Array(await through(text, new CompressionStream("deflate-raw")).arrayBuffer());
}

export function inflate(bytes) {
    return through(bytes, new DecompressionStream("deflate-raw")).text();
}

export function toFrames(bytes) {
    const frames = [];
    for (let at = 0; at === 0 || at < bytes.length; at += FRAME_BYTES) {
        const part = bytes.subarray(at, at + FRAME_BYTES);
        const frame = new Uint8Array(part.length + 1);
        frame[0] = at + FRAME_BYTES >= bytes.length ? 1 : 0;
        frame.set(part, 1);
        frames.push(frame);
    }
    return frames;
}

// Returns a function that takes frames in order and gives back the whole message on its last frame, else null.
export function createJoiner() {
    let parts = [];
    return (buffer) => {
        const frame = new Uint8Array(buffer);
        parts.push(frame.subarray(1));
        if (!frame[0]) return null;
        const whole = new Blob(parts);
        parts = [];
        return whole;
    };
}
