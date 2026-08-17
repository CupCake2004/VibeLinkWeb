import {
  app,
  auth,
  db,
} from "../../../login/firebase-config.js";

import {
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

import {
  getFunctions,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

import {
  doc,
  onSnapshot,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

import {
  getStoredSecuritySessionContext,
  preloadTrustedDevices,
  readPreloadedTrustedDevices,
  SECURITY_PRELOAD_MAX_AGE_MS,
  setSecuritySessionReplacementInProgress,
  syncSecuritySession,
  updatePreloadedTrustedDevices,
} from "../../../security_alerts.bootstrap.js";

import {
  prepareRememberedDeviceRuntime,
  registerRememberedDevice,
} from "../../../remembered_device.runtime.js";

const TRUSTED_DEVICES_REGION =
  "us-central1";

const TRUSTED_DEVICES_TOAST_DURATION_MS =
  4600;

const TRUSTED_DEVICES_DIALOG_MODES =
  Object.freeze({
    TRUST: "trust",
    REMOVE: "remove",
    REMOVE_ALL: "remove_all",
  });

const functions = getFunctions(
  app,
  TRUSTED_DEVICES_REGION,
);

const removeTrustedDeviceRuntime =
  httpsCallable(
    functions,
    "removeTrustedDevice",
  );

const removeAllTrustedDevicesRuntime =
  httpsCallable(
    functions,
    "removeAllTrustedDevices",
  );

const TrustedDevicesPage = {
  root: null,
  currentUser: null,
  currentSessionId: "",
  currentInstallationId: "",
  report: null,
  elements: {},
  eventController: null,
  authUnsubscribe: null,
  trustStateUnsubscribe: null,
  realtimeUid: "",
  trustedDevicesRevision: null,
  toastTimer: null,
  requestRevision: 0,
  isLoading: false,
  hasLoaded: false,
  isSubmitting: false,
  dialogMode: "",
  dialogTargetInstallationId: "",
  lastFocusedElement: null,
  lastLoadedAt: 0,

  getTranslation(key) {
    return (
      window.LanguageProvider
        ?.getText?.(key) ||
      key
    );
  },

  formatTranslation(
    key,
    replacements = {},
  ) {
    let text =
      this.getTranslation(key);

    Object.entries(
      replacements,
    ).forEach(
      ([name, value]) => {
        text = text.replaceAll(
          `{${name}}`,
          String(value),
        );
      },
    );

    return text;
  },

  getLanguage() {
    return (
      document
        .documentElement
        .lang ||
      navigator.language ||
      "en"
    );
  },

  translatePage() {
    window.LanguageProvider
      ?.translatePage?.();

    if (!this.root) {
      return;
    }

    this.root
      .querySelectorAll(
        "[data-i18n]",
      )
      .forEach(
        (element) => {
          element.textContent =
            this.getTranslation(
              element
                .dataset
                .i18n,
            );
        },
      );

    this.root
      .querySelectorAll(
        "[data-i18n-aria-label]",
      )
      .forEach(
        (element) => {
          element.setAttribute(
            "aria-label",
            this.getTranslation(
              element
                .dataset
                .i18nAriaLabel,
            ),
          );
        },
      );

    this.root
      .querySelectorAll(
        "[data-i18n-placeholder]",
      )
      .forEach(
        (element) => {
          element.setAttribute(
            "placeholder",
            this.getTranslation(
              element
                .dataset
                .i18nPlaceholder,
            ),
          );
        },
      );

    this.updatePasswordToggle();

    if (
      this.report &&
      !this.report
        .account
        .isAnonymous
    ) {
      this.renderReport();
    }

    if (this.dialogMode) {
      this.renderDialogContent();
    }
  },

  cacheElements() {
    this.elements = {
      infoWrapper:
        this.root
          .querySelector(
            ".trusted-devices__info-wrapper",
          ),

      infoButton:
        this.root
          .querySelector(
            "#trusted-devices-info-button",
          ),

      loading:
        this.root
          .querySelector(
            "#trusted-devices-loading",
          ),

      errorState:
        this.root
          .querySelector(
            "#trusted-devices-error-state",
          ),

      retryButton:
        this.root
          .querySelector(
            "#trusted-devices-retry",
          ),

      guestState:
        this.root
          .querySelector(
            "#trusted-devices-guest-state",
          ),

      saveAccountButton:
        this.root
          .querySelector(
            "#trusted-devices-save-account",
          ),

      content:
        this.root
          .querySelector(
            "#trusted-devices-content",
          ),

      refreshButton:
        this.root
          .querySelector(
            "#trusted-devices-refresh",
          ),

      trustedCount:
        this.root
          .querySelector(
            "#trusted-devices-count",
          ),

      countDescription:
        this.root
          .querySelector(
            "#trusted-devices-count-description",
          ),

      currentCard:
        this.root
          .querySelector(
            "#trusted-devices-current-card",
          ),

      currentStatus:
        this.root
          .querySelector(
            "#trusted-devices-current-status",
          ),

      currentIcon:
        this.root
          .querySelector(
            "#trusted-devices-current-icon",
          ),

      currentName:
        this.root
          .querySelector(
            "#trusted-devices-current-name",
          ),

      currentType:
        this.root
          .querySelector(
            "#trusted-devices-current-type",
          ),

      currentLastActive:
        this.root
          .querySelector(
            "#trusted-devices-current-last-active",
          ),

      currentTrustedSince:
        this.root
          .querySelector(
            "#trusted-devices-current-trusted-since",
          ),

      currentHelp:
        this.root
          .querySelector(
            "#trusted-devices-current-help",
          ),

      currentAction:
        this.root
          .querySelector(
            "#trusted-devices-current-action",
          ),

      listCount:
        this.root
          .querySelector(
            "#trusted-devices-list-count",
          ),

      deviceGrid:
        this.root
          .querySelector(
            "#trusted-devices-grid",
          ),

      emptyState:
        this.root
          .querySelector(
            "#trusted-devices-empty",
          ),

      removeAllPanel:
        this.root
          .querySelector(
            "#trusted-devices-remove-all-panel",
          ),

      openRemoveAllButton:
        this.root
          .querySelector(
            "#trusted-devices-open-remove-all",
          ),

      cardTemplate:
        this.root
          .querySelector(
            "#trusted-devices-card-template",
          ),

      dialog:
        this.root
          .querySelector(
            "#trusted-devices-dialog",
          ),

      dialogPanel:
        this.root
          .querySelector(
            ".trusted-devices-dialog__panel",
          ),

      dialogIcon:
        this.root
          .querySelector(
            "#trusted-devices-dialog-icon i",
          ),

      dialogEyebrow:
        this.root
          .querySelector(
            "#trusted-devices-dialog-eyebrow",
          ),

      dialogTitle:
        this.root
          .querySelector(
            "#trusted-devices-dialog-title",
          ),

      dialogDescription:
        this.root
          .querySelector(
            "#trusted-devices-dialog-description",
          ),

      dialogForm:
        this.root
          .querySelector(
            "#trusted-devices-dialog-form",
          ),

      passwordField:
        this.root
          .querySelector(
            "#trusted-devices-password-field",
          ),

      passwordInput:
        this.root
          .querySelector(
            "#trusted-devices-password",
          ),

      passwordToggle:
        this.root
          .querySelector(
            "#trusted-devices-password-toggle",
          ),

      dialogError:
        this.root
          .querySelector(
            "#trusted-devices-dialog-error",
          ),

      dialogCancel:
        this.root
          .querySelector(
            "#trusted-devices-dialog-cancel",
          ),

      dialogConfirm:
        this.root
          .querySelector(
            "#trusted-devices-dialog-confirm",
          ),

      dialogConfirmLabel:
        this.root
          .querySelector(
            "#trusted-devices-dialog-confirm .trusted-devices__button-label",
          ),

      toast:
        this.root
          .querySelector(
            "#trusted-devices-toast",
          ),

      toastMessage:
        this.root
          .querySelector(
            "#trusted-devices-toast-message",
          ),
    };
  },

  preserveToastThemeVariables() {
    if (
      !this.root ||
      !this.elements.toast
    ) {
      return;
    }

    const computedStyle =
      window.getComputedStyle(
        this.root,
      );

    const variableNames = [
      "--trusted-surface",
      "--trusted-text",
      "--trusted-muted",
      "--trusted-accent",
      "--trusted-success",
      "--trusted-danger",
      "--trusted-border",
    ];

    variableNames.forEach(
      (name) => {
        const value =
          computedStyle
            .getPropertyValue(name)
            .trim();

        if (value) {
          this.elements
            .toast
            .style
            .setProperty(
              name,
              value,
            );
        }
      },
    );
  },

  bindEvents() {
    this.eventController
      ?.abort();

    this.eventController =
      new AbortController();

    const {
      signal,
    } = this.eventController;

    this.elements
      .infoButton
      ?.addEventListener(
        "click",

        () => {
          const isOpen =
            !this.elements
              .infoWrapper
              ?.classList
              .contains(
                "is-open",
              );

          this.setInfoOpen(
            isOpen,
          );
        },

        {
          signal,
        },
      );

    this.elements
      .retryButton
      ?.addEventListener(
        "click",

        () => {
          void this
            .loadTrustedDevices({
              force: true,
            });
        },

        {
          signal,
        },
      );

    this.elements
      .refreshButton
      ?.addEventListener(
        "click",

        () => {
          void this
            .loadTrustedDevices({
              force: true,
              preserveContent:
                true,
            });
        },

        {
          signal,
        },
      );

    this.elements
      .saveAccountButton
      ?.addEventListener(
        "click",

        () => {
          void this
            .openSaveAccountPage();
        },

        {
          signal,
        },
      );

    this.elements
      .currentAction
      ?.addEventListener(
        "click",

        () => {
          this.handleCurrentDeviceAction();
        },

        {
          signal,
        },
      );

    this.elements
      .deviceGrid
      ?.addEventListener(
        "click",

        (event) => {
          this.handleDeviceGridAction(
            event,
          );
        },

        {
          signal,
        },
      );

    this.elements
      .openRemoveAllButton
      ?.addEventListener(
        "click",

        () => {
          this.openDialog(
            TRUSTED_DEVICES_DIALOG_MODES
              .REMOVE_ALL,
          );
        },

        {
          signal,
        },
      );

    this.root
      .querySelectorAll(
        "[data-dialog-close]",
      )
      .forEach(
        (element) => {
          element
            .addEventListener(
              "click",

              () => {
                this.closeDialog();
              },

              {
                signal,
              },
            );
        },
      );

    this.elements
      .dialogForm
      ?.addEventListener(
        "submit",

        (event) => {
          event.preventDefault();

          void this
            .handleDialogSubmit();
        },

        {
          signal,
        },
      );

    this.elements
      .passwordToggle
      ?.addEventListener(
        "click",

        () => {
          this.togglePasswordVisibility();
        },

        {
          signal,
        },
      );

    this.elements
      .passwordInput
      ?.addEventListener(
        "input",

        () => {
          this.clearDialogError();
        },

        {
          signal,
        },
      );

    document.addEventListener(
      "click",

      (event) => {
        if (
          this.elements
            .infoWrapper &&
          !this.elements
            .infoWrapper
            .contains(
              event.target,
            )
        ) {
          this.setInfoOpen(
            false,
          );
        }
      },

      {
        signal,
      },
    );

    document.addEventListener(
      "keydown",

      (event) => {
        this.handleDocumentKeydown(
          event,
        );
      },

      {
        signal,
      },
    );

    window.addEventListener(
      "vibelink:language-changed",

      () => {
        this.translatePage();
      },

      {
        signal,
      },
    );

    window.addEventListener(
      "vibelink:security-session-synchronized",

      (event) => {
        const sessionId =
          String(
            event
              .detail
              ?.sessionId ||
            "",
          );

        const installationId =
          String(
            event
              .detail
              ?.installationId ||
            "",
          );

        if (
          !this.currentUser
            ?.uid ||
          !sessionId ||
          !installationId
        ) {
          return;
        }

        if (
          sessionId ===
            this.currentSessionId &&
          installationId ===
            this.currentInstallationId
        ) {
          return;
        }

        this.currentSessionId =
          sessionId;

        this.currentInstallationId =
          installationId;

        if (this.isSubmitting) {
          return;
        }

        void this
          .loadTrustedDevices({
            force: true,
            preserveContent:
              this.hasLoaded,
          });
      },

      {
        signal,
      },
    );

    window.addEventListener(
      "vibelink:settings-subpage-resumed",

      (event) => {
        if (
          event.detail?.moduleName !==
          "trusted_devices"
        ) {
          return;
        }

        this.refreshIfStale();
      },

      {
        signal,
      },
    );

    window.addEventListener(
      "focus",

      () => {
        this.refreshIfStale();
      },

      {
        signal,
      },
    );

    document.addEventListener(
      "visibilitychange",

      () => {
        if (
          document.visibilityState ===
          "visible"
        ) {
          this.refreshIfStale();
        }
      },

      {
        signal,
      },
    );
  },

  setInfoOpen(isOpen) {
    this.elements
      .infoWrapper
      ?.classList
      .toggle(
        "is-open",
        isOpen,
      );

    this.elements
      .infoButton
      ?.setAttribute(
        "aria-expanded",
        String(isOpen),
      );
  },

  setPageState(
    state,
    options = {},
  ) {
    const isLoading =
      state === "loading";

    const isError =
      state === "error";

    const isGuest =
      state === "guest";

    const isContent =
      state === "content";

    const preserveContent =
      Boolean(
        options
          .preserveContent,
      );

    this.root
      ?.classList
      .toggle(
        "is-loading",
        isLoading,
      );

    this.root
      ?.setAttribute(
        "aria-busy",
        String(isLoading),
      );

    if (
      this.elements.loading
    ) {
      this.elements
        .loading
        .hidden =
        !isLoading ||
        preserveContent;
    }

    if (
      this.elements.errorState
    ) {
      this.elements
        .errorState
        .hidden =
        !isError;
    }

    if (
      this.elements.guestState
    ) {
      this.elements
        .guestState
        .hidden =
        !isGuest;
    }

    if (
      this.elements.content
    ) {
      this.elements
        .content
        .hidden =
        !(
          isContent ||
          preserveContent
        );
    }
  },

  inferDeviceType(
    value = {},
  ) {
    const explicitType =
      String(
        value.deviceType ||
        "",
      )
        .trim()
        .toLowerCase();

    if (
      [
        "desktop",
        "mobile",
        "tablet",
      ].includes(
        explicitType,
      )
    ) {
      return explicitType;
    }

    const platform = [
      value.browser,
      value.operatingSystem,
      value.operatingSystemVersion,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    if (
      /\b(ipad|tablet)\b/.test(
        platform,
      )
    ) {
      return "tablet";
    }

    if (
      /\b(android|iphone|ios|mobile)\b/.test(
        platform,
      )
    ) {
      return "mobile";
    }

    if (
      /\b(windows|macos|mac os|linux|chrome os|cros)\b/.test(
        platform,
      )
    ) {
      return "desktop";
    }

    return "unknown";
  },

  normalizeDevice(
    value = {},
  ) {
    const deviceType =
      this.inferDeviceType(
        value,
      );

    return {
      installationId:
        String(
          value
            .installationId ||
          "",
        ),

      browser:
        String(
          value.browser ||
          "",
        ),

      browserVersion:
        String(
          value
            .browserVersion ||
          "",
        ),

      operatingSystem:
        String(
          value
            .operatingSystem ||
          "",
        ),

      operatingSystemVersion:
        String(
          value
            .operatingSystemVersion ||
          "",
        ),

      deviceType,

      trusted:
        Boolean(
          value.trusted,
        ),

      isCurrent:
        Boolean(
          value.isCurrent,
        ),

      recognized:
        Boolean(
          value.recognized,
        ),

      reported:
        Boolean(
          value.reported,
        ),

      firstSeenAt:
        value.firstSeenAt ||
        null,

      lastSeenAt:
        value.lastSeenAt ||
        null,

      trustedAt:
        value.trustedAt ||
        null,

      rememberedSignInEnabled:
        Boolean(
          value
            .rememberedSignInEnabled,
        ),

      rememberedCredentialCount:
        Math.max(
          0,
          Number(
            value
              .rememberedCredentialCount ||
            0,
          ),
        ),

      rememberedCredentialExpiresAt:
        value
          .rememberedCredentialExpiresAt ||
        null,
    };
  },

  normalizeReport(
    value = {},
  ) {
    const account =
      value.account || {};

    const currentDevice =
      value.currentDevice
        ? this.normalizeDevice(
            value.currentDevice,
          )
        : null;

    const trustedDevices =
      (
        Array.isArray(
          value.trustedDevices,
        )
          ? value.trustedDevices
          : []
      )
        .map(
          (device) =>
            this.normalizeDevice(
              device,
            ),
        )
        .filter(
          (device) =>
            device.trusted &&
            device.installationId,
        );

    return {
      account: {
        isAnonymous:
          Boolean(
            account
              .isAnonymous,
          ),

        canManageTrustedDevices:
          Boolean(
            account
              .canManageTrustedDevices,
          ),
      },

      currentDevice,
      trustedDevices,

      trustedDeviceCount:
        trustedDevices.length,

      generatedAt:
        value.generatedAt ||
        new Date()
          .toISOString(),
    };
  },

  persistCurrentReport() {
    if (
      !this.currentUser?.uid ||
      !this.report
    ) {
      return;
    }

    this.report.trustedDeviceCount =
      this.report.trustedDevices.length;

    this.report.generatedAt =
      new Date().toISOString();

    this.lastLoadedAt = Date.now();

    updatePreloadedTrustedDevices(
      this.currentUser.uid,
      this.report,
    );
  },

  applyTrustedDevice(deviceValue) {
    if (!this.report) {
      return false;
    }

    const device =
      this.normalizeDevice(
        deviceValue,
      );

    if (
      !device.installationId ||
      !device.trusted
    ) {
      return false;
    }

    if (
      this.report.currentDevice
        ?.installationId ===
      device.installationId
    ) {
      this.report.currentDevice = {
        ...device,
        isCurrent: true,
      };
    }

    this.report.trustedDevices = [
      ...this.report.trustedDevices.filter(
        (entry) =>
          entry.installationId !==
          device.installationId,
      ),
      device,
    ];

    this.persistCurrentReport();
    this.renderReport();
    return true;
  },

  applyRemovedDeviceTrust(
    installationId,
  ) {
    if (
      !this.report ||
      !installationId
    ) {
      return;
    }

    this.report.trustedDevices =
      this.report.trustedDevices.filter(
        (device) =>
          device.installationId !==
          installationId,
      );

    if (
      this.report.currentDevice
        ?.installationId ===
      installationId
    ) {
      this.report.currentDevice = {
        ...this.report.currentDevice,
        trusted: false,
        trustedAt: null,
        rememberedSignInEnabled: false,
        rememberedCredentialCount: 0,
        rememberedCredentialExpiresAt: null,
      };
    }

    this.persistCurrentReport();
    this.renderReport();
  },

  applyRemovedAllDeviceTrust() {
    if (!this.report) {
      return;
    }

    this.report.trustedDevices = [];

    if (this.report.currentDevice) {
      this.report.currentDevice = {
        ...this.report.currentDevice,
        trusted: false,
        trustedAt: null,
        rememberedSignInEnabled: false,
        rememberedCredentialCount: 0,
        rememberedCredentialExpiresAt: null,
      };
    }

    this.persistCurrentReport();
    this.renderReport();
  },

  refreshIfStale() {
    if (
      !this.currentUser ||
      this.isLoading ||
      Date.now() -
        this.lastLoadedAt <
        SECURITY_PRELOAD_MAX_AGE_MS
    ) {
      return;
    }

    void this.loadTrustedDevices({
      force: true,
      preserveContent:
        this.hasLoaded,
    });
  },

  stopRealtimeTrustState() {
    this.trustStateUnsubscribe
      ?.();

    this.trustStateUnsubscribe =
      null;

    this.realtimeUid = "";
    this.trustedDevicesRevision =
      null;
  },

  startRealtimeTrustState(user) {
    if (
      this.trustStateUnsubscribe &&
      this.realtimeUid ===
        user?.uid
    ) {
      return;
    }

    this.stopRealtimeTrustState();

    if (
      !user?.uid ||
      user.isAnonymous
    ) {
      return;
    }

    this.realtimeUid = user.uid;

    this.trustStateUnsubscribe =
      onSnapshot(
        doc(
          db,
          "user_security_alerts",
          user.uid,
        ),

        (snapshot) => {
          if (
            this.currentUser
              ?.uid !==
            user.uid
          ) {
            return;
          }

          const revision =
            Number(
              snapshot.data()
                ?.trustedDevicesRevision ||
              0,
            );

          if (
            !Number.isFinite(
              revision,
            )
          ) {
            return;
          }

          const previousRevision =
            this.trustedDevicesRevision;

          this.trustedDevicesRevision =
            revision;

          if (
            previousRevision === null ||
            previousRevision ===
              revision
          ) {
            return;
          }

          void this
            .loadTrustedDevices({
              force: true,
              preserveContent:
                this.hasLoaded,
            });
        },

        (error) => {
          console.warn(
            "Trusted device changes could not be synchronized in realtime.",
            error,
          );

          this.stopRealtimeTrustState();
        },
      );
  },

  resolveSessionContext(
    user,
  ) {
    const storedContext =
      getStoredSecuritySessionContext(
        user,
      );

    const sessionId =
      String(
        storedContext
          .sessionId ||
        "",
      );

    const installationId =
      String(
        storedContext
          .installationId ||
        "",
      );

    if (
      !sessionId ||
      !installationId
    ) {
      throw new Error(
        "TRUSTED_DEVICES_SESSION_CONTEXT_MISSING",
      );
    }

    this.currentSessionId =
      sessionId;

    this.currentInstallationId =
      installationId;

    return {
      currentSessionId:
        sessionId,

      installationId,
    };
  },

  restorePreloadedReport(user) {
    const preloadedReport =
      readPreloadedTrustedDevices(
        user?.uid || "",
      );

    if (!preloadedReport) {
      return false;
    }

    const storedContext =
      getStoredSecuritySessionContext(
        user,
      );

    this.currentSessionId =
      String(
        storedContext.sessionId ||
        "",
      );

    this.currentInstallationId =
      String(
        storedContext.installationId ||
        "",
      );

    this.report =
      this.normalizeReport(
        preloadedReport,
      );

    this.renderReport();
    this.hasLoaded = true;
    this.lastLoadedAt = Date.now();
    this.setPageState("content");
    return true;
  },

  async loadTrustedDevices(
    options = {},
  ) {
    if (
      this.isLoading
    ) {
      return;
    }

    const user =
      auth.currentUser;

    if (!user) {
      this.currentUser =
        null;

      this.report =
        null;

      this.setPageState(
        "error",
      );

      return;
    }

    const revision =
      ++this.requestRevision;

    const preserveContent =
      Boolean(
        options
          .preserveContent &&
        this.hasLoaded,
      );

    this.currentUser =
      user;

    this.isLoading =
      true;

    this.setPageState(
      "loading",

      {
        preserveContent,
      },
    );

    this.root
      ?.classList
      .toggle(
        "is-refreshing",
        preserveContent,
      );

    if (
      this.elements
        .refreshButton
    ) {
      this.elements
        .refreshButton
        .disabled =
        true;
    }

    try {
      if (
        user.isAnonymous
      ) {
        if (
          revision !==
            this.requestRevision ||
          !this.root
        ) {
          return;
        }

        this.currentSessionId =
          "";

        this.currentInstallationId =
          "";

        this.report =
          this.normalizeReport({
            account: {
              isAnonymous:
                true,

              canManageTrustedDevices:
                false,
            },
          });

        this.hasLoaded =
          true;

        this.setPageState(
          "guest",
        );

        return;
      }

      const sessionContext =
        this.resolveSessionContext(
          user,
        );

      const report =
        await preloadTrustedDevices(
          user,
          sessionContext,
          {
            force: Boolean(
              options.force,
            ),
          },
        );

      if (!report) {
        throw new Error(
          "TRUSTED_DEVICES_REPORT_MISSING",
        );
      }

      if (
        revision !==
          this.requestRevision ||
        !this.root
      ) {
        return;
      }

      this.report =
        this.normalizeReport(
          report,
        );

      this.renderReport();

      this.hasLoaded =
        true;

      this.lastLoadedAt =
        Date.now();

      this.setPageState(
        this.report
          .account
          .isAnonymous
          ? "guest"
          : "content",
      );
    } catch (error) {
      if (
        revision !==
          this.requestRevision ||
        !this.root
      ) {
        return;
      }

      console.error(
        "Trusted devices could not be loaded.",
        error,
      );

      if (preserveContent) {
        this.setPageState(
          "content",
        );

        this.showToast(
          "trusted_devices_load_error_toast",
          true,
        );
      } else {
        this.setPageState(
          "error",
        );
      }
    } finally {
      if (
        revision ===
        this.requestRevision
      ) {
        this.isLoading =
          false;

        this.root
          ?.classList
          .remove(
            "is-refreshing",
          );

        this.root
          ?.setAttribute(
            "aria-busy",
            "false",
          );

        if (
          this.elements
            .refreshButton
        ) {
          this.elements
            .refreshButton
            .disabled =
            false;
        }
      }
    }
  },

  renderReport() {
    if (
      !this.report ||
      !this.root
    ) {
      return;
    }

    this.renderSummary();
    this.renderCurrentDevice();
    this.renderTrustedDeviceGrid();
  },

  renderSummary() {
    const count =
      this.report
        .trustedDevices
        .length;

    const countKey =
      count === 0
        ? "trusted_devices_count_zero"
        : count === 1
          ? "trusted_devices_count_one"
          : "trusted_devices_count_multiple";

    if (
      this.elements
        .trustedCount
    ) {
      this.elements
        .trustedCount
        .textContent =
        String(count);
    }

    if (
      this.elements
        .countDescription
    ) {
      this.elements
        .countDescription
        .textContent =
        this.formatTranslation(
          countKey,

          {
            count,
          },
        );

      this.elements
        .countDescription
        .dataset
        .i18n =
        countKey;
    }

    if (
      this.elements
        .removeAllPanel
    ) {
      this.elements
        .removeAllPanel
        .hidden =
        count < 2;
    }
  },

  renderCurrentDevice() {
    const device =
      this.report
        .currentDevice;

    const canManage =
      this.report
        .account
        .canManageTrustedDevices;

    if (!device) {
      this.renderUnavailableCurrentDevice();
      return;
    }

    const isTrusted =
      device.trusted;

    const isRemembered =
      device
        .rememberedSignInEnabled;

    const statusKey =
      isTrusted
        ? "trusted_devices_status_trusted"
        : "trusted_devices_status_not_trusted";

    const deviceTypeKey =
      this.getDeviceTypeTranslationKey(
        device.deviceType,
      );

    const helpKey =
      device.reported
        ? "trusted_devices_current_reported_help"
        : isRemembered
          ? "trusted_devices_current_remembered_help"
          : isTrusted
            ? "trusted_devices_current_upgrade_help"
            : canManage
              ? "trusted_devices_current_untrusted_help"
              : "trusted_devices_current_unavailable_help";

    const actionKey =
      isRemembered
        ? "trusted_devices_remove_current_button"
        : "trusted_devices_enable_secure_signin_button";

    const statusLabel =
      this.elements
        .currentStatus
        ?.querySelector(
          "span",
        );

    const actionIcon =
      this.elements
        .currentAction
        ?.querySelector(
          "i",
        );

    const actionLabel =
      this.elements
        .currentAction
        ?.querySelector(
          "span",
        );

    const helpLabel =
      this.elements
        .currentHelp
        ?.querySelector(
          "span",
        );

    this.elements
      .currentCard
      ?.classList
      .toggle(
        "is-trusted",
        isTrusted,
      );

    this.elements
      .currentStatus
      ?.classList
      .toggle(
        "is-trusted",
        isTrusted,
      );

    this.elements
      .currentStatus
      ?.classList
      .toggle(
        "is-untrusted",
        !isTrusted,
      );

    if (statusLabel) {
      statusLabel.dataset.i18n =
        statusKey;

      statusLabel.textContent =
        this.getTranslation(
          statusKey,
        );
    }

    if (
      this.elements
        .currentIcon
    ) {
      this.elements
        .currentIcon
        .className =
        this.getDeviceIconClass(
          device.deviceType,
        );
    }

    if (
      this.elements
        .currentName
    ) {
      this.elements
        .currentName
        .textContent =
        this.formatDeviceTitle(
          device,
        );
    }

    if (
      this.elements
        .currentType
    ) {
      this.elements
        .currentType
        .dataset
        .i18n =
        deviceTypeKey;

      this.elements
        .currentType
        .textContent =
        this.getTranslation(
          deviceTypeKey,
        );
    }

    if (
      this.elements
        .currentLastActive
    ) {
      this.elements
        .currentLastActive
        .textContent =
        this.formatDateTime(
          device.lastSeenAt,
        );
    }

    if (
      this.elements
        .currentTrustedSince
    ) {
      this.elements
        .currentTrustedSince
        .textContent =
        isTrusted
          ? this.formatDateTime(
              device.trustedAt,
            )
          : this.getTranslation(
              "trusted_devices_not_trusted_value",
            );
    }

    if (helpLabel) {
      helpLabel.dataset.i18n =
        helpKey;

      helpLabel.textContent =
        this.getTranslation(
          helpKey,
        );
    }

    if (
      this.elements
        .currentAction
    ) {
      this.elements
        .currentAction
        .disabled =
        !canManage ||
        device.reported ||
        this.isSubmitting;

      this.elements
        .currentAction
        .classList
        .toggle(
          "trusted-devices__button--primary",
          !isRemembered,
        );

      this.elements
        .currentAction
        .classList
        .toggle(
          "trusted-devices__button--danger-quiet",
          isRemembered,
        );
    }

    if (actionIcon) {
      actionIcon.className =
        isRemembered
          ? "fa-solid fa-shield-halved"
          : "fa-solid fa-fingerprint";
    }

    if (actionLabel) {
      actionLabel.dataset.i18n =
        actionKey;

      actionLabel.textContent =
        this.getTranslation(
          actionKey,
        );
    }
  },

  renderUnavailableCurrentDevice() {
    const statusLabel =
      this.elements
        .currentStatus
        ?.querySelector(
          "span",
        );

    const helpLabel =
      this.elements
        .currentHelp
        ?.querySelector(
          "span",
        );

    this.elements
      .currentCard
      ?.classList
      .remove(
        "is-trusted",
      );

    this.elements
      .currentStatus
      ?.classList
      .remove(
        "is-trusted",
        "is-untrusted",
      );

    if (statusLabel) {
      statusLabel.dataset.i18n =
        "trusted_devices_status_unavailable";

      statusLabel.textContent =
        this.getTranslation(
          "trusted_devices_status_unavailable",
        );
    }

    if (
      this.elements
        .currentIcon
    ) {
      this.elements
        .currentIcon
        .className =
        "fa-solid fa-circle-question";
    }

    if (
      this.elements
        .currentName
    ) {
      this.elements
        .currentName
        .textContent =
        this.getTranslation(
          "trusted_devices_current_unavailable_title",
        );
    }

    if (
      this.elements
        .currentType
    ) {
      this.elements
        .currentType
        .dataset
        .i18n =
        "trusted_devices_current_unavailable_desc";

      this.elements
        .currentType
        .textContent =
        this.getTranslation(
          "trusted_devices_current_unavailable_desc",
        );
    }

    if (
      this.elements
        .currentLastActive
    ) {
      this.elements
        .currentLastActive
        .textContent =
        "—";
    }

    if (
      this.elements
        .currentTrustedSince
    ) {
      this.elements
        .currentTrustedSince
        .textContent =
        "—";
    }

    if (helpLabel) {
      helpLabel.dataset.i18n =
        "trusted_devices_current_unavailable_help";

      helpLabel.textContent =
        this.getTranslation(
          "trusted_devices_current_unavailable_help",
        );
    }

    if (
      this.elements
        .currentAction
    ) {
      this.elements
        .currentAction
        .disabled =
        true;
    }
  },

  renderTrustedDeviceGrid() {
    if (
      !this.elements
        .deviceGrid ||
      !this.elements
        .cardTemplate
    ) {
      return;
    }

    const currentInstallationId =
      String(
        this.report
          .currentDevice
          ?.installationId ||
        "",
      );

    const otherDevices =
      this.report
        .trustedDevices
        .filter(
          (device) =>
            device.installationId !==
              currentInstallationId &&
            !device.isCurrent,
        );

    this.elements
      .deviceGrid
      .replaceChildren(
        ...otherDevices
          .map(
            (device) =>
              this.createDeviceCard(
                device,
              ),
          ),
      );

    if (
      this.elements
        .listCount
    ) {
      this.elements
        .listCount
        .textContent =
        String(
          otherDevices.length,
        );
    }

    if (
      this.elements
        .emptyState
    ) {
      this.elements
        .emptyState
        .hidden =
        otherDevices.length >
        0;
    }
  },

  createDeviceCard(device) {
    const fragment =
      this.elements
        .cardTemplate
        .content
        .cloneNode(true);

    const card =
      fragment.querySelector(
        ".trusted-devices__device-card",
      );

    const icon =
      fragment.querySelector(
        ".trusted-devices__device-icon i",
      );

    const name =
      fragment.querySelector(
        ".trusted-devices__device-name",
      );

    const type =
      fragment.querySelector(
        ".trusted-devices__device-type",
      );

    const lastActive =
      fragment.querySelector(
        ".trusted-devices__device-last-active",
      );

    const trustedSince =
      fragment.querySelector(
        ".trusted-devices__device-trusted-since",
      );

    const removeButton =
      fragment.querySelector(
        "[data-device-action='remove']",
      );

    if (card) {
      card.dataset
        .installationId =
        device.installationId;
    }

    if (icon) {
      icon.className =
        this.getDeviceIconClass(
          device.deviceType,
        );
    }

    if (name) {
      name.textContent =
        this.formatDeviceTitle(
          device,
        );
    }

    if (type) {
      type.textContent =
        this.getDeviceTypeLabel(
          device.deviceType,
        );
    }

    if (lastActive) {
      lastActive.textContent =
        this.formatDateTime(
          device.lastSeenAt,
        );
    }

    if (trustedSince) {
      trustedSince.textContent =
        this.formatDateTime(
          device.trustedAt,
        );
    }

    if (removeButton) {
      const deviceName =
        this.formatDeviceTitle(
          device,
        );

      removeButton
        .dataset
        .installationId =
        device.installationId;

      removeButton
        .setAttribute(
          "aria-label",

          this.formatTranslation(
            "trusted_devices_remove_device_aria",

            {
              device:
                deviceName,
            },
          ),
        );

      const label =
        removeButton
          .querySelector(
            "span",
          );

      if (label) {
        label.textContent =
          this.getTranslation(
            "trusted_devices_remove_device_button",
          );
      }
    }

    fragment
      .querySelectorAll(
        "[data-i18n]",
      )
      .forEach(
        (element) => {
          element.textContent =
            this.getTranslation(
              element
                .dataset
                .i18n,
            );
        },
      );

    return fragment;
  },

  formatDeviceTitle(device) {
    const browser =
      String(
        device.browser ||
        "",
      ).trim() ||
      this.getTranslation(
        "trusted_devices_unknown_browser",
      );

    const operatingSystem =
      String(
        device.operatingSystem ||
        "",
      ).trim() ||
      this.getTranslation(
        "trusted_devices_unknown_system",
      );

    return (
      `${browser} · ` +
      operatingSystem
    );
  },

  getDeviceTypeTranslationKey(
    deviceType,
  ) {
    const normalizedType =
      [
        "desktop",
        "mobile",
        "tablet",
      ].includes(
        deviceType,
      )
        ? deviceType
        : "unknown";

    return `trusted_devices_device_${normalizedType}`;
  },

  getDeviceTypeLabel(
    deviceType,
  ) {
    return this.getTranslation(
      this.getDeviceTypeTranslationKey(
        deviceType,
      ),
    );
  },

  getDeviceIconClass(
    deviceType,
  ) {
    const icons = {
      desktop:
        "fa-solid fa-desktop",

      mobile:
        "fa-solid fa-mobile-screen-button",

      tablet:
        "fa-solid fa-tablet-screen-button",

      unknown:
        "fa-solid fa-circle-question",
    };

    return (
      icons[deviceType] ||
      icons.unknown
    );
  },

  formatDateTime(value) {
    const date =
      new Date(
        value || "",
      );

    if (
      Number.isNaN(
        date.getTime(),
      )
    ) {
      return this.getTranslation(
        "trusted_devices_unknown_date",
      );
    }

    return new Intl
      .DateTimeFormat(
        this.getLanguage(),

        {
          dateStyle:
            "medium",

          timeStyle:
            "short",
        },
      )
      .format(date);
  },

  async openSaveAccountPage() {
    if (
      typeof window
        .openSettingsSubpage !==
      "function"
    ) {
      this.showToast(
        "trusted_devices_navigation_error",
        true,
      );

      return;
    }

    await window
      .openSettingsSubpage(
        "email_address",
        "contact_information",
        this.elements
          .saveAccountButton,
      );
  },

  handleCurrentDeviceAction() {
    const device =
      this.report
        ?.currentDevice;

    if (
      !device ||
      !this.report
        ?.account
        .canManageTrustedDevices ||
      device.reported ||
      this.isLoading ||
      this.isSubmitting
    ) {
      return;
    }

    this.openDialog(
      device
        .rememberedSignInEnabled
        ? TRUSTED_DEVICES_DIALOG_MODES
            .REMOVE
        : TRUSTED_DEVICES_DIALOG_MODES
            .TRUST,

      device.installationId,
    );
  },

  handleDeviceGridAction(
    event,
  ) {
    const button =
      event.target.closest(
        "[data-device-action='remove']",
      );

    if (
      !button ||
      this.isLoading ||
      this.isSubmitting
    ) {
      return;
    }

    const installationId =
      String(
        button
          .dataset
          .installationId ||
        "",
      );

    if (!installationId) {
      return;
    }

    this.openDialog(
      TRUSTED_DEVICES_DIALOG_MODES
        .REMOVE,

      installationId,
    );
  },

  getDialogTargetDevice() {
    if (
      !this.dialogTargetInstallationId
    ) {
      return null;
    }

    if (
      this.report
        ?.currentDevice
        ?.installationId ===
      this.dialogTargetInstallationId
    ) {
      return this.report
        .currentDevice;
    }

    return (
      this.report
        ?.trustedDevices
        .find(
          (device) =>
            device.installationId ===
            this.dialogTargetInstallationId,
        ) ||
      null
    );
  },

  openDialog(
    mode,
    targetInstallationId = "",
  ) {
    if (
      !this.elements.dialog ||
      this.isLoading ||
      this.isSubmitting
    ) {
      return;
    }

    this.dialogMode =
      mode;

    this.dialogTargetInstallationId =
      String(
        targetInstallationId ||
        "",
      );

    this.lastFocusedElement =
      document.activeElement;

    this.clearDialogError();

    if (
      this.elements
        .passwordInput
    ) {
      this.elements
        .passwordInput
        .value =
        "";

      this.elements
        .passwordInput
        .type =
        "password";
    }

    this.updatePasswordToggle();
    this.renderDialogContent();

    this.elements
      .dialog
      .hidden =
      false;

    window.requestAnimationFrame(
      () => {
        if (
          mode ===
          TRUSTED_DEVICES_DIALOG_MODES
            .TRUST
        ) {
          this.elements
            .passwordInput
            ?.focus();
        } else {
          this.elements
            .dialogConfirm
            ?.focus();
        }
      },
    );
  },

  renderDialogContent() {
    if (
      !this.dialogMode ||
      !this.elements.dialog
    ) {
      return;
    }

    const isTrust =
      this.dialogMode ===
      TRUSTED_DEVICES_DIALOG_MODES
        .TRUST;

    const isRemove =
      this.dialogMode ===
      TRUSTED_DEVICES_DIALOG_MODES
        .REMOVE;

    const isRemoveAll =
      this.dialogMode ===
      TRUSTED_DEVICES_DIALOG_MODES
        .REMOVE_ALL;

    const targetDevice =
      this.getDialogTargetDevice();

    const targetName =
      targetDevice
        ? this.formatDeviceTitle(
            targetDevice,
          )
        : this.getTranslation(
            "trusted_devices_unknown_device",
          );

    const presentation =
      isTrust
        ? {
            eyebrow:
              "trusted_devices_dialog_trust_eyebrow",

            title:
              "trusted_devices_dialog_trust_title",

            description:
              "trusted_devices_dialog_trust_desc",

            confirm:
              "trusted_devices_dialog_trust_confirm",

            icon:
              "fa-solid fa-shield-halved",
          }
        : isRemove
          ? {
              eyebrow:
                "trusted_devices_dialog_remove_eyebrow",

              title:
                "trusted_devices_dialog_remove_title",

              description:
                "trusted_devices_dialog_remove_desc",

              confirm:
                "trusted_devices_dialog_remove_confirm",

              icon:
                "fa-solid fa-shield-halved",
            }
          : {
              eyebrow:
                "trusted_devices_dialog_remove_all_eyebrow",

              title:
                "trusted_devices_dialog_remove_all_title",

              description:
                "trusted_devices_dialog_remove_all_desc",

              confirm:
                "trusted_devices_dialog_remove_all_confirm",

              icon:
                "fa-solid fa-shield-halved",
            };

    this.elements
      .dialog
      .classList
      .toggle(
        "is-danger",
        isRemove ||
        isRemoveAll,
      );

    if (
      this.elements
        .dialogIcon
    ) {
      this.elements
        .dialogIcon
        .className =
        presentation.icon;
    }

    if (
      this.elements
        .dialogEyebrow
    ) {
      this.elements
        .dialogEyebrow
        .textContent =
        this.getTranslation(
          presentation
            .eyebrow,
        );
    }

    if (
      this.elements
        .dialogTitle
    ) {
      this.elements
        .dialogTitle
        .textContent =
        this.formatTranslation(
          presentation.title,

          {
            device:
              targetName,
          },
        );
    }

    if (
      this.elements
        .dialogDescription
    ) {
      this.elements
        .dialogDescription
        .textContent =
        this.formatTranslation(
          presentation
            .description,

          {
            device:
              targetName,

            count:
              this.report
                ?.trustedDevices
                .length ||
              0,
          },
        );
    }

    if (
      this.elements
        .dialogConfirmLabel
    ) {
      this.elements
        .dialogConfirmLabel
        .textContent =
        this.getTranslation(
          presentation
            .confirm,
        );
    }

    if (
      this.elements
        .passwordField
    ) {
      this.elements
        .passwordField
        .hidden =
        !isTrust;
    }
  },

  closeDialog(
    options = {},
  ) {
    if (
      !this.elements.dialog ||
      this.isSubmitting
    ) {
      return;
    }

    const restoreFocus =
      options.restoreFocus !==
      false;

    this.elements
      .dialog
      .hidden =
      true;

    this.elements
      .dialog
      .classList
      .remove(
        "is-danger",
      );

    this.dialogMode =
      "";

    this.dialogTargetInstallationId =
      "";

    this.clearDialogError();

    if (
      this.elements
        .passwordInput
    ) {
      this.elements
        .passwordInput
        .value =
        "";

      this.elements
        .passwordInput
        .type =
        "password";
    }

    this.updatePasswordToggle();

    if (
      restoreFocus &&
      this.lastFocusedElement
        instanceof HTMLElement &&
      this.lastFocusedElement
        .isConnected
    ) {
      this.lastFocusedElement
        .focus({
          preventScroll:
            true,
        });
    }

    this.lastFocusedElement =
      null;
  },

  handleDocumentKeydown(
    event,
  ) {
    if (
      event.key ===
      "Escape"
    ) {
      this.setInfoOpen(
        false,
      );

      if (
        this.dialogMode &&
        !this.isSubmitting
      ) {
        event.preventDefault();
        this.closeDialog();
      }

      return;
    }

    if (
      event.key !== "Tab" ||
      !this.dialogMode ||
      this.elements
        .dialog
        ?.hidden
    ) {
      return;
    }

    this.trapDialogFocus(
      event,
    );
  },

  trapDialogFocus(event) {
    const focusable =
      Array.from(
        this.elements
          .dialogPanel
          ?.querySelectorAll(
            "button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex='-1'])",
          ) ||
        [],
      )
        .filter(
          (element) =>
            !element.hidden &&
            element.offsetParent !==
              null,
        );

    if (
      !focusable.length
    ) {
      return;
    }

    const first =
      focusable[0];

    const last =
      focusable[
        focusable.length - 1
      ];

    if (
      event.shiftKey &&
      document.activeElement ===
        first
    ) {
      event.preventDefault();
      last.focus();
      return;
    }

    if (
      !event.shiftKey &&
      document.activeElement ===
        last
    ) {
      event.preventDefault();
      first.focus();
    }
  },

  hideDialogForSubmission() {
    if (
      this.elements.dialog
    ) {
      this.elements
        .dialog
        .hidden = true;
    }
  },

  restoreDialogAfterSubmissionFailure() {
    if (
      !this.dialogMode ||
      !this.elements.dialog
    ) {
      return;
    }

    this.elements
      .dialog
      .hidden = false;

    window.requestAnimationFrame(
      () => {
        if (
          this.dialogMode ===
          TRUSTED_DEVICES_DIALOG_MODES
            .TRUST
        ) {
          this.elements
            .passwordInput
            ?.focus();

          return;
        }

        this.elements
          .dialogConfirm
          ?.focus();
      },
    );
  },

  togglePasswordVisibility() {
    if (
      !this.elements
        .passwordInput
    ) {
      return;
    }

    this.elements
      .passwordInput
      .type =
      this.elements
        .passwordInput
        .type ===
      "password"
        ? "text"
        : "password";

    this.updatePasswordToggle();

    this.elements
      .passwordInput
      .focus();
  },

  updatePasswordToggle() {
    if (
      !this.elements
        .passwordInput ||
      !this.elements
        .passwordToggle
    ) {
      return;
    }

    const isVisible =
      this.elements
        .passwordInput
        .type ===
      "text";

    const icon =
      this.elements
        .passwordToggle
        .querySelector(
          "i",
        );

    this.elements
      .passwordToggle
      .setAttribute(
        "aria-label",

        this.getTranslation(
          isVisible
            ? "trusted_devices_hide_password"
            : "trusted_devices_show_password",
        ),
      );

    if (icon) {
      icon.className =
        isVisible
          ? "fa-solid fa-eye-slash"
          : "fa-solid fa-eye";
    }
  },

  setDialogError(key) {
    if (
      !this.elements
        .dialogError
    ) {
      return;
    }

    this.elements
      .dialogError
      .textContent =
      this.getTranslation(
        key,
      );

    this.elements
      .dialogError
      .hidden =
      false;
  },

  clearDialogError() {
    if (
      !this.elements
        .dialogError
    ) {
      return;
    }

    this.elements
      .dialogError
      .textContent =
      "";

    this.elements
      .dialogError
      .hidden =
      true;
  },

  setSubmitting(
    isSubmitting,
  ) {
    this.isSubmitting =
      isSubmitting;

    if (
      this.elements
        .dialogConfirm
    ) {
      this.elements
        .dialogConfirm
        .disabled =
        isSubmitting;

      this.elements
        .dialogConfirm
        .classList
        .toggle(
          "is-loading",
          isSubmitting,
        );
    }

    if (
      this.elements
        .dialogCancel
    ) {
      this.elements
        .dialogCancel
        .disabled =
        isSubmitting;
    }

    if (
      this.elements
        .passwordInput
    ) {
      this.elements
        .passwordInput
        .disabled =
        isSubmitting;
    }

    if (
      this.elements
        .passwordToggle
    ) {
      this.elements
        .passwordToggle
        .disabled =
        isSubmitting;
    }

    this.renderCurrentDevice();
  },

  async handleDialogSubmit() {
    if (
      this.isSubmitting ||
      !this.dialogMode
    ) {
      return;
    }

    const mode =
      this.dialogMode;

    if (
      mode ===
      TRUSTED_DEVICES_DIALOG_MODES
        .TRUST
    ) {
      await this
        .handleTrustCurrentDevice();

      return;
    }

    if (
      mode ===
      TRUSTED_DEVICES_DIALOG_MODES
        .REMOVE
    ) {
      await this
        .handleRemoveTrustedDevice();

      return;
    }

    if (
      mode ===
      TRUSTED_DEVICES_DIALOG_MODES
        .REMOVE_ALL
    ) {
      await this
        .handleRemoveAllTrustedDevices();
    }
  },

  getRuntimeContext() {
    const storedContext =
      getStoredSecuritySessionContext(
        auth.currentUser,
      );

    const currentSessionId =
      String(
        storedContext.sessionId ||
        this.currentSessionId ||
        "",
      );

    const installationId =
      String(
        storedContext.installationId ||
        this.currentInstallationId ||
        "",
      );

    if (
      !currentSessionId ||
      !installationId
    ) {
      throw new Error(
        "TRUSTED_DEVICES_SESSION_CONTEXT_MISSING",
      );
    }

    this.currentSessionId =
      currentSessionId;

    this.currentInstallationId =
      installationId;

    return {
      currentSessionId,
      installationId,

      language:
        this.getLanguage(),
    };
  },

  async handleTrustCurrentDevice() {
    const user =
      auth.currentUser;

    const password =
      this.elements
        .passwordInput
        ?.value ||
      "";

    if (
      !user ||
      user.uid !==
        this.currentUser
          ?.uid ||
      user.isAnonymous ||
      !user.email
    ) {
      this.setDialogError(
        "trusted_devices_error_auth_required",
      );

      return;
    }

    if (!password) {
      this.setDialogError(
        "trusted_devices_error_password_required",
      );

      this.elements
        .passwordInput
        ?.focus();

      return;
    }

    this.clearDialogError();
    this.setSubmitting(true);
    this.hideDialogForSubmission();

    try {
      const credential =
        EmailAuthProvider
          .credential(
            user.email,
            password,
          );

      setSecuritySessionReplacementInProgress(
        true,
      );

      await reauthenticateWithCredential(
        user,
        credential,
      );

      await user.getIdToken(
        true,
      );

      const synchronizedSession =
        await syncSecuritySession(
          user,

          {
            force: true,
          },
        );

      const context = {
        currentSessionId:
          String(
            synchronizedSession
              .sessionId ||
            "",
          ),

        installationId:
          String(
            synchronizedSession
              .installationId ||
            "",
          ),

        language:
          this.getLanguage(),
      };

      if (
        !context.currentSessionId ||
        !context.installationId
      ) {
        throw new Error(
          "TRUSTED_DEVICES_SESSION_CONTEXT_MISSING",
        );
      }

      this.currentSessionId =
        context.currentSessionId;

      this.currentInstallationId =
        context.installationId;

      const response =
        await registerRememberedDevice(
          user,
        );

      this.applyTrustedDevice(
        response?.device ||
        {},
      );

      this.setSubmitting(
        false,
      );

      this.closeDialog({
        restoreFocus:
          false,
      });

      this.showToast(
        "trusted_devices_trust_success",
      );

      void this
        .loadTrustedDevices({
          force: true,
          preserveContent:
            true,
        });
    } catch (error) {
      console.error(
        "The current device could not be trusted.",
        error,
      );

      this.setDialogError(
        this.getActionErrorKey(
          error,
          "trust",
        ),
      );

      this.setSubmitting(
        false,
      );

      this.restoreDialogAfterSubmissionFailure();
    } finally {
      setSecuritySessionReplacementInProgress(
        false,
      );
    }
  },

  async handleRemoveTrustedDevice() {
    const targetInstallationId =
      String(
        this.dialogTargetInstallationId ||
        "",
      );

    if (
      !targetInstallationId
    ) {
      this.setDialogError(
        "trusted_devices_error_device_missing",
      );

      return;
    }

    this.clearDialogError();
    this.setSubmitting(true);
    this.hideDialogForSubmission();

    try {
      const context =
        this.getRuntimeContext();

      await removeTrustedDeviceRuntime({
        ...context,
        targetInstallationId,
      });

      this.applyRemovedDeviceTrust(
        targetInstallationId,
      );

      this.setSubmitting(
        false,
      );

      this.closeDialog({
        restoreFocus:
          false,
      });

      this.showToast(
        "trusted_devices_remove_success",
      );

      void this
        .loadTrustedDevices({
          force: true,
          preserveContent:
            true,
        });
    } catch (error) {
      console.error(
        "Device trust could not be removed.",
        error,
      );

      this.setDialogError(
        this.getActionErrorKey(
          error,
          "remove",
        ),
      );

      this.setSubmitting(
        false,
      );

      this.restoreDialogAfterSubmissionFailure();
    }
  },

  async handleRemoveAllTrustedDevices() {
    this.clearDialogError();
    this.setSubmitting(true);
    this.hideDialogForSubmission();

    try {
      const context =
        this.getRuntimeContext();

      const response =
        await removeAllTrustedDevicesRuntime(
          context,
        );

      const removedCount =
        Math.max(
          0,

          Number(
            response
              .data
              ?.removedCount ||
            0,
          ),
        );

      this.applyRemovedAllDeviceTrust();

      this.setSubmitting(
        false,
      );

      this.closeDialog({
        restoreFocus:
          false,
      });

      this.showToast(
        removedCount === 1
          ? "trusted_devices_remove_all_success_one"
          : "trusted_devices_remove_all_success_multiple",

        false,

        {
          count:
            removedCount,
        },
      );

      void this
        .loadTrustedDevices({
          force: true,
          preserveContent:
            true,
        });
    } catch (error) {
      console.error(
        "Trusted devices could not be reset.",
        error,
      );

      this.setDialogError(
        this.getActionErrorKey(
          error,
          "remove_all",
        ),
      );

      this.setSubmitting(
        false,
      );

      this.restoreDialogAfterSubmissionFailure();
    }
  },

  getActionErrorKey(
    error,
    action,
  ) {
    const code =
      String(
        error?.code ||
        "",
      ).toLowerCase();

    const message =
      String(
        error?.message ||
        "",
      ).toLowerCase();

    if (
      code.includes(
        "multi-factor-auth-required",
      ) ||
      String(
        error?.details?.reason ||
        "",
      ).includes(
        "multi_factor",
      )
    ) {
      return "trusted_devices_error_recent_auth";
    }

    if (
      error?.name ===
        "NotAllowedError" ||
      error?.name ===
        "AbortError"
    ) {
      return "trusted_devices_error_device_verification_cancelled";
    }

    if (
      code.includes(
        "wrong-password",
      ) ||
      code.includes(
        "invalid-credential",
      )
    ) {
      return "trusted_devices_error_wrong_password";
    }

    if (
      code.includes(
        "too-many-requests",
      ) ||
      code.includes(
        "resource-exhausted",
      )
    ) {
      return "trusted_devices_error_too_many_requests";
    }

    if (
      code.includes(
        "network-request-failed",
      ) ||
      code.includes(
        "unavailable",
      )
    ) {
      return "trusted_devices_error_network";
    }

    if (
      message.includes(
        "reported device",
      ) ||
      message.includes(
        "reported",
      )
    ) {
      return "trusted_devices_error_reported_device";
    }

    if (
      code.includes(
        "unauthenticated",
      ) ||
      message.includes(
        "session is no longer active",
      ) ||
      message.includes(
        "another installation",
      )
    ) {
      return "trusted_devices_error_session_changed";
    }

    if (
      code.includes(
        "failed-precondition",
      ) ||
      message.includes(
        "recent authentication",
      )
    ) {
      return "trusted_devices_error_recent_auth";
    }

    const genericKeys = {
      trust:
        "trusted_devices_error_trust_generic",

      remove:
        "trusted_devices_error_remove_generic",

      remove_all:
        "trusted_devices_error_remove_all_generic",
    };

    return (
      genericKeys[action] ||
      "trusted_devices_error_generic"
    );
  },

  showToast(
    key,
    isError = false,
    replacements = {},
  ) {
    if (
      !this.elements.toast ||
      !this.elements
        .toastMessage
    ) {
      return;
    }

    window.clearTimeout(
      this.toastTimer,
    );

    const icon =
      this.elements
        .toast
        .querySelector(
          "i",
        );

    this.elements
      .toastMessage
      .textContent =
      this.formatTranslation(
        key,
        replacements,
      );

    this.elements
      .toast
      .classList
      .toggle(
        "is-error",
        isError,
      );

    if (icon) {
      icon.className =
        isError
          ? "fa-solid fa-circle-exclamation"
          : "fa-solid fa-circle-check";
    }

    this.elements
      .toast
      .hidden =
      false;

    this.toastTimer =
      window.setTimeout(
        () => {
          if (
            this.elements.toast
          ) {
            this.elements
              .toast
              .hidden =
              true;
          }
        },

        TRUSTED_DEVICES_TOAST_DURATION_MS,
      );
  },

  handleAuthState(user) {
    if (!user) {
      this.stopRealtimeTrustState();

      this.requestRevision +=
        1;

      this.currentUser =
        null;

      this.currentSessionId =
        "";

      this.currentInstallationId =
        "";

      this.report =
        null;

      this.setPageState(
        "error",
      );

      return;
    }

    if (
      this.currentUser
        ?.uid ===
        user.uid &&
      this.isLoading
    ) {
      return;
    }

    const previousUid =
      this.currentUser?.uid || "";

    if (
      previousUid &&
      previousUid !== user.uid
    ) {
      this.report = null;
      this.hasLoaded = false;
      this.lastLoadedAt = 0;
    }

    this.currentUser = user;

    this.startRealtimeTrustState(
      user,
    );

    const restoredFromPreload =
      !user.isAnonymous &&
      this.restorePreloadedReport(
        user,
      );

    if (!restoredFromPreload) {
      void this
        .loadTrustedDevices({
          preserveContent:
            this.hasLoaded,
        });
    }
  },

  async init() {
    this.root =
      document.getElementById(
        "trusted-devices",
      );

    if (!this.root) {
      return;
    }

    this.cacheElements();

    this.preserveToastThemeVariables();

    this.bindEvents();
    this.translatePage();

    void prepareRememberedDeviceRuntime()
      .catch(() => null);

    this.setPageState(
      "loading",
    );

    this.authUnsubscribe
      ?.();

    this.stopRealtimeTrustState();

    this.authUnsubscribe =
      onAuthStateChanged(
        auth,

        (user) => {
          this.handleAuthState(
            user,
          );
        },
      );
  },

  destroy() {
    this.requestRevision +=
      1;

    this.setInfoOpen(
      false,
    );

    if (
      this.dialogMode &&
      !this.isSubmitting
    ) {
      this.closeDialog({
        restoreFocus:
          false,
      });
    }

    this.eventController
      ?.abort();

    this.authUnsubscribe
      ?.();

    this.stopRealtimeTrustState();

    window.clearTimeout(
      this.toastTimer,
    );

    if (
      this.elements.toast
    ) {
      this.elements
        .toast
        .hidden =
        true;
    }

    this.eventController =
      null;

    this.authUnsubscribe =
      null;

    this.toastTimer =
      null;

    this.currentUser =
      null;

    this.currentSessionId =
      "";

    this.currentInstallationId =
      "";

    this.report =
      null;

    this.elements =
      {};

    this.root =
      null;

    this.isLoading =
      false;

    this.hasLoaded =
      false;

    this.isSubmitting =
      false;

    this.dialogMode =
      "";

    this.dialogTargetInstallationId =
      "";

    this.lastFocusedElement =
      null;

    this.lastLoadedAt =
      0;
  },
};

window.initTrustedDevices =
  () =>
    TrustedDevicesPage.init();

window.destroyTrustedDevices =
  () =>
    TrustedDevicesPage.destroy();
