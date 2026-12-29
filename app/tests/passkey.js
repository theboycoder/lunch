// Logging in with a passkey: the same passkey gives the same secret, a device that can't do it says so, and the words that make the account never change.
import assert from "node:assert/strict";

const kept = {},
  set = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true });
set("localStorage", {
  getItem: k => kept[k] ?? null,
  setItem: (k, v) => {
    kept[k] = v;
  },
});
const secret = new Uint8Array(32).fill(7),
  cred = prf => ({ rawId: new Uint8Array(4), getClientExtensionResults: () => ({ prf }) });
let made, got, asked;
set("navigator", {
  credentials: {
    create: async o => {
      asked = o.publicKey;
      return made();
    },
    get: async o => {
      asked = o.publicKey;
      return got();
    },
  },
});
const { knowsPasskey, passkeySecret } = await import("../src/contracts/passkey.js");

got = () => cred({ results: { first: secret.buffer } });
assert.equal(knowsPasskey(), false);
assert.deepEqual(await passkeySecret(false), secret);
assert.equal(knowsPasskey(), true);
assert.equal(new TextDecoder().decode(asked.extensions.prf.eval.first), "lunch: Stellar account 1"); // other words would be another account: everybody's money would be gone
assert.equal(asked.userVerification, "required");
made = () => cred({ enabled: true });
assert.deepEqual(await passkeySecret(true), secret); // one that gives it only when asked again
made = () => cred({ enabled: true, results: { first: secret.buffer } });
got = () => {
  throw new Error("asked twice");
};
assert.deepEqual(await passkeySecret(true), secret);
made = () => cred({});
await assert.rejects(passkeySecret(true), /can't open a Stellar account/);
got = () => cred({ results: { first: new Uint8Array(16).buffer } });
await assert.rejects(passkeySecret(false), /can't open a Stellar account/);
got = () => {
  throw Object.assign(new Error("closed"), { name: "NotAllowedError" });
};
await assert.rejects(passkeySecret(false), /No passkey used/);
console.log("passkey: ok");
