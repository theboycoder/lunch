// Whether anybody has lunch open. With nobody there the checks that repeat all day come less often, so lunch can live on a small server.
let last = Date.now();
export const seen = () => {
    last = Date.now();
};
export const quiet = (now = Date.now()) => now - last > 5 * 60_000;
/** Runs `work` every time it's called while somebody's there, and one time in `n` while nobody is. The next call after somebody comes runs. */
export const paced = (n, work, still = quiet) => {
    let skipped = 0;
    return () => {
        if (still() && ++skipped < n) return;
        skipped = 0;
        return work();
    };
};
