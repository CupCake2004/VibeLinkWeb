# Conversation games integration — 2026-10-03

## Implemented locally

- The conversation screen now has a three-column structure inspired by the supplied image: anonymous partner, chat/game panel, activities and factual interaction summary. The timer is beside the three-dot menu, and the old bottom library banner is gone. The existing application theme variables drive the cards in light and dark mode.
- The two question modes share the chat game slot. **Answer Together** requires an invitation and acceptance, separate private answers, and reveals only after both respond. **Discover Me** uses one deliberately chosen answer per round, a first guess, optional hint and one final guess. The owner/guesser roles can swap in later rounds.
- Discover Me does not automatically read or publish the owner's private Discovery document. Its selected answer is stored server-side in `guess_answers`, which clients cannot read directly. A public round has three choices but no answer until reveal. Decline, skip, timeout, block and close do not reveal it.
- Both games create attributed, idempotent events and update room counters. Discovery results distinguish first try, after hint and second try, including separate directional counts. The same pure factual projection feeds the chat summary and the Analytics coverage endpoint. It never emits a synthetic compatibility percentage.
- The existing legacy chat continues to work: Questions opens the real prompt library, Mystery Box chooses a real prompt pack, and the three-dot menu retains report and leave. The v2 menu adds the two game modes only when that route is enabled. Romanian and English strings were added for the new structure and game flow; other languages fall back to English where the global language manager has no translation.
- Account export includes public game records and only the account owner's private answer records. Recursive account deletion removes the shared session and its subcollections. Firestore rules allow participant reads of public game documents and deny client reads/writes of secret answers.

## Deliberately not activated

- `CONVERSATION_V2_ENABLED`, `CHAT_V2_UI_ENABLED` and `ANALYSIS_SOURCE_ENABLED` are still false. The existing server foundation was not yet verified with the Firestore Emulator, App Check and two authenticated accounts; local App Check reCAPTCHA remains an observed blocker. Turning on the UI without a working protected backend would replace a functioning legacy chat with a broken one.
- No text-content evaluator, Sentence-BERT service or claimed end-to-end encryption has been added. Existing chat storage is plaintext on Firebase. The scientific dimensions remain a design model, not validated personal scores. A device-side evaluator and a key-management architecture must be designed and tested before claiming E2EE or semantic analysis.
- Mini-games, challenges and a complete bundled emoji library are not implemented. Their tiles remain disabled rather than acting as fake features. A third-party emoji CDN was considered but not added because it would create an external load in a privacy-sensitive chat and was not browser-tested.
- No Hosting, functions or Firestore rules deployment was made. Earlier local-only changes are mixed in the working tree, and the new backend/rules have not passed emulator and real-account acceptance.

## Verification

- Backend game, interaction and UI source-contract tests: pass.
- Full Node suite: 430/431 pass. The one failure is the existing `people_search` CSS assertion about drawer width, unrelated to these changes.
- `node --check` on changed scripts and `git diff --check`: pass.
- Visual browser verification was not completed because the user's Chrome window received input while automation was inspecting it. No authenticated two-account run, dark/light screenshot or Firestore Emulator proof is claimed.

## Launch sequence

1. Run Firestore Emulator rules tests, including partner denial of `guess_answers`, account lifecycle, blocked users and transaction races.
2. Run local App Check diagnostics without bypassing enforcement; then verify two registered accounts on desktop/mobile in both themes, including interruption/retry/reconnect.
3. Resolve any acceptance defects. Only then enable the server and UI flags together, verify the deployed result and decide on the Analytics source gate separately.
4. Build the client-side semantic analysis/E2EE design and calibrate all proposed indicators with consent and uncertainty. Keep lack of evidence as `null`, never as zero compatibility.
