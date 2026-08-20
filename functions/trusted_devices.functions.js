"use strict";

const crypto = require("node:crypto");

const {
  onCall,
  HttpsError,
} = require("firebase-functions/v2/https");

const {
  getAuth,
} = require("firebase-admin/auth");

const {
  FieldValue,
  getFirestore,
} = require("firebase-admin/firestore");

const {
  logger,
} = require("firebase-functions");

const {
  assertAccountActive,
} = require("./account_state_guard");

const {
  SECURITY_ALERT_TYPES,
  createSecurityAlert,
  normalizeInstallationId,
  normalizeLanguage,
  sanitizeDevice,
  securityAlertInstallationsRef,
  securityAlertUserRef,
} = require("./security_alert_engine");

const {
  isExactInstallationSession,
} = require("./login_activity_logic");

const {
  revokeAllRememberedDeviceCredentialsForUser,
  revokeRememberedCredentialsForInstallation,
} = require("./remembered_device.functions");

const {
  revokeAllRememberedBrowsersForUser,
  revokeRememberedBrowsersForInstallation,
} = require("./remembered_browser.functions");

const TRUSTED_DEVICES_REGION = "us-central1";
const TRUSTED_DEVICES_RECENT_AUTH_SECONDS = 5 * 60;
const TRUSTED_DEVICES_RESULT_LIMIT = 50;
const TRUSTED_DEVICES_BATCH_LIMIT = 450;
const TRUSTED_DEVICES_MAX_REMOVE_PASSES = 20;
const LOGIN_ACTIVITY_COLLECTION = "user_login_activity";
const LOGIN_ACTIVITY_ENTRIES = "login_session_entries";

const callableOptions = {
  region: TRUSTED_DEVICES_REGION,
  timeoutSeconds: 20,
  memory: "256MiB",
};

async function requireAuthenticatedRequest(request) {
  const uid = String(request.auth?.uid || "").trim();

  if (!uid) {
    throw new HttpsError(
      "unauthenticated",
      "Authentication is required.",
    );
  }

  await assertAccountActive(uid);
  return uid;
}

function requireRecentAuthentication(request) {
  const authTime = Number(request.auth?.token?.auth_time);
  const nowSeconds = Math.floor(Date.now() / 1000);

  if (
    !Number.isFinite(authTime) ||
    nowSeconds - authTime >
      TRUSTED_DEVICES_RECENT_AUTH_SECONDS
  ) {
    throw new HttpsError(
      "failed-precondition",
      "Recent authentication is required.",
    );
  }
}

function normalizeSessionId(value) {
  const sessionId = String(value || "").trim();

  return /^[A-Za-z0-9_-]{20,100}$/.test(sessionId)
    ? sessionId
    : "";
}

function loginSessionRef(uid, sessionId) {
  return getFirestore()
    .collection(LOGIN_ACTIVITY_COLLECTION)
    .doc(uid)
    .collection(LOGIN_ACTIVITY_ENTRIES)
    .doc(sessionId);
}

function serializeTimestamp(value) {
  if (!value) {
    return null;
  }

  if (typeof value.toDate === "function") {
    return value.toDate().toISOString();
  }

  const parsed = new Date(value);

  return Number.isNaN(parsed.getTime())
    ? null
    : parsed.toISOString();
}

function timestampToMillis(value) {
  if (!value) {
    return 0;
  }

  if (typeof value.toMillis === "function") {
    return value.toMillis();
  }

  const parsed = new Date(value);

  return Number.isNaN(parsed.getTime())
    ? 0
    : parsed.getTime();
}

function isEffectivelyTrusted(data = {}) {
  if (!data.trusted || data.reported) {
    return false;
  }

  const trustedAt = timestampToMillis(
    data.trustedAt,
  );

  const reportedAt = timestampToMillis(
    data.reportedAt,
  );

  if (!trustedAt) {
    return false;
  }

  return (
    !reportedAt ||
    trustedAt > reportedAt
  );
}

function getDeviceFromData(data = {}) {
  return sanitizeDevice({
    browser: data.browser,
    browserVersion: data.browserVersion,
    operatingSystem: data.operatingSystem,
    operatingSystemVersion:
      data.operatingSystemVersion,
    deviceType: data.deviceType,
  });
}

