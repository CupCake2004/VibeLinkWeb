import {
  auth,
  db,
  storage,
} from "../login/firebase-config.js";

import {
  onAuthStateChanged,
  updateProfile,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

import {
  deleteField,
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytes,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js";

const DEFAULT_AVATAR =
  "../assets/default_avatar.png";

const GENERATED_ANONYMOUS_NAME_PATTERN =
  /^(Swift|Bright|Clever|Wild|Silent|Golden|Shadow|Frost|Storm|Mystic)(Panda|Eagle|Ghost|Phoenix|Comet|Viking|Wolf|Dragon|Raven|Titan)\d+$/i;

const MAX_AVATAR_SIZE =
  5 * 1024 * 1024;

const MAX_DISPLAY_NAME_LENGTH = 16;

const ALLOWED_AVATAR_TYPES =
  new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
  ]);

const ALLOWED_GENDERS =
  new Set([
    "unspecified",
    "male",
    "female",
    "other",
  ]);

const GENDER_ALIASES = new Map([
  ["male", "male"],
  ["female", "female"],
  ["other", "other"],
  ["custom", "other"],
  ["unspecified", "unspecified"],
  ["unspectified", "unspecified"],
  ["prefer_not_to_say", "unspecified"],
]);

const MAX_INTERESTS = 3;
const MAX_INTEREST_LENGTH = 30;

const INTEREST_COLORS = [
  "#ff3b8d",
  "#9565e8",
  "#19d49b",
  "#31b8e6",
  "#ff7a59",
  "#f2b84b",
];

const CUSTOM_INTEREST_ICONS = [
  "fa-solid fa-star",
  "fa-solid fa-sparkles",
  "fa-solid fa-heart",
  "fa-solid fa-bolt",
  "fa-solid fa-compass",
  "fa-solid fa-shapes",
];

const INTEREST_CATALOG = [
  { value: "Music", labelKey: "edit_profile_interest_music", icon: "fa-solid fa-music", color: "#ff3b8d" },
  { value: "Technology", labelKey: "edit_profile_interest_technology", icon: "fa-solid fa-microchip", color: "#9565e8" },
  { value: "Gaming", labelKey: "edit_profile_interest_gaming", icon: "fa-solid fa-gamepad", color: "#7c6cf2" },
  { value: "Art", labelKey: "edit_profile_interest_art", icon: "fa-solid fa-palette", color: "#ef5da8" },
  { value: "Travel", labelKey: "edit_profile_interest_travel", icon: "fa-solid fa-plane", color: "#31b8e6" },
  { value: "Fitness", labelKey: "edit_profile_interest_fitness", icon: "fa-solid fa-dumbbell", color: "#ff6b6b" },
  { value: "Books", labelKey: "edit_profile_interest_books", icon: "fa-solid fa-book-open", color: "#f2b84b" },
  { value: "Movies", labelKey: "edit_profile_interest_movies", icon: "fa-solid fa-film", color: "#e95a9e" },
  { value: "Photography", labelKey: "edit_profile_interest_photography", icon: "fa-solid fa-camera-retro", color: "#a867e8" },
  { value: "Cooking", labelKey: "edit_profile_interest_cooking", icon: "fa-solid fa-utensils", color: "#f37a43" },
  { value: "Nature", labelKey: "edit_profile_interest_nature", icon: "fa-solid fa-leaf", color: "#34c77b" },
  { value: "Self improvement", labelKey: "edit_profile_interest_growth", icon: "fa-solid fa-seedling", color: "#19bfa4" },
  { value: "Science", labelKey: "edit_profile_interest_science", icon: "fa-solid fa-flask", color: "#25add6" },
  { value: "Sports", labelKey: "edit_profile_interest_sports", icon: "fa-solid fa-futbol", color: "#84bd47" },
  { value: "Fashion", labelKey: "edit_profile_interest_fashion", icon: "fa-solid fa-shirt", color: "#df65d4" },
  { value: "Pets", labelKey: "edit_profile_interest_pets", icon: "fa-solid fa-paw", color: "#e9a33d" },
];

const ALLOWED_IMPRESSION_TYPES =
  new Set([
    "ask_me",
    "conversation_starter",
    "vibe",
  ]);

const PROFILE_MOTTOS = {
  good_people: {
    firstLine: "Good Conversations",
    secondLine: "Brighter People.",
  },
  stay_curious: {
    firstLine: "Stay Curious",
    secondLine: "Stay Kind.",
  },
  real_connections: {
    firstLine: "Real Talks",
    secondLine: "Real Connections.",
  },
};

const EDITOR_PANEL_META = {
  photo: {
    titleKey: "edit_profile_panel_photo",
    descriptionKey: "edit_profile_panel_photo_description",
    title: "Portrait",
    description: "Choose the image people recognize first.",
    icon: "fa-solid fa-image-portrait",
  },
  identity: {
    titleKey: "edit_profile_panel_identity",
    descriptionKey: "edit_profile_panel_identity_description",
    title: "Identity",
    description: "Set the name people recognize across VibeLink.",
    icon: "fa-regular fa-id-badge",
  },
  voice: {
    titleKey: "edit_profile_panel_voice",
    descriptionKey: "edit_profile_panel_voice_description",
    title: "Voice & story",
    description: "Shape how you sound and what you are about.",
    icon: "fa-solid fa-quote-left",
  },
  interests: {
    titleKey: "edit_profile_panel_interests",
    descriptionKey: "edit_profile_panel_interests_description",
    title: "Interests",
    description: "Offer natural starting points for better conversations.",
    icon: "fa-solid fa-tags",
  },
  discovery: {
    titleKey: "edit_profile_panel_discovery",
    descriptionKey: "edit_profile_panel_discovery_description",
    title: "Discovery",
    description: "Control how VibeLink understands and recommends your profile.",
    icon: "fa-solid fa-compass",
  },
  impression: {
    titleKey: "edit_profile_panel_impression",
    descriptionKey: "edit_profile_panel_impression_description",
    title: "First impression",
    description: "Choose one detail that gives people a reason to say hello.",
    icon: "fa-solid fa-comment-dots",
  },
};

const IMPRESSION_COPY = {
  ask_me: {
    labelKey: "edit_profile_impression_ask",
    label: "Ask me about…",
    placeholderKey: "edit_profile_impression_ask_placeholder",
    placeholder: "The topic you could talk about for hours",
    helpKey: "edit_profile_impression_ask_help",
    help: "A topic visitors can use to open a conversation with you.",
  },
  conversation_starter: {
    labelKey: "edit_profile_impression_starter",
    label: "Conversation starter",
    placeholderKey: "edit_profile_impression_starter_placeholder",
    placeholder: "A question people can answer instantly",
    helpKey: "edit_profile_impression_starter_help",
    help: "A question visitors can answer as their first message.",
  },
  vibe: {
    labelKey: "edit_profile_impression_vibe",
    label: "Current vibe",
    placeholderKey: "edit_profile_impression_vibe_placeholder",
    placeholder: "A few words for your energy right now",
    helpKey: "edit_profile_impression_vibe_help",
    help: "A short status that sets the tone before someone contacts you.",
  },
};

function isAnonymousIdentityName(value) {
  if (
    typeof value !== "string" ||
    !value.trim()
  ) {
    return true;
  }

  const normalized =
    value.trim().toLowerCase();

  return (
    normalized === "anonymous" ||
    normalized === "anonim" ||
    normalized === "anonymous user" ||
    normalized === "utilizator anonim" ||
    normalized === "user" ||
    normalized === "utilizator" ||
    normalized.startsWith(
      "anonymous_",
    ) ||
    normalized.startsWith(
      "anonim_",
    ) ||
    normalized.includes(
      "încărcare",
    ) ||
    normalized.includes(
      "incarcare",
    ) ||
    GENERATED_ANONYMOUS_NAME_PATTERN
      .test(value.trim())
  );
}

