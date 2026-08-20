const {
  onCall,
  HttpsError,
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
  assertAccountActive,
} = require("./account_state_guard");

const {
  mergePreferences,
  normalizeInstallationId,
  securityAlertEntriesRef,
  securityAlertInstallationsRef,
  securityAlertUserRef,
} = require("./security_alert_engine");

const SECURITY_CHECKUP_REGION =
  "us-central1";

const SECURITY_CHECKUP_ALERT_LIMIT =
  50;

const SECURITY_CHECKUP_SESSION_LIMIT =
  50;

const SECURITY_CHECKUP_PUSH_ENDPOINT_LIMIT =
  20;

const SECURITY_CHECKUP_ACTIVE_SESSION_REVIEW_THRESHOLD =
  5;

const LOGIN_ACTIVITY_COLLECTION =
  "user_login_activity";

const LOGIN_ACTIVITY_ENTRIES =
  "login_session_entries";

const SECURITY_CHECKUP_ENFORCE_APP_CHECK =
  defineBoolean(
    "SECURITY_CHECKUP_ENFORCE_APP_CHECK",

    {
      default: false,
    },
  );

const callableOptions = {
  region:
    SECURITY_CHECKUP_REGION,

  timeoutSeconds:
    20,

  memory:
    "256MiB",

  enforceAppCheck:
    SECURITY_CHECKUP_ENFORCE_APP_CHECK,
};


async function requireAuthenticatedUser(
  request,
) {
  const uid =
    String(
      request.auth?.uid || "",
    ).trim();

  if (!uid) {
    throw new HttpsError(
      "unauthenticated",
      "Authentication is required.",
    );
  }

  await assertAccountActive(uid);
  return uid;
}


function normalizeSessionId(
  value,
) {
  const sessionId =
    String(
      value || "",
    ).trim();

  return /^[A-Za-z0-9_-]{20,80}$/
    .test(sessionId)
    ? sessionId
    : "";
}


function loginActivityEntriesRef(
  uid,
) {
  return getFirestore()
    .collection(
      LOGIN_ACTIVITY_COLLECTION,
    )
    .doc(uid)
    .collection(
      LOGIN_ACTIVITY_ENTRIES,
    );
}


async function readSourceSafely(
  source,
  reader,
  fallback,
) {
  try {
    return {
      available: true,

      value:
        await reader(),
    };
  } catch (error) {
    logger.warn(
      "Security checkup source could not be read.",

      {
        source,

        errorCode:
          error?.code ||
          "unknown",

        errorMessage:
          error?.message ||
          String(error),
      },
    );

    return {
      available: false,
      value: fallback,
    };
  }
}


function createCheck(
  id,
  status,
  priority,
  details = {},
) {
  return {
    id,
    status,
    priority,
    details,
  };
}


function resolveSummary(
  checks,
) {
  const availableChecks =
    checks.filter(
      (check) =>
        check.status !==
        "unavailable",
    );

  const completedCount =
    availableChecks.filter(
      (check) =>
        check.status ===
        "complete",
    ).length;

  const actionCount =
    availableChecks.filter(
      (check) =>
        check.status !==
        "complete",
    ).length;

  const urgentCount =
    availableChecks.filter(
      (check) =>
        check.status ===
        "urgent",
    ).length;

  return {
    status:
      urgentCount > 0
        ? "urgent"
        : actionCount > 0
          ? "attention"
          : "good",

    completedCount,

    totalCount:
      availableChecks.length,

    actionCount,
    urgentCount,
  };
}


function getEnrolledFactors(
  userRecord,
) {
  const enrolledFactors =
    userRecord
      .multiFactor
      ?.enrolledFactors;

  return Array.isArray(
    enrolledFactors,
  )
    ? enrolledFactors
    : [];
}


function isAnonymousAccount(
  userRecord,
) {
  const providers =
    Array.isArray(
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
    userRecord.providerData ||
    []
  ).some(
    (provider) =>
      provider.providerId ===
      "password",
  );
}