function serializeInstallation(
  installationId,
  data = {},
  currentInstallationId = "",
) {
  const device = getDeviceFromData(data);

  return {
    installationId,
    ...device,
    trusted: isEffectivelyTrusted(data),
    isCurrent:
      installationId ===
      currentInstallationId,
    recognized: Boolean(data.recognized),
    reported: Boolean(data.reported),
    firstSeenAt: serializeTimestamp(
      data.firstSeenAt,
    ),
    lastSeenAt: serializeTimestamp(
      data.lastSeenAt,
    ),
    trustedAt: serializeTimestamp(
      data.trustedAt,
    ),
    rememberedSignInEnabled:
      Boolean(
        data.rememberedSignInEnabled,
      ) &&
      timestampToMillis(
        data.rememberedCredentialExpiresAt,
      ) > Date.now(),
    rememberedCredentialCount:
      Math.max(
        0,
        Number(
          data.rememberedCredentialCount ||
            0,
        ),
      ),
    rememberedCredentialExpiresAt:
      serializeTimestamp(
        data.rememberedCredentialExpiresAt,
      ),
  };
}

function compareTrustedDevices(
  first,
  second,
) {
  if (
    first.isCurrent !== second.isCurrent
  ) {
    return first.isCurrent ? -1 : 1;
  }

  const firstActivity = Date.parse(
    first.lastSeenAt ||
      first.trustedAt ||
      "",
  );

  const secondActivity = Date.parse(
    second.lastSeenAt ||
      second.trustedAt ||
      "",
  );

  const safeFirstActivity =
    Number.isNaN(firstActivity)
      ? 0
      : firstActivity;

  const safeSecondActivity =
    Number.isNaN(secondActivity)
      ? 0
      : secondActivity;

  return (
    safeSecondActivity -
    safeFirstActivity
  );
}

function isAnonymousAccount(userRecord) {
  const providers = Array.isArray(
    userRecord.providerData,
  )
    ? userRecord.providerData
    : [];

  return (
    providers.length === 0 &&
    !userRecord.email
  );
}

function hasPasswordProvider(
  userRecord,
) {
  return (
    userRecord.providerData || []
  ).some(
    (provider) =>
      provider.providerId === "password",
  );
}

async function loadCurrentSessionContext({
  uid,
  sessionId,
  installationId,
}) {
  if (!sessionId || !installationId) {
    throw new HttpsError(
      "invalid-argument",
      "A valid session and installation are required.",
    );
  }

  const sessionSnapshot =
    await loginSessionRef(
      uid,
      sessionId,
    ).get();

  if (
    !sessionSnapshot.exists ||
    sessionSnapshot.data()?.status ===
      "revoked"
  ) {
    throw new HttpsError(
      "failed-precondition",
      "The current login session is no longer active.",
    );
  }

  const session =
    sessionSnapshot.data() || {};

  const storedInstallationId =
    normalizeInstallationId(
      session.installationId,
    );

  if (
    !isExactInstallationSession(
      storedInstallationId,
      installationId,
    )
  ) {
    throw new HttpsError(
      "failed-precondition",
      "The current session belongs to another installation.",
    );
  }

  return {
    sessionId,
    installationId,
    sessionSnapshot,
    session,
    device: getDeviceFromData(session),
  };
}

async function createTrustedDeviceAlertSafely({
  uid,
  type,
  currentContext,
  language,
  metadata = {},
}) {
  try {
    await createSecurityAlert({
      uid,
      type,
      sourceEventId:
        `trusted-device:${type}:${crypto.randomUUID()}`,
      sessionId:
        currentContext.sessionId,
      installationId:
        currentContext.installationId,
      device: currentContext.device,
      metadata,
      language:
        normalizeLanguage(language),
    });
  } catch (error) {
    logger.warn(
      "Trusted device security alert could not be recorded.",
      {
        uid,
        type,
        errorCode:
          error?.code || "unknown",
        errorMessage:
          error?.message ||
          String(error),
      },
    );
  }
}

