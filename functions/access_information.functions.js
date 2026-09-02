"use strict";

const {
  onCall,
} = require("firebase-functions/v2/https");

const {
  defineBoolean,
} = require("firebase-functions/params");

const {
  getAuth,
} = require("firebase-admin/auth");

const {
  getFirestore,
} = require("firebase-admin/firestore");

const {
  logger,
} = require("firebase-functions");

const {
  requireActiveAuthenticatedRequest,
} = require("./account_state_guard");

const REGION = "us-central1";
const MAX_VISIBLE_RECOVERY_CONTACTS = 20;

const ACCESS_INFORMATION_ENFORCE_APP_CHECK = defineBoolean(
  "ACCESS_INFORMATION_ENFORCE_APP_CHECK",
  { default: false },
);

const callableOptions = {
  region: REGION,
  timeoutSeconds: 30,
  memory: "256MiB",
  enforceAppCheck: ACCESS_INFORMATION_ENFORCE_APP_CHECK,
};

function serializeTimestamp(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") {
    return value.toDate().toISOString();
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function safeText(value, maximum = 240) {
  return String(value ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maximum);
}

function firstText(values, maximum = 240) {
  for (const value of values) {
    const normalized = safeText(value, maximum);
    if (normalized) return normalized;
  }
  return "";
}

function countCollectionValue(data = {}, candidates = []) {
  for (const candidate of candidates) {
    const value = data?.[candidate];
    if (Number.isFinite(Number(value)) && Number(value) >= 0) {
      return Number(value);
    }
    if (Array.isArray(value)) return value.length;
    if (value && typeof value === "object") return Object.keys(value).length;
  }
  return 0;
}

function countUsableRecoveryCodes(settings = {}) {
  const codes = settings.codes && typeof settings.codes === "object"
    ? settings.codes
    : {};
  return Object.values(codes).filter((entry) => (
    entry && typeof entry === "object" && !entry.usedAt && !entry.revokedAt
  )).length;
}

function timestampMillis(value) {
  if (typeof value?.toMillis === "function") return value.toMillis();
  const parsed = new Date(value || 0).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

async function safeCount(query, label) {
  try {
    const snapshot = await query.count().get();
    return Math.max(0, Number(snapshot.data()?.count || 0));
  } catch (error) {
    logger.warn("Access-information counter unavailable.", {
      label,
      errorCode: error?.code || null,
      errorMessage: error?.message || String(error),
    });
    return 0;
  }
}

function normalizeProvider(providerId) {
  const value = safeText(providerId, 60).toLowerCase();
  const providers = {
    "password": "email",
    "google.com": "google",
    "facebook.com": "facebook",
    "apple.com": "apple",
    "phone": "phone",
  };
  return providers[value] || value.replace(/\.com$/, "") || "unknown";
}

const getAccessInformationOverview = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const database = getFirestore();

    const documentReferences = [
      database.collection("users").doc(uid),
      database.collection("users_profile").doc(uid),
      database.collection("user_settings").doc(uid),
      database.collection("user_security").doc(uid),
      database.collection("user_permissions").doc(uid),
      database.collection("user_ad_preferences").doc(uid),
      database.collection("user_visibility").doc(uid),
      database.collection("notification_settings").doc(uid),
      database.collection("user_accessibility").doc(uid),
      database.collection("user_time").doc(uid),
      database.collection("user_emotions").doc(uid),
      database.collection("connections").doc(uid),
      database.collection("waiting_users").doc(uid),
      database.collection("user_contact_sync").doc(uid),
      database.collection("user_account_lifecycle").doc(uid),
      database.collection("account_deletion_requests").doc(uid),
      database.collection("data_export_requests").doc(uid),
      database.collection("account_recovery_settings").doc(uid),
      database.collection("user_security_alerts").doc(uid),
    ];

    const recoveryContactsQuery = database
      .collection("account_recovery_contacts")
      .where("ownerUid", "==", uid)
      .limit(MAX_VISIBLE_RECOVERY_CONTACTS);

    const [
      userRecord,
      documentSnapshots,
      recoveryContactsSnapshot,
      posts,
      savedItems,
      journalEntries,
      notifications,
      activityRecords,
      blockedUsers,
      activeSessions,
      trustedDevices,
      securityAlerts,
      supportReports,
      contactForms,
    ] = await Promise.all([
      getAuth().getUser(uid),
      database.getAll(...documentReferences),
      recoveryContactsQuery.get().catch((error) => {
        logger.warn("Access-information recovery contacts unavailable.", {
          uid,
          errorCode: error?.code || null,
          errorMessage: error?.message || String(error),
        });
        return { docs: [] };
      }),
      safeCount(database.collection("live_feed").where("authorId", "==", uid), "posts"),
      safeCount(database.collection("saved_items").where("uid", "==", uid), "saved-items"),
      safeCount(database.collection("user_journal").doc(uid).collection("vibeHistory"), "journal"),
      safeCount(database.collection("notifications").where("userId", "==", uid), "notifications"),
      safeCount(
        database
          .collection("users")
          .doc(uid)
          .collection("activity_logs"),
        "activity-records",
      ),
      safeCount(database.collection("user_blocks").where("blockerId", "==", uid), "blocked-users"),
      safeCount(database.collection("user_login_activity").doc(uid).collection("login_session_entries").where("status", "==", "active"), "active-sessions"),
      safeCount(database.collection("user_login_activity").doc(uid).collection("login_session_entries").where("trusted", "==", true), "trusted-devices"),
      safeCount(database.collection("user_security_alerts").doc(uid).collection("alert_entries"), "security-alerts"),
      safeCount(database.collection("support_reports").where("uid", "==", uid), "support-reports"),
      safeCount(database.collection("contactForms").where("userId", "==", uid), "contact-forms"),
    ]);

    const [
      userSnapshot,
      profileSnapshot,
      settingsSnapshot,
      securitySettingsSnapshot,
      permissionsSnapshot,
      adPreferencesSnapshot,
      visibilitySnapshot,
      notificationSettingsSnapshot,
      accessibilitySnapshot,
      timeSnapshot,
      emotionsSnapshot,
      connectionsSnapshot,
      waitingSnapshot,
      contactSyncSnapshot,
      lifecycleSnapshot,
      deletionSnapshot,
      exportSnapshot,
      recoverySettingsSnapshot,
      securityRootSnapshot,
    ] = documentSnapshots;

    const user = userSnapshot.data() || {};
    const profile = profileSnapshot.data() || {};
    const settings = settingsSnapshot.data() || {};
    const securitySettings = securitySettingsSnapshot.data() || {};
    const permissions = permissionsSnapshot.data() || {};
    const adPreferences = adPreferencesSnapshot.data() || {};
    const visibility = visibilitySnapshot.data() || {};
    const notificationSettings = notificationSettingsSnapshot.data() || {};
    const accessibility = accessibilitySnapshot.data() || {};
    const time = timeSnapshot.data() || {};
    const emotions = emotionsSnapshot.data() || {};
    const connectionData = connectionsSnapshot.data() || {};
    const waitingData = waitingSnapshot.data() || {};
    const contactSync = contactSyncSnapshot.data() || {};
    const lifecycle = lifecycleSnapshot.data() || {};
    const deletion = deletionSnapshot.data() || {};
    const exportRequest = exportSnapshot.data() || {};
    const recoverySettings = recoverySettingsSnapshot.data() || {};
    const securityRoot = securityRootSnapshot.data() || {};
    const now = Date.now();

    const recoveryRelationships = recoveryContactsSnapshot.docs
      .map((entry) => entry.data() || {})
      .filter((entry) => (
        entry.status === "active" ||
        (entry.status === "invited" && timestampMillis(entry.inviteExpiresAt) > now)
      ));
    const readyRecoveryContacts = recoveryRelationships.filter((entry) => (
      entry.status === "active" && timestampMillis(entry.eligibleAt) <= now
    )).length;

    const accountStatus = firstText([
      lifecycle.status,
      user.accountStatus,
      profile.accountStatus,
      "active",
    ], 40);
    const emailVerified = Boolean(userRecord.emailVerified);
    const usableRecoveryCodes = countUsableRecoveryCodes(recoverySettings);
    const configuredPreferenceAreas = [
      settingsSnapshot,
      permissionsSnapshot,
      adPreferencesSnapshot,
      visibilitySnapshot,
      notificationSettingsSnapshot,
      accessibilitySnapshot,
      timeSnapshot,
      emotionsSnapshot,
    ].filter((snapshot) => snapshot.exists).length;

    return {
      generatedAt: new Date().toISOString(),
      schemaVersion: 1,
      account: {
        displayName: firstText([
          profile.name,
          profile.displayName,
          user.name,
          user.displayName,
          userRecord.displayName,
        ]),
        username: firstText([
          profile.username,
          user.username,
        ], 80).replace(/^@/, ""),
        email: safeText(userRecord.email, 254),
        emailVerified,
        phoneNumber: safeText(userRecord.phoneNumber, 40),
        createdAt: serializeTimestamp(user.createdAt) ||
          serializeTimestamp(profile.createdAt) ||
          serializeTimestamp(userRecord.metadata?.creationTime),
        accountType: firstText([
          user.accountType,
          profile.accountType,
          userRecord.providerData.length ? "registered" : "anonymous",
        ], 40),
        accountStatus,
        signInProviders: Array.from(new Set(
          (userRecord.providerData || []).map((provider) => normalizeProvider(provider.providerId)),
        )).slice(0, 8),
        country: firstText([
          settings.country,
          settings.countryName,
          profile.country,
          user.country,
        ], 100),
        language: firstText([
          settings.language,
          settings.languageCode,
          profile.language,
          user.language,
        ], 40),
      },
      activity: {
        posts,
        savedItems,
        journalEntries,
        notifications,
        activityRecords,
      },
      connections: {
        connections: countCollectionValue(connectionData, [
          "connectionsCount",
          "connectionCount",
          "count",
          "connections",
          "items",
        ]),
        blockedUsers,
        recoveryContacts: recoveryRelationships.length,
        recoveryContactsReady: readyRecoveryContacts,
        pendingRequests: countCollectionValue(waitingData, [
          "pendingCount",
          "requestCount",
          "count",
          "requests",
          "waiting",
          "items",
        ]),
        syncedContacts: Math.max(0, Number(contactSync.selectedCount || 0)),
        contactMatches: Math.max(0, Number(contactSync.matchedCount || 0)),
        contactDiscoveryEnabled: contactSync.discoveryEnabled === true,
      },
      preferences: {
        configuredAreas: configuredPreferenceAreas,
        language: firstText([
          settings.language,
          settings.languageCode,
          profile.language,
          user.language,
        ], 40),
        country: firstText([
          settings.country,
          settings.countryName,
          profile.country,
          user.country,
        ], 100),
        adPersonalization: Boolean(adPreferences.personalizationEnabled),
        profileVisibility: firstText([
          visibility.visibilityMode,
          visibility.profileVisibility,
          visibility.privateMode === true ? "private" : "",
          "default",
        ], 40),
        notificationsConfigured: notificationSettingsSnapshot.exists,
        accessibilityConfigured: accessibilitySnapshot.exists,
      },
      security: {
        twoStepEnabled: Boolean(
          securityRoot.twoStepEnabled ??
          securitySettings.twoStepEnabled ??
          userRecord.multiFactor?.enrolledFactors?.length,
        ),
        twoStepFactorCount: Math.max(
          0,
          Number(
            securityRoot.twoStepFactorCount ??
            userRecord.multiFactor?.enrolledFactors?.length ??
            0,
          ),
        ),
        activeSessions,
        trustedDevices,
        securityAlerts,
        recoveryMethods: [
          emailVerified,
          usableRecoveryCodes > 0,
          trustedDevices > 0,
          readyRecoveryContacts >= 2,
        ].filter(Boolean).length,
      },
      support: {
        supportReports,
        contactForms,
        exportStatus: firstText([exportRequest.status, "none"], 40),
        exportRequestedAt: serializeTimestamp(
          exportRequest.requestedAt || exportRequest.createdAt,
        ),
        deletionStatus: firstText([deletion.status, "none"], 40),
        lifecycleStatus: accountStatus,
      },
    };
  },
);

module.exports = {
  getAccessInformationOverview,
};
