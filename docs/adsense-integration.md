# AdSense integration — 31 August 2026

## Release state

This release prepares consent controls and a gated manual-unit renderer. **It does not activate live ads.**
The account preference is not GDPR consent and is not evidence of AdSense approval.

Publisher: `ca-pub-6708708145167938`. Current host: `vibelink3-888ba.web.app`.
Ownership metadata and `ads.txt` are already present. The dashboard last showed the site as Getting ready.

Received from the owner on 31 August 2026:

- Display unit `2056991114`, publisher `ca-pub-6708708145167938` (snippet comment: `VibeLink Feed`). The name does not assign a placement or make it an In-feed unit.
- The original snippet uses `data-ad-format="auto"` and `data-full-width-responsive="true"`. Final dimensions/format will be reviewed with the content-page placement; the raw unconditional script/push has NOT been pasted into the app shell.
- The owner confirmed Auto ads are OFF. `autoAdsDisabled` now records that confirmation; it does not change settings in Google's account.

Remaining activation prerequisites:

1. Replace the demonstrative Privacy/Cookies documents with reviewed policies describing the real controller, processing, Google and user choices. Code cannot guarantee legal compliance or approval.
2. Publish and verify Google's three-choice consent message (accept/reject/manage) for this host. Selecting the onboarding option alone is not proof that the message works on the deployed site.
3. Review the publisher content in the new **content-only `/community/community.html` document**. Its adapter is implemented, using the real `live_feed` collection. The 400px header dropdown stays ad-free and links to the full view. Do not add `/app/app.html` to the allowlist.
4. Obtain AdSense site approval and complete a real consent/placement review before changing the release flags. Keep Auto ads OFF for manual placements.

The privacy, CMP and site approval flags remain false. The allowlist contains only `/community/community.html`. The real slot ID alone produces no Google script and no empty ad card in the app. Privacy/Cookies rewriting is deliberately deferred at the owner's request; neither page was modified.

## Files and responsibilities

| File | Responsibility |
| --- | --- |
| `frontend/ads/adsense.config.mjs` | Reviewed host, publisher, real slot, content-document allowlist and explicit release gates. Never populate these from URL parameters or user preferences. |
| `frontend/ads/adsense.policy.mjs` | Pure, fail-closed checks for placement, consent, account eligibility and personalized/non-personalized mode. |
| `frontend/ads/google_consent.runtime.mjs` | Official AdSense tag / Google CMP bridge, TCF event subscription, request pause and consent revocation. Bounded waits on script/API failure. |
| `frontend/ads/adsense.slot.mjs` | One visible manual unit per mounted controller, now mounted in Community. No periodic refresh, no user profile payload, removal on eligibility/consent changes. |
| `frontend/community/community.{html,style.css,script.js}` | Full-page read-only view of real Live Feed posts. Uses the global theme/language managers, existing Auth/session guards, existing post/report deep links and one stable inline ad container after six posts. |
| `frontend/community/community.runtime.mjs` | Auth, lifecycle, profile, preferences, post and review subscriptions; server-ready eligibility, async generation guards and cleanup. |
| `frontend/community/community.policy.mjs` | Display-safe public-post model, age calculation, exact-content fingerprints and review expiry validation. |
| `firestore.rules` → `live_feed_ad_reviews` | Authenticated reads, no client writes. Author-editable post fields cannot approve advertising. |
| `frontend/ads/adsense.style.css` | Scoped placement styles and reserved height while eligible; no styles for navigation/authentication. Load only in the reviewed content document. |
| `frontend/advanced_settings/ads_preferences/personalized_ads/personalized_ads.{html,style.css,script.js}` | Existing account preference, separate Manage consent button and truthful status/toasts. |
| `frontend/themes/language_manager.script.js` | EN/RO labels and explanations. |
| `firebase.json` | No-cache and JavaScript MIME headers for `.mjs`, alongside existing HTML/JS/CSS rules. |