const getTrustedDevices = onCall(
  callableOptions,

  async (request) => {
    const uid =
      await requireAuthenticatedRequest(
        request,
      );

    const userRecord =
      await getAuth().getUser(uid);

    const anonymous =
      isAnonymousAccount(userRecord);

    if (anonymous) {
      return {
        account: {
          isAnonymous: true,
          canManageTrustedDevices:
            false,
        },
        currentDevice: null,
        trustedDevices: [],
        trustedDeviceCount: 0,
        generatedAt:
          new Date().toISOString(),
      };
    }

    const currentSessionId =
      normalizeSessionId(
        request.data
          ?.currentSessionId,
      );

    const currentInstallationId =
      normalizeInstallationId(
        request.data
          ?.installationId,
      );

    const currentContext =
      await loadCurrentSessionContext({
        uid,
        sessionId:
          currentSessionId,
        installationId:
          currentInstallationId,
      });

    const installationsRef =
      securityAlertInstallationsRef(
        uid,
      );

    const [
      currentSnapshot,
      trustedSnapshot,
    ] =
      await Promise.all([
        installationsRef
          .doc(
            currentInstallationId,
          )
          .get(),

        installationsRef
          .where(
            "trusted",
            "==",
            true,
          )
          .limit(
            TRUSTED_DEVICES_RESULT_LIMIT,
          )
          .get(),
      ]);

    const currentData =
      currentSnapshot.exists
        ? {
            ...currentContext.session,
            ...(currentSnapshot.data() ||
              {}),
          }
        : currentContext.session;

    const currentDevice =
      serializeInstallation(
        currentInstallationId,
        currentData,
        currentInstallationId,
      );

    const trustedDevices =
      trustedSnapshot.docs
        .map((snapshot) =>
          serializeInstallation(
            snapshot.id,
            snapshot.data() || {},
            currentInstallationId,
          ),
        )
        .filter(
          (device) =>
            device.trusted,
        );

    if (
      currentDevice.trusted &&
      !trustedDevices.some(
        (device) =>
          device.installationId ===
          currentInstallationId,
      )
    ) {
      trustedDevices.push(
        currentDevice,
      );
    }

    trustedDevices.sort(
      compareTrustedDevices,
    );

    return {
      account: {
        isAnonymous: false,

        canManageTrustedDevices:
          Boolean(userRecord.email) &&
          Boolean(
            userRecord.emailVerified,
          ) &&
          hasPasswordProvider(
            userRecord,
          ),
      },

      currentDevice,
      trustedDevices,

      trustedDeviceCount:
        trustedDevices.length,

      resultLimit:
        TRUSTED_DEVICES_RESULT_LIMIT,

      generatedAt:
        new Date().toISOString(),
    };
  },
);

const trustCurrentDevice = onCall(
  callableOptions,

  async (request) => {
    const uid =
      await requireAuthenticatedRequest(
        request,
      );

    requireRecentAuthentication(
      request,
    );

    const userRecord =
      await getAuth().getUser(uid);

    if (
      isAnonymousAccount(
        userRecord,
      ) ||
      !userRecord.email ||
      !userRecord.emailVerified ||
      !hasPasswordProvider(
        userRecord,
      )
    ) {
      throw new HttpsError(
        "failed-precondition",
        "A verified email and password account is required.",
      );
    }

    const currentSessionId =
      normalizeSessionId(
        request.data
          ?.currentSessionId,
      );

    const currentInstallationId =
      normalizeInstallationId(
        request.data
          ?.installationId,
      );

    const currentContext =
      await loadCurrentSessionContext({
        uid,
        sessionId:
          currentSessionId,
        installationId:
          currentInstallationId,
      });

    const installationRef =
      securityAlertInstallationsRef(
        uid,
      ).doc(
        currentInstallationId,
      );

    let alreadyTrusted = false;

    await getFirestore()
      .runTransaction(
        async (transaction) => {
          const installationSnapshot =
            await transaction.get(
              installationRef,
            );

          const installation =
            installationSnapshot.data() ||
            {};

          if (installation.reported) {
            throw new HttpsError(
              "failed-precondition",
              "A reported device cannot be marked as trusted.",
            );
          }

          alreadyTrusted =
            isEffectivelyTrusted(
              installation,
            );

          if (alreadyTrusted) {
            return;
          }

          transaction.set(
            installationRef,

            {
              installationId:
                currentInstallationId,

              ...currentContext.device,

              lastSessionId:
                currentSessionId,

              recognized: true,

              recognizedAt:
                FieldValue
                  .serverTimestamp(),

              trusted: true,

              trustedAt:
                FieldValue
                  .serverTimestamp(),

              trustedBySessionId:
                currentSessionId,

              trustMethod:
                "recent_password_authentication",

              trustSchemaVersion: 1,

              lastSeenAt:
                FieldValue
                  .serverTimestamp(),

              updatedAt:
                FieldValue
                  .serverTimestamp(),
            },

            {
              merge: true,
            },
          );

          transaction.set(
            securityAlertUserRef(uid),

            {
              trustedDevicesRevision:
                FieldValue.increment(1),

              trustedDevicesUpdatedAt:
                FieldValue.serverTimestamp(),
            },

            {
              merge: true,
            },
          );
        },
      );

    if (!alreadyTrusted) {
      await createTrustedDeviceAlertSafely({
        uid,

        type:
          SECURITY_ALERT_TYPES
            .TRUSTED_DEVICE_ADDED,

        currentContext,

        language:
          request.data?.language,

        metadata: {
          targetInstallationId:
            currentInstallationId,

          scope: "current",
        },
      });
    }

    const updatedSnapshot =
      await installationRef.get();

    return {
      success: true,
      alreadyTrusted,

      device:
        serializeInstallation(
          currentInstallationId,

          updatedSnapshot.data() ||
            {},

          currentInstallationId,
        ),
    };
  },
);

