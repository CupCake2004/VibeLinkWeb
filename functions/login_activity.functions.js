const crypto = require("crypto");

const {
  onCall,
  HttpsError,
} = require(
  "firebase-functions/v2/https",
);

const {
  getAuth,
} = require(
  "firebase-admin/auth",
);

const {
  getFirestore,
  FieldValue,
  Timestamp,
} = require(
  "firebase-admin/firestore",
);

const LOGIN_ACTIVITY_REGION =
  "us-central1";

const LOGIN_ACTIVITY_RETENTION_MS =
  90 * 24 * 60 * 60 * 1000;

const LOGIN_ACTIVITY_RECENT_AUTH_SECONDS =
  5 * 60;

const LOGIN_ACTIVITY_RESULT_LIMIT =
  30;

const LOGIN_ACTIVITY_REVOKE_BATCH_LIMIT =
  450;

const LOGIN_SESSION_CLAIM =
  "vibelinkSessionId";

const LOGIN_ACTIVITY_COLLECTION =
  "user_login_activity";

const LOGIN_ACTIVITY_ENTRIES =
  "login_session_entries";

const callableOptions = {
  region:
    LOGIN_ACTIVITY_REGION,

  timeoutSeconds:
    20,

  cors:
    true,
};

function requireAuthenticatedRequest(
  request,
) {
  if (!request.auth?.uid) {
    throw new HttpsError(
      "unauthenticated",
      "Authentication is required.",
    );
  }

  return request.auth.uid;
}

function isValidSessionId(
  value,
) {
  return (
    /^[A-Za-z0-9_-]{20,80}$/
      .test(
        String(value || ""),
      )
  );
}

function normalizeUserAgent(
  value,
) {
  return String(value || "")
    .replace(
      /[\u0000-\u001F\u007F]/g,
      "",
    )
    .trim()
    .slice(
      0,
      600,
    );
}

function getRequestUserAgent(
  request,
) {
  return normalizeUserAgent(
    request.rawRequest
      ?.get?.("user-agent") ||

    request.rawRequest
      ?.headers?.["user-agent"] ||

    "",
  );
}

function readVersion(
  userAgent,
  expression,
) {
  const match =
    userAgent.match(
      expression,
    );

  if (!match?.[1]) {
    return "";
  }

  return match[1]
    .replaceAll(
      "_",
      ".",
    )
    .slice(
      0,
      24,
    );
}

function detectBrowser(
  userAgent,
) {
  const browserRules = [
    {
      name:
        "Edge",

      expression:
        /EdgA?\/([\d.]+)/i,
    },

    {
      name:
        "Opera",

      expression:
        /(?:OPR|Opera)\/([\d.]+)/i,
    },

    {
      name:
        "Samsung Internet",

      expression:
        /SamsungBrowser\/([\d.]+)/i,
    },

    {
      name:
        "Chrome",

      expression:
        /(?:Chrome|CriOS)\/([\d.]+)/i,
    },

    {
      name:
        "Firefox",

      expression:
        /(?:Firefox|FxiOS)\/([\d.]+)/i,
    },

    {
      name:
        "Safari",

      expression:
        /Version\/([\d.]+).*Safari/i,
    },
  ];

  const detected =
    browserRules.find(
      ({
        expression,
      }) =>
        expression.test(
          userAgent,
        ),
    );

  if (!detected) {
    return {
      name:
        "Unknown browser",

      version:
        "",
    };
  }

  return {
    name:
      detected.name,

    version:
      readVersion(
        userAgent,
        detected.expression,
      ),
  };
}

