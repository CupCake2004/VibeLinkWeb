"use strict";

const crypto = require("node:crypto");
const {
  parsePhoneNumberFromString,
} = require("libphonenumber-js/max");

const MAX_CONTACTS_PER_SYNC = 200;
const MAX_IDENTIFIERS_PER_SYNC = 300;

function safeText(value, maximum = 320) {
  return String(value ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maximum);
}

function normalizeCountryCode(value) {
  const country = safeText(value, 2).toUpperCase();
  return /^[A-Z]{2}$/.test(country) ? country : undefined;
}

function normalizeContactEmail(value) {
  const email = safeText(value, 254).toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "";
  }
  return email;
}

function normalizeContactPhone(value, defaultCountry = undefined) {
  const phone = safeText(value, 80);
  if (!phone) return "";

  try {
    const parsed = parsePhoneNumberFromString(
      phone.replace(/^00/, "+"),
      normalizeCountryCode(defaultCountry),
    );
    return parsed?.isValid() ? parsed.number : "";
  } catch {
    return "";
  }
}

function listValues(value) {
  if (Array.isArray(value)) {
    return value.flatMap((entry) => listValues(entry));
  }
  if (value && typeof value === "object") {
    return listValues(value.value ?? value.email ?? value.phone ?? "");
  }
  const normalized = safeText(value);
  return normalized ? [normalized] : [];
}

function extractContactIdentifiers(contacts, defaultCountry = undefined) {
  if (!Array.isArray(contacts)) {
    return { emails: [], phones: [], selectedCount: 0 };
  }

  const selected = contacts.slice(0, MAX_CONTACTS_PER_SYNC);
  const emails = new Set();
  const phones = new Set();

  selected.forEach((contact) => {
    if (!contact || typeof contact !== "object") return;

    listValues(contact.email ?? contact.emails).forEach((value) => {
      const normalized = normalizeContactEmail(value);
      if (normalized && emails.size + phones.size < MAX_IDENTIFIERS_PER_SYNC) {
        emails.add(normalized);
      }
    });

    listValues(
      contact.tel ?? contact.phone ?? contact.phones ?? contact.phoneNumbers,
    ).forEach((value) => {
      const normalized = normalizeContactPhone(value, defaultCountry);
      if (normalized && emails.size + phones.size < MAX_IDENTIFIERS_PER_SYNC) {
        phones.add(normalized);
      }
    });
  });

  return {
    emails: Array.from(emails),
    phones: Array.from(phones),
    selectedCount: selected.length,
  };
}

function createContactIdentifierHash(secret, type, value) {
  const normalizedSecret = safeText(secret, 4096);
  const normalizedType = type === "phone" ? "phone" : "email";
  const normalizedValue = safeText(value, 320);
  if (!normalizedSecret || !normalizedValue) return "";

  return crypto
    .createHmac("sha256", normalizedSecret)
    .update(`vibelink-contact-discovery:v1:${normalizedType}:${normalizedValue}`)
    .digest("hex");
}

function maskEmail(value) {
  const email = normalizeContactEmail(value);
  if (!email) return "";
  const [local, domain] = email.split("@");
  const visible = local.slice(0, 1);
  return `${visible}${"•".repeat(Math.min(6, Math.max(3, local.length - 1)))}@${domain}`;
}

function maskPhone(value) {
  const normalized = safeText(value, 80).replace(/\D/g, "");
  if (!normalized) return "";
  return `+${"•".repeat(Math.max(4, normalized.length - 3))}${normalized.slice(-3)}`;
}

module.exports = {
  MAX_CONTACTS_PER_SYNC,
  MAX_IDENTIFIERS_PER_SYNC,
  createContactIdentifierHash,
  extractContactIdentifiers,
  maskEmail,
  maskPhone,
  normalizeContactEmail,
  normalizeContactPhone,
  normalizeCountryCode,
};
