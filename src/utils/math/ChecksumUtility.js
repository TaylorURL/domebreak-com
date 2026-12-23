// Checksums of what is drawn, so on a tick where nothing moved the last result is kept. Start from 0 and fold in
// whole numbers and strings.
export const foldNum = (sig, n) => (Math.imul(sig, 31) + n) | 0;

export function foldStr(sig, s) {
    for (let i = 0; i < s.length; i++) sig = (Math.imul(sig, 31) + s.charCodeAt(i)) | 0;
    return sig;
}