No new Cloud Function is necessary to select Google ads. Google selects its own advertisers.
No posts, reactions, email addresses, dates of birth, user IDs or cross-device activity are passed as ad-profile parameters by this code.
The old `useVibeLinkActivity` and `useCrossDeviceActivity` values are preserved if they exist in Firestore, but are NOT sent to Google or used by this renderer. Their UI switches were removed because those tracking integrations do not exist.

## Preferences and consent

- A missing/malformed preference is **off**, never implicit permission.
- Cached account preferences render immediately. Server-backed state is required before saving; visiting this settings page does not create a Firestore document.
- An explicit toggle is saved with a transaction. Account/revision checks prevent a delayed save from updating another account's UI. A same-choice transaction does not rewrite the consent-choice timestamp.
- Personalization requires BOTH `personalizationEnabled === true` and the relevant affirmative Google TCF permissions.
- Preference off + adequate consent requests non-personalized ads. Non-personalized does **not** mean cookieless or automatically exempt from consent.
- Denied/unknown consent, inactive/anonymous account, unknown/minor age, insufficient/unreviewed content, missing slot/approval, local HTTP or an unapproved host: no ad request.
- Initial geographic support is intentionally limited to valid TCF `gdprApplies === true` responses. Non-TCF regions remain blocked until a reviewed GPP/local-policy adapter exists. This is not yet a worldwide monetization release.
- TCF listener evaluates Google vendor 755, purposes 1/2/7/9/10 and publisher restrictions; personalization additionally needs purposes 3/4. Google's own tag still performs its consent checks.
- Opening Manage consent pauses new requests immediately. The Google API is called only through its documented readiness callback. If blocked, the UI reports failure and does not grant permission.
- Loading the configured Google tag is itself a request to Google and can read existing Google cookies even with ad requests paused. The release gates prevent that load now. `pauseAdRequests` is not a replacement for the CMP or for privacy review.

## Implemented content-page adapter

The Community view owns `createAdSlot({ container, getContext })` and the stylesheet. It supplies:
`uid`, explicit `isAnonymous`, confirmed `isAdult`, `accountActive`, server-ready account `preferences`,
`preferencesReady`, `surface: "content-feed"`, `reviewedContent` and `postCount`.

Derive these from the real auth/account/content state; do not hardcode `isAdult` or `reviewedContent` to true. These UI controls are not authorization rules.
Call `refreshEligibility()` after auth, account lifecycle, Firestore preference and content changes; call `destroy()` before navigation/logout/unmount. Use one controller per document/view, not one per snapshot or post.
The renderer obtains CMP consent itself only after all placement/account/configuration gates pass. It waits for visibility before requesting the unit.
It clears on withdrawal/account or mode change; it never automatically replaces/refreshes an already-attempted unit. A fresh content view may mount a new controller after a genuine navigation. A browser-history restore invalidates and re-reads the CMP decision before allowing a request.

## Placement audit and decision

The navigation/layout/data-source inventory covers the app shell and its main screens, Settings and Advanced Settings (81 HTML documents including the new view). This is an advertising-surface audit, not a security audit of every feature.

| Surface | Decision | Reason |
| --- | --- | --- |
| Home and chat | No ads | Conversation controls, private messages, emotional check-ins, session state. |
| Analytics and Vibe Journal | No ads | Personal/emotional data and private journal content. |
| Search | No ads | Current drawer searches people and app navigation, not a public editorial content feed. |
| Profile and Edit profile | No ads | Current profile is identity/settings UI, not a populated public-post surface. |
| Achievements and Premium | No ads | Account progress, rewards and subscription actions; not chosen as publisher-content placements. |
| Saved content, activity, notifications | No ads | Personal collections/events and notification controls. |
| Settings, Advanced Settings, account ownership, recovery and authentication | No ads | Sensitive/action-oriented UI, including deletion, login and account recovery. |
| Help, legal, report/contact forms, errors and placeholders | No ads | Assistance/navigation/form screens; policies are also unfinished. |
| Header Live Feed dropdown | No ads | Narrow overlay over private screens and controls. Only gains an Open full feed link. |
| Community full view | One inline display unit | Real community content in its own top-level document, after six posts; same location on desktop and mobile. No floating/sidebar/overlay ads. |

