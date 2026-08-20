const {
  onDocumentCreated,
} = require("firebase-functions/v2/firestore");

const {
  onSchedule,
} = require("firebase-functions/v2/scheduler");

const {
  defineBoolean,
  defineSecret,
  defineString,
} = require("firebase-functions/params");

const {
  FieldValue,
  Timestamp,
  getFirestore,
} = require("firebase-admin/firestore");

const {
  getAuth,
} = require("firebase-admin/auth");

const {
  getMessaging,
} = require("firebase-admin/messaging");

const {
  logger,
} = require("firebase-functions");

const nodemailer = require("nodemailer");

const messages = require("./security_alert_messages.json");

const {
  SECURITY_ALERT_DELIVERY_COLLECTION,
  normalizeLanguage,
  securityAlertEntriesRef,
  securityAlertUserRef,
} = require("./security_alert_engine");

const {
  executeSecurityDeliveryChannels,
  isEligiblePushEndpoint,
} = require("./security_alert_delivery_logic");

const {
  accountLifecycleRef,
  lifecycleDataIsDeactivated,
  securityAlertAllowedWhileDeactivated,
} = require("./account_state_guard");

const SECURITY_ALERT_REGION = "us-central1";
const SECURITY_ALERT_DEAD_LETTER_COLLECTION = "security_alert_dead_letters";
const SECURITY_ALERT_MAX_DELIVERY_ATTEMPTS = 5;
const SECURITY_ALERT_MAX_PUSH_ENDPOINTS = 500;
const SECURITY_ALERT_RETRY_SCAN_LIMIT = 100;
const SECURITY_ALERT_DEAD_LETTER_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const SECURITY_ALERT_APP_BASE_URL = defineString(
  "SECURITY_ALERT_APP_BASE_URL",
  {
    default: "https://vibelink3-888ba.web.app/app/app.html",
  },
);

const SECURITY_ALERT_EMAIL_DELIVERY_ENABLED = defineBoolean(
  "SECURITY_ALERT_EMAIL_DELIVERY_ENABLED",
  {
    default: false,
  },
);

const BREVO_SMTP_KEY = defineSecret("BREVO_SMTP_KEY");

const BREVO_SMTP_HOST = defineString(
  "BREVO_SMTP_HOST",
  {
    default: "smtp-relay.brevo.com",
  },
);

const BREVO_SMTP_PORT = defineString(
  "BREVO_SMTP_PORT",
  {
    default: "587",
  },
);

const BREVO_SMTP_LOGIN = defineString(
  "BREVO_SMTP_LOGIN",
  {
    default: "",
  },
);

const BREVO_SMTP_FROM_EMAIL = defineString(
  "BREVO_SMTP_FROM_EMAIL",
  {
    default: "",
  },
);

const BREVO_SMTP_FROM_NAME = defineString(
  "BREVO_SMTP_FROM_NAME",
  {
    default: "VibeLink Security",
  },
);

let securitySmtpTransporter = null;

const permanentPushErrorCodes = new Set([
  "messaging/invalid-registration-token",
  "messaging/registration-token-not-registered",
  "messaging/invalid-argument",
  "messaging/mismatched-credential",
]);

