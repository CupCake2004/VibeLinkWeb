# E2EE relay and semantic validation progress — 2026-10-12

Local changes only; no Hosting, Functions, or Firestore rules were published in this batch.

## Implemented and checked

- The browser now has a one-device Firebase relay adapter for OpenE2EE SDK 10.1.0. It maps primary-device registration, prekey inventory/publication, room-scoped bundle reads, opaque sends, recipient mailbox subscription, and acknowledgment to the pilot callables/Firestore. Unsupported controls fail closed.
- The Functions prekey inventory now returns an empty inventory for a first device, matching the SDK's registration sequence. A real-SDK test publishes Alice and Bob's keys, encrypts from Alice, stores only an opaque envelope, and decrypts on Bob's side using the same service contracts.
- The local `e2eePilot=1` branch now requests separate E2EE matchmaking and opens a text-only encrypted room. It uses the real SDK to send, a room-scoped recipient mailbox to receive, and an IndexedDB AES-GCM content store for device-only decrypted history. The incoming hook persists locally before acknowledging the envelope. The old plaintext message/game listeners and score widgets are not used in this branch; an encryption-mode mismatch fails closed.
- An actual local browser preflight on 2026-10-12 stopped at server key sync with `functions/internal`. No E2EE message was sent from the browser. CLI log inspection was initially blocked by an expired Firebase login; the owner has since reauthenticated.
- After CLI reauthentication, a read-only `firebase functions:list` confirmed that **none of the nine E2EE pilot callables are deployed** to `vibelink3-888ba` (the existing plaintext V2 callables are present). `firebase functions:log --only getConversationE2eePreKeyInventoryPilot` had no entries because that endpoint is absent; the browser's key-sync failure is therefore not evidence of a server exception in the new code. Do not start a real-account E2EE test against that project yet.
- Re-ran 21 focused E2EE unit/SDK tests and 10 serial Firestore Emulator probes against `demo-vibelink`; all passed. One Firestore emulator was shut down after the run. Negative permission-denied messages in the rules probes were expected.
- The local pilot UI now labels a failed server key sync as a server-sync failure (including a sanitized Firebase error code) instead of incorrectly calling it a local encryption failure. Syntax and two pilot-gate tests pass. This is a diagnostic improvement, not an E2EE activation.
- The RO/EN contextual acceptance report requires independent two-annotator adjudication on a holdout split, multiple conversation groups, class balance, evidence precision, abstention and F1 thresholds. Perfect self-labelled fixtures cannot turn on the scores. No independently adjudicated corpus exists yet, so the eight scores remain disabled; installing Qwen embeddings alone does not validate a classifier.
- Production dependencies in `functions/` were updated within existing ranges, plus Nodemailer pinned to 10.1.0. `npm audit --omit=dev` reports zero known advisories at this date. This is not a security audit of the cryptographic protocol or application.

## Remaining release gates

1. The CLI login is restored. Before a live two-account E2EE test, review the pilot-only deploy scope and Firestore rules, deploy only the gated E2EE endpoints and necessary rule changes, provision expiring grants for the two test UIDs, then verify App Check and `relay-keys-ready` in both accounts. The E2EE browser preflight cannot pass while the endpoint remains unpublished.
2. Complete recipient controls for a general release: encrypted receipt/retry policy, device rotation/recovery, replay and reconnect, retention/TTL cleanup, identity-change warning, and a security review of the browser bundle. The narrow adapter deliberately refuses unsupported operations. Text-only pilot UI is not a production E2EE launch.
3. Create a consented private RO/EN corpus with independent annotation and adjudication. Run the local baseline and Qwen candidate on a held-out split; report results separately by language and dimension. Structural reciprocity/rhythm observations need their own validation. Do not display contextual scores as validated based only on synthetic fixtures.
4. Retest email delivery with real configured SMTP before publishing the Nodemailer major-version update. No secrets should be pasted into chat.

The previous owner instruction to keep the local-only integration batch unpublished is preserved. No deployment was attempted because these features are not release-ready.