const EditProfilePage = {
  root: null,
  form: null,
  saveButton: null,
  saveButtonCopy: null,
  saveStatus: null,
  saveStatusCopy: null,
  avatarButton: null,
  changePhotoButton: null,
  fileInput: null,
  avatarImage: null,
  editorAvatarImage: null,
  completionValue: null,
  completionProgress: null,
  completionFill: null,
  feedback: null,
  feedbackMessage: null,
  retryButton: null,
  toast: null,
  toastIcon: null,
  toastTitle: null,
  toastMessage: null,
  toastClose: null,
  announcer: null,
  nameInput: null,
  nameCount: null,
  usernameInput: null,
  signatureInput: null,
  signaturePicker: null,
  signatureDisplay: null,
  signatureDrawer: null,
  signatureBackdrop: null,
  signatureClose: null,
  signatureOptions: [],
  websiteInput: null,
  bioInput: null,
  bioCount: null,
  interestInput: null,
  interestList: null,
  interestCatalog: null,
  addInterestButton: null,
  genderInput: null,
  suggestionsInput: null,
  impressionTypeInputs: [],
  mottoInputs: [],
  impressionInput: null,
  impressionCount: null,
  impressionInputLabel: null,
  impressionHelp: null,
  editorTitle: null,
  editorIcon: null,
  editorTargetButtons: [],
  editorPanels: [],
  visibilityButton: null,
  previewName: null,
  previewUsername: null,
  previewSignature: null,
  previewBio: null,
  previewMotto: null,
  previewInterests: null,
  previewImpressionLabel: null,
  previewImpression: null,
  nameError: null,
  websiteError: null,

  currentUser: null,
  originalData: null,
  selectedFile: null,
  previewObjectUrl: null,
  currentPhotoUrl: "",
  currentAuthPhotoUrl: "",
  currentPhotoPath: "",
  currentUsername: "",
  interests: [],
  activePanel: "identity",

  eventController: null,
  authUnsubscribe: null,
  toastTimer: null,
  signatureDrawerTimer: null,
  editorScrollSyncSuspendedUntil: 0,

  requestRevision: 0,
  isBusy: true,
  isSaving: false,

  getCopy(key) {
    const translation =
      window.LanguageProvider
        ?.getText?.(key);

    if (
      translation &&
      translation !== key
    ) {
      return translation;
    }

    const fallback =
      this.root
        ?.querySelector(
          `[data-edit-profile-copy="${key}"]`,
        )
        ?.textContent
        ?.trim();

    return fallback || key;
  },

  getCopyOrFallback(
    key,
    fallback,
  ) {
    const copy = this.getCopy(key);

    return copy && copy !== key
      ? copy
      : fallback;
  },

  getInterestPresentation(interest) {
    const normalized = String(interest || "")
      .trim()
      .toLocaleLowerCase();
    const catalogEntry = INTEREST_CATALOG.find((entry) =>
      entry.value.toLocaleLowerCase() === normalized ||
      this.getCopyOrFallback(entry.labelKey, entry.value).toLocaleLowerCase() === normalized,
    );

    if (catalogEntry) {
      return {
        ...catalogEntry,
        label: this.getCopyOrFallback(catalogEntry.labelKey, catalogEntry.value),
      };
    }

    let presentationSeed = 0;
    for (const character of normalized) {
      presentationSeed = (
        (presentationSeed * 31) + character.codePointAt(0)
      ) >>> 0;
    }

    return {
      value: interest,
      label: interest,
      icon: CUSTOM_INTEREST_ICONS[
        Math.floor(presentationSeed / INTEREST_COLORS.length) %
          CUSTOM_INTEREST_ICONS.length
      ],
      color: INTEREST_COLORS[presentationSeed % INTEREST_COLORS.length],
    };
  },

  translatePage() {
    window.LanguageProvider
      ?.translatePage?.();

    this.root
      ?.querySelectorAll(
        "[data-i18n-aria-label]",
      )
      .forEach((element) => {
        const key =
          element.dataset
            .i18nAriaLabel;

        const translation =
          this.getCopy(key);

        if (
          translation &&
          translation !== key
        ) {
          element.setAttribute(
            "aria-label",
            translation,
          );
        }
      });
  },

  setElementCopy(
    element,
    key,
  ) {
    if (!element) {
      return;
    }

    element.textContent =
      this.getCopy(key);

    element.dataset.i18n =
      key;
  },

  setStatus(
    state,
    copyKey,
  ) {
    if (!this.saveStatus) {
      return;
    }

    this.saveStatus.dataset.state =
      state;

    this.setElementCopy(
      this.saveStatusCopy,
      copyKey,
    );

    const icon =
      this.saveStatus
        .querySelector("i");

    if (!icon) {
      return;
    }

    const icons = {
      loading:
        "fa-solid fa-cloud",

      saved:
        "fa-solid fa-cloud-arrow-up",

      dirty:
        "fa-solid fa-pen",

      saving:
        "fa-solid fa-cloud-arrow-up",
    };

    icon.className =
      icons[state] ||
      icons.loading;
  },

  setBusy(isBusy) {
    this.isBusy = isBusy;

    this.root?.setAttribute(
      "aria-busy",
      String(isBusy),
    );

    this.form
      ?.querySelectorAll(
        "input, textarea, select, button",
      )
      .forEach((control) => {
        control.disabled =
          isBusy;
      });

    if (isBusy && this.saveButton) {
      this.saveButton.disabled = true;
    }

    if (!isBusy) {
      this.updateDirtyState();
    }
  },

  showFeedback(copyKey) {
    if (
      !this.feedback ||
      !this.feedbackMessage
    ) {
      return;
    }

    this.feedbackMessage.textContent =
      this.getCopy(copyKey);

    this.feedbackMessage.dataset.i18n =
      copyKey;

    this.feedback.hidden =
      false;
  },

  hideFeedback() {
    if (this.feedback) {
      this.feedback.hidden =
        true;
    }
  },

  hideToast() {
    if (!this.toast) {
      return;
    }

    window.clearTimeout(
      this.toastTimer,
    );

    this.toastTimer = null;

    this.toast.classList.remove(
      "is-visible",
    );

    this.toast.setAttribute(
      "aria-hidden",
      "true",
    );
  },

  setSignatureValue(value, updateState = true) {
    const signature = String(value || "")
      .trim()
      .slice(0, 80);

    if (this.signatureInput) {
      this.signatureInput.value = signature;
    }

    if (this.signatureDisplay) {
      this.signatureDisplay.textContent = signature ||
        this.getCopyOrFallback(
          "edit_profile_signature_choose",
          "Choose a signature",
        );
    }

    this.signatureOptions.forEach((option) => {
      const selected = option.dataset.signatureValue === signature;

      option.classList.toggle("is-selected", selected);
      option.setAttribute("aria-pressed", String(selected));
    });

    if (updateState) {
      this.updatePreview();
      this.updateDirtyState();
    }
  },

  openSignatureDrawer() {
    if (!this.signatureDrawer || this.isBusy) {
      return;
    }

    window.clearTimeout(this.signatureDrawerTimer);
    this.signatureDrawer.hidden = false;
    this.signatureDrawer.setAttribute("aria-hidden", "false");
    this.signaturePicker?.setAttribute("aria-expanded", "true");

    window.requestAnimationFrame(() => {
      this.signatureDrawer?.classList.add("is-open");
      const selected = this.signatureOptions.find((option) =>
        option.classList.contains("is-selected"),
      );

      (selected || this.signatureOptions[0] || this.signatureClose)?.focus();
    });
  },

  closeSignatureDrawer(restoreFocus = true) {
    if (!this.signatureDrawer || this.signatureDrawer.hidden) {
      return;
    }

    window.clearTimeout(this.signatureDrawerTimer);
    this.signatureDrawer.classList.remove("is-open");
    this.signatureDrawer.setAttribute("aria-hidden", "true");
    this.signaturePicker?.setAttribute("aria-expanded", "false");

    this.signatureDrawerTimer = window.setTimeout(() => {
      if (this.signatureDrawer) {
        this.signatureDrawer.hidden = true;
      }
    }, 190);

    if (restoreFocus) {
      this.signaturePicker?.focus();
    }
  },

  showToast(
    type,
    titleKey,
    messageKey,
  ) {
    if (
      !this.toast ||
      !this.toastTitle ||
      !this.toastMessage
    ) {
      return;
    }

    window.clearTimeout(
      this.toastTimer,
    );

    this.toast.dataset.type =
      type;

    this.toastTitle.textContent =
      this.getCopy(titleKey);

    this.toastMessage.textContent =
      this.getCopy(messageKey);

    const icon =
      this.toastIcon
        ?.querySelector("i");

    if (icon) {
      icon.className =
        type === "error"
          ? "fa-solid fa-circle-exclamation"
          : "fa-solid fa-circle-check";
    }

    this.toast.classList.add(
      "is-visible",
    );

    this.toast.setAttribute(
      "aria-hidden",
      "false",
    );

    if (this.announcer) {
      this.announcer.textContent =
        `${this.toastTitle.textContent}. ${this.toastMessage.textContent}`;
    }

    this.toastTimer =
      window.setTimeout(
        () => {
          this.hideToast();
        },
        4200,
      );
  },

  clearFieldErrors() {
    if (
      this.nameInput &&
      this.nameError
    ) {
      this.nameInput.removeAttribute(
        "aria-invalid",
      );

      this.nameError.hidden =
        true;

      this.nameError.textContent =
        "";
    }

    if (
      this.websiteInput &&
      this.websiteError
    ) {
      this.websiteInput
        .removeAttribute(
          "aria-invalid",
        );

      this.websiteError.hidden =
        true;

      this.websiteError.textContent =
        "";
    }
  },

  showFieldError(
    input,
    errorElement,
    copyKey,
  ) {
    input?.setAttribute(
      "aria-invalid",
      "true",
    );

    if (errorElement) {
      errorElement.textContent =
        this.getCopy(copyKey);

      errorElement.hidden =
        false;
    }
  },

  normalizeWebsite(value) {
    const trimmed =
      String(value || "")
        .trim();

    if (!trimmed) {
      return "";
    }

    const candidate =
      /^[a-z][a-z\d+.-]*:\/\//i
        .test(trimmed)
        ? trimmed
        : `https://${trimmed}`;

    try {
      const parsed =
        new URL(candidate);

      if (
        parsed.protocol !==
          "http:" &&
        parsed.protocol !==
          "https:"
      ) {
        return null;
      }

      return parsed.href;
    } catch {
      return null;
    }
  },

  normalizeInterests(value) {
    const source = Array.isArray(value)
      ? value
      : [];

    const normalized = [];
    const seen = new Set();

    source.forEach((entry) => {
      const interest = String(entry || "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, MAX_INTEREST_LENGTH);

      const key = interest.toLocaleLowerCase();

      if (
        !interest ||
        seen.has(key) ||
        normalized.length >= MAX_INTERESTS
      ) {
        return;
      }

      seen.add(key);
      normalized.push(interest);
    });

    return normalized;
  },

  normalizeFirstImpression(value) {
    const source =
      value && typeof value === "object"
        ? value
        : {};

    const migratedType = source.type === "favorite_interest"
      ? "ask_me"
      : source.type;

    const type = ALLOWED_IMPRESSION_TYPES.has(migratedType)
      ? migratedType
      : "ask_me";

    return {
      type,
      value: String(source.value || "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 80),
    };
  },

  normalizeProfileMotto(value) {
    return Object.hasOwn(PROFILE_MOTTOS, value)
      ? value
      : "good_people";
  },

  getSelectedProfileMotto() {
    return this.normalizeProfileMotto(
      this.mottoInputs.find((input) => input.checked)?.value,
    );
  },

  getSelectedImpressionType() {
    return this.impressionTypeInputs
      .find((input) => input.checked)
      ?.value || "ask_me";
  },

  getImpressionMeta(type) {
    return IMPRESSION_COPY[type] || IMPRESSION_COPY.ask_me;
  },

  updateImpressionControl() {
    const type = this.getSelectedImpressionType();
    const meta = this.getImpressionMeta(type);

    if (this.impressionInputLabel) {
      this.impressionInputLabel.textContent =
        this.getCopyOrFallback(meta.labelKey, meta.label);
    }

    if (this.impressionInput) {
      this.impressionInput.placeholder =
        this.getCopyOrFallback(meta.placeholderKey, meta.placeholder);
    }

    if (this.impressionHelp) {
      this.impressionHelp.textContent =
        this.getCopyOrFallback(meta.helpKey, meta.help);
    }
  },

  setEditorPanel(panelName, focusPanel = false) {
    const meta = EDITOR_PANEL_META[panelName];

    if (!meta) {
      return;
    }

    this.activePanel = panelName;

    this.editorPanels.forEach((panel) => {
      const isActive = panel.dataset.editorPanel === panelName;

      panel.hidden = false;
      panel.classList.toggle("is-active", isActive);
    });

    this.editorTargetButtons.forEach((button) => {
      const isActive = button.dataset.editorTarget === panelName;

      button.setAttribute("aria-pressed", String(isActive));
    });

    if (this.editorTitle) {
      this.editorTitle.textContent =
        this.getCopyOrFallback(meta.titleKey, meta.title);
    }

    if (this.editorIcon) {
      this.editorIcon.className = meta.icon;
    }

    if (focusPanel) {
      this.editorScrollSyncSuspendedUntil = Date.now() + 900;
      const activePanel = this.editorPanels.find(
        (panel) => panel.dataset.editorPanel === panelName,
      );

      window.requestAnimationFrame(() => {
        const scrollContainer = activePanel?.parentElement;

        scrollContainer?.scrollTo({
          top: Math.max(0, activePanel.offsetTop - scrollContainer.offsetTop - 8),
          behavior: document.body.classList.contains("reduce-motion")
            ? "auto"
            : "smooth",
        });
      });
    }
  },

  renderInterestEditor() {
    if (!this.interestList) {
      return;
    }

    this.interestList.replaceChildren();

    this.interests.forEach((interest, index) => {
      const token = document.createElement("span");
      const label = document.createElement("span");
      const removeButton = document.createElement("button");
      const interestIcon = document.createElement("i");
      const removeIcon = document.createElement("i");
      const presentation = this.getInterestPresentation(interest);

      token.className = "edit-profile-interest-token";
      token.style.setProperty("--interest-color", presentation.color);
      interestIcon.className = presentation.icon;
      interestIcon.setAttribute("aria-hidden", "true");
      label.textContent = presentation.label;

      removeButton.type = "button";
      removeButton.dataset.removeInterest = String(index);
      removeButton.setAttribute(
        "aria-label",
        `Remove ${interest}`,
      );
      removeButton.disabled = this.isBusy;

      removeIcon.className = "fa-solid fa-xmark";
      removeIcon.setAttribute("aria-hidden", "true");

      removeButton.appendChild(removeIcon);
      token.append(interestIcon, label, removeButton);
      this.interestList.appendChild(token);
    });

    this.renderInterestCatalog();
  },

  renderInterestCatalog() {
    if (!this.interestCatalog) {
      return;
    }

    this.interestCatalog.replaceChildren();

    INTEREST_CATALOG.forEach((entry) => {
      const selected = this.interests.some(
        (interest) => this.getInterestPresentation(interest).value === entry.value,
      );
      const button = document.createElement("button");
      const icon = document.createElement("i");
      const label = document.createElement("span");

      button.type = "button";
      button.dataset.addInterestValue = entry.value;
      button.className = "edit-profile-interest-suggestion";
      button.style.setProperty("--interest-color", entry.color);
      button.disabled = this.isBusy || selected || this.interests.length >= MAX_INTERESTS;
      button.setAttribute("aria-pressed", String(selected));

      icon.className = entry.icon;
      icon.setAttribute("aria-hidden", "true");
      label.textContent = this.getCopyOrFallback(entry.labelKey, entry.value);

      button.append(icon, label);
      this.interestCatalog.appendChild(button);
    });
  },

  renderPreviewInterests() {
    if (!this.previewInterests) {
      return;
    }

    this.previewInterests.replaceChildren();

    if (this.interests.length === 0) {
      const empty = document.createElement("span");

      empty.className = "edit-profile-empty-chip";
      empty.textContent = this.getCopy(
        "edit_profile_preview_interests_fallback",
      );
      this.previewInterests.appendChild(empty);
      return;
    }

    this.interests.slice(0, 5).forEach((interest) => {
      const chip = document.createElement("span");
      const icon = document.createElement("i");
      const label = document.createElement("span");
      const presentation = this.getInterestPresentation(interest);

      chip.className = "edit-profile-chip";
      chip.style.setProperty("--chip-accent", presentation.color);
      icon.className = presentation.icon;
      icon.setAttribute("aria-hidden", "true");
      label.textContent = presentation.label;
      chip.append(icon, label);
      this.previewInterests.appendChild(chip);
    });
  },

  addInterest(suggestedInterest = "") {
    const interest = String(suggestedInterest || this.interestInput?.value || "")
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, MAX_INTEREST_LENGTH);

    if (!interest || this.interests.length >= MAX_INTERESTS) {
      return;
    }

    const exists = this.interests.some(
      (entry) => entry.toLocaleLowerCase() === interest.toLocaleLowerCase(),
    );

    if (exists) {
      return;
    }

    this.interests.push(interest);
    if (this.interestInput) {
      this.interestInput.value = "";
    }
    this.renderInterestEditor();
    this.updatePreview();
    this.updateDirtyState();
  },

  removeInterest(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.interests.length) {
      return;
    }

    this.interests.splice(index, 1);
    this.renderInterestEditor();
    this.updatePreview();
    this.updateDirtyState();
  },

  getFormData() {
    const gender =
      ALLOWED_GENDERS.has(
        this.genderInput?.value,
      )
        ? this.genderInput.value
        : "unspecified";

    return {
      name:
        String(this.nameInput?.value || "")
          .trim()
          .slice(0, MAX_DISPLAY_NAME_LENGTH),

      signature:
        this.signatureInput
          ?.value
          ?.trim() ||
        "",

      website:
        this.websiteInput
          ?.value
          ?.trim() ||
        "",

      bio:
        this.bioInput
          ?.value
          ?.trim() ||
        "",

      profileMotto:
        this.getSelectedProfileMotto(),

      interests:
        this.normalizeInterests(
          this.interests,
        ),

      firstImpression:
        this.normalizeFirstImpression({
          type:
            this.getSelectedImpressionType(),

          value:
            this.impressionInput
              ?.value ||
            "",
        }),

      gender,

      showSuggestions:
        this.suggestionsInput
          ?.checked === true,
    };
  },

  getComparableData() {
    return JSON.stringify({
      ...this.getFormData(),

      hasSelectedPhoto:
        Boolean(
          this.selectedFile,
        ),
    });
  },

  updateDirtyState() {
    if (
      !this.originalData ||
      this.isBusy ||
      this.isSaving
    ) {
      if (this.saveButton) {
        this.saveButton.disabled =
          true;
      }

      return;
    }

    const originalComparable =
      JSON.stringify({
        name:
          this.originalData.name,

        signature:
          this.originalData.signature,

        website:
          this.originalData.website,

        bio:
          this.originalData.bio,

        profileMotto:
          this.originalData.profileMotto,

        interests:
          this.originalData.interests,

        firstImpression:
          this.originalData.firstImpression,

        gender:
          this.originalData.gender,

        showSuggestions:
          this.originalData
            .showSuggestions,

        hasSelectedPhoto:
          false,
      });

    const dirty =
      this.getComparableData() !==
      originalComparable;

    if (this.saveButton) {
      this.saveButton.disabled =
        !dirty;
    }

    this.setStatus(
      dirty
        ? "dirty"
        : "saved",

      dirty
        ? "edit_profile_status_unsaved"
        : "edit_profile_status_saved",
    );
  },

  updatePreview() {
    const data = this.getFormData();

    if (this.nameCount) {
      this.nameCount.textContent =
        String(this.nameInput?.value?.length || 0);
    }

    if (this.bioCount) {
      this.bioCount.textContent =
        String(
          this.bioInput
            ?.value
            ?.length ||
          0,
        );
    }

    if (this.impressionCount) {
      this.impressionCount.textContent =
        String(this.impressionInput?.value?.length || 0);
    }

    if (this.previewName) {
      this.previewName.textContent =
        data.name ||
        this.getCopy("edit_profile_preview_name_fallback");
    }

    if (this.previewUsername) {
      this.previewUsername.textContent =
        this.currentUsername
          ? `@${this.currentUsername}`
          : "";
      this.previewUsername.hidden = !this.currentUsername;
    }

    if (this.previewSignature) {
      this.previewSignature.textContent =
        data.signature ||
        this.getCopy("edit_profile_preview_signature_fallback");
    }

    if (this.previewBio) {
      this.previewBio.textContent =
        data.bio ||
        this.getCopy("edit_profile_preview_bio_fallback");
    }

    if (this.previewMotto) {
      const motto = PROFILE_MOTTOS[data.profileMotto] ||
        PROFILE_MOTTOS.good_people;
      const firstLine = document.createTextNode(motto.firstLine);
      const lineBreak = document.createElement("br");
      const secondLine = document.createTextNode(motto.secondLine);

      this.previewMotto.replaceChildren(
        firstLine,
        lineBreak,
        secondLine,
      );
    }

    this.renderPreviewInterests();

    const impressionMeta =
      this.getImpressionMeta(data.firstImpression.type);

    if (this.previewImpressionLabel) {
      this.previewImpressionLabel.textContent =
        this.getCopyOrFallback(
          impressionMeta.labelKey,
          impressionMeta.label,
        );
    }

    if (this.previewImpression) {
      this.previewImpression.textContent =
        data.firstImpression.value ||
        this.getCopy("edit_profile_preview_impression_fallback");
    }

    this.updateCompletion();
  },

  updateCompletion() {
    const data =
      this.getFormData();

    const completionItems = [
      {
        completed:
          Boolean(
            this.selectedFile ||
            this.currentPhotoUrl,
          ),

        weight: 10,
      },
      {
        completed:
          Boolean(data.name),

        weight: 20,
      },
      {
        completed:
          Boolean(data.signature),

        weight: 15,
      },
      {
        completed:
          Boolean(data.bio),

        weight: 15,
      },
      {
        completed:
          Boolean(data.website),

        weight: 10,
      },
      {
        completed:
          data.gender !==
          "unspecified",

        weight: 10,
      },
      {
        completed:
          data.interests.length > 0,

        weight: 10,
      },
      {
        completed:
          Boolean(data.firstImpression.value),

        weight: 10,
      },
    ];

    const percentage =
      completionItems.reduce(
        (
          total,
          item,
        ) =>
          total +
          (
            item.completed
              ? item.weight
              : 0
          ),
        0,
      );

    if (this.completionValue) {
      this.completionValue.textContent =
        `${percentage}%`;
    }

    if (this.completionFill) {
      this.completionFill.style.width =
        `${percentage}%`;
    }

    if (this.completionProgress) {
      this.completionProgress.style.setProperty(
        "--profile-completion",
        `${percentage * 3.6}deg`,
      );

      this.completionProgress.setAttribute(
        "aria-valuenow",
        String(percentage),
      );
    }
  },

  updateAvatarImages(
    source,
    fallbackSource = "",
  ) {
    const avatarImages = [
      this.avatarImage,
      this.editorAvatarImage,
    ].filter(Boolean);

    if (avatarImages.length === 0) {
      return;
    }

    const candidates = [
      source,
      fallbackSource,
      DEFAULT_AVATAR,
    ].filter(
      (candidate, index, values) =>
        typeof candidate === "string" &&
        candidate.trim() &&
        values.indexOf(candidate) ===
          index,
    );

    avatarImages.forEach((avatarImage) => {
      let candidateIndex = 0;

      avatarImage.onerror = () => {
        candidateIndex += 1;

        if (candidateIndex >= candidates.length) {
          avatarImage.onerror = null;
          return;
        }

        avatarImage.src = candidates[candidateIndex];
      };

      avatarImage.src = candidates[0] || DEFAULT_AVATAR;
    });
  },

  revokePreviewObjectUrl() {
    if (!this.previewObjectUrl) {
      return;
    }

    URL.revokeObjectURL(
      this.previewObjectUrl,
    );

    this.previewObjectUrl =
      null;
  },

  validateSelectedFile(file) {
    if (
      !file ||
      !ALLOWED_AVATAR_TYPES.has(
        file.type,
      )
    ) {
      this.showToast(
        "error",
        "edit_profile_toast_error_title",
        "edit_profile_error_photo_type",
      );

      return false;
    }

    if (
      file.size <= 0 ||
      file.size >
        MAX_AVATAR_SIZE
    ) {
      this.showToast(
        "error",
        "edit_profile_toast_error_title",
        "edit_profile_error_photo_size",
      );

      return false;
    }

    return true;
  },

  handleSelectedFile(file) {
    if (
      !this.validateSelectedFile(
        file,
      )
    ) {
      if (this.fileInput) {
        this.fileInput.value =
          "";
      }

      return;
    }

    this.revokePreviewObjectUrl();

    this.selectedFile = file;

    this.previewObjectUrl =
      URL.createObjectURL(file);

    this.updateAvatarImages(
      this.previewObjectUrl,
    );

    this.updatePreview();
    this.updateDirtyState();
  },

  validateForm() {
    this.clearFieldErrors();

    const data =
      this.getFormData();

    let valid = true;

    if (!data.name) {
      valid = false;

      this.showFieldError(
        this.nameInput,
        this.nameError,
        "edit_profile_error_name_required",
      );
    }

    const website =
      this.normalizeWebsite(
        data.website,
      );

    if (
      data.website &&
      !website
    ) {
      valid = false;

      this.showFieldError(
        this.websiteInput,
        this.websiteError,
        "edit_profile_error_website",
      );
    }

    if (!valid) {
      const firstInvalid =
        this.form
          ?.querySelector(
            '[aria-invalid="true"]',
          );

      firstInvalid?.focus();

      return null;
    }

    return {
      ...data,

      website:
        website ||
        "",
    };
  },

  normalizeProfileData(
    data,
    user,
  ) {
    const source =
      data &&
      typeof data === "object"
        ? data
        : {};

    const rawGender = String(
      source.gender || "unspecified",
    ).trim().toLocaleLowerCase();

    const gender =
      GENDER_ALIASES.get(rawGender) ||
      (ALLOWED_GENDERS.has(rawGender)
        ? rawGender
        : "unspecified");

    const storedPhoto =
      typeof source.photoUrl ===
      "string"
        ? source.photoUrl
        : "";

    const authPhoto =
      typeof user?.photoURL ===
      "string"
        ? user.photoURL
        : "";

    const storedName =
      typeof source.name ===
        "string"
        ? source.name.trim()
        : "";

    const authName =
      user?.isAnonymous
        ? user.displayName?.trim() ||
          storedName ||
          "Utilizator"
        : !isAnonymousIdentityName(
              user?.displayName,
            )
          ? user.displayName.trim()
          : (
            user?.email?.split("@")[0] ||
            ""
          );

    const resolvedName = String(
      user?.isAnonymous
        ? (storedName || authName)
        : (isAnonymousIdentityName(storedName) ? authName : storedName),
    )
      .trim()
      .slice(0, MAX_DISPLAY_NAME_LENGTH);

    const hasUsableStoredPhoto =
      Boolean(storedPhoto) &&
      !/default_(?:profile_pic|avatar)\.png/i
        .test(storedPhoto);

    const photoUrl =
      hasUsableStoredPhoto
        ? storedPhoto
        : authPhoto;

    return {
      name: resolvedName,

      username:
        typeof source.username === "string"
          ? source.username.trim().replace(/^@/, "")
          : "",

      signature:
        typeof source.signature === "string"
          ? source.signature.trim().slice(0, 80)
          : "",

      website:
        typeof source.website ===
        "string"
          ? source.website
          : "",

      bio:
        typeof source.bio ===
        "string"
          ? source.bio
          : "",

      profileMotto:
        this.normalizeProfileMotto(source.profileMotto),

      interests:
        this.normalizeInterests(source.interests),

      firstImpression:
        this.normalizeFirstImpression(source.firstImpression),

      gender,

      showSuggestions:
        source.showSuggestions ===
        true,

      photoUrl,

      authPhotoUrl:
        authPhoto,

      photoPath:
        typeof source.photoPath ===
        "string"
          ? source.photoPath
          : "",
    };
  },

  applyProfileData(data) {
    if (this.nameInput) {
      this.nameInput.value =
        data.name;
    }

    this.currentUsername = data.username || "";

    if (this.usernameInput) {
      this.usernameInput.value =
        this.currentUsername
          ? `@${this.currentUsername}`
          : "";
    }

    this.setSignatureValue(data.signature, false);

    if (this.websiteInput) {
      this.websiteInput.value =
        data.website;
    }

    if (this.bioInput) {
      this.bioInput.value =
        data.bio;
    }

    this.mottoInputs.forEach((input) => {
      input.checked = input.value === data.profileMotto;
    });

    if (this.genderInput) {
      this.genderInput.value =
        data.gender;
    }

    if (this.suggestionsInput) {
      this.suggestionsInput.checked =
        data.showSuggestions;
    }

    this.interests = [...data.interests];

    this.impressionTypeInputs.forEach((input) => {
      input.checked = input.value === data.firstImpression.type;
    });

    if (this.impressionInput) {
      this.impressionInput.value = data.firstImpression.value;
    }

    this.updateImpressionControl();
    this.renderInterestEditor();

    this.currentPhotoUrl =
      data.photoUrl;

    this.currentAuthPhotoUrl =
      data.authPhotoUrl ||
      "";

    this.currentPhotoPath =
      data.photoPath;

    this.updateAvatarImages(
      data.photoUrl ||
        DEFAULT_AVATAR,
      data.authPhotoUrl ||
        DEFAULT_AVATAR,
    );

    this.originalData = {
      name: data.name,
      signature: data.signature,
      website: data.website,
      bio: data.bio,
      profileMotto: data.profileMotto,
      interests: [...data.interests],
      firstImpression: { ...data.firstImpression },
      gender: data.gender,

      showSuggestions:
        data.showSuggestions,
    };

    this.selectedFile = null;

    if (this.fileInput) {
      this.fileInput.value =
        "";
    }

    this.clearFieldErrors();
    this.updatePreview();
    this.updateDirtyState();
  },

  async loadProfile(user) {
    const revision =
      ++this.requestRevision;

    this.hideFeedback();
    this.setBusy(true);

    this.setStatus(
      "loading",
      "edit_profile_status_loading",
    );

    try {
      // Gender is private: it lives in the owner-only users/{uid}/private/identity.
      const [snapshot, identitySnapshot] = await Promise.all([
        getDoc(doc(db, "users_profile", user.uid)),
        getDoc(doc(db, "users", user.uid, "private", "identity")).catch(() => null),
      ]);
      const privateGender = identitySnapshot?.data?.()?.gender;

      if (
        revision !==
          this.requestRevision ||
        this.currentUser?.uid !==
          user.uid
      ) {
        return;
      }

      const profile =
        this.normalizeProfileData(
          snapshot.exists() || privateGender
            ? {
              ...(snapshot.exists() ? snapshot.data() : {}),
              ...(privateGender ? { gender: privateGender } : {}),
            }
            : null,
          user,
        );

      this.applyProfileData(profile);

      this.setBusy(false);

      this.setStatus(
        "saved",
        "edit_profile_status_saved",
      );
    } catch (error) {
      console.error(
        "Profile load failed:",
        error,
      );

      if (
        revision !==
        this.requestRevision
      ) {
        return;
      }

      const fallback =
        this.normalizeProfileData(
          null,
          user,
        );

      this.applyProfileData(
        fallback,
      );

      this.setBusy(false);

      this.showFeedback(
        "edit_profile_error_load",
      );
    }
  },

  getAvatarExtension(file) {
    const extensions = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    };

    return (
      extensions[file.type] ||
      "jpg"
    );
  },

  async uploadSelectedAvatar(
    userId,
  ) {
    if (!this.selectedFile) {
      return {
        photoUrl:
          this.currentPhotoUrl,

        photoPath:
          this.currentPhotoPath,

        uploadedPath: "",
      };
    }

    if (
      !this.validateSelectedFile(
        this.selectedFile,
      )
    ) {
      throw new Error(
        "INVALID_AVATAR",
      );
    }

    const extension =
      this.getAvatarExtension(
        this.selectedFile,
      );

    const photoPath =
      `user_avatars/${userId}/profile_${Date.now()}.${extension}`;

    const avatarReference =
      ref(
        storage,
        photoPath,
      );

    await uploadBytes(
      avatarReference,
      this.selectedFile,
      {
        contentType:
          this.selectedFile.type,

        customMetadata: {
          ownerId:
            userId,

          purpose:
            "profile-avatar",
        },
      },
    );

    const photoUrl =
      await getDownloadURL(
        avatarReference,
      );

    return {
      photoUrl,
      photoPath,

      uploadedPath:
        photoPath,
    };
  },

  async deleteAvatarPath(
    photoPath,
  ) {
    if (
      !photoPath ||
      !this.currentUser ||
      !photoPath.startsWith(
        `user_avatars/${this.currentUser.uid}/`,
      )
    ) {
      return;
    }

    try {
      await deleteObject(
        ref(
          storage,
          photoPath,
        ),
      );
    } catch (error) {
      if (
        error?.code !==
        "storage/object-not-found"
      ) {
        console.warn(
          "Old avatar cleanup failed:",
          error,
        );
      }
    }
  },

  logProfileChanges(
    previousData,
    nextData,
  ) {
    if (
      typeof window.logActivity !==
      "function"
    ) {
      return;
    }

    if (
      nextData.name !==
      previousData.name
    ) {
      window.logActivity(
        "account",
        "fa-id-card",
        "al_name",
        "al_name_changed",
        nextData.name,
      );
    }

    if (
      nextData.bio !==
      previousData.bio
    ) {
      if (!nextData.bio) {
        window.logActivity(
          "account",
          "fa-eraser",
          "al_bio",
          "al_bio_removed",
          "",
        );
      } else {
        window.logActivity(
          "account",
          "fa-pen",
          "al_bio",
          "al_bio_changed_to",
          nextData.bio,
        );
      }
    }
  },

  async saveProfile() {
    if (
      this.isSaving ||
      !this.currentUser
    ) {
      return;
    }

    const formData =
      this.validateForm();

    if (!formData) {
      return;
    }

    const user =
      this.currentUser;

    const previousData = {
      ...this.originalData,
    };

    const previousPhotoUrl =
      this.currentPhotoUrl;

    const previousPhotoPath =
      this.currentPhotoPath;

    const previousAuthName =
      user.displayName ||
      "";

    const previousAuthPhoto =
      user.photoURL ||
      null;

    const revision =
      ++this.requestRevision;

    let uploadedPath = "";

    this.isSaving = true;

    this.hideFeedback();
    this.setBusy(true);

    this.setStatus(
      "saving",
      "edit_profile_status_saving",
    );

    try {
      const avatar =
        await this.uploadSelectedAvatar(
          user.uid,
        );

      uploadedPath =
        avatar.uploadedPath;

      await updateProfile(
        user,
        {
          displayName:
            formData.name,

          photoURL:
            avatar.photoUrl ||
            null,
        },
      );

      const batch =
        writeBatch(db);

      batch.set(
        doc(
          db,
          "users_profile",
          user.uid,
        ),
        {
          name:
            formData.name,

          website:
            formData.website,

          signature:
            formData.signature,

          bio:
            formData.bio,

          profileMotto:
            formData.profileMotto,

          interests:
            formData.interests,

          firstImpression:
            formData.firstImpression,

          // Gender is saved privately below; any old public copy is removed.
          gender:
            deleteField(),

          showSuggestions:
            formData.showSuggestions,

          photoUrl:
            avatar.photoUrl ||
            "",

          photoPath:
            avatar.photoPath ||
            "",

          lastUpdated:
            serverTimestamp(),
        },
        {
          merge: true,
        },
      );

      batch.set(
        doc(db, "users", user.uid, "private", "identity"),
        {
          gender: formData.gender,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      batch.set(
        doc(
          db,
          "home",
          user.uid,
        ),
        {
          displayName:
            formData.name,

          photoURL:
            avatar.photoUrl ||
            "",

          profileUpdatedAt:
            serverTimestamp(),
        },
        {
          merge: true,
        },
      );

      try {
        await batch.commit();
      } catch (error) {
        try {
          await updateProfile(
            user,
            {
              displayName:
                previousAuthName,

              photoURL:
                previousAuthPhoto,
            },
          );
        } catch (rollbackError) {
          console.warn(
            "Auth profile rollback failed:",
            rollbackError,
          );
        }

        throw error;
      }

      if (
        revision !==
          this.requestRevision ||
        this.currentUser?.uid !==
          user.uid
      ) {
        return;
      }

      this.currentPhotoUrl =
        avatar.photoUrl ||
        "";

      this.currentAuthPhotoUrl =
        avatar.photoUrl ||
        this.currentAuthPhotoUrl;

      this.currentPhotoPath =
        avatar.photoPath ||
        "";

      this.originalData = {
        name:
          formData.name,

        signature:
          formData.signature,

        website:
          formData.website,

        bio:
          formData.bio,

        profileMotto:
          formData.profileMotto,

        interests:
          [...formData.interests],

        firstImpression:
          { ...formData.firstImpression },

        gender:
          formData.gender,

        showSuggestions:
          formData.showSuggestions,
      };

      this.selectedFile = null;

      if (this.fileInput) {
        this.fileInput.value =
          "";
      }

      this.revokePreviewObjectUrl();

      this.updateAvatarImages(
        this.currentPhotoUrl ||
          DEFAULT_AVATAR,
        this.currentAuthPhotoUrl ||
          DEFAULT_AVATAR,
      );

      this.logProfileChanges(
        previousData,
        formData,
      );

      if (
        uploadedPath &&
        previousPhotoPath &&
        previousPhotoPath !==
          uploadedPath
      ) {
        void this.deleteAvatarPath(
          previousPhotoPath,
        );
      }

      this.showToast(
        "success",
        "edit_profile_toast_saved_title",
        "edit_profile_toast_saved_message",
      );
    } catch (error) {
      console.error(
        "Profile save failed:",
        error,
      );

      if (uploadedPath) {
        await this.deleteAvatarPath(
          uploadedPath,
        );
      }

      this.currentPhotoUrl =
        previousPhotoUrl;

      this.currentPhotoPath =
        previousPhotoPath;

      this.showFeedback(
        "edit_profile_error_save",
      );

      this.showToast(
        "error",
        "edit_profile_toast_error_title",
        "edit_profile_error_save",
      );
    } finally {
      if (
        revision ===
        this.requestRevision
      ) {
        this.isSaving = false;

        this.setBusy(false);
        this.updateDirtyState();
      }
    }
  },

  cacheElements(root) {
    this.root = root;

    this.form =
      root.querySelector(
        "#edit-profile-form",
      );

    this.saveButton =
      root.querySelector(
        "#edit-profile-save-button",
      );

    this.saveButtonCopy =
      this.saveButton
        ?.querySelector("span");

    this.saveStatus =
      root.querySelector(
        "#edit-profile-save-status",
      );

    this.saveStatusCopy =
      this.saveStatus
        ?.querySelector("span");

    this.avatarButton =
      root.querySelector(
        "#edit-profile-avatar-button",
      );

    this.changePhotoButton =
      root.querySelector(
        "#edit-profile-change-photo-button",
      );

    this.fileInput =
      root.querySelector(
        "#edit-profile-file-input",
      );

    this.avatarImage =
      root.querySelector(
        "#edit-profile-avatar",
      );

    this.editorAvatarImage =
      root.querySelector(
        "#edit-profile-editor-avatar",
      );

    this.completionValue =
      root.querySelector(
        "#edit-profile-completion-value",
      );

    this.completionProgress =
      root.querySelector(
        "#edit-profile-completion-progress",
      );

    this.completionFill =
      root.querySelector(
        "#edit-profile-completion-fill",
      );

    this.feedback =
      root.querySelector(
        "#edit-profile-feedback",
      );

    this.feedbackMessage =
      root.querySelector(
        "#edit-profile-feedback-message",
      );

    this.retryButton =
      root.querySelector(
        "#edit-profile-retry-button",
      );

    this.toast =
      root.querySelector(
        "#edit-profile-toast",
      );

    this.toastIcon =
      this.toast
        ?.querySelector(
          ".edit-profile-toast__icon",
        );

    this.toastTitle =
      root.querySelector(
        "#edit-profile-toast-title",
      );

    this.toastMessage =
      root.querySelector(
        "#edit-profile-toast-message",
      );

    this.toastClose =
      root.querySelector(
        "#edit-profile-toast-close",
      );

    this.announcer =
      root.querySelector(
        "#edit-profile-announcer",
      );

    this.nameInput =
      root.querySelector(
        "#inp-name",
      );

    this.nameCount =
      root.querySelector(
        "#edit-profile-name-count",
      );

    this.usernameInput =
      root.querySelector(
        "#inp-username",
      );

    this.signatureInput =
      root.querySelector(
        "#inp-signature",
      );

    this.signaturePicker =
      root.querySelector(
        "#edit-profile-signature-picker",
      );

    this.signatureDisplay =
      root.querySelector(
        "#edit-profile-signature-display",
      );

    this.signatureDrawer =
      root.querySelector(
        "#edit-profile-signature-drawer",
      );

    this.signatureBackdrop =
      root.querySelector(
        "#edit-profile-signature-backdrop",
      );

    this.signatureClose =
      root.querySelector(
        "#edit-profile-signature-close",
      );

    this.signatureOptions =
      Array.from(
        root.querySelectorAll(
          "[data-signature-value]",
        ),
      );

    this.websiteInput =
      root.querySelector(
        "#inp-website",
      );

    this.bioInput =
      root.querySelector(
        "#inp-bio",
      );

    this.bioCount =
      root.querySelector(
        "#edit-profile-bio-count",
      );

    this.interestInput =
      root.querySelector(
        "#inp-interest",
      );

    this.interestList =
      root.querySelector(
        "#edit-profile-interest-list",
      );

    this.interestCatalog =
      root.querySelector(
        "#edit-profile-interest-catalog",
      );

    this.addInterestButton =
      root.querySelector(
        "#edit-profile-add-interest",
      );

    this.genderInput =
      root.querySelector(
        "#inp-gender",
      );

    this.suggestionsInput =
      root.querySelector(
        "#inp-suggestions",
      );

    this.impressionTypeInputs =
      Array.from(
        root.querySelectorAll(
          'input[name="first-impression-type"]',
        ),
      );

    this.mottoInputs =
      Array.from(
        root.querySelectorAll(
          'input[name="profile-motto"]',
        ),
      );

    this.impressionInput =
      root.querySelector(
        "#inp-first-impression",
      );

    this.impressionCount =
      root.querySelector(
        "#edit-profile-impression-count",
      );

    this.impressionInputLabel =
      root.querySelector(
        "#edit-profile-impression-input-label",
      );

    this.impressionHelp =
      root.querySelector(
        "#edit-profile-impression-help",
      );

    this.editorTitle =
      root.querySelector(
        "#edit-profile-editor-title",
      );

    this.editorIcon =
      root.querySelector(
        "#edit-profile-editor-icon",
      );

    this.editorTargetButtons =
      Array.from(
        root.querySelectorAll(
          "[data-editor-target]",
        ),
      );

    this.editorPanels =
      Array.from(
        root.querySelectorAll(
          "[data-editor-panel]",
        ),
      );

    this.visibilityButton =
      root.querySelector(
        "#edit-profile-open-visibility",
      );

    this.previewName =
      root.querySelector(
        "#edit-profile-preview-name",
      );

    this.previewUsername =
      root.querySelector(
        "#edit-profile-preview-username",
      );

    this.previewSignature =
      root.querySelector(
        "#edit-profile-preview-signature",
      );

    this.previewBio =
      root.querySelector(
        "#edit-profile-preview-bio",
      );

    this.previewMotto =
      root.querySelector(
        "#edit-profile-preview-motto",
      );

    this.previewInterests =
      root.querySelector(
        "#edit-profile-preview-interests",
      );

    this.previewImpressionLabel =
      root.querySelector(
        "#edit-profile-preview-impression-label",
      );

    this.previewImpression =
      root.querySelector(
        "#edit-profile-preview-impression",
      );

    this.nameError =
      root.querySelector(
        "#edit-profile-name-error",
      );

    this.websiteError =
      root.querySelector(
        "#edit-profile-website-error",
      );
  },

  hasRequiredStructure() {
    return Boolean(
      this.root &&
      this.form &&
      this.saveButton &&
      this.saveStatus &&
      this.avatarButton &&
      this.changePhotoButton &&
      this.fileInput &&
      this.avatarImage &&
      this.editorAvatarImage &&
      this.completionValue &&
      this.completionProgress &&
      this.completionFill &&
      this.feedback &&
      this.feedbackMessage &&
      this.retryButton &&
      this.toast &&
      this.toastTitle &&
      this.toastMessage &&
      this.toastClose &&
      this.announcer &&
      this.nameInput &&
      this.nameCount &&
      this.usernameInput &&
      this.signatureInput &&
      this.signaturePicker &&
      this.signatureDisplay &&
      this.signatureDrawer &&
      this.signatureBackdrop &&
      this.signatureClose &&
      this.signatureOptions.length === 6 &&
      this.websiteInput &&
      this.bioInput &&
      this.bioCount &&
      this.interestInput &&
      this.interestList &&
      this.interestCatalog &&
      this.addInterestButton &&
      this.genderInput &&
      this.suggestionsInput &&
      this.impressionTypeInputs.length === 3 &&
      this.mottoInputs.length === 3 &&
      this.impressionInput &&
      this.impressionCount &&
      this.impressionInputLabel &&
      this.impressionHelp &&
      this.editorTitle &&
      this.editorIcon &&
      this.editorTargetButtons.length > 0 &&
      this.editorPanels.length === 6 &&
      this.visibilityButton &&
      this.previewName &&
      this.previewUsername &&
      this.previewSignature &&
      this.previewBio &&
      this.previewMotto &&
      this.previewInterests &&
      this.previewImpressionLabel &&
      this.previewImpression &&
      this.nameError &&
      this.websiteError
    );
  },

  bindEvents() {
    this.eventController =
      new AbortController();

    const { signal } =
      this.eventController;

    this.form.addEventListener(
      "submit",
      (event) => {
        event.preventDefault();

        void this.saveProfile();
      },
      {
        signal,
      },
    );

    const openFilePicker =
      () => {
        this.fileInput.click();
      };

    this.changePhotoButton
      .addEventListener(
        "click",
        openFilePicker,
        {
          signal,
        },
      );

    this.fileInput.addEventListener(
      "change",
      () => {
        const file =
          this.fileInput
            .files?.[0];

        if (file) {
          this.handleSelectedFile(
            file,
          );
        }
      },
      {
        signal,
      },
    );

    [
      this.nameInput,
      this.signatureInput,
      this.websiteInput,
      this.bioInput,
      this.impressionInput,
    ].forEach((input) => {
      input.addEventListener(
        "input",
        () => {
          this.clearFieldErrors();
          this.updatePreview();
          this.updateDirtyState();
        },
        {
          signal,
        },
      );
    });

    [
      this.genderInput,
      this.suggestionsInput,
      ...this.mottoInputs,
    ].forEach((input) => {
      input.addEventListener(
        "change",
        () => {
          this.updatePreview();
          this.updateDirtyState();
        },
        {
          signal,
        },
      );
    });

    this.signaturePicker.addEventListener(
      "click",
      () => this.openSignatureDrawer(),
      { signal },
    );

    [
      this.signatureBackdrop,
      this.signatureClose,
    ].forEach((button) => {
      button.addEventListener(
        "click",
        () => this.closeSignatureDrawer(),
        { signal },
      );
    });

    this.signatureOptions.forEach((option) => {
      option.addEventListener(
        "click",
        () => {
          this.setSignatureValue(option.dataset.signatureValue);
          this.closeSignatureDrawer();
        },
        { signal },
      );
    });

    document.addEventListener(
      "keydown",
      (event) => {
        if (
          event.key === "Escape" &&
          this.signatureDrawer?.classList.contains("is-open")
        ) {
          event.preventDefault();
          this.closeSignatureDrawer();
        }
      },
      { signal },
    );

    const editorScrollContainer = this.editorPanels[0]?.parentElement;
    let editorScrollFrame = null;

    editorScrollContainer?.addEventListener(
      "scroll",
      () => {
        if (Date.now() < this.editorScrollSyncSuspendedUntil) {
          return;
        }

        window.cancelAnimationFrame(editorScrollFrame);
        editorScrollFrame = window.requestAnimationFrame(() => {
          const marker = editorScrollContainer.scrollTop + 34;
          const visiblePanel = [...this.editorPanels]
            .reverse()
            .find((panel) => panel.offsetTop <= marker) || this.editorPanels[0];

          if (visiblePanel?.dataset.editorPanel !== this.activePanel) {
            this.setEditorPanel(visiblePanel.dataset.editorPanel, false);
          }
        });
      },
      { signal, passive: true },
    );

    this.editorTargetButtons.forEach((button) => {
      button.addEventListener(
        "click",
        () => {
          this.setEditorPanel(
            button.dataset.editorTarget,
            true,
          );
        },
        { signal },
      );
    });

    this.addInterestButton.addEventListener(
      "click",
      () => this.addInterest(),
      { signal },
    );

    this.interestInput.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Enter") {
          return;
        }

        event.preventDefault();
        this.addInterest();
      },
      { signal },
    );

    this.interestList.addEventListener(
      "click",
      (event) => {
        const button = event.target.closest("[data-remove-interest]");

        if (!button) {
          return;
        }

        this.removeInterest(Number(button.dataset.removeInterest));
      },
      { signal },
    );

    this.interestCatalog.addEventListener(
      "click",
      (event) => {
        const button = event.target.closest("[data-add-interest-value]");

        if (!button || button.disabled) {
          return;
        }

        this.addInterest(button.dataset.addInterestValue);
      },
      { signal },
    );

    this.impressionTypeInputs.forEach((input) => {
      input.addEventListener(
        "change",
        () => {
          this.updateImpressionControl();
          this.updatePreview();
          this.updateDirtyState();
        },
        { signal },
      );
    });

    this.visibilityButton.addEventListener(
      "click",
      () => {
        if (typeof window.openSettingsSubpage === "function") {
          void window.openSettingsSubpage(
            "visibility",
            "profile_content",
            this.visibilityButton,
          );
        } else if (typeof window.switchTab === "function") {
          window.switchTab(null, "visibility");
        }
      },
      { signal },
    );

    this.retryButton
      .addEventListener(
        "click",
        () => {
          if (this.currentUser) {
            void this.loadProfile(
              this.currentUser,
            );
          }
        },
        {
          signal,
        },
      );

    this.toastClose
      .addEventListener(
        "click",
        () => {
          this.hideToast();
        },
        {
          signal,
        },
      );
  },

  init() {
    const root =
      document.querySelector(
        ".edit-profile-settings",
      );

    if (!root) {
      return;
    }

    this.destroy();
    this.cacheElements(root);

    if (
      !this.hasRequiredStructure()
    ) {
      console.error(
        "Edit Profile page structure is incomplete.",
      );

      return;
    }

    this.translatePage();
    this.updateImpressionControl();
    const requestedPanel = sessionStorage.getItem("profile_editor_target");
    sessionStorage.removeItem("profile_editor_target");
    this.setEditorPanel(
      EDITOR_PANEL_META[requestedPanel] ? requestedPanel : "identity",
      Boolean(EDITOR_PANEL_META[requestedPanel]),
    );
    this.bindEvents();

    this.setBusy(true);

    this.setStatus(
      "loading",
      "edit_profile_status_loading",
    );

    this.authUnsubscribe =
      onAuthStateChanged(
        auth,
        (user) => {
          this.requestRevision += 1;

          this.currentUser = user;

          if (!user) {
            this.setBusy(false);

            this.showFeedback(
              "edit_profile_error_auth",
            );

            return;
          }

          void this.loadProfile(user);
        },
      );
  },

  destroy() {
    this.requestRevision += 1;

    this.eventController?.abort();
    this.eventController = null;

    this.authUnsubscribe?.();
    this.authUnsubscribe = null;

    window.clearTimeout(
      this.toastTimer,
    );

    window.clearTimeout(
      this.signatureDrawerTimer,
    );

    this.toastTimer = null;
    this.signatureDrawerTimer = null;

    this.revokePreviewObjectUrl();

    this.root = null;
    this.form = null;
    this.saveButton = null;
    this.saveButtonCopy = null;
    this.saveStatus = null;
    this.saveStatusCopy = null;
    this.avatarButton = null;
    this.changePhotoButton = null;
    this.fileInput = null;
    this.avatarImage = null;
    this.editorAvatarImage = null;
    this.completionValue = null;
    this.completionProgress = null;
    this.completionFill = null;
    this.feedback = null;
    this.feedbackMessage = null;
    this.retryButton = null;
    this.toast = null;
    this.toastIcon = null;
    this.toastTitle = null;
    this.toastMessage = null;
    this.toastClose = null;
    this.announcer = null;
    this.nameInput = null;
    this.nameCount = null;
    this.usernameInput = null;
    this.signatureInput = null;
    this.signaturePicker = null;
    this.signatureDisplay = null;
    this.signatureDrawer = null;
    this.signatureBackdrop = null;
    this.signatureClose = null;
    this.signatureOptions = [];
    this.websiteInput = null;
    this.bioInput = null;
    this.bioCount = null;
    this.interestInput = null;
    this.interestList = null;
    this.interestCatalog = null;
    this.addInterestButton = null;
    this.genderInput = null;
    this.suggestionsInput = null;
    this.impressionTypeInputs = [];
    this.mottoInputs = [];
    this.impressionInput = null;
    this.impressionCount = null;
    this.impressionInputLabel = null;
    this.impressionHelp = null;
    this.editorTitle = null;
    this.editorIcon = null;
    this.editorTargetButtons = [];
    this.editorPanels = [];
    this.visibilityButton = null;
    this.previewName = null;
    this.previewUsername = null;
    this.previewSignature = null;
    this.previewBio = null;
    this.previewMotto = null;
    this.previewInterests = null;
    this.previewImpressionLabel = null;
    this.previewImpression = null;
    this.nameError = null;
    this.websiteError = null;

    this.currentUser = null;
    this.originalData = null;
    this.selectedFile = null;
    this.currentPhotoUrl = "";
    this.currentAuthPhotoUrl = "";
    this.currentPhotoPath = "";
    this.currentUsername = "";
    this.interests = [];
    this.activePanel = "identity";
    this.editorScrollSyncSuspendedUntil = 0;
    this.isBusy = true;
    this.isSaving = false;
  },
};

export function initProfileEdit() {
  EditProfilePage.init();
}

export function destroyProfileEdit() {
  EditProfilePage.destroy();
}

export function saveProfileChanges() {
  return EditProfilePage
    .saveProfile();
}

export function triggerUpload() {
  EditProfilePage
    .fileInput
    ?.click();
}

export function openProfileEditorPanel(panelName = "identity") {
  const panel = EDITOR_PANEL_META[panelName] ? panelName : "identity";
  EditProfilePage.setEditorPanel(panel, true);
}

window.initProfileEdit =
  initProfileEdit;

window.destroyProfileEdit =
  destroyProfileEdit;

window.saveProfileChanges =
  saveProfileChanges;

window.triggerUpload =
  triggerUpload;

window.openProfileEditorPanel =
  openProfileEditorPanel;
