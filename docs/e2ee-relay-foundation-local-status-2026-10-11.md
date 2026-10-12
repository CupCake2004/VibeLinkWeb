# E2EE relay foundation — local only (2026-10-11)

The browser-only `e2eePilot=1` preflight initializes device-local OpenE2EE
state, but no relay is connected. Its match and message actions fail closed;
normal V2 still uses the existing plaintext service. No E2EE claim or deploy
is authorized by this foundation.

`functions/conversation.e2ee-envelope.js` is an isolated, tested admission
contract for a future 1:1 relay. It accepts only base64 opaque ciphertext,
checks authenticated sender and the other room participant, caps payload size,
and rejects plaintext fields and unsupported group/sealed-sender/retry modes.
It performs no Firestore write and is not exported as a callable. The caller
must obtain room membership from server-owned state, not from client input.

Before enabling delivery, implement and test all of the following:

1. Authenticated, App-Check-protected registration of public identity keys,
   signed prekeys, and one-time prekeys; atomic prekey consumption and device
   registration/revocation. Private keys must never reach Firebase.
2. Room-authorized ciphertext delivery with per-device mailboxes, idempotent
   IDs, bounded retention, acknowledgement, expiry, and abuse limits. Only the
   two current room members may address one another. Confirm the device and
   registration IDs against server-owned records.
3. Client encryption/decryption, identity-change warnings and verification,
   lost-browser-storage behavior, multi-tab safety, reconnect/replay tests,
   and two-account integration tests in the emulator and real pilot.
4. Remove plaintext dependencies in messages, analytics, trending, moderation,
   export/deletion, and logs. Contextual text evaluation must run on-device.
5. Browser-origin hardening (CSP, third-party script review, supply-chain and
   release integrity), an external review of the selected SDK **and** our
   integration, and a documented recovery/privacy policy before launch.

The OpenE2EE package is an independent Signal-inspired implementation, not
wire-compatible with Signal Messenger or `libsignal`; its maintainers state it
has no independent firm audit. Passing unit tests or `npm audit` is not a
cryptographic security audit.
