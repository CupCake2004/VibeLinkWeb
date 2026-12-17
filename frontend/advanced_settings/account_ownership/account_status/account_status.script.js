// Account status (2026-12-17): the account's real state, read from the server
// (getAccountLifecycleState) and from the signed-in Firebase user. Read-only.
import { app, auth } from "../../../login/firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

const getLifecycle = httpsCallable(getFunctions(app, "us-central1"), "getAccountLifecycleState");

const COPY = {
  ro: {
    back: "Înapoi la Proprietatea contului", eyebrow: "PROPRIETATEA CONTULUI", title: "Starea contului",
    intro: "Starea actuală a contului tău VibeLink, citită de pe server.",
    loading: "Se încarcă…", error: "Starea contului nu a putut fi încărcată.", signedOut: "Autentifică-te pentru a vedea starea contului.",
    ok: "Totul este în regulă.", stateLabel: "Cont", typeLabel: "Autentificare", emailLabel: "E-mail",
    createdLabel: "Creat la", lastSignInLabel: "Ultima autentificare", deletionLabel: "Ștergere",
    active: "Activ", deactivated: "Dezactivat", pending: "Programat pentru ștergere", processing: "Se șterge",
    guest: "Cont de invitat (fără e-mail)", password: "E-mail și parolă", google: "Google", other: "Alt furnizor",
    verified: "verificat", unverified: "neverificat", none: "—",
    deletionOn: "Contul va fi șters definitiv după {date}. Poți anula până atunci.",
    unverifiedNote: "Adresa de e-mail nu este verificată: unele funcții (conexiuni, analiza AI) cer un cont verificat.",
    guestNote: "Contul de invitat poate folosi chatul anonim; conexiunile și analiza AI cer un cont cu e-mail verificat.",
    manageDeletion: "Gestionează ștergerea", verifyEmail: "Gestionează e-mailul", retry: "Încearcă din nou",
  },
  en: {
    back: "Back to Account Ownership", eyebrow: "ACCOUNT OWNERSHIP", title: "Account status",
    intro: "The current state of your VibeLink account, read from the server.",
    loading: "Loading…", error: "Your account status could not be loaded.", signedOut: "Sign in to see your account status.",
    ok: "Everything is in order.", stateLabel: "Account", typeLabel: "Sign-in", emailLabel: "E-mail",
    createdLabel: "Created", lastSignInLabel: "Last sign-in", deletionLabel: "Deletion",
    active: "Active", deactivated: "Deactivated", pending: "Scheduled for deletion", processing: "Being deleted",
    guest: "Guest account (no e-mail)", password: "E-mail and password", google: "Google", other: "Other provider",
    verified: "verified", unverified: "not verified", none: "—",
    deletionOn: "The account will be permanently deleted after {date}. You can cancel until then.",
    unverifiedNote: "Your e-mail address is not verified: some features (connections, AI analysis) need a verified account.",
    guestNote: "A guest account can use the anonymous chat; connections and AI analysis need an account with a verified e-mail.",
    manageDeletion: "Manage deletion", verifyEmail: "Manage e-mail", retry: "Try again",
  },
};

let root = null, controller = null, unsubscribe = null, revision = 0;
const lang = () => (window.LanguageProvider?.currentLang === "ro" ? "ro" : window.LanguageProvider?.currentLang ? "en" : "ro");
const t = key => COPY[lang()][key] ?? COPY.en[key] ?? key;
const q = selector => root?.querySelector(selector) ?? null;
const formatDate = value => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return t("none");
  return date.toLocaleString(lang() === "ro" ? "ro-RO" : "en-GB", { dateStyle: "long", timeStyle: "short" });
};
const setField = (name, value) => { const element = q(`[data-account-status-field="${name}"]`); if (element) element.textContent = value; };

function applyCopy() {
  root.querySelectorAll("[data-account-status-text]").forEach(element => { element.textContent = t(element.dataset.accountStatusText); });
  q("[data-account-status-aria='back']")?.setAttribute("aria-label", t("back"));
}

function showMessage(key, { retry = false } = {}) {
  q("[data-account-status-message]").textContent = t(key);
  q("[data-account-status-list]").hidden = true;
  q("[data-account-status-actions]").hidden = !retry;
  root.querySelectorAll("[data-account-status-open]").forEach(button => { button.hidden = true; });
  q("[data-account-status-retry]").hidden = !retry;
}

function providerLabel(user) {
  if (user.isAnonymous) return t("guest");
  const ids = user.providerData.map(provider => provider.providerId);
  if (ids.includes("password")) return t("password");
  if (ids.includes("google.com")) return t("google");
  return t("other");
}

function render(user, state) {
  const status = state?.status ?? "active";
  const badge = q('[data-account-status-field="state"]');
  badge.textContent = t({ deactivated: "deactivated", pending_deletion: "pending", processing_deletion: "processing" }[status] ?? "active");
  badge.dataset.state = status;
  setField("type", providerLabel(user));
  setField("email", user.email ? `${user.email} (${t(user.emailVerified ? "verified" : "unverified")})` : t("none"));
  setField("created", formatDate(user.metadata?.creationTime));
  setField("lastSignIn", formatDate(user.metadata?.lastSignInTime));
  const pending = state?.isPendingDeletion === true;
  q("[data-account-status-deletion]").hidden = !pending;
  setField("deletion", pending ? t("deletionOn").replace("{date}", formatDate(state.deletionEligibleAt)) : "");
  const needsEmail = !user.isAnonymous && Boolean(user.email) && !user.emailVerified;
  const note = pending ? t("deletionOn").replace("{date}", formatDate(state.deletionEligibleAt))
    : user.isAnonymous ? t("guestNote") : needsEmail ? t("unverifiedNote") : t("ok");
  q("[data-account-status-message]").textContent = note;
  q("[data-account-status-list]").hidden = false;
  q('[data-account-status-open="deletion"]').hidden = !pending;
  q('[data-account-status-open="email_address"]').hidden = !needsEmail;
  q("[data-account-status-retry]").hidden = true;
  q("[data-account-status-actions]").hidden = !pending && !needsEmail;
}

async function load(user) {
  const current = ++revision;
  if (!user) { showMessage("signedOut"); return; }
  showMessage("loading");
  try {
    const result = await getLifecycle({});
    if (current === revision && root) render(user, result?.data ?? {});
  } catch (error) {
    console.error("[Account status] lifecycle state unavailable:", error?.code || error);
    if (current === revision && root) showMessage("error", { retry: true });
  }
}

function onClick(event) {
  const target = event.target.closest?.("[data-account-status-open]");
  if (target) {
    const module = target.dataset.accountStatusOpen;
    void window.openSettingsSubpage?.(module, module === "deletion" ? "account_ownership" : "contact_information", target);
    return;
  }
  if (event.target.closest?.("[data-account-status-retry]")) void load(auth.currentUser);
}

export function initAccountStatus(containerId = "settings-subpage-content") {
  destroyAccountStatus();
  const container = document.getElementById(containerId);
  root = container?.matches?.(".account-status") ? container : container?.querySelector(".account-status") ?? document.querySelector(".account-status");
  if (!root) throw new Error("Account status root was not found.");
  controller = new AbortController();
  applyCopy();
  root.addEventListener("click", onClick, { signal: controller.signal });
  unsubscribe = onAuthStateChanged(auth, user => { void load(user); });
}

export function destroyAccountStatus() {
  revision += 1;
  controller?.abort();
  unsubscribe?.();
  controller = null; unsubscribe = null; root = null;
}

window.initAccountStatus = initAccountStatus;
window.destroyAccountStatus = destroyAccountStatus;