function detectOperatingSystem(
  userAgent,
) {
  if (
    /Android/i.test(
      userAgent,
    )
  ) {
    return {
      name:
        "Android",

      version:
        readVersion(
          userAgent,
          /Android\s([\d.]+)/i,
        ),
    };
  }

  if (
    /(iPhone|iPad|iPod)/i
      .test(userAgent)
  ) {
    return {
      name:
        "iOS",

      version:
        readVersion(
          userAgent,
          /OS\s([\d_]+)/i,
        ),
    };
  }

  if (
    /Windows NT/i.test(
      userAgent,
    )
  ) {
    const version =
      readVersion(
        userAgent,
        /Windows NT\s([\d.]+)/i,
      );

    const windowsNames = {
      "10.0":
        "Windows",

      "6.3":
        "Windows 8.1",

      "6.2":
        "Windows 8",

      "6.1":
        "Windows 7",
    };

    return {
      name:
        windowsNames[
          version
        ] || "Windows",

      version,
    };
  }

  if (
    /Mac OS X/i.test(
      userAgent,
    )
  ) {
    return {
      name:
        "macOS",

      version:
        readVersion(
          userAgent,
          /Mac OS X\s([\d_]+)/i,
        ),
    };
  }

  if (
    /CrOS/i.test(
      userAgent,
    )
  ) {
    return {
      name:
        "ChromeOS",

      version:
        "",
    };
  }

  if (
    /Linux/i.test(
      userAgent,
    )
  ) {
    return {
      name:
        "Linux",

      version:
        "",
    };
  }

  return {
    name:
      "Unknown system",

    version:
      "",
  };
}

function detectDeviceType(
  userAgent,
) {
  if (
    /iPad|Tablet|PlayBook|Silk/i
      .test(userAgent)
  ) {
    return "tablet";
  }

  if (
    /Mobi|iPhone|iPod|Android/i
      .test(userAgent)
  ) {
    return "mobile";
  }

  return "desktop";
}

function parseDevice(
  userAgentValue,
) {
  const userAgent =
    normalizeUserAgent(
      userAgentValue,
    );

  const browser =
    detectBrowser(
      userAgent,
    );

  const operatingSystem =
    detectOperatingSystem(
      userAgent,
    );

  return {
    browser:
      browser.name,

    browserVersion:
      browser.version,

    operatingSystem:
      operatingSystem.name,

    operatingSystemVersion:
      operatingSystem.version,

    deviceType:
      detectDeviceType(
        userAgent,
      ),
  };
}

function normalizeSignInMethod(
  value,
  isAnonymous = false,
) {
  if (isAnonymous) {
    return "anonymous";
  }

  const normalized =
    String(value || "")
      .toLowerCase();

  if (
    normalized.includes(
      "password",
    )
  ) {
    return "password";
  }

  if (
    normalized.includes(
      "custom",
    )
  ) {
    return "custom";
  }

  return "unknown";
}

function sessionDocument(
  uid,
  sessionId,
) {
  return getFirestore()
    .collection(
      LOGIN_ACTIVITY_COLLECTION,
    )
    .doc(uid)
    .collection(
      LOGIN_ACTIVITY_ENTRIES,
    )
    .doc(
      sessionId,
    );
}

