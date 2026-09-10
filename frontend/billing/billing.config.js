// The deployed backend accepts Stripe Sandbox traffic only.
// The server independently rejects live keys and live webhook events.
export const BILLING_BACKEND_DEPLOYED = true;