function getRetryDelayMs(attempts) {
  const schedule = [
    60 * 1000,
    5 * 60 * 1000,
    15 * 60 * 1000,
    60 * 60 * 1000,
    6 * 60 * 60 * 1000,
  ];

  return schedule[Math.min(Math.max(0, attempts - 1), schedule.length - 1)];
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function interpolate(value, replacements = {}) {
  return String(value || "").replace(
    /\{\{([A-Za-z0-9_]+)\}\}/g,
    (match, key) => (
      Object.hasOwn(replacements, key)
        ? String(replacements[key])
        : match
    ),
  );
}

function getLocalizedMessages(language) {
  return messages[normalizeLanguage(language)] || messages.en;
}

function formatDevice(alert, language) {
  const dictionary = getLocalizedMessages(language);
  const device = alert.deviceSnapshot || {};
  const browser = String(device.browser || "").trim();
  const operatingSystem = String(device.operatingSystem || "").trim();

  if (!browser && !operatingSystem) {
    return dictionary.unknownDevice;
  }

  return [browser, operatingSystem].filter(Boolean).join(" · ");
}

function formatDate(value, language) {
  const date = value?.toDate?.() || new Date(value || Date.now());

  return new Intl.DateTimeFormat(
    normalizeLanguage(language) === "ro" ? "ro-RO" : "en-US",
    {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Europe/Bucharest",
    },
  ).format(date);
}

function formatRiskLevel(value, language) {
  const normalized = String(value || "low");
  const labels = normalizeLanguage(language) === "ro"
    ? {
      low: "Scăzut",
      medium: "Mediu",
      high: "Ridicat",
      critical: "Critic",
    }
    : {
      low: "Low",
      medium: "Medium",
      high: "High",
      critical: "Critical",
    };

  return labels[normalized] || labels.low;
}

function buildEventCopy(alert, language) {
  const dictionary = getLocalizedMessages(language);
  const eventCopy = dictionary.events[alert.type] ||
    dictionary.events.new_sign_in;
  const replacements = {
    device: formatDevice(alert, language),
    count: Math.max(0, Number(alert.metadata?.revokedSessionCount || 0)),
  };

  return {
    title: interpolate(eventCopy.title, replacements),
    body: interpolate(eventCopy.body, replacements),
  };
}

function getReviewUrl(alertId, action = "review") {
  const configuredUrl = String(
    SECURITY_ALERT_APP_BASE_URL.value() ||
    "https://vibelink3-888ba.web.app/app/app.html",
  ).trim();
  const reviewUrl = new URL(configuredUrl);

  if (
    reviewUrl.pathname === "/" ||
    !reviewUrl.pathname
  ) {
    reviewUrl.pathname = "/app/app.html";
  }

  reviewUrl.search = new URLSearchParams({
    openSettings: "security_alerts",
    alertId,
    action,
  }).toString();
  reviewUrl.hash = "";

  return reviewUrl.href;
}

function buildEmailMessage(alert, language) {
  const dictionary = getLocalizedMessages(language);
  const eventCopy = buildEventCopy(alert, language);
  const device = formatDevice(alert, language);
  const occurredAt = formatDate(alert.occurredAt, language);
  const riskLevel = formatRiskLevel(alert.severity, language);
  const reviewUrl = getReviewUrl(alert.alertId, "review");
  const secureUrl = getReviewUrl(alert.alertId, "secure");
  const text = [
    eventCopy.title,
    "",
    dictionary.emailIntro,
    eventCopy.body,
    "",
    `${dictionary.emailTimeLabel}: ${occurredAt}`,
    `${dictionary.emailDeviceLabel}: ${device}`,
    `${dictionary.emailRiskLabel}: ${riskLevel}`,
    "",
    `${dictionary.emailReviewButton}: ${reviewUrl}`,
    `${dictionary.emailSecureButton}: ${secureUrl}`,
    "",
    dictionary.emailFooter,
  ].join("\n");
  const html = `
    <div style="margin:0;background:#f7f5f8;padding:32px 16px;font-family:Arial,sans-serif;color:#231f26;">
      <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #eadfe8;border-radius:20px;overflow:hidden;">
        <div style="padding:22px 26px;background:linear-gradient(135deg,#ff3f8f,#b23dff);color:#ffffff;">
          <div style="font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;opacity:.9;">${escapeHtml(dictionary.brand)}</div>
          <h1 style="margin:8px 0 0;font-size:24px;line-height:1.25;">${escapeHtml(eventCopy.title)}</h1>
        </div>
        <div style="padding:26px;">
          <p style="margin:0 0 12px;line-height:1.6;">${escapeHtml(dictionary.emailIntro)}</p>
          <p style="margin:0 0 22px;line-height:1.6;font-weight:600;">${escapeHtml(eventCopy.body)}</p>
          <div style="padding:16px;border-radius:14px;background:#faf7fb;border:1px solid #eee4ed;">
            <p style="margin:0 0 8px;"><strong>${escapeHtml(dictionary.emailTimeLabel)}:</strong> ${escapeHtml(occurredAt)}</p>
            <p style="margin:0 0 8px;"><strong>${escapeHtml(dictionary.emailDeviceLabel)}:</strong> ${escapeHtml(device)}</p>
            <p style="margin:0;"><strong>${escapeHtml(dictionary.emailRiskLabel)}:</strong> ${escapeHtml(riskLevel)}</p>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:22px;">
            <a href="${escapeHtml(reviewUrl)}" style="display:inline-block;padding:12px 18px;border-radius:999px;background:#ff3f8f;color:#ffffff;text-decoration:none;font-weight:700;">${escapeHtml(dictionary.emailReviewButton)}</a>
            <a href="${escapeHtml(secureUrl)}" style="display:inline-block;padding:12px 18px;border-radius:999px;background:#2b2530;color:#ffffff;text-decoration:none;font-weight:700;">${escapeHtml(dictionary.emailSecureButton)}</a>
          </div>
          <p style="margin:24px 0 0;color:#716876;font-size:13px;line-height:1.55;">${escapeHtml(dictionary.emailFooter)}</p>
        </div>
      </div>
    </div>
  `;

  return {
    subject: eventCopy.title,
    text,
    html,
  };
}

function normalizeRecipients(values) {
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  return Array.from(
    new Set(
      values
        .map((value) => String(value || "").trim().toLowerCase())
        .filter((value) => emailPattern.test(value)),
    ),
  ).slice(0, 4);
}

async function resolveEmailRecipients(job, user) {
  const recipients = [
    ...(Array.isArray(job.recipientOverrides) ? job.recipientOverrides : []),
    user.emailVerified ? user.email : "",
  ];

  return normalizeRecipients(recipients);
}

function normalizeSmtpPort(value) {
  const port = Number.parseInt(String(value || "587"), 10);

  return Number.isInteger(port) && port > 0 && port <= 65535
    ? port
    : 587;
}

function getSecuritySmtpConfiguration() {
  const host = String(BREVO_SMTP_HOST.value() || "").trim();
  const port = normalizeSmtpPort(BREVO_SMTP_PORT.value());
  const login = String(BREVO_SMTP_LOGIN.value() || "").trim();
  const password = String(BREVO_SMTP_KEY.value() || "").trim();
  const fromEmail = String(BREVO_SMTP_FROM_EMAIL.value() || "")
    .trim()
    .toLowerCase();
  const fromName = String(
    BREVO_SMTP_FROM_NAME.value() || "VibeLink Security",
  ).trim();

  if (!host || !login || !password || !fromEmail) {
    const error = new Error("Security alert SMTP is not fully configured.");
    error.code = "smtp-not-configured";
    throw error;
  }

  return {
    host,
    port,
    login,
    password,
    fromEmail,
    fromName: fromName || "VibeLink Security",
  };
}

function getSecuritySmtpTransporter(configuration) {
  if (securitySmtpTransporter) {
    return securitySmtpTransporter;
  }

  securitySmtpTransporter = nodemailer.createTransport({
    host: configuration.host,
    port: configuration.port,
    secure: configuration.port === 465,
    requireTLS: configuration.port !== 465,
    auth: {
      user: configuration.login,
      pass: configuration.password,
    },
    connectionTimeout: 15 * 1000,
    greetingTimeout: 15 * 1000,
    socketTimeout: 45 * 1000,
    tls: {
      minVersion: "TLSv1.2",
    },
  });

  return securitySmtpTransporter;
}

function isTransientSmtpError(error) {
  const responseCode = Number(error?.responseCode || 0);
  const transientCodes = new Set([
    "EAI_AGAIN",
    "ECONNECTION",
    "ECONNRESET",
    "ENETUNREACH",
    "EPROTOCOL",
    "ESOCKET",
    "ETIMEDOUT",
  ]);

  if (responseCode >= 400 && responseCode < 500) {
    return true;
  }

  if (responseCode >= 500) {
    return false;
  }

  return transientCodes.has(String(error?.code || "").toUpperCase());
}

function normalizeSmtpMessageId(value) {
  return String(value || "").trim().slice(0, 300);
}

async function sendSecurityEmail({
  job,
  alert,
  language,
  user,
}) {
  if (!SECURITY_ALERT_EMAIL_DELIVERY_ENABLED.value()) {
    return {
      state: "unavailable",
      messageId: "",
      acceptedCount: 0,
      rejectedCount: 0,
      transientFailure: false,
      errorCode: "email-delivery-disabled",
    };
  }

  const hasRecipientOverrides = Array.isArray(job.recipientOverrides) &&
    job.recipientOverrides.length > 0;

  if (!user.emailVerified && !hasRecipientOverrides) {
    return {
      state: "unavailable",
      messageId: "",
      acceptedCount: 0,
      rejectedCount: 0,
      transientFailure: false,
      errorCode: "email-recipient-unavailable",
    };
  }

  const recipients = await resolveEmailRecipients(job, user);

  if (!recipients.length || alert.isAnonymous) {
    return {
      state: "unavailable",
      messageId: "",
      acceptedCount: 0,
      rejectedCount: 0,
      transientFailure: false,
      errorCode: "email-recipient-unavailable",
    };
  }
  const configuration = getSecuritySmtpConfiguration();
  const transporter = getSecuritySmtpTransporter(configuration);
  const message = buildEmailMessage(alert, language);

  try {
    const result = await transporter.sendMail({
      from: {
        name: configuration.fromName,
        address: configuration.fromEmail,
      },
      to: recipients,
      subject: message.subject,
      text: message.text,
      html: message.html,
      headers: {
        "X-VibeLink-Security-Alert": alert.alertId,
        "X-VibeLink-Delivery-Attempt": String(
          Math.max(1, Number(job.attempts || 1)),
        ),
      },
    });
    const acceptedCount = Array.isArray(result.accepted)
      ? result.accepted.length
      : 0;
    const rejectedCount = Array.isArray(result.rejected)
      ? result.rejected.length
      : 0;

    if (acceptedCount === 0) {
      return {
        state: "failed",
        messageId: normalizeSmtpMessageId(result.messageId),
        acceptedCount,
        rejectedCount,
        transientFailure: false,
        errorCode: "smtp-recipient-rejected",
      };
    }

    return {
      state: "sent",
      messageId: normalizeSmtpMessageId(result.messageId),
      acceptedCount,
      rejectedCount,
      transientFailure: false,
      errorCode: "",
    };
  } catch (error) {
    const transientFailure = isTransientSmtpError(error);
    const errorCode = String(
      error?.code ||
      (error?.responseCode ? `smtp-${error.responseCode}` : "smtp-failed"),
    ).slice(0, 120);

    logger.warn("Security alert SMTP delivery failed.", {
      alertId: alert.alertId,
      uid: job.uid,
      attempt: job.attempts,
      errorCode,
      responseCode: Number(error?.responseCode || 0),
      transientFailure,
    });

    return {
      state: transientFailure ? "retry" : "failed",
      messageId: "",
      acceptedCount: 0,
      rejectedCount: recipients.length,
      transientFailure,
      errorCode,
    };
  }
}

async function deactivateInvalidPushEndpoints(uid, invalidEndpointRefs) {
  if (!invalidEndpointRefs.length) {
    return;
  }

  const batch = getFirestore().batch();

  invalidEndpointRefs.forEach((reference) => {
    batch.set(
      reference,
      {
        status: "invalid",
        registrationToken: FieldValue.delete(),
        invalidatedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });

  await batch.commit();
}

async function sendSecurityPush({
  job,
  alert,
  language,
}) {
  const endpointsSnapshot = await securityAlertUserRef(job.uid)
    .collection("push_endpoints")
    .where("status", "==", "active")
    .limit(SECURITY_ALERT_MAX_PUSH_ENDPOINTS)
    .get();
  const eligibleEndpoints = endpointsSnapshot.docs.filter((snapshot) => {
    return isEligiblePushEndpoint(snapshot.data(), alert);
  });

  if (!eligibleEndpoints.length) {
    return {
      state: "unavailable",
      sentCount: 0,
      failureCount: 0,
      transientFailure: false,
      errorCode: "push-recipient-unavailable",
    };
  }

  const eventCopy = buildEventCopy(alert, language);
  const response = await getMessaging().sendEachForMulticast({
    tokens: eligibleEndpoints.map(
      (snapshot) => snapshot.data().registrationToken,
    ),
    notification: {
      title: eventCopy.title,
      body: eventCopy.body,
    },
    data: {
      type: "security_alert",
      alertId: alert.alertId,
      severity: String(alert.severity || "low"),
      url: getReviewUrl(alert.alertId, "review"),
    },
    webpush: {
      headers: {
        Urgency: ["high", "critical"].includes(alert.severity)
          ? "high"
          : "normal",
      },
      fcmOptions: {
        link: getReviewUrl(alert.alertId, "review"),
      },
      notification: {
        tag: `security-alert-${alert.alertId}`,
        renotify: alert.severity === "critical",
        data: {
          url: getReviewUrl(alert.alertId, "review"),
          alertId: alert.alertId,
        },
      },
    },
  });
  const invalidEndpointRefs = [];
  let transientFailure = false;
  let errorCode = "";

  response.responses.forEach((result, index) => {
    if (result.success) {
      return;
    }

    const responseErrorCode = String(result.error?.code || "");

    if (!errorCode) {
      errorCode = String(responseErrorCode || "push-delivery-failed")
        .slice(0, 120);
    }

    if (permanentPushErrorCodes.has(responseErrorCode)) {
      invalidEndpointRefs.push(eligibleEndpoints[index].ref);
      return;
    }

    transientFailure = true;
  });

  await deactivateInvalidPushEndpoints(job.uid, invalidEndpointRefs);

  return {
    state: response.successCount > 0
      ? "sent"
      : transientFailure
        ? "retry"
        : "failed",
    sentCount: response.successCount,
    failureCount: response.failureCount,
    transientFailure,
    errorCode,
  };
}

async function moveToDeadLetter(jobRef, job, reason) {
  const deadLetterRef = getFirestore()
    .collection(SECURITY_ALERT_DEAD_LETTER_COLLECTION)
    .doc(jobRef.id);

  await deadLetterRef.set({
    ...job,
    status: "dead_letter",
    deadLetterReason: String(reason || "delivery-failed").slice(0, 300),
    deadLetterAt: FieldValue.serverTimestamp(),
    expiresAt: Timestamp.fromMillis(
      Date.now() + SECURITY_ALERT_DEAD_LETTER_RETENTION_MS,
    ),
  });

  await jobRef.set(
    {
      status: "dead_letter",
      deadLetterReason: String(reason || "delivery-failed").slice(0, 300),
      completedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
}

async function claimDeliveryJob(jobRef) {
  const db = getFirestore();

  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(jobRef);

    if (!snapshot.exists) {
      return null;
    }

    const job = snapshot.data();
    const nextAttemptAt = job.nextAttemptAt?.toMillis?.() || 0;

    if (
      !["pending", "retry"].includes(job.status) ||
      nextAttemptAt > Date.now()
    ) {
      return null;
    }

    const attempts = Math.max(0, Number(job.attempts || 0)) + 1;

    transaction.set(
      jobRef,
      {
        status: "processing",
        attempts,
        processingStartedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    return {
      ...job,
      attempts,
    };
  });
}

async function processSecurityDeliveryJob(jobRef) {
  const job = await claimDeliveryJob(jobRef);

  if (!job) {
    return;
  }

  try {
    const [alertSnapshot, user, lifecycleSnapshot] = await Promise.all([
      getFirestore().doc(job.alertPath).get(),
      getAuth().getUser(job.uid),
      accountLifecycleRef(job.uid).get(),
    ]);

    if (!alertSnapshot.exists) {
      await moveToDeadLetter(jobRef, job, "alert-not-found");
      return;
    }

    const alert = alertSnapshot.data();

    if (
      lifecycleSnapshot.exists &&
      lifecycleDataIsDeactivated(lifecycleSnapshot.data()) &&
      !securityAlertAllowedWhileDeactivated(alert.type)
    ) {
      await Promise.all([
        jobRef.set(
          {
            status: "completed",
            channelState: {
              email: "suppressed",
              push: "suppressed",
            },
            suppressionReason: "account_deactivated",
            completedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        ),
        alertSnapshot.ref.set(
          {
            deliveryState: {
              inApp: "available",
              email: "suppressed",
              push: "suppressed",
            },
            deliveryUpdatedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        ),
      ]);

      return;
    }

    const language = normalizeLanguage(job.language);
    const emailTask = job.requestedChannels?.email
      ? async () => {
        if (["sent", "failed", "unavailable"].includes(
          job.channelState?.email,
        )) {
          return {
            state: job.channelState.email,
            messageId: String(job.emailMessageId || ""),
            acceptedCount: Math.max(
              0,
              Number(job.emailResult?.acceptedCount || 0),
            ),
            rejectedCount: Math.max(
              0,
              Number(job.emailResult?.rejectedCount || 0),
            ),
            transientFailure: false,
            errorCode: String(job.emailResult?.errorCode || ""),
          };
        }

        return sendSecurityEmail({
          job,
          alert,
          language,
          user,
        });
      }
      : null;
    const pushTask = job.requestedChannels?.push
      ? async () => {
        if (["sent", "failed", "unavailable"].includes(
          job.channelState?.push,
        )) {
          return {
            state: job.channelState.push,
            sentCount: Math.max(0, Number(job.pushResult?.sentCount || 0)),
            failureCount: Math.max(
              0,
              Number(job.pushResult?.failureCount || 0),
            ),
            transientFailure: false,
            errorCode: String(job.pushResult?.errorCode || ""),
          };
        }

        return sendSecurityPush({
          job,
          alert,
          language,
        });
      }
      : null;
    const channelResults = await executeSecurityDeliveryChannels({
      emailTask,
      pushTask,
      onChannelError: (channel, error) => {
        logger.error("Security alert channel delivery failed.", {
          jobId: jobRef.id,
          channel,
          attempt: job.attempts,
          errorCode: String(error?.code || error?.name || "unknown")
            .slice(0, 120),
        });
      },
    });
    let emailResult = channelResults.email;
    let pushResult = channelResults.push;

    const maxAttemptsReached =
      job.attempts >= SECURITY_ALERT_MAX_DELIVERY_ATTEMPTS;

    if (maxAttemptsReached && emailResult.transientFailure) {
      emailResult = {
        ...emailResult,
        state: "failed",
        transientFailure: false,
      };
    }

    if (maxAttemptsReached && pushResult.transientFailure) {
      pushResult = {
        ...pushResult,
        state: "failed",
        transientFailure: false,
      };
    }

    const shouldRetry =
      emailResult.transientFailure || pushResult.transientFailure;
    const status = shouldRetry ? "retry" : "completed";
    const alertDeliveryUpdate = {
      deliveryState: {
        inApp: "available",
        email: emailResult.state,
        push: pushResult.state,
      },
      deliveryUpdatedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (
      emailResult.state === "sent" &&
      job.channelState?.email !== "sent"
    ) {
      alertDeliveryUpdate.emailDeliveredAt = FieldValue.serverTimestamp();
    } else if (emailResult.state !== "sent") {
      alertDeliveryUpdate.emailDeliveredAt = FieldValue.delete();
    }

    await Promise.all([
      jobRef.set(
        {
          status,
          emailMailId: FieldValue.delete(),
          emailMessageId:
            emailResult.messageId || job.emailMessageId || "",
          channelState: {
            email: emailResult.state,
            push: pushResult.state,
          },
          emailResult: {
            acceptedCount: emailResult.acceptedCount,
            rejectedCount: emailResult.rejectedCount,
            errorCode: emailResult.errorCode,
          },
          pushResult: {
            sentCount: pushResult.sentCount,
            failureCount: pushResult.failureCount,
            errorCode: pushResult.errorCode || "",
          },
          nextAttemptAt: shouldRetry
            ? Timestamp.fromMillis(Date.now() + getRetryDelayMs(job.attempts))
            : FieldValue.delete(),
          completedAt: status === "completed"
            ? FieldValue.serverTimestamp()
            : null,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      ),
      alertSnapshot.ref.set(
        alertDeliveryUpdate,
        { merge: true },
      ),
    ]);
  } catch (error) {
    logger.error("Security alert delivery failed.", {
      jobId: jobRef.id,
      uid: job.uid,
      attempt: job.attempts,
      errorCode: error?.code || "unknown",
    });

    if (job.attempts >= SECURITY_ALERT_MAX_DELIVERY_ATTEMPTS) {
      await moveToDeadLetter(jobRef, job, error?.code || error?.message);
      return;
    }

    await jobRef.set(
      {
        status: "retry",
        lastErrorCode: String(error?.code || "delivery-failed").slice(0, 120),
        nextAttemptAt: Timestamp.fromMillis(
          Date.now() + getRetryDelayMs(job.attempts),
        ),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  }
}

const processSecurityAlertDelivery = onDocumentCreated(
  {
    document: `${SECURITY_ALERT_DELIVERY_COLLECTION}/{jobId}`,
    region: SECURITY_ALERT_REGION,
    timeoutSeconds: 120,
    memory: "512MiB",
    retry: false,
    secrets: [BREVO_SMTP_KEY],
  },
  async (event) => {
    if (!event.data) {
      return null;
    }

    await processSecurityDeliveryJob(event.data.ref);
    return null;
  },
);

const retrySecurityAlertDeliveries = onSchedule(
  {
    schedule: "every 5 minutes",
    timeZone: "Etc/UTC",
    region: SECURITY_ALERT_REGION,
    timeoutSeconds: 240,
    memory: "512MiB",
    secrets: [BREVO_SMTP_KEY],
  },
  async () => {
    const now = Timestamp.now();
    const retrySnapshot = await getFirestore()
      .collection(SECURITY_ALERT_DELIVERY_COLLECTION)
      .where("status", "in", ["pending", "retry"])
      .where("nextAttemptAt", "<=", now)
      .limit(SECURITY_ALERT_RETRY_SCAN_LIMIT)
      .get();

    for (const documentSnapshot of retrySnapshot.docs) {
      await processSecurityDeliveryJob(documentSnapshot.ref);
    }

    const legacyEmailSnapshot = await getFirestore()
      .collection(SECURITY_ALERT_DELIVERY_COLLECTION)
      .where("status", "==", "awaiting_email")
      .limit(SECURITY_ALERT_RETRY_SCAN_LIMIT)
      .get();

    for (const documentSnapshot of legacyEmailSnapshot.docs) {
      await documentSnapshot.ref.set(
        {
          status: "retry",
          emailMailId: FieldValue.delete(),
          nextAttemptAt: Timestamp.now(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      await processSecurityDeliveryJob(documentSnapshot.ref);
    }
  },
);

module.exports = {
  processSecurityAlertDelivery,
  retrySecurityAlertDeliveries,
};
