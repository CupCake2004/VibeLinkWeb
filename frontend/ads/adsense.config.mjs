// Release gates are deployment configuration, never user preferences or URL flags.
export const ADSENSE_CONFIG = Object.freeze({
  publisherId: "ca-pub-6708708145167938",
  allowedHosts: Object.freeze(["vibelink3-888ba.web.app"]),
  siteApproved: false,
  privacyReviewed: false,
  consentMessagePublished: false,
  // Confirmed by the site owner in AdSense; unrelated release gates stay closed.
  autoAdsDisabled: true,
  // Add only reviewed, content-only documents. The app shell contains private UI.
  contentPaths: Object.freeze(["/community/community.html"]),
  // Display unit supplied by the owner. This does not target the header's mini-feed.
  slots: Object.freeze({ feed: "2056991114" }),
  minPosts: 6,
});
