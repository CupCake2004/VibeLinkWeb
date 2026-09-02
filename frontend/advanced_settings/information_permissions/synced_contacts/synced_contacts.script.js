import { auth, app } from "../../../login/firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

const REGION = "us-central1";
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_IMPORTED_CONTACTS = 200;
const CACHE_PREFIX = "vibelink:synced-contacts:v1:";
const functions = getFunctions(app, REGION);
const getSyncedContactsState = httpsCallable(functions, "getSyncedContactsState");
const syncSelectedContacts = httpsCallable(functions, "syncSelectedContacts");
const setContactDiscoveryPreference = httpsCallable(functions, "setContactDiscoveryPreference");
const removeSyncedContacts = httpsCallable(functions, "removeSyncedContacts");

function safeText(value, maximum = 1024) {
  return String(value ?? "").trim().slice(0, maximum);
}

function finiteNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function normalizeMatch(value = {}) {
  return {
    uid: safeText(value.uid, 128),
    displayName: safeText(value.displayName, 100) || "VibeLink member",
    username: safeText(value.username, 80).replace(/^@/, ""),
    photoUrl: safeText(value.photoUrl, 1024),
  };
}

function normalizeState(value = {}) {
  const identifiers = value.availableIdentifiers && typeof value.availableIdentifiers === "object"
    ? value.availableIdentifiers
    : {};
  return {
    discoveryEnabled: value.discoveryEnabled === true,
    availableIdentifiers: {
      email: identifiers.email === true,
      phone: identifiers.phone === true,
      emailHint: safeText(identifiers.emailHint, 254),
      phoneHint: safeText(identifiers.phoneHint, 80),
    },
    lastSyncAt: safeText(value.lastSyncAt, 64),
    source: safeText(value.source, 30) || "none",
    selectedCount: finiteNumber(value.selectedCount),
    identifierCount: finiteNumber(value.identifierCount),
    matchedCount: finiteNumber(value.matchedCount),
    matches: Array.isArray(value.matches)
      ? value.matches.map(normalizeMatch).filter((entry) => entry.uid).slice(0, 100)
      : [],
  };
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => safeText(value))) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }
  row.push(cell);
  if (row.some((value) => safeText(value))) rows.push(row);
  return rows;
}

function parseCsvContacts(text) {
  const rows = parseCsvRows(text).slice(0, MAX_IMPORTED_CONTACTS + 1);
  if (!rows.length) return [];
  const headers = rows[0].map((value) => safeText(value).toLowerCase());
  const hasHeader = headers.some((value) => /email|mail|phone|mobile|telephone|tel/.test(value));
  const dataRows = hasHeader ? rows.slice(1) : rows;
  return dataRows.slice(0, MAX_IMPORTED_CONTACTS).map((row) => {
    const emails = [];
    const phones = [];
    row.forEach((rawValue, index) => {
      const value = safeText(rawValue, 320);
      const header = headers[index] || "";
      if (!value) return;
      if (header.includes("mail") || value.includes("@")) emails.push(value);
      else if (/phone|mobile|telephone|tel/.test(header) || /\d{6,}/.test(value.replace(/\D/g, ""))) phones.push(value);
    });
    return { email: emails, tel: phones };
  }).filter((entry) => entry.email.length || entry.tel.length);
}

function parseVCardContacts(text) {
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const cards = unfolded.split(/BEGIN:VCARD/i).slice(1, MAX_IMPORTED_CONTACTS + 1);
  return cards.map((card) => {
    const emails = [];
    const phones = [];
    card.split(/\r?\n/).forEach((line) => {
      const separator = line.indexOf(":");
      if (separator < 0) return;
      const property = line.slice(0, separator).toUpperCase();
      const value = safeText(line.slice(separator + 1).replace(/\\([,;nN\\])/g, "$1"), 320);
      if (property.startsWith("EMAIL") && value) emails.push(value);
      if (property.startsWith("TEL") && value) phones.push(value);
    });
    return { email: emails, tel: phones };
  }).filter((entry) => entry.email.length || entry.tel.length);
}