const removeTrustedDevice = onCall(
  callableOptions,

  async (request) => {
    const uid =
      await requireAuthenticatedRequest(
        request,
      );

    const currentSessionId =
      normalizeSessionId(
        request.data
          ?.currentSessionId,
      );

    const currentInstallationId =
      normalizeInstallationId(
        request.data
          ?.installationId,
      );

    const targetInstallationId =
      normalizeInstallationId(
        request.data
          ?.targetInstallationId,
      );

    if (!targetInstallationId) {
      throw new HttpsError(
        "invalid-argument",
        "A valid trusted device is required.",
      );
    }

    const currentContext =
      await loadCurrentSessionContext({
        uid,
        sessionId:
          currentSessionId,
        installationId:
          currentInstallationId,
      });

    const targetRef =
      securityAlertInstallationsRef(
        uid,
      ).doc(
        targetInstallationId,
      );

    let target = {};
    let alreadyRemoved = true;

    await getFirestore()
      .runTransaction(
        async (transaction) => {
          const targetSnapshot =
            await transaction.get(
              targetRef,
            );

          target =
            targetSnapshot.data() || {};

          alreadyRemoved =
            !targetSnapshot.exists ||
            (
              !isEffectivelyTrusted(
                target,
              ) &&
              !target
                .rememberedSignInEnabled
            );

          if (alreadyRemoved) {
            return;
          }

          transaction.set(
            targetRef,

            {
              trusted: false,

              trustedBySessionId:
                FieldValue.delete(),

              trustMethod:
                FieldValue.delete(),

              rememberedSignInEnabled:
                false,

              rememberedCredentialCount:
                0,

              rememberedCredentialExpiresAt:
                FieldValue.delete(),

              rememberedCredentialUpdatedAt:
                FieldValue
                  .serverTimestamp(),

              trustedRemovedAt:
                FieldValue
                  .serverTimestamp(),

              updatedAt:
                FieldValue
                  .serverTimestamp(),
            },

            {
              merge: true,
            },
          );

          transaction.set(
            securityAlertUserRef(uid),

            {
              trustedDevicesRevision:
                FieldValue.increment(1),

              trustedDevicesUpdatedAt:
                FieldValue.serverTimestamp(),
            },

            {
              merge: true,
            },
          );
        },
      );

    if (!alreadyRemoved) {
      await createTrustedDeviceAlertSafely({
        uid,

        type:
          SECURITY_ALERT_TYPES
            .TRUSTED_DEVICE_REMOVED,

        currentContext,

        language:
          request.data?.language,

        metadata: {
          targetInstallationId,

          targetDevice:
            getDeviceFromData(
              target,
            ),

          removedCurrentDevice:
            targetInstallationId ===
            currentInstallationId,

          scope: "single",
        },
      });
    }

    const revokedCredentialCount =
      await revokeRememberedCredentialsForInstallation({
        uid,

        installationId:
          targetInstallationId,

        reason:
          "trusted_device_removed",

        updateInstallation:
          false,
      });

    const revokedBrowserCount =
      await revokeRememberedBrowsersForInstallation({
        uid,
        installationId:
          targetInstallationId,
        reason:
          "trusted_device_removed",
      });

    return {
      success: true,
      alreadyRemoved,

      removedInstallationId:
        targetInstallationId,

      removedCurrentDevice:
        targetInstallationId ===
        currentInstallationId,

      revokedCredentialCount,
      revokedBrowserCount,
    };
  },
);