Six posts is our conservative layout choice, **not a Google quality/approval guarantee**. All currently displayed posts must pass publisher review. No impressions are generated on empty, insufficient, unreviewed, error or signed-out views. Units keep a fixed 250px height and responsive column width, without full-width expansion. No fake ads or sample posts are shipped.

## Publisher content reviews

The current `live_feed` rules allow authenticated clients to write post fields, so a field such as `post.approved = true` is NOT a trustworthy moderation decision. This integration does not broaden those rules or pretend to fix that existing feed-security concern. Tightening post/comment ownership is a separate feed-hardening task before a wider public launch.

Reviews are separate documents at `live_feed_ad_reviews/{postId}`, written only by a trusted publisher/Admin SDK or Firebase console workflow:

- `schemaVersion: 1`, `status: "approved"` (a rejected/revoked status immediately prevents ads);
- `contentHash`: SHA-256 hex from `contentHash(communityPost(postId, postData))` in `community.policy.mjs`;
- `validUntil`: a Firestore timestamp strictly in the future.

The hash binds the displayed text, author label, anonymity and timestamp; edits invalidate the decision. Likes/counters do not. Missing or expired reviews fail closed. No review records were created or auto-approved in production. A publisher moderation workflow and review of real content remain operational prerequisites, separate from Google's site approval. The review UI/automation is NOT implemented by this change. Do not mark all posts approved simply to enable ads.

The page performs a bounded 30-post query and, only after release gates open, a bounded review subscription for those IDs. Preferences/profile/lifecycle require server snapshots, not just cache or pending writes. No existing-account data is copied into a new user/profile record. The UI permits reading the feed for guests where existing Firestore rules allow it, but never requests ads for guest/minor/unknown-age accounts.

Premium billing/entitlements are currently placeholder flows in this repository. Before selling an ad-free plan, connect its authoritative entitlement to this gate; do not infer a paid subscription from a label or client storage.

Do not put the unit in login, recovery, settings, private chat, navigation or the existing header dropdown. Do not test live ads by clicking them or by repeatedly refreshing for impressions.

## Verification

Automated tests (no real Google/Firebase traffic):

```powershell
node --test functions/test/ads_preferences_behavior.test.mjs functions/test/adsense_runtime.test.mjs functions/test/adsense_verification.test.js functions/test/ads_preferences.test.js functions/test/community_ads.test.mjs
```

Local-only visual harness (not hosted):

```powershell
node tools/qa/ads-preview.server.mjs
```

Open `http://127.0.0.1:5598/`. This renders the production HTML/CSS/script with a test-only in-memory Firebase response. It is not an end-to-end database or Google CMP test. Verify EN/RO, light/dark, mobile width, informative consent toast, success toast and absence of navigation on toggle.

`http://127.0.0.1:5598/community/community.html` renders the production Community files with local-only synthetic Firebase responses. `/community-mobile` wraps the same page in a 390px viewport. Fixtures live under `tools/qa`, outside Hosting. They are not production content and never request Google ads.

Still required after prerequisites: live CMP rejection/acceptance/revocation, browser/adblock failure, confirmed ad fill on the reviewed document, actual account switching and approved Firestore access. Local tests do not prove these external services have been approved/configured.

## Official references checked

- [Google Funding Choices API](https://developers.google.com/funding-choices/fc-api-docs)
- [Pausing requests and requesting non-personalized ads](https://support.google.com/adsense/answer/7670312?hl=en)
- [Google publisher content requirements](https://support.google.com/publisherpolicies/answer/11112688?hl=en)
- [Ads interfering with interactions](https://support.google.com/publisherpolicies/answer/11035030?hl=en)
- [Google consent-management requirements](https://support.google.com/adsense/answer/13554116?hl=en)