function buildAccountChecks({
  userRecord,
  passwordProviderEnabled,
  enrolledFactorCount,
}) {
  const hasEmail =
    Boolean(
      userRecord.email,
    );

  const accountSaved =
    hasEmail &&
    passwordProviderEnabled;

  const emailVerified =
    accountSaved &&
    Boolean(
      userRecord.emailVerified,
    );

  return [
    createCheck(
      "account_saved",

      accountSaved
        ? "complete"
        : "recommended",

      accountSaved
        ? "recommended"
        : "high",
    ),

    createCheck(
      "email_verified",

      !accountSaved
        ? "blocked"
        : emailVerified
          ? "complete"
          : "recommended",

      emailVerified
        ? "recommended"
        : "high",
    ),

    createCheck(
      "two_step_enabled",

      !accountSaved ||
      !emailVerified
        ? "blocked"
        : enrolledFactorCount > 0
          ? "complete"
          : "recommended",

      enrolledFactorCount > 0
        ? "recommended"
        : "high",

      {
        enrolledFactorCount,
      },
    ),
  ];
}


function buildCriticalAlertCheck(
  source,
) {
  if (!source.available) {
    return createCheck(
      "no_critical_alerts",
      "unavailable",
      "urgent",
    );
  }

  const criticalCount =
    source.value.docs.filter(
      (snapshot) => {
        const data =
          snapshot.data() ||
          {};

        return (
          data.status ===
            "new" &&
          data.severity ===
            "critical"
        );
      },
    ).length;

  return createCheck(
    "no_critical_alerts",

    criticalCount > 0
      ? "urgent"
      : "complete",

    criticalCount > 0
      ? "urgent"
      : "recommended",

    {
      criticalCount,
    },
  );
}


function buildInstallationCheck({
  installationId,
  source,
}) {
  if (
    !installationId ||
    !source.available
  ) {
    return createCheck(
      "current_installation_recognized",
      "unavailable",
      "high",
    );
  }

  const installation =
    source.value.exists
      ? source.value.data() ||
        {}
      : {};

  const recognized =
    Boolean(
      installation.recognized,
    );

  const reported =
    Boolean(
      installation.reported,
    );

  return createCheck(
    "current_installation_recognized",

    reported
      ? "urgent"
      : recognized
        ? "complete"
        : "recommended",

    reported
      ? "urgent"
      : "high",
  );
}


function buildExternalAlertCheck({
  userRecord,
  rootSource,
  endpointSource,
}) {
  if (
    !rootSource.available ||
    !endpointSource.available
  ) {
    return createCheck(
      "external_alert_channel",
      "unavailable",
      "optional",
    );
  }

  const root =
    rootSource.value.exists
      ? rootSource
          .value
          .data() ||
        {}
      : {};

  const preferences =
    mergePreferences(
      root.preferences,
    );

  const emailAvailable =
    Boolean(
      userRecord.email &&
      userRecord.emailVerified &&
      preferences.emailEnabled,
    );

  const pushAvailable =
    Boolean(
      preferences.pushEnabled &&
      endpointSource
        .value
        .size > 0,
    );

  const activeChannelCount =
    Number(emailAvailable) +
    Number(pushAvailable);

  return createCheck(
    "external_alert_channel",

    activeChannelCount > 0
      ? "complete"
      : "recommended",

    "optional",

    {
      activeChannelCount,
    },
  );
}


function buildSessionCheck({
  currentSessionId,
  source,
}) {
  if (!source.available) {
    return createCheck(
      "active_sessions_reviewed",
      "unavailable",
      "high",
    );
  }

  const activeSessionCount =
    source.value.size;

  const currentSessionPresent =
    currentSessionId
      ? source
          .value
          .docs
          .some(
            (snapshot) =>
              snapshot.id ===
              currentSessionId,
          )
      : true;

  const reviewRecommended =
    activeSessionCount >
      SECURITY_CHECKUP_ACTIVE_SESSION_REVIEW_THRESHOLD ||
    !currentSessionPresent;

  return createCheck(
    "active_sessions_reviewed",

    reviewRecommended
      ? "recommended"
      : "complete",

    reviewRecommended
      ? "high"
      : "recommended",

    {
      activeSessionCount,
    },
  );
}


