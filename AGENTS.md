# Workflow agreed with the owner

- After implementing requested changes, run the relevant checks and deploy the ready changes to the configured Firebase project. The owner explicitly requested this workflow on 2026-09-05; routine deploys do not require asking again.
- Verify the published result and report what was deployed, what remains blocked, and the next setup or launch steps.
- Preserve unrelated work. Use targeted function deploys; do not delete unrelated cloud functions or overwrite unrelated remote configuration.
- Missing real credentials are setup blockers: never invent secrets or claim an external integration works without verification. Do not print secret values or request them in chat.
- Premium purchases remain disabled until Stripe Sandbox has been configured and tested. Commercial payment activation remains a separate launch step after the business and billing prerequisites are completed.
