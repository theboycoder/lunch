// Testnet drops a connection now and then. While setting up, a request that got no answer is asked again, up to four more times.
// Asking twice is safe: Stellar counts a signed transaction once.
const ask = globalThis.fetch;
globalThis.fetch = async (...request) => {
    for (let left = 4; ; left--)
        try {
            return await ask(...request);
        } catch (error) {
            if (!left) throw error;
            await new Promise(done => setTimeout(done, 1000));
        }
};
