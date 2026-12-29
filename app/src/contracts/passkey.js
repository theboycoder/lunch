// Logging in with a passkey: Face ID, Touch ID, a screen lock or a security key. The passkey itself never leaves the device. Asked with our words below, it gives
// back 32 secret bytes that are always the same (WebAuthn's "prf"), and those are the key of a Stellar account. So the same passkey opens the same account again,
// also on another device it's synced to, with nothing kept anywhere. The words may never change: other words are another account.
const WORDS = new TextEncoder().encode("lunch: Stellar account 1"),
  KNOWN = "lunch.passkey"; // KNOWN: this browser has used one here before
const NO = "This device's passkeys can't open a Stellar account yet. You can play without one.";

export const knowsPasskey = () => localStorage.getItem(KNOWN) !== null;
/** Whether this browser can do it, as far as it says. */
export async function canPasskey() {
  if (!window.PublicKeyCredential || !window.isSecureContext) return false;
  const can = await PublicKeyCredential.getClientCapabilities?.().catch(() => null);
  return can?.["extension:prf"] !== false;
}

const prf = { eval: { first: WORDS } },
  dare = () => crypto.getRandomValues(new Uint8Array(32)); // no server checks the answer: lunch's own login is a message this account signs right after
const secretOf = credential => credential?.getClientExtensionResults().prf?.results?.first;
const ask = id =>
  navigator.credentials.get({
    publicKey: {
      challenge: dare(),
      allowCredentials: id ? [{ type: "public-key", id }] : [],
      userVerification: "required",
      extensions: { prf },
    },
  });

/** The 32 secret bytes. make: a new passkey, instead of one they have. */
export async function passkeySecret(make) {
  try {
    let got;
    if (make) {
      const made = await navigator.credentials.create({
        publicKey: {
          challenge: dare(),
          rp: { name: "lunch" },
          user: {
            id: crypto.getRandomValues(new Uint8Array(16)),
            name: "lunch on Stellar testnet",
            displayName: "lunch",
          },
          pubKeyCredParams: [
            { type: "public-key", alg: -7 },
            { type: "public-key", alg: -257 },
          ],
          authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "required" },
          extensions: { prf },
        },
      });
      if (!made.getClientExtensionResults().prf?.enabled && !secretOf(made)) throw new Error(NO);
      localStorage.setItem(KNOWN, "1");
      got =
        secretOf(made) ??
        secretOf(
          await ask(made.rawId).catch(() => {
            throw new Error("Your passkey is ready. Tap once more to log in with it.");
          }),
        ); // some give it only when asked again
    } else got = secretOf(await ask());
    if (got?.byteLength !== 32) throw new Error(NO);
    localStorage.setItem(KNOWN, "1");
    return new Uint8Array(got);
  } catch (e) {
    throw e.name === "NotAllowedError" ? new Error("No passkey used") : e;
  }
}