const SyncedContactsPage = {
  root: null,
  events: null,
  unsubscribeAuth: null,
  currentUser: null,
  state: normalizeState(),
  busy: false,
  hydrated: false,
  loadFailed: false,
  requestRevision: 0,
  toastTimer: null,
  dialogReturnFocus: null,

  text(key, fallback = "") {
    const translated = window.LanguageProvider?.getText?.(key);
    return translated && translated !== key ? translated : (fallback || key);
  },

  cacheKey(uid) {
    return `${CACHE_PREFIX}${uid}`;
  },

  readCache(uid) {
    try {
      const cached = sessionStorage.getItem(this.cacheKey(uid));
      return cached ? normalizeState(JSON.parse(cached)) : null;
    } catch {
      return null;
    }
  },

  writeCache(uid, state) {
    try {
      sessionStorage.setItem(this.cacheKey(uid), JSON.stringify(state));
    } catch {
      // Rendering must not depend on storage availability.
    }
  },

  locale() {
    return window.LanguageProvider?.currentLang || document.documentElement.lang || "en";
  },

  number(value) {
    return new Intl.NumberFormat(this.locale()).format(finiteNumber(value));
  },

  date(value) {
    const parsed = new Date(value || "");
    if (Number.isNaN(parsed.getTime())) return this.text("synced_contacts_never", "Never");
    return new Intl.DateTimeFormat(this.locale(), { dateStyle: "medium", timeStyle: "short" }).format(parsed);
  },

  applyTranslations() {
    window.LanguageProvider?.translatePage?.();
    this.root?.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
      element.setAttribute("aria-label", this.text(element.dataset.i18nAriaLabel));
    });
    this.render();
  },

  setBusy(value) {
    this.busy = Boolean(value);
    this.root?.classList.toggle("is-busy", this.busy);
    this.root?.querySelectorAll("button, input").forEach((element) => {
      if (element.matches("[data-synced-contacts-remove]")) return;
      element.disabled = this.busy;
    });
    const remove = this.root?.querySelector("[data-synced-contacts-remove]");
    if (remove) remove.disabled = this.busy || this.state.selectedCount === 0;
  },

  showToast(type, title, message) {
    const toast = this.root?.querySelector("[data-synced-contacts-toast]");
    if (!toast) return;
    window.clearTimeout(this.toastTimer);
    toast.dataset.type = type;
    toast.setAttribute("role", type === "error" ? "alert" : "status");
    toast.setAttribute("aria-live", type === "error" ? "assertive" : "polite");
    toast.querySelector("[data-synced-contacts-toast-title]").textContent = title;
    toast.querySelector("[data-synced-contacts-toast-message]").textContent = message;
    const icon = toast.querySelector("[data-synced-contacts-toast-icon] i");
    if (icon) icon.className = type === "error" ? "fa-solid fa-circle-exclamation" : "fa-solid fa-circle-check";
    toast.hidden = false;
    this.toastTimer = window.setTimeout(() => { toast.hidden = true; }, 4300);
  },

  errorMessage(error) {
    const code = safeText(error?.code, 100);
    if (code.includes("resource-exhausted")) return this.text("synced_contacts_error_limited", "Too many attempts. Try again later.");
    if (code.includes("unauthenticated")) return this.text("synced_contacts_error_sign_in", "Sign in to manage synced contacts.");
    if (code.includes("invalid-argument")) return this.text("synced_contacts_error_no_identifiers", "No valid email address or phone number was found.");
    return this.text("synced_contacts_error_generic", "The contact action could not be completed. Try again.");
  },

  renderIdentifier(type) {
    const available = this.state.availableIdentifiers[type];
    const hint = this.state.availableIdentifiers[`${type}Hint`];
    const status = this.root?.querySelector(`[data-synced-contacts-${type}-status]`);
    const icon = this.root?.querySelector(`[data-synced-contacts-${type}-icon]`);
    if (!this.hydrated) {
      if (status) status.textContent = this.text("synced_contacts_checking", "Checking…");
      if (icon) icon.className = "fa-solid fa-spinner fa-spin";
      return;
    }
    if (this.loadFailed) {
      if (status) status.textContent = this.text("synced_contacts_status_unavailable", "Temporarily unavailable");
      if (icon) icon.className = "fa-solid fa-circle-exclamation is-missing";
      return;
    }
    if (status) {
      status.textContent = available
        ? (hint || this.text("synced_contacts_identifier_ready", "Available for matching"))
        : this.text(
          type === "email" ? "synced_contacts_email_missing" : "synced_contacts_phone_missing",
          type === "email" ? "Verify an email to use this option" : "No verified phone on this account",
        );
    }
    if (icon) {
      icon.className = available ? "fa-solid fa-circle-check is-ready" : "fa-solid fa-circle-minus is-missing";
    }
  },

  renderMatches() {
    const container = this.root?.querySelector("[data-synced-contacts-results]");
    if (!container) return;
    container.innerHTML = "";
    if (!this.state.matches.length) {
      const empty = document.createElement("div");
      empty.className = "synced-contacts__empty";
      empty.innerHTML = `<span aria-hidden="true"><i class="fa-solid fa-magnifying-glass"></i></span><strong></strong><p></p>`;
      empty.querySelector("strong").textContent = this.text("synced_contacts_empty_title", "No matched contacts yet");
      empty.querySelector("p").textContent = this.text("synced_contacts_empty_description", "Select contacts above. Only members who allowed contact discovery can appear here.");
      container.appendChild(empty);
      return;
    }

    this.state.matches.forEach((match) => {
      const row = document.createElement("article");
      row.className = "synced-contacts__person";
      const avatar = match.photoUrl ? document.createElement("img") : document.createElement("span");
      avatar.className = "synced-contacts__person-avatar";
      if (match.photoUrl) {
        avatar.src = match.photoUrl;
        avatar.alt = "";
        avatar.referrerPolicy = "no-referrer";
      } else {
        avatar.setAttribute("aria-hidden", "true");
        avatar.innerHTML = '<i class="fa-solid fa-user"></i>';
      }
      const copy = document.createElement("span");
      copy.className = "synced-contacts__person-copy";
      const name = document.createElement("strong");
      name.textContent = match.displayName;
      const username = document.createElement("small");
      username.textContent = match.username ? `@${match.username}` : this.text("synced_contacts_member", "VibeLink member");
      copy.append(name, username);
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.syncedContactsProfile = match.uid;
      button.textContent = this.text("synced_contacts_view_profile", "View profile");
      row.append(avatar, copy, button);
      container.appendChild(row);
    });
  },

  render() {
    if (!this.root) return;
    const selected = this.root.querySelector("[data-synced-contacts-selected]");
    const matched = this.root.querySelector("[data-synced-contacts-matched]");
    const resultCount = this.root.querySelector("[data-synced-contacts-result-count]");
    const summary = this.root.querySelector("[data-synced-contacts-summary-text]");
    const lastSync = this.root.querySelector("[data-synced-contacts-last-sync]");
    const discovery = this.root.querySelector("[data-synced-contacts-discovery]");
    const remove = this.root.querySelector("[data-synced-contacts-remove]");
    if (selected) selected.textContent = this.number(this.state.selectedCount);
    if (matched) matched.textContent = this.number(this.state.matches.length);
    if (resultCount) resultCount.textContent = this.number(this.state.matches.length);
    if (summary) {
      summary.textContent = this.state.lastSyncAt
        ? this.text("synced_contacts_summary_ready", "Your latest contact match is ready to review.")
        : this.text("synced_contacts_summary_empty", "Choose contacts from this device or select a .vcf/.csv export to find VibeLink accounts.");
    }
    if (lastSync) lastSync.textContent = this.date(this.state.lastSyncAt);
    if (discovery) discovery.checked = this.state.discoveryEnabled;
    if (remove) remove.disabled = this.busy || this.state.selectedCount === 0;
    this.renderIdentifier("email");
    this.renderIdentifier("phone");
    this.renderMatches();
    this.updateDeviceSupport();
  },

  updateDeviceSupport() {
    const button = this.root?.querySelector("[data-synced-contacts-device]");
    const description = this.root?.querySelector("[data-synced-contacts-device-description]");
    if (!button || !description) return;
    const supported = Boolean(navigator.contacts?.select);
    button.classList.toggle("is-unsupported", !supported);
    description.textContent = supported
      ? this.text("synced_contacts_device_description", "Select individual contacts through your browser or phone.")
      : this.text("synced_contacts_device_unsupported", "This browser cannot open the address book. Use a .vcf or .csv file.");
  },

  async applyServerState(rawState) {
    this.state = normalizeState(rawState);
    this.hydrated = true;
    this.loadFailed = false;
    if (this.currentUser?.uid) this.writeCache(this.currentUser.uid, this.state);
    this.render();
  },

  async load(user) {
    const revision = ++this.requestRevision;
    this.currentUser = user;
    if (!user || user.isAnonymous) {
      this.state = normalizeState();
      this.hydrated = true;
      this.loadFailed = false;
      this.render();
      this.showToast("error", this.text("synced_contacts_sign_in_title", "Sign-in required"), this.text("synced_contacts_error_sign_in", "Sign in to manage synced contacts."));
      return;
    }
    const cachedState = this.readCache(user.uid);
    this.state = cachedState || normalizeState();
    this.hydrated = Boolean(cachedState);
    this.loadFailed = false;
    this.render();
    this.setBusy(true);
    try {
      const response = await getSyncedContactsState();
      if (revision !== this.requestRevision || this.currentUser?.uid !== user.uid) return;
      await this.applyServerState(response.data);
    } catch (error) {
      if (revision !== this.requestRevision) return;
      if (!cachedState) {
        this.hydrated = true;
        this.loadFailed = true;
        this.render();
      }
      console.error("Synced contacts state failed:", error);
      this.showToast("error", this.text("synced_contacts_error_title", "Contacts unavailable"), this.errorMessage(error));
    } finally {
      if (revision === this.requestRevision) this.setBusy(false);
    }
  },

  async syncContacts(contacts, source) {
    if (!this.currentUser || this.busy) return;
    const uid = this.currentUser.uid;
    const revision = ++this.requestRevision;
    this.setBusy(true);
    try {
      const response = await syncSelectedContacts({ contacts, source });
      if (revision !== this.requestRevision || this.currentUser?.uid !== uid) return;
      await this.applyServerState(response.data);
      this.showToast("success", this.text("synced_contacts_success_title", "Contacts checked"), this.text("synced_contacts_success_message", "Your matched VibeLink contacts are ready."));
    } catch (error) {
      if (revision !== this.requestRevision || this.currentUser?.uid !== uid) return;
      console.error("Contact matching failed:", error);
      this.showToast("error", this.text("synced_contacts_error_title", "Contacts unavailable"), this.errorMessage(error));
    } finally {
      if (revision === this.requestRevision && this.currentUser?.uid === uid) this.setBusy(false);
    }
  },

  async chooseDeviceContacts() {
    if (!navigator.contacts?.select) {
      this.showToast("error", this.text("synced_contacts_picker_unavailable_title", "Address book unavailable"), this.text("synced_contacts_device_unsupported", "This browser cannot open the address book. Use a .vcf or .csv file."));
      return;
    }
    try {
      const supportedProperties = navigator.contacts.getProperties
        ? await navigator.contacts.getProperties()
        : ["email", "tel"];
      const properties = ["email", "tel"].filter((property) => supportedProperties.includes(property));
      if (!properties.length) throw new Error("No supported contact identifiers");
      const contacts = await navigator.contacts.select(properties, { multiple: true });
      if (contacts?.length) await this.syncContacts(contacts, "device");
    } catch (error) {
      if (error?.name === "AbortError") return;
      console.error("Contact picker failed:", error);
      this.showToast("error", this.text("synced_contacts_picker_unavailable_title", "Address book unavailable"), this.text("synced_contacts_picker_error", "The contact picker could not be opened. You can import a contact file instead."));
    }
  },

  async importFile(file) {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      this.showToast("error", this.text("synced_contacts_file_error_title", "File not accepted"), this.text("synced_contacts_file_too_large", "Choose a contact file smaller than 2 MB."));
      return;
    }
    try {
      const text = await file.text();
      const isCsv = file.name.toLowerCase().endsWith(".csv") || file.type === "text/csv";
      const contacts = isCsv ? parseCsvContacts(text) : parseVCardContacts(text);
      if (!contacts.length) {
        this.showToast("error", this.text("synced_contacts_file_error_title", "File not accepted"), this.text("synced_contacts_error_no_identifiers", "No valid email address or phone number was found."));
        return;
      }
      await this.syncContacts(contacts, "file");
    } catch (error) {
      console.error("Contact file parsing failed:", error);
      this.showToast("error", this.text("synced_contacts_file_error_title", "File not accepted"), this.text("synced_contacts_file_error", "The selected file could not be read."));
    }
  },

  async updateDiscovery(enabled) {
    if (!this.currentUser || this.busy) return;
    const uid = this.currentUser.uid;
    const revision = ++this.requestRevision;
    const previous = this.state.discoveryEnabled;
    this.state.discoveryEnabled = enabled;
    this.render();
    this.setBusy(true);
    try {
      const response = await setContactDiscoveryPreference({ enabled });
      if (revision !== this.requestRevision || this.currentUser?.uid !== uid) return;
      await this.applyServerState(response.data);
      this.showToast("success", this.text("synced_contacts_preference_title", "Contact discovery updated"), this.text(enabled ? "synced_contacts_preference_on" : "synced_contacts_preference_off", enabled ? "People with your verified contact details can now find your account." : "Your account will no longer be matched through contact details."));
    } catch (error) {
      if (revision !== this.requestRevision || this.currentUser?.uid !== uid) return;
      this.state.discoveryEnabled = previous;
      this.render();
      console.error("Contact discovery update failed:", error);
      this.showToast("error", this.text("synced_contacts_error_title", "Contacts unavailable"), this.errorMessage(error));
    } finally {
      if (revision === this.requestRevision && this.currentUser?.uid === uid) this.setBusy(false);
    }
  },

  setTooltipOpen(open) {
    const wrapper = this.root?.querySelector(".synced-contacts__tooltip-wrapper");
    const button = this.root?.querySelector(".synced-contacts__info");
    wrapper?.classList.toggle("is-open", Boolean(open));
    button?.setAttribute("aria-expanded", String(Boolean(open)));
  },

  setDialog(open, restoreFocus = true) {
    const dialog = this.root?.querySelector("[data-synced-contacts-dialog]");
    if (!dialog) return;
    if (open) {
      this.dialogReturnFocus = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    }
    dialog.hidden = !open;
    if (open) dialog.querySelector("[data-synced-contacts-cancel]")?.focus();
    else if (restoreFocus) this.dialogReturnFocus?.focus?.({ preventScroll: true });
    if (!open) this.dialogReturnFocus = null;
  },

  async clearSyncedData() {
    if (this.busy) return;
    const uid = this.currentUser?.uid;
    if (!uid) return;
    const revision = ++this.requestRevision;
    this.setDialog(false, false);
    this.setBusy(true);
    try {
      const response = await removeSyncedContacts();
      if (revision !== this.requestRevision || this.currentUser?.uid !== uid) return;
      await this.applyServerState(response.data);
      this.showToast("success", this.text("synced_contacts_removed_title", "Synced data removed"), this.text("synced_contacts_removed_message", "Saved matches and the synchronization summary were cleared."));
    } catch (error) {
      if (revision !== this.requestRevision || this.currentUser?.uid !== uid) return;
      console.error("Synced contact removal failed:", error);
      this.showToast("error", this.text("synced_contacts_error_title", "Contacts unavailable"), this.errorMessage(error));
    } finally {
      if (revision === this.requestRevision && this.currentUser?.uid === uid) this.setBusy(false);
    }
  },

  openProfile(uid) {
    if (!uid) return;
    document.getElementById("settings-container")?.classList.remove("active");
    const settingsContainer = document.getElementById("settings-container");
    if (settingsContainer) settingsContainer.style.display = "none";
    if (typeof window.switchPage === "function") window.switchPage("profil");
    window.setTimeout(() => window.initProfileView?.(uid), 100);
  },

  handleClick(event) {
    const tooltipButton = event.target.closest(".synced-contacts__info");
    if (tooltipButton) {
      this.setTooltipOpen(tooltipButton.getAttribute("aria-expanded") !== "true");
      return;
    }
    if (event.target.closest("[data-synced-contacts-device]")) {
      void this.chooseDeviceContacts();
      return;
    }
    const profile = event.target.closest("[data-synced-contacts-profile]");
    if (profile) {
      this.openProfile(profile.dataset.syncedContactsProfile);
      return;
    }
    if (event.target.closest("[data-synced-contacts-remove]")) {
      this.setDialog(true);
      return;
    }
    if (event.target.closest("[data-synced-contacts-cancel]")) {
      this.setDialog(false);
      return;
    }
    if (event.target.closest("[data-synced-contacts-confirm]")) {
      void this.clearSyncedData();
      return;
    }
    if (event.target.matches("[data-synced-contacts-dialog]")) this.setDialog(false);
  },

  init(containerId = "settings-subpage-content") {
    const container = document.getElementById(containerId);
    const root = container?.matches?.("#synced-contacts") ? container : container?.querySelector?.("#synced-contacts");
    if (!root) return false;
    if (this.root === root && root.dataset.ready === "true") {
      this.applyTranslations();
      return true;
    }
    this.destroy();
    this.root = root;
    this.root.dataset.ready = "true";
    this.events = new AbortController();
    const { signal } = this.events;
    root.addEventListener("click", (event) => this.handleClick(event), { signal });
    root.querySelector("[data-synced-contacts-file]")?.addEventListener("change", (event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      void this.importFile(file);
    }, { signal });
    root.querySelector("[data-synced-contacts-discovery]")?.addEventListener("change", (event) => {
      void this.updateDiscovery(event.target.checked);
    }, { signal });
    root.querySelector('label[for="synced-contacts-file"]')?.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        root.querySelector("[data-synced-contacts-file]")?.click();
      }
    }, { signal });
    root.querySelector(".synced-contacts__tooltip-wrapper")?.addEventListener("focusout", (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) this.setTooltipOpen(false);
    }, { signal });
    document.addEventListener("click", (event) => {
      const wrapper = this.root?.querySelector(".synced-contacts__tooltip-wrapper");
      if (wrapper?.classList.contains("is-open") && !wrapper.contains(event.target)) {
        this.setTooltipOpen(false);
      }
    }, { signal });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      const dialog = this.root?.querySelector("[data-synced-contacts-dialog]");
      if (dialog && !dialog.hidden) {
        this.setDialog(false);
        return;
      }
      const tooltipButton = this.root?.querySelector(".synced-contacts__info");
      if (tooltipButton?.getAttribute("aria-expanded") === "true") {
        this.setTooltipOpen(false);
        tooltipButton.focus({ preventScroll: true });
      }
    }, { signal });
    window.addEventListener("vibelink:language-changed", () => this.applyTranslations(), { signal });
    this.applyTranslations();
    this.unsubscribeAuth = onAuthStateChanged(auth, (user) => { void this.load(user); });
    return true;
  },

  destroy() {
    this.requestRevision += 1;
    this.setTooltipOpen(false);
    this.setDialog(false, false);
    this.events?.abort();
    this.unsubscribeAuth?.();
    window.clearTimeout(this.toastTimer);
    if (this.root) delete this.root.dataset.ready;
    this.root = null;
    this.events = null;
    this.unsubscribeAuth = null;
    this.currentUser = null;
    this.state = normalizeState();
    this.busy = false;
    this.hydrated = false;
    this.loadFailed = false;
    this.toastTimer = null;
    this.dialogReturnFocus = null;
  },
};

export function initSyncedContacts(containerId = "settings-subpage-content") {
  return SyncedContactsPage.init(containerId);
}

export function destroySyncedContacts() {
  SyncedContactsPage.destroy();
}

window.initSyncedContacts = initSyncedContacts;
window.destroySyncedContacts = destroySyncedContacts;
