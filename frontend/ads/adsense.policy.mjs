export const AD_PREFERENCE_DEFAULTS = Object.freeze({
  personalizationEnabled: false,
  useVibeLinkActivity: false,
  useCrossDeviceActivity: false,
});

export function normalizeAdPreferences(value) {
  return Object.fromEntries(Object.keys(AD_PREFERENCE_DEFAULTS)
    .map((key) => [key, value?.[key] === true]));
}

const GOOGLE_VENDOR = 755;
const ESSENTIAL_PURPOSES = [1, 2, 7, 9, 10];

function permitsPurpose(data, purpose, consentOnly = false) {
  const restriction = data.publisher?.restrictions?.[purpose]?.[GOOGLE_VENDOR];
  if (restriction === 0) return false;
  const consent = data.vendor?.consents?.[GOOGLE_VENDOR] === true
    && data.purpose?.consents?.[purpose] === true;
  const legitimateInterest = data.vendor?.legitimateInterests?.[GOOGLE_VENDOR] === true
    && data.purpose?.legitimateInterests?.[purpose] === true;
  if (consentOnly || restriction === 1) return restriction !== 2 && consent;
  return restriction === 2 ? legitimateInterest : consent || legitimateInterest;
}

// Conservative launch policy: a denied/unknown consent never becomes an ad request.
// Non-TCF regions need a separate reviewed GPP/local-policy adapter before enabling ads.
export function evaluateTcfConsent(data, success = true) {
  const denied = { ready: false, adsAllowed: false, personalizedAllowed: false };
  if (!success || !data || data.cmpStatus !== "loaded") return { ...denied, reason: "pending" };
  if (data.gdprApplies !== true) return { ...denied, reason: "unsupported-region" };
  if (!["tcloaded", "useractioncomplete"].includes(data.eventStatus)) {
    return { ...denied, reason: "pending" };
  }
  if (typeof data.tcString !== "string" || !data.tcString) return { ...denied, reason: "pending" };
  const adsAllowed = ESSENTIAL_PURPOSES.every((purpose) => permitsPurpose(data, purpose, purpose === 1));
  return {
    ready: true,
    adsAllowed,
    personalizedAllowed: adsAllowed && [3, 4].every((purpose) => permitsPurpose(data, purpose, true)),
    reason: adsAllowed ? "consented" : "declined",
  };
}

export function canLoadGoogleConsent(config, location) {
  return config?.privacyReviewed === true && config.consentMessagePublished === true
    && config.autoAdsDisabled === true
    && location?.protocol === "https:" && Array.isArray(config.allowedHosts)
    && config.allowedHosts.includes(location.hostname)
    && /^ca-pub-\d{16}$/.test(config.publisherId);
}

export function evaluateAdRequest(config, context) {
  const blocked = (reason) => ({ allowed: false, mode: "none", reason });
  if (config?.siteApproved !== true || !canLoadGoogleConsent(config, context?.location)) return blocked("not-configured");
  if (!/^\d{10}$/.test(config.slots?.feed || "")) return blocked("missing-slot");
  const pathname = context.location.pathname;
  if (!Array.isArray(config.contentPaths) || !config.contentPaths.includes(pathname)
      || /\/(?:app|login|settings|advanced_settings|home|account_recovery|privacy_policy|cookies_policy)(?:\/|$)/i.test(pathname)) {
    return blocked("ineligible-document");
  }
  if (context.surface !== "content-feed" || context.reviewedContent !== true
      || !Number.isFinite(config.minPosts) || config.minPosts < 1
      || !Number.isFinite(context.postCount) || context.postCount < config.minPosts) return blocked("ineligible-content");
  if (typeof context.uid !== "string" || !context.uid.trim() || context.isAnonymous !== false || context.isAdult !== true
      || context.accountActive !== true || context.preferencesReady !== true) return blocked("ineligible-account");
  if (context.consent?.ready !== true || context.consent.adsAllowed !== true) return blocked("no-consent");
  if (context.billingReady !== true) return blocked("billing-pending");
  if (context.adFree === true) return blocked("premium-ad-free");
  const mode = context.preferences?.personalizationEnabled === true
    && context.consent.personalizedAllowed === true ? "personalized" : "non-personalized";
  return { allowed: true, mode, reason: "ready" };
}