const removeAllTrustedDevices =
  onCall(
    callableOptions,

    async (request) => {
      const uid =
        await requireAuthenticatedRequest(
          request,
        );

      const currentSessionId =
        normalizeSessionId(
          request.data
            ?.currentSessionId,
        );

      const currentInstallationId =
        normalizeInstallationId(
          request.data
            ?.installationId,
        );

      const currentContext =
        await loadCurrentSessionContext({
          uid,
          sessionId:
            currentSessionId,
          installationId:
            currentInstallationId,
        });

      let removedCount = 0;

      let removedCurrentDevice =
        false;

      for (
        let pass = 0;
        pass <
        TRUSTED_DEVICES_MAX_REMOVE_PASSES;
        pass += 1
      ) {
        const snapshot =
          await securityAlertInstallationsRef(
            uid,
          )
            .where(
              "trusted",
              "==",
              true,
            )
            .limit(
              TRUSTED_DEVICES_BATCH_LIMIT,
            )
            .get();

        const removableDocuments =
          snapshot.docs.filter(
            (
              documentSnapshot,
            ) =>
              isEffectivelyTrusted(
                documentSnapshot.data() ||
                  {},
              ),
          );

        if (!snapshot.size) {
          break;
        }

        const batch =
          getFirestore().batch();

        snapshot.docs.forEach(
          (documentSnapshot) => {
            batch.set(
              documentSnapshot.ref,

              {
                trusted: false,

                trustedBySessionId:
                  FieldValue.delete(),

                trustMethod:
                  FieldValue.delete(),

                rememberedSignInEnabled:
                  false,

                rememberedCredentialCount:
                  0,

                rememberedCredentialExpiresAt:
                  FieldValue.delete(),

                rememberedCredentialUpdatedAt:
                  FieldValue
                    .serverTimestamp(),

                trustedRemovedAt:
                  FieldValue
                    .serverTimestamp(),

                updatedAt:
                  FieldValue
                    .serverTimestamp(),
              },

              {
                merge: true,
              },
            );
          },
        );

        await batch.commit();

        removedCount +=
          removableDocuments.length;

        removedCurrentDevice =
          removedCurrentDevice ||
          removableDocuments.some(
            (
              documentSnapshot,
            ) =>
              documentSnapshot.id ===
              currentInstallationId,
          );

        if (
          snapshot.size <
          TRUSTED_DEVICES_BATCH_LIMIT
        ) {
          break;
        }
      }

      const revokedCredentialCount =
        await revokeAllRememberedDeviceCredentialsForUser(
          uid,
          "all_trusted_devices_removed",
        );

      const revokedBrowserCount =
        await revokeAllRememberedBrowsersForUser(
          uid,
          "all_trusted_devices_removed",
        );

      if (
        removedCount > 0 ||
        revokedCredentialCount > 0 ||
        revokedBrowserCount > 0
      ) {
        await securityAlertUserRef(uid)
          .set(
            {
              trustedDevicesRevision:
                FieldValue.increment(1),

              trustedDevicesUpdatedAt:
                FieldValue.serverTimestamp(),
            },

            {
              merge: true,
            },
          );

        await createTrustedDeviceAlertSafely({
          uid,

          type:
            SECURITY_ALERT_TYPES
              .TRUSTED_DEVICE_REMOVED,

          currentContext,

          language:
            request.data?.language,

          metadata: {
            removedTrustedDeviceCount:
              removedCount,

            removedCurrentDevice,

            scope: "all",
          },
        });
      }

      return {
        success: true,
        removedCount,
        removedCurrentDevice,
        revokedCredentialCount,
        revokedBrowserCount,
      };
    },
  );

module.exports = {
  getTrustedDevices,
  removeAllTrustedDevices,
  removeTrustedDevice,
  trustCurrentDevice,
};
