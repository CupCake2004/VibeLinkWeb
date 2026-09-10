# Synced Contacts (archived)

Status: deferred until VibeLink has a native Android/iOS contact-permission
flow. This code is not part of the production build or deploy.

## Archived implementation

- `frontend/`: the former HTML, CSS and browser controller.
- `functions/`: callable functions and identifier-normalization logic.
- `tests/`: the feature-specific test suite as it existed when archived.

The production integrations were deliberately removed from:

- Information & Permissions navigation;
- advanced-settings routing and lifecycle registration;
- Access Your Information summaries;
- English and Romanian translation dictionaries;
- Cloud Functions exports;
- Firestore rules dedicated to this feature;
- account-data exports.

The account-deletion service still removes legacy contact-discovery documents.
That cleanup is intentionally retained so data created during development is
not orphaned when an account is deleted. It does not expose or enable the
feature.

If the feature is reconsidered, prefer a native mobile address-book permission
flow. Do not restore the manual CSV/VCF workflow as the main user experience.