function sessionCollection(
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

function createSessionId(
  eventId = "",
) {
  if (eventId) {
    return crypto
      .createHash(
        "sha256",
      )
      .update(
        String(eventId),
      )
      .digest(
        "base64url",
      )
      .slice(
        0,
        40,
      );
  }

  return crypto
    .randomBytes(
      30,
    )
    .toString(
      "base64url",
    );
}

function buildSessionData({
  userAgent,
  signInMethod,
  signedInAt,
  source,
  isAnonymous,
}) {
  const signedInDate =
    signedInAt instanceof Date
      ? signedInAt
      : new Date(
        signedInAt ||
        Date.now(),
      );

  const safeSignedInDate =
    Number.isNaN(
      signedInDate.getTime(),
    )
      ? new Date()
      : signedInDate;

  return {
    ...parseDevice(
      userAgent,
    ),

    signInMethod:
      normalizeSignInMethod(
        signInMethod,
        isAnonymous,
      ),

    signedInAt:
      Timestamp.fromDate(
        safeSignedInDate,
      ),

    createdAt:
      FieldValue
        .serverTimestamp(),

    status:
      "active",

    source,

    isAnonymous:
      Boolean(isAnonymous),

    revokedAt:
      null,

    expiresAt:
      Timestamp.fromMillis(
        safeSignedInDate
          .getTime() +
        LOGIN_ACTIVITY_RETENTION_MS,
      ),
  };
}

function serializeTimestamp(
  value,
) {
  if (!value) {
    return null;
  }

  if (
    typeof value.toDate ===
      "function"
  ) {
    return value
      .toDate()
      .toISOString();
  }

  const parsed =
    new Date(value);

  return Number.isNaN(
    parsed.getTime(),
  )
    ? null
    : parsed.toISOString();
}

function serializeSession(
  snapshot,
) {
  const data =
    snapshot.data() || {};

  return {
    sessionId:
      snapshot.id,

    browser:
      String(
        data.browser ||
        "Unknown browser",
      ),

    browserVersion:
      String(
        data.browserVersion ||
        "",
      ),

    operatingSystem:
      String(
        data.operatingSystem ||
        "Unknown system",
      ),

    operatingSystemVersion:
      String(
        data.operatingSystemVersion ||
        "",
      ),

    deviceType:
      [
        "desktop",
        "mobile",
        "tablet",
      ].includes(
        data.deviceType,
      )
        ? data.deviceType
        : "unknown",

    signInMethod:
      [
        "password",
        "anonymous",
        "custom",
      ].includes(
        data.signInMethod,
      )
        ? data.signInMethod
        : "unknown",

    status:
      data.status === "revoked"
        ? "revoked"
        : "active",

    signedInAt:
      serializeTimestamp(
        data.signedInAt,
      ),

    revokedAt:
      serializeTimestamp(
        data.revokedAt,
      ),
  };
}

async function recordLoginActivityBeforeSignIn(
  event,
) {
  const uid =
    event.data?.uid;

  if (!uid) {
    return undefined;
  }

  const sessionId =
    createSessionId(
      event.eventId,
    );

  const sessionData =
    buildSessionData({
      userAgent:
        event.userAgent,

      signInMethod:
        event.credential
          ?.providerId ||

        event.additionalUserInfo
          ?.providerId ||

        event.eventType,

      signedInAt:
        event.timestamp,

      source:
        "blocking_sign_in",

      isAnonymous:
        false,
    });

  try {
    await sessionDocument(
      uid,
      sessionId,
    ).set(
      sessionData,
      {
        merge:
          true,
      },
    );
  } catch (error) {
    console.error(
      "Login activity could not be recorded.",
      {
        uid,

        sessionId,

        errorCode:
          error?.code ||
          "unknown",
      },
    );
  }

  return {
    sessionClaims: {
      [LOGIN_SESSION_CLAIM]:
        sessionId,
    },
  };
}

const ensureLoginActivitySession =
  onCall(
    callableOptions,

    async (request) => {
      const uid =
        requireAuthenticatedRequest(
          request,
        );

      const claimSessionId =
        request.auth
          .token?.[
            LOGIN_SESSION_CLAIM
          ];

      const storedSessionId =
        request.data
          ?.storedSessionId;

      const candidates = [
        claimSessionId,
        storedSessionId,
      ].filter(
        (
          value,
          index,
          values,
        ) =>
          isValidSessionId(
            value,
          ) &&
          values.indexOf(
            value,
          ) === index,
      );

      for (
        const sessionId
        of candidates
      ) {
        const snapshot =
          await sessionDocument(
            uid,
            sessionId,
          ).get();

        const expiresAt =
          snapshot.data()
            ?.expiresAt
            ?.toMillis?.() ||
          0;

        if (
          snapshot.exists &&

          snapshot.data()
            ?.status !==
            "revoked" &&

          expiresAt >
            Date.now()
        ) {
          return {
            sessionId,

            source:
              sessionId ===
                claimSessionId
                ? "claim"
                : "storage",
          };
        }
      }

      const sessionId =
        createSessionId();

      const signInProvider =
        request.auth
          .token
          ?.firebase
          ?.sign_in_provider;

      const isAnonymous =
        signInProvider ===
        "anonymous";

      await sessionDocument(
        uid,
        sessionId,
      ).set(
        buildSessionData({
          userAgent:
            getRequestUserAgent(
              request,
            ),

          signInMethod:
            signInProvider,

          signedInAt:
            new Date(),

          source:
            "session_recovery",

          isAnonymous,
        }),
      );

      return {
        sessionId,

        source:
          "created",
      };
    },
  );

const getLoginActivity =
  onCall(
    callableOptions,

    async (request) => {
      const uid =
        requireAuthenticatedRequest(
          request,
        );

      const retentionStart =
        Timestamp.fromMillis(
          Date.now() -
          LOGIN_ACTIVITY_RETENTION_MS,
        );

      const snapshot =
        await sessionCollection(
          uid,
        )
          .where(
            "signedInAt",
            ">=",
            retentionStart,
          )
          .orderBy(
            "signedInAt",
            "desc",
          )
          .limit(
            LOGIN_ACTIVITY_RESULT_LIMIT,
          )
          .get();

      return {
        sessions:
          snapshot.docs.map(
            serializeSession,
          ),

        retentionDays:
          90,

        generatedAt:
          new Date()
            .toISOString(),
      };
    },
  );

const revokeOtherLoginSessions =
  onCall(
    callableOptions,

    async (request) => {
      const uid =
        requireAuthenticatedRequest(
          request,
        );

      const currentSessionId =
        request.data
          ?.currentSessionId;

      if (
        !isValidSessionId(
          currentSessionId,
        )
      ) {
        throw new HttpsError(
          "invalid-argument",
          "A valid current session is required.",
        );
      }

      const authTime =
        Number(
          request.auth
            .token
            ?.auth_time,
        );

      const nowSeconds =
        Math.floor(
          Date.now() /
          1000,
        );

      if (
        !Number.isFinite(
          authTime,
        ) ||

        nowSeconds -
          authTime >
        LOGIN_ACTIVITY_RECENT_AUTH_SECONDS
      ) {
        throw new HttpsError(
          "failed-precondition",
          "Recent authentication is required.",
        );
      }

      const authAdmin =
        getAuth();

      const user =
        await authAdmin
          .getUser(uid);

      const hasPasswordProvider =
        user.providerData.some(
          (provider) =>
            provider.providerId ===
            "password",
        );

      if (
        !user.email ||
        !hasPasswordProvider
      ) {
        throw new HttpsError(
          "failed-precondition",
          "This account cannot revoke other sessions.",
        );
      }

      const currentSnapshot =
        await sessionDocument(
          uid,
          currentSessionId,
        ).get();

      if (
        !currentSnapshot.exists ||

        currentSnapshot
          .data()
          ?.status ===
          "revoked"
      ) {
        throw new HttpsError(
          "failed-precondition",
          "The current session is no longer active.",
        );
      }

      const customToken =
        await authAdmin
          .createCustomToken(
            uid,
            {
              [LOGIN_SESSION_CLAIM]:
                currentSessionId,
            },
          );

      await authAdmin
        .revokeRefreshTokens(
          uid,
        );

      let revokedSessionCount =
        0;

      try {
        const activeSessions =
          await sessionCollection(
            uid,
          )
            .where(
              "status",
              "==",
              "active",
            )
            .limit(
              LOGIN_ACTIVITY_REVOKE_BATCH_LIMIT,
            )
            .get();

        const batch =
          getFirestore()
            .batch();

        activeSessions
          .docs
          .forEach(
            (snapshot) => {
              if (
                snapshot.id ===
                currentSessionId
              ) {
                batch.set(
                  snapshot.ref,
                  {
                    lastConfirmedAt:
                      FieldValue
                        .serverTimestamp(),
                  },
                  {
                    merge:
                      true,
                  },
                );

                return;
              }

              revokedSessionCount +=
                1;

              batch.set(
                snapshot.ref,
                {
                  status:
                    "revoked",

                  revokedAt:
                    FieldValue
                      .serverTimestamp(),
                },
                {
                  merge:
                    true,
                },
              );
            },
          );

        await batch.commit();
      } catch (error) {
        console.error(
          "Revoked sessions could not be fully marked.",
          {
            uid,

            errorCode:
              error?.code ||
              "unknown",
          },
        );
      }

      return {
        uid,

        currentSessionId,

        customToken,

        revokedSessionCount,
      };
    },
  );

module.exports = {
  recordLoginActivityBeforeSignIn,

  ensureLoginActivitySession,

  getLoginActivity,

  revokeOtherLoginSessions,
};
