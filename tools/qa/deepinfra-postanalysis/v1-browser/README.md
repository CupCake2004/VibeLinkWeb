# Direct Llama desktop development replay

This is an explicit fictional development mode, not activation for real accounts.
It serves the existing application shell with real-auth bootstrap removed and uses
the product direct lifecycle controller, parser v3, result renderer, local content
finalizer, non-extractable AES-GCM content key and direct encrypted result vault.
The four original fixtures and historical replies are read-only and hash-checked.
There is no provider transport, API key reader or Firebase bootstrap in this server.

From the application project in a terminal accessible to the desktop browser:

```powershell
node tools/qa/deepinfra-postanalysis/v1-browser/server.mjs --port 5519
```

Open `http://127.0.0.1:5519/frontend/app/app.html?directDemo=1#home`.
Do not start a second server if this one is already running. The terminal must
remain open. A sandbox-isolated listener is not evidence of host-browser access.
The host server on 5519 was independently checked over HTTP.

1. Select P1 and a fixed fictional conversation. Start with Original replies.
2. Select `1. Deschide conversația fictivă`. The transcript appears below the
   controls, with original message IDs/authors. The inner transcript can scroll.
3. Select `2. Încheie și prelucrează răspunsurile salvate`. Product finalization
   removes the local encrypted transcript before historical replies are organized.
4. Select `3. Deschide rezultatul meu`. Analytics shows eight neutral centers,
   original prose, and deterministic literal quote/source matches. A quote match
   does not validate the semantic interpretation. No labels are inferred from prose.
5. Reload or close/reopen: the personal encrypted result is recovered from real
   IndexedDB. Switching P1/P2 clears the previous view and opens a separate vault.
6. `Verifică stocarea locală` displays only storage diagnostics. `Șterge datele
   demo ale acestui cont` calls controller revocation and local deletion separately.
   It removes that session's result/transcript/facts; the other owner is untouched.
   Encryption keys and no-retry tombstones remain. This is logical deletion, not a
   guarantee of physical storage erasure.

Missing/invalid scenarios inject explicitly labeled technical gaps into copies of
the replay output. They never modify original model artifacts and are not abstentions.
The demo origin, fixed fixture allowlist, simulated owners/consents and in-memory
job service are not substitutes for real Firebase authorization or cloud verification.
If the server restarts before a result is saved, a reserved missing job is explicitly
unavailable; it is not automatically restarted. This is not live conversation chat.

## Layout correction and observed browser verification

The initial demo accidentally retained the unstyled Search drawer as a flex sibling
and inherited production Home's `overflow:hidden!important` plus flex-shrinking
children. The demo-only CSS now hides unused overlays, fixes grid min-size handling,
makes Home/Analytics block scroll containers and puts primary actions before the
collapsed limitations text. Unavailable navigation is hidden instead of leaving a
wall of disabled controls. No production shell stylesheet or evaluated prompt changed.

`desktop-check.mjs` uses installed Chrome in a **new isolated automated profile**,
not the owner's real profile. It has no dependency installation or model call.
Pass the locally available Playwright package path if it is not in node_modules:

```powershell
node tools/qa/deepinfra-postanalysis/v1-browser/desktop-check.mjs '<installed-playwright-module-path>' http://127.0.0.1:5519
```

Observed: 17 checks passed, including viewports 885×840 and 1440×900, keyboard
activation, transcript and outer Analytics wheel scrolling, original personal
result equality after reload and a browser-process restart with the same isolated
profile, account separation, controller deletion, technical missing/invalid states,
and no external requests/page errors/paid calls/scores. This verifies the local
fictional browser flow, not real-account security, semantics, mobile or product acceptance.

Evidence: `output/private-evaluation/2026-11-16-direct-v1-browser-demo-1/layout-fix/`.
Unit/regression checks: 93 passed. The earlier Node-only report remains unchanged.
