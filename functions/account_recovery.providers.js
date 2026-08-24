"use strict";

const crypto = require("node:crypto");

const TWILIO_VERIFY_ORIGIN = "https://verify.twilio.com";
const PERSONA_API_ORIGIN = "https://api.withpersona.com";
const DEFAULT_PERSONA_VERSION = "2025-10-27";

function clean(value, maximum = 240) {
  return String(value || "").trim().slice(0, maximum);
}

function normalizeBoolean(value) {
  return value === true || String(value || "").toLowerCase() === "true";
}

function normalizeE164(value) {
  const number = String(value || "").replace(/[\s()-]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(number) ? number : "";
}

function normalizePersonaInquiryId(value) {
  const inquiryId = clean(value, 100);
  return /^inq_[A-Za-z0-9]+$/.test(inquiryId) ? inquiryId : "";
}

function getRecoveryProviderAvailability({
  config = {},
  hasPhone = false,
  hasTrustedSession = false,
} = {}) {
  const twilioReady = normalizeBoolean(config.twilioEnabled) &&
    /^AC[a-fA-F0-9]{32}$/.test(clean(config.twilioAccountSid, 40)) &&
    /^VA[a-fA-F0-9]{32}$/.test(clean(config.twilioServiceSid, 40)) &&
    clean(config.twilioAuthToken, 200).length >= 16;
  const personaReady = normalizeBoolean(config.personaEnabled) &&
    clean(config.personaApiKey, 240).length >= 16 &&
    /^env_[A-Za-z0-9]+$/.test(clean(config.personaEnvironmentId, 100));

  return {
    sms: Boolean(hasPhone && twilioReady),
    whatsapp: Boolean(
      hasPhone &&
      twilioReady &&
      normalizeBoolean(config.whatsappEnabled),
    ),
    trustedSession: Boolean(hasTrustedSession),
    videoSelfie: Boolean(
      personaReady &&
      /^itmpl_[A-Za-z0-9]+$/.test(clean(config.personaSelfieTemplateId, 100)),
    ),
    identityDocument: Boolean(
      personaReady &&
      /^itmpl_[A-Za-z0-9]+$/.test(clean(config.personaDocumentTemplateId, 100)),
    ),
    manualReview: normalizeBoolean(config.manualReviewEnabled),
  };
}

function createProviderError(code, message, status = 0) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

async function readJsonResponse(response, provider) {
  let payload = null;

  try {
    payload = await response.json();
  } catch (error) {
    payload = null;
  }

  if (!response.ok) {
    const providerCode = clean(
      payload?.code || payload?.errors?.[0]?.code || "request_failed",
      80,
    );
    throw createProviderError(
      `${provider}_${providerCode}`,
      `${provider} request failed.`,
      response.status,
    );
  }

  return payload || {};
}

function createTwilioVerifyAdapter({
  accountSid,
  authToken,
  serviceSid,
  fetchImpl = globalThis.fetch,
}) {
  const normalizedAccountSid = clean(accountSid, 40);
  const normalizedAuthToken = clean(authToken, 200);
  const normalizedServiceSid = clean(serviceSid, 40);

  if (
    !/^AC[a-fA-F0-9]{32}$/.test(normalizedAccountSid) ||
    !/^VA[a-fA-F0-9]{32}$/.test(normalizedServiceSid) ||
    normalizedAuthToken.length < 16 ||
    typeof fetchImpl !== "function"
  ) {
    throw createProviderError(
      "twilio_not_configured",
      "Twilio Verify is not configured.",
    );
  }

  const authorization = Buffer.from(
    `${normalizedAccountSid}:${normalizedAuthToken}`,
  ).toString("base64");
  const baseUrl = `${TWILIO_VERIFY_ORIGIN}/v2/Services/${normalizedServiceSid}`;

  async function post(path, values) {
    const response = await fetchImpl(`${baseUrl}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${authorization}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams(values),
    });

    return readJsonResponse(response, "twilio");
  }

  return {
    async start({ phoneNumber, channel, locale = "" }) {
      const to = normalizeE164(phoneNumber);
      const normalizedChannel = channel === "whatsapp" ? "whatsapp" : "sms";

      if (!to) {
        throw createProviderError(
          "twilio_invalid_phone",
          "A verified phone number is required.",
        );
      }

      const values = {
        To: to,
        Channel: normalizedChannel,
      };

      if (/^[a-z]{2}(?:-[A-Z]{2})?$/.test(clean(locale, 10))) {
        values.Locale = clean(locale, 10);
      }

      const payload = await post("/Verifications", values);
      return {
        sid: clean(payload.sid, 40),
        status: clean(payload.status, 40),
        channel: normalizedChannel,
      };
    },

    async check({ phoneNumber, code }) {
      const to = normalizeE164(phoneNumber);
      const normalizedCode = String(code || "").replace(/\D/g, "").slice(0, 10);

      if (!to || !/^\d{4,10}$/.test(normalizedCode)) {
        return { approved: false, status: "invalid" };
      }

      const payload = await post("/VerificationCheck", {
        To: to,
        Code: normalizedCode,
      });

      return {
        approved: payload.status === "approved",
        status: clean(payload.status, 40),
      };
    },
  };
}

function createPersonaAdapter({
  apiKey,
  environmentId,
  apiVersion = DEFAULT_PERSONA_VERSION,
  fetchImpl = globalThis.fetch,
}) {
  const normalizedApiKey = clean(apiKey, 240);
  const normalizedEnvironmentId = clean(environmentId, 100);
  const normalizedVersion = clean(apiVersion, 20) || DEFAULT_PERSONA_VERSION;

  if (
    normalizedApiKey.length < 16 ||
    !/^env_[A-Za-z0-9]+$/.test(normalizedEnvironmentId) ||
    typeof fetchImpl !== "function"
  ) {
    throw createProviderError(
      "persona_not_configured",
      "Persona identity verification is not configured.",
    );
  }

  async function request(path, options = {}) {
    const response = await fetchImpl(`${PERSONA_API_ORIGIN}/api/v1${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${normalizedApiKey}`,
        "Content-Type": "application/json",
        "Persona-Version": normalizedVersion,
        "Persona-Environment-Id": normalizedEnvironmentId,
        ...(options.headers || {}),
      },
    });

    return readJsonResponse(response, "persona");
  }

  return {
    async createInquiry({ templateId, referenceId }) {
      const normalizedTemplateId = clean(templateId, 100);
      const normalizedReferenceId = clean(referenceId, 120);

      if (
        !/^itmpl_[A-Za-z0-9]+$/.test(normalizedTemplateId) ||
        !normalizedReferenceId
      ) {
        throw createProviderError(
          "persona_invalid_inquiry",
          "The identity inquiry is invalid.",
        );
      }

      const payload = await request("/inquiries", {
        method: "POST",
        body: JSON.stringify({
          data: {
            attributes: {
              "inquiry-template-id": normalizedTemplateId,
              "reference-id": normalizedReferenceId,
            },
          },
        }),
      });

      return {
        inquiryId: normalizePersonaInquiryId(payload?.data?.id),
        status: clean(payload?.data?.attributes?.status, 40),
      };
    },

    async resumeInquiry(inquiryId) {
      const normalizedInquiryId = normalizePersonaInquiryId(inquiryId);

      if (!normalizedInquiryId) {
        throw createProviderError(
          "persona_invalid_inquiry",
          "The identity inquiry is invalid.",
        );
      }

      const payload = await request(`/inquiries/${normalizedInquiryId}/resume`, {
        method: "POST",
        body: JSON.stringify({ meta: {} }),
      });

      return clean(payload?.meta?.["session-token"], 1000);
    },

    async retrieveInquiry(inquiryId) {
      const normalizedInquiryId = normalizePersonaInquiryId(inquiryId);

      if (!normalizedInquiryId) {
        throw createProviderError(
          "persona_invalid_inquiry",
          "The identity inquiry is invalid.",
        );
      }

      const payload = await request(`/inquiries/${normalizedInquiryId}`);
      return {
        inquiryId: normalizedInquiryId,
        status: clean(payload?.data?.attributes?.status, 40),
        referenceId: clean(payload?.data?.attributes?.["reference-id"], 120),
      };
    },
  };
}

function verifyPersonaWebhookSignature({
  rawBody,
  signatureHeader,
  secret,
  nowSeconds = Math.floor(Date.now() / 1000),
  toleranceSeconds = 300,
}) {
  const body = Buffer.isBuffer(rawBody)
    ? rawBody
    : Buffer.from(String(rawBody || ""));
  const normalizedSecret = clean(secret, 240);
  const candidates = String(signatureHeader || "")
    .trim()
    .split(/\s+/)
    .map((group) => Object.fromEntries(
      group.split(",").map((part) => {
        const index = part.indexOf("=");
        return index > 0
          ? [part.slice(0, index), part.slice(index + 1)]
          : ["", ""];
      }),
    ))
    .filter((entry) => entry.t && entry.v1);

  if (!normalizedSecret || !candidates.length) {
    return false;
  }

  return candidates.some(({ t, v1 }) => {
    const timestamp = Number(t);

    if (
      !Number.isFinite(timestamp) ||
      Math.abs(nowSeconds - timestamp) > toleranceSeconds ||
      !/^[a-fA-F0-9]{64}$/.test(v1)
    ) {
      return false;
    }

    const expected = crypto
      .createHmac("sha256", normalizedSecret)
      .update(`${t}.`)
      .update(body)
      .digest();
    const received = Buffer.from(v1, "hex");

    return received.length === expected.length &&
      crypto.timingSafeEqual(received, expected);
  });
}

module.exports = {
  DEFAULT_PERSONA_VERSION,
  createPersonaAdapter,
  createTwilioVerifyAdapter,
  getRecoveryProviderAvailability,
  normalizeE164,
  normalizePersonaInquiryId,
  verifyPersonaWebhookSignature,
};