async function loadSecuritySources({
  uid,
  installationId,
}) {
  const installationReader =
    installationId
      ? () =>
          securityAlertInstallationsRef(
            uid,
          )
            .doc(
              installationId,
            )
            .get()
      : async () => null;

  const [
    rootSource,
    alertSource,
    endpointSource,
    installationSource,
    sessionSource,
  ] =
    await Promise.all([
      readSourceSafely(
        "security-alert-root",

        () =>
          securityAlertUserRef(
            uid,
          ).get(),

        null,
      ),

      readSourceSafely(
        "security-alert-entries",

        () =>
          securityAlertEntriesRef(
            uid,
          )
            .orderBy(
              "occurredAt",
              "desc",
            )
            .limit(
              SECURITY_CHECKUP_ALERT_LIMIT,
            )
            .get(),

        null,
      ),

      readSourceSafely(
        "security-push-endpoints",

        () =>
          securityAlertUserRef(
            uid,
          )
            .collection(
              "push_endpoints",
            )
            .where(
              "status",
              "==",
              "active",
            )
            .limit(
              SECURITY_CHECKUP_PUSH_ENDPOINT_LIMIT,
            )
            .get(),

        null,
      ),

      installationId
        ? readSourceSafely(
            "security-installation",

            installationReader,

            null,
          )
        : Promise.resolve({
            available: false,
            value: null,
          }),

      readSourceSafely(
        "login-activity",

        () =>
          loginActivityEntriesRef(
            uid,
          )
            .where(
              "status",
              "==",
              "active",
            )
            .limit(
              SECURITY_CHECKUP_SESSION_LIMIT,
            )
            .get(),

        null,
      ),
    ]);

  return {
    rootSource,
    alertSource,
    endpointSource,
    installationSource,
    sessionSource,
  };
}


const getSecurityCheckup =
  onCall(
    callableOptions,

    async (request) => {
      const uid =
        await requireAuthenticatedUser(
          request,
        );

      const currentSessionId =
        normalizeSessionId(
          request.data
            ?.sessionId,
        );

      const installationId =
        normalizeInstallationId(
          request.data
            ?.installationId,
        );

      let userRecord;

      try {
        userRecord =
          await getAuth()
            .getUser(uid);
      } catch (error) {
        logger.error(
          "Security checkup could not load the Auth user.",

          {
            uid,

            errorCode:
              error?.code ||
              "unknown",

            errorMessage:
              error?.message ||
              String(error),
          },
        );

        throw new HttpsError(
          "internal",

          "The account security state could not be loaded.",
        );
      }

      const anonymous =
        isAnonymousAccount(
          userRecord,
        );

      const passwordProviderEnabled =
        hasPasswordProvider(
          userRecord,
        );

      const enrolledFactors =
        getEnrolledFactors(
          userRecord,
        );

      if (anonymous) {
        const checks = [
          createCheck(
            "account_saved",
            "urgent",
            "urgent",
          ),
        ];

        return {
          schemaVersion: 1,

          account: {
            isAnonymous: true,
            emailVerified: false,
            hasPasswordProvider: false,
            enrolledFactorCount: 0,
          },

          summary:
            resolveSummary(
              checks,
            ),

          checks,
          partial: false,

          generatedAt:
            new Date()
              .toISOString(),
        };
      }

      const sources =
        await loadSecuritySources({
          uid,
          installationId,
        });

      const checks = [
        ...buildAccountChecks({
          userRecord,
          passwordProviderEnabled,

          enrolledFactorCount:
            enrolledFactors.length,
        }),

        buildCriticalAlertCheck(
          sources.alertSource,
        ),

        buildInstallationCheck({
          installationId,

          source:
            sources
              .installationSource,
        }),

        buildExternalAlertCheck({
          userRecord,

          rootSource:
            sources.rootSource,

          endpointSource:
            sources
              .endpointSource,
        }),

        buildSessionCheck({
          currentSessionId,

          source:
            sources.sessionSource,
        }),
      ];

      const requiredSources = [
        sources.rootSource,
        sources.alertSource,
        sources.endpointSource,
        sources.sessionSource,
      ];

      if (installationId) {
        requiredSources.push(
          sources
            .installationSource,
        );
      }

      const partial =
        requiredSources.some(
          (source) =>
            !source.available,
        );

      return {
        schemaVersion: 1,

        account: {
          isAnonymous: false,

          emailVerified:
            Boolean(
              userRecord
                .emailVerified,
            ),

          hasPasswordProvider:
            passwordProviderEnabled,

          enrolledFactorCount:
            enrolledFactors.length,
        },

        summary:
          resolveSummary(
            checks,
          ),

        checks,
        partial,

        generatedAt:
          new Date()
            .toISOString(),
      };
    },
  );


module.exports = {
  getSecurityCheckup,
};
