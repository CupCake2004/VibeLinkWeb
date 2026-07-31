const isLocalhost =
  window.location.hostname === "127.0.0.1" ||
  window.location.hostname === "localhost";

const BASE_PATH = isLocalhost ? "/frontend" : "";

const SETTINGS_ASSET_SESSION_VERSION = Date.now().toString();

const SETTINGS_INIT_TIMEOUT_MS = 5000;

const SETTINGS_SUBPAGE_TRANSITION_MS = 480;

const settingsContainerRequests = new Map();

let settingsSubpageState = null;

let settingsSubpageCloseTimer = null;

let settingsSubpageNavigationRevision = 0;

let settingsSubpageLayerCounter = 0;

function createAdvancedSettingsModule(
  section,
  screen = section,
  options = {},
) {
  const folder =
    screen === section
      ? section
      : `${section}/${screen}`;

  const assetBase =
    `${BASE_PATH}/advanced_settings/${folder}/${screen}`;

  return {
    html: `${assetBase}.html`,
    script: `${assetBase}.script.js`,
    style: `${assetBase}.style.css`,
    isModule: true,
    ...options,
  };
}

const ADVANCED_SETTINGS_ROUTE_TREE = Object.freeze({
  contact_information: Object.freeze([
    "email_address",
  ]),

  password_security: Object.freeze([
    "security_checkup",
    "change_password",
    "two_step_verification",
    "login_activity",
    "trusted_devices",
    "security_alerts",
    "recent_security_emails",
    "recovery_methods",
  ]),

  information_permissions: Object.freeze([
    "access_information",
    "export_information",
    "search_history",
    "synced_contacts",
    "connected_apps",
  ]),

  ads_preferences: Object.freeze([
    "personalized_ads",
    "ad_topics",
    "data_used_for_ads",
    "advertiser_activity",
  ]),

  account_ownership: Object.freeze([
    "account_status",
    "deactivation",
  ]),

  payments_subscriptions: Object.freeze([
    "current_subscription",
    "payment_methods",
    "transaction_history",
    "manage_subscription",
  ]),
});

const ADVANCED_SETTINGS_LIFECYCLE = Object.freeze({
  contact_information: Object.freeze({
    init: "initContactInformation",
    destroy: "destroyContactInformation",
  }),

  password_security: Object.freeze({
    init: "initPasswordSecurity",
    destroy: "destroyPasswordSecurity",
  }),

  information_permissions: Object.freeze({
    init: "initInformationPermissions",
    destroy: "destroyInformationPermissions",
  }),

  ads_preferences: Object.freeze({
    init: "initAdsPreferences",
    destroy: "destroyAdsPreferences",
  }),

  account_ownership: Object.freeze({
    init: "initAccountOwnership",
    destroy: "destroyAccountOwnership",
  }),

  payments_subscriptions: Object.freeze({
    init: "initPaymentsSubscriptions",
    destroy: "destroyPaymentsSubscriptions",
  }),

  email_address: Object.freeze({
    init: "initEmailAddress",
    destroy: "destroyEmailAddress",
  }),

  change_password: Object.freeze({
    init: "initChangePassword",
    destroy: "destroyChangePassword",
  }),

  login_activity: Object.freeze({
    init: "initLoginActivity",
    destroy: "destroyLoginActivity",
  }),
});

const ADVANCED_SETTINGS_PLACEHOLDER_LIFECYCLE = Object.freeze({
  init: "initAdvancedSettingsPlaceholder",
  destroy: "destroyAdvancedSettingsPlaceholder",
});

function createAdvancedSettingsRouteRegistry() {
  const registry = {};

  Object.entries(
    ADVANCED_SETTINGS_ROUTE_TREE,
  ).forEach(([section, screens]) => {
    registry[section] =
      createAdvancedSettingsModule(
        section,
        section,
        ADVANCED_SETTINGS_LIFECYCLE[
          section
        ] || {},
      );

    screens.forEach((screen) => {
      if (registry[screen]) {
        throw new Error(
          `Duplicate advanced settings route: ${screen}`,
        );
      }

      registry[screen] =
        createAdvancedSettingsModule(
          section,
          screen,
          ADVANCED_SETTINGS_LIFECYCLE[
            screen
          ] || ADVANCED_SETTINGS_PLACEHOLDER_LIFECYCLE,
        );
    });
  });

  return Object.freeze(registry);
}

const advancedSettingsPaths =
  createAdvancedSettingsRouteRegistry();

function isSettingsToast(element) {
  if (!(element instanceof HTMLElement)) {
    return false;
  }

  return Array.from(element.classList).some(
    (className) =>
      className === "toast" ||
      className.endsWith("-toast"),
  );
}

function removeSettingsPortaledToasts(owner = null) {
  document
    .querySelectorAll("[data-settings-toast-owner]")
    .forEach((toast) => {
      if (
        !owner ||
        toast.dataset.settingsToastOwner === owner
      ) {
        toast.remove();
      }
    });
}

function portalSettingsToasts(
  container,
  owner,
) {
  if (!container || !owner) {
    return;
  }

  container
    .querySelectorAll('[role="status"], [role="alert"]')
    .forEach((element) => {
      if (!isSettingsToast(element)) {
        return;
      }

      element.dataset.settingsToastOwner = owner;
      document.body.appendChild(element);
    });
}

function getVersionedSettingsPath(
  path,
  version = SETTINGS_ASSET_SESSION_VERSION,
) {
  if (!isLocalhost || !path) {
    return path;
  }

  const separator =
    path.includes("?")
      ? "&"
      : "?";

  return `${path}${separator}v=${version}`;
}

function findSettingsAsset(
  type,
  path,
) {
  const selector =
    type === "css"
      ? 'link[rel="stylesheet"]'
      : "script[src]";

  const attribute =
    type === "css"
      ? "href"
      : "src";

  const targetUrl =
    new URL(
      path,
      window.location.href,
    );

  return Array
    .from(
      document.querySelectorAll(selector),
    )
    .find((element) => {
      if (
        element.dataset.settingsAsset === path
      ) {
        return true;
      }

      const source =
        element.getAttribute(attribute);

      if (!source) {
        return false;
      }

      const sourceUrl =
        new URL(
          source,
          window.location.href,
        );

      return (
        sourceUrl.origin === targetUrl.origin &&
        sourceUrl.pathname === targetUrl.pathname
      );
    });
}

const settingsPaths = {
  theme_manager: {
    script:
      `${BASE_PATH}/themes/theme_manager.script.js`,

    isModule:
      true,
  },

  language_manager: {
    script:
      `${BASE_PATH}/themes/language_manager.script.js`,

    isModule:
      true,
  },

  country_region: {
    html:
      `${BASE_PATH}/country_region/country_region.html`,

    script:
      `${BASE_PATH}/country_region/country_region.script.js`,

    style:
      `${BASE_PATH}/country_region/country_region.style.css`,

    init:
      "initCountryRegion",

    isModule:
      true,
  },

  "edit-profile": {
    html:
      `${BASE_PATH}/profile_content/profile_content.html`,

    script:
      `${BASE_PATH}/profile_content/profile_content.script.js`,

    style:
      `${BASE_PATH}/profile_content/profile_content.style.css`,

    init:
      "initProfileEdit",

    isModule:
      true,
  },

  account_security: {
    html:
      `${BASE_PATH}/account_security/account_security.html`,

    script:
      `${BASE_PATH}/account_security/account_security.script.js`,

    style:
      `${BASE_PATH}/account_security/account_security.style.css`,

    init:
      "initAccountSecurity",

    isModule:
      true,
  },

  explicit_content: {
    html:
      `${BASE_PATH}/explicit_content/explicit_content.html`,

    script:
      `${BASE_PATH}/explicit_content/explicit_content.script.js`,

    style:
      `${BASE_PATH}/explicit_content/explicit_content.style.css`,

    init:
      "initExplicitContent",

    isModule:
      true,
  },

  daily_limit: {
    html:
      `${BASE_PATH}/daily_limit/daily_limit.html`,

    script:
      `${BASE_PATH}/daily_limit/daily_limit.script.js`,

    style:
      `${BASE_PATH}/daily_limit/daily_limit.style.css`,

    init:
      "initDailyLimit",

    destroy:
      "destroyDailyLimit",

    isModule:
      true,
  },

  language: {
    html:
      `${BASE_PATH}/language/language.html`,

    script:
      `${BASE_PATH}/language/language.script.js`,

    style:
      `${BASE_PATH}/language/language.style.css`,

    init:
      "initLanguageList",

    isModule:
      true,
  },

  currency: {
    html:
      `${BASE_PATH}/currency/currency.html`,

    script:
      `${BASE_PATH}/currency/currency.script.js`,

    style:
      `${BASE_PATH}/currency/currency.style.css`,

    init:
      "initCurrencyPage",

    isModule:
      true,
  },

  preferred_emotions: {
    html:
      `${BASE_PATH}/preferred_emotions/preferred_emotions.html`,

    script:
      `${BASE_PATH}/preferred_emotions/preferred_emotions.script.js`,

    style:
      `${BASE_PATH}/preferred_emotions/preferred_emotions.style.css`,

    init:
      "initPreferredEmotions",

    isModule:
      true,
  },

  advanced_settings: {
    html:
      `${BASE_PATH}/advanced_settings/advanced_settings.html`,

    script:
      `${BASE_PATH}/advanced_settings/advanced_settings.script.js`,

    style:
      `${BASE_PATH}/advanced_settings/advanced_settings.style.css`,

    init:
      "initAdvancedSettings",

    isModule:
      true,
  },

  ...advancedSettingsPaths,

  saved_content: {
    html:
      `${BASE_PATH}/saved_content/saved_content.html`,

    script:
      `${BASE_PATH}/saved_content/saved_content.script.js`,

    style:
      `${BASE_PATH}/saved_content/saved_content.style.css`,

    init:
      "initSavedItems",

    isModule:
      true,
  },

  time_management: {
    html:
      `${BASE_PATH}/time_management/time_management.html`,

    script:
      `${BASE_PATH}/time_management/time_management.script.js`,

    style:
      `${BASE_PATH}/time_management/time_management.style.css`,

    init:
      "initTimeManagement",

    isModule:
      true,
  },

  notifications: {
    html:
      `${BASE_PATH}/notifications/notifications.html`,

    script:
      `${BASE_PATH}/notifications/notifications.script.js`,

    style:
      `${BASE_PATH}/notifications/notifications.style.css`,

    init:
      "initNotifications",

    isModule:
      true,
  },

  accessibility: {
    html:
      `${BASE_PATH}/accessibility/accessibility.html`,

    script:
      `${BASE_PATH}/accessibility/accessibility.script.js`,

    style:
      `${BASE_PATH}/accessibility/accessibility.style.css`,

    init:
      "initAccessibility",

    isModule:
      true,
  },

  cookies_policy: {
    html:
      `${BASE_PATH}/cookies_policy/cookies_policy.html`,

    script:
      `${BASE_PATH}/cookies_policy/cookies_policy.script.js`,

    style:
      `${BASE_PATH}/cookies_policy/cookies_policy.style.css`,

    init:
      "initCookiesPolicy",

    isModule:
      false,

    type:
      "overlay",
  },

  privacy_policy: {
    html:
      `${BASE_PATH}/privacy_policy/privacy_policy.html`,

    script:
      `${BASE_PATH}/privacy_policy/privacy_policy.script.js`,

    style:
      `${BASE_PATH}/privacy_policy/privacy_policy.style.css`,

    init:
      "initPrivacyPolicy",

    isModule:
      false,

    type:
      "overlay",
  },

  terms_and_conditions: {
    html:
      `${BASE_PATH}/terms_and_conditions/terms_and_conditions.html`,

    script:
      `${BASE_PATH}/terms_and_conditions/terms_and_conditions.script.js`,

    style:
      `${BASE_PATH}/terms_and_conditions/terms_and_conditions.style.css`,

    init:
      "initTermsConditions",

    isModule:
      false,

    type:
      "overlay",
  },

  visibility: {
    html:
      `${BASE_PATH}/visibility/visibility.html`,

    script:
      `${BASE_PATH}/visibility/visibility.script.js`,

    style:
      `${BASE_PATH}/visibility/visibility.style.css`,

    init:
      "initVisibility",

    isModule:
      true,
  },

  blocked_users: {
    html:
      `${BASE_PATH}/blocked_users/blocked_users.html`,

    script:
      `${BASE_PATH}/blocked_users/blocked_users.script.js`,

    style:
      `${BASE_PATH}/blocked_users/blocked_users.style.css`,

    init:
      "loadBlockedUsers",

    isModule:
      true,
  },

  avatar: {
    html:
      `${BASE_PATH}/avatar/avatar.html`,

    script:
      `${BASE_PATH}/avatar/avatar/avatar.script.js`,

    style:
      `${BASE_PATH}/avatar/avatar.style.css`,

    init:
      "initAvatar",

    isModule:
      true,
  },

  safety_center: {
    html:
      `${BASE_PATH}/safety_center/safety_center.html`,

    script:
      `${BASE_PATH}/safety_center/safety_center.script.js`,

    style:
      `${BASE_PATH}/safety_center/safety_center.style.css`,

    init:
      "initSafetyCenter",

    isModule:
      true,
  },

  download_data: {
    html:
      `${BASE_PATH}/download_data/download_data.html`,

    script:
      `${BASE_PATH}/download_data/download_data.script.js`,

    style:
      `${BASE_PATH}/download_data/download_data.style.css`,

    init:
      "initDownloadData",

    isModule:
      true,
  },

  about_app: {
    html:
      `${BASE_PATH}/about_app/about_app.html`,

    script:
      `${BASE_PATH}/about_app/about_app.script.js`,

    style:
      `${BASE_PATH}/about_app/about_app.style.css`,

    init:
      "initAboutApp",

    destroy:
      "destroyAboutApp",
  },

  share_app: {
    html:
      `${BASE_PATH}/share_app/share_app.html`,

    script:
      `${BASE_PATH}/share_app/share_app.script.js`,

    style:
      `${BASE_PATH}/share_app/share_app.style.css`,

    init:
      "initShareApp",

    isModule:
      true,
  },

  app_updates: {
    html:
      `${BASE_PATH}/app_updates/app_updates.html`,

    script:
      `${BASE_PATH}/app_updates/app_updates.script.js`,

    style:
      `${BASE_PATH}/app_updates/app_updates.style.css`,

    init:
      "initAppUpdates",

    destroy:
      "destroyAppUpdates",
  },

  report_issue: {
    html:
      `${BASE_PATH}/report_issue/report_issue.html`,

    script:
      `${BASE_PATH}/report_issue/report_issue.script.js`,

    style:
      `${BASE_PATH}/report_issue/report_issue.style.css`,

    init:
      "initReportIssue",

    isModule:
      true,
  },

  faq: {
    html:
      `${BASE_PATH}/faq/faq.html`,

    script:
      `${BASE_PATH}/faq/faq.script.js`,

    style:
      `${BASE_PATH}/faq/faq.style.css`,

    init:
      "initFaq",

    destroy:
      "destroyFaq",

    isModule:
      true,
  },

  activity_log: {
    html:
      `${BASE_PATH}/activity_log/activity_log.html`,

    script:
      `${BASE_PATH}/activity_log/activity_log.script.js`,

    style:
      `${BASE_PATH}/activity_log/activity_log.style.css`,

    init:
      "initActivityLog",

    destroy:
      "destroyActivityLog",
  },

  add_account: {
    html:
      `${BASE_PATH}/add_account/add_account.html`,

    script:
      `${BASE_PATH}/add_account/add_account.script.js`,

    style:
      `${BASE_PATH}/add_account/add_account.style.css`,

    init:
      "initAddAccount",

    isModule:
      true,
  },

  sign_out: {
    html:
      `${BASE_PATH}/sign_out/sign_out.html`,

    script:
      `${BASE_PATH}/sign_out/sign_out.script.js`,

    style:
      `${BASE_PATH}/sign_out/sign_out.style.css`,

    autoInit:
      true,
  },

  delete_account: {
    html:
      `${BASE_PATH}/delete_account/delete_account.html`,

    script:
      `${BASE_PATH}/delete_account/delete_account.script.js`,

    style:
      `${BASE_PATH}/delete_account/delete_account.style.css`,

    init:
      "initDeleteAccount",

    isModule:
      true,
  },
};

window.settingsPaths =
  settingsPaths;

window.addEventListener(
  "popstate",

  function () {
    const overlay =
      document.getElementById(
        "settings-overlay-container",
      );

    if (
      overlay &&
      overlay.style.display ===
        "block"
    ) {
      closeOverlayVisualOnly();
    }
  },
);

function closeOverlayVisualOnly() {
  const container =
    document.getElementById(
      "settings-overlay-container",
    );

  if (container) {
    removeSettingsPortaledToasts(
      container.id,
    );

    container.style.display =
      "none";

    container.innerHTML =
      "";
  }
}

function getSettingsSubpageElements() {
  return {
    drawer:
      document.getElementById(
        "settings-subpage-drawer",
      ),

    mount:
      document.getElementById(
        "settings-subpage-content",
      ),

    primaryContent:
      document.getElementById(
        "settings-primary-content",
      ),
  };
}

function prefersReducedSettingsMotion() {
  return (
    window
      .matchMedia(
        "(prefers-reduced-motion: reduce)",
      )
      .matches ||

    document
      .documentElement
      .classList
      .contains(
        "reduce-motion",
      ) ||

    document
      .body
      .classList
      .contains(
        "reduce-motion",
      )
  );
}

function getSettingsSubpageTransitionDuration() {
  return prefersReducedSettingsMotion()
    ? 0
    : SETTINGS_SUBPAGE_TRANSITION_MS;
}

function clearSettingsSubpageTimer() {
  if (!settingsSubpageCloseTimer) {
    return;
  }

  window.clearTimeout(
    settingsSubpageCloseTimer,
  );

  settingsSubpageCloseTimer =
    null;
}

function getCurrentSettingsSubpageEntry() {
  const stack =
    settingsSubpageState
      ?.stack;

  if (
    !Array.isArray(stack) ||
    stack.length === 0
  ) {
    return null;
  }

  return stack[
    stack.length - 1
  ];
}

function syncSettingsSubpageState() {
  if (!settingsSubpageState) {
    return;
  }

  const currentEntry =
    getCurrentSettingsSubpageEntry();

  settingsSubpageState.moduleName =
    currentEntry?.moduleName ||
    null;

  settingsSubpageState.parentModuleName =
    currentEntry
      ?.parentModuleName ||
    null;

  settingsSubpageState.triggerElement =
    currentEntry
      ?.triggerElement ||
    null;
}

function createSettingsSubpageLayer(
  moduleName,
) {
  settingsSubpageLayerCounter +=
    1;

  const layer =
    document.createElement(
      "div",
    );

  layer.id =
    `settings-subpage-stage-${settingsSubpageLayerCounter}`;

  layer.className =
    "settings-subpage-stage";

  layer.dataset.settingsModule =
    moduleName;

  layer.setAttribute(
    "aria-hidden",
    "false",
  );

  layer.style.width =
    "100%";

  layer.style.minHeight =
    "100%";

  layer.style.transform =
    "translateX(100%)";

  layer.style.transition =
    prefersReducedSettingsMotion()
      ? "none"
      : `transform ${SETTINGS_SUBPAGE_TRANSITION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;

  layer.style.willChange =
    "transform";

  return layer;
}

function setSettingsSubpageLayerPosition(
  layer,
  position,
) {
  if (!layer) {
    return;
  }

  layer.style.position =
    position;

  if (position === "absolute") {
    layer.style.inset =
      "0";
  } else {
    layer.style.removeProperty(
      "inset",
    );
  }
}

function finishSettingsSubpageLayer(
  layer,
) {
  if (!layer) {
    return;
  }

  layer.style.display =
    "block";

  layer.style.visibility =
    "visible";

  layer.style.transform =
    "translateX(0)";

  // Keep the active layer composited. Removing this immediately after the
  // transition causes a second text/card repaint in Chromium.
  layer.style.willChange =
    "transform";

  setSettingsSubpageLayerPosition(
    layer,
    "relative",
  );

  layer.inert =
    false;

  layer.setAttribute(
    "aria-hidden",
    "false",
  );
}

function setSettingsPrimaryContentOpen(
  primaryContent,
  isOpen,
) {
  if (!primaryContent) {
    return;
  }

  primaryContent.style.transition =
    prefersReducedSettingsMotion()
      ? "none"
      : "transform 0.34s cubic-bezier(0.22, 1, 0.36, 1)";

  primaryContent.style.willChange =
    "transform";

  primaryContent.style.transform =
    isOpen
      ? "translateX(-100%)"
      : "translateX(0)";

  primaryContent
    .classList
    .toggle(
      "is-subpage-open",
      isOpen,
    );

  primaryContent.inert =
    isOpen;

  if (isOpen) {
    primaryContent.setAttribute(
      "aria-hidden",
      "true",
    );
  } else {
    primaryContent.removeAttribute(
      "aria-hidden",
    );
  }
}

function destroySettingsSubpageEntry(
  entry,
) {
  if (!entry) {
    return;
  }

  const config =
    settingsPaths[
      entry.moduleName
    ];

  runDestroyFunction(
    config?.destroy,
    entry.moduleName,
  );

  removeSettingsPortaledToasts(
    entry.layer?.id,
  );

  entry.layer?.remove();
}

function cleanupSettingsSubpage(
  restoreFocus = true,
) {
  settingsSubpageNavigationRevision +=
    1;

  clearSettingsSubpageTimer();

  const {
    drawer,
    mount,
    primaryContent,
  } = getSettingsSubpageElements();

  const previousEntry =
    getCurrentSettingsSubpageEntry();

  const previousStack =
    Array.isArray(
      settingsSubpageState
        ?.stack,
    )
      ? [
        ...settingsSubpageState
          .stack,
      ]
      : [];

  settingsSubpageState =
    null;

  previousStack
    .reverse()
    .forEach((entry) => {
      destroySettingsSubpageEntry(
        entry,
      );
    });

  if (drawer) {
    drawer.classList.remove(
      "is-open",
      "is-closing",
    );

    drawer.hidden =
      true;

    drawer.setAttribute(
      "aria-hidden",
      "true",
    );

    drawer.removeAttribute(
      "aria-label",
    );
  }

  if (mount) {
    mount.replaceChildren();
  }

  if (primaryContent) {
    primaryContent
      .classList
      .remove(
        "is-subpage-open",
      );

    primaryContent
      .style
      .removeProperty(
        "transition",
      );

    primaryContent
      .style
      .removeProperty(
        "transform",
      );

    primaryContent
      .style
      .removeProperty(
        "will-change",
      );

    primaryContent.inert =
      false;

    primaryContent
      .removeAttribute(
        "aria-hidden",
      );
  }

  if (
    restoreFocus &&
    previousEntry
      ?.triggerElement
      ?.isConnected
  ) {
    previousEntry
      .triggerElement
      .focus({
        preventScroll:
          true,
      });
  }
}

window.openSettingsSubpage =
  async function (
    moduleName,
    parentModuleName,
    triggerElement =
      document.activeElement,
  ) {
    const config =
      settingsPaths[
        moduleName
      ];

    if (
      !config ||
      config.type === "overlay"
    ) {
      console.error(
        `[Settings] Invalid subpage module: ${moduleName}`,
      );

      return false;
    }

    const {
      drawer,
      mount,
      primaryContent,
    } = getSettingsSubpageElements();

    if (
      !drawer ||
      !mount ||
      !primaryContent
    ) {
      console.error(
        "[Settings] The subpage drawer structure is missing.",
      );

      return false;
    }

    if (
      settingsSubpageState
        ?.isTransitioning
    ) {
      return false;
    }

    if (
      getCurrentSettingsSubpageEntry()
        ?.moduleName ===
        moduleName &&

      drawer
        .classList
        .contains(
          "is-open",
        )
    ) {
      return true;
    }

    clearSettingsSubpageTimer();

    const isFirstSubpage =
      !settingsSubpageState ||

      !Array.isArray(
        settingsSubpageState
          .stack,
      ) ||

      settingsSubpageState
        .stack
        .length === 0;

    if (isFirstSubpage) {
      settingsSubpageState = {
        stack:
          [],

        isTransitioning:
          true,

        moduleName:
          null,

        parentModuleName:
          null,

        triggerElement:
          null,
      };
    } else {
      settingsSubpageState
        .isTransitioning =
          true;
    }

    const navigationRevision =
      ++settingsSubpageNavigationRevision;

    const previousEntry =
      getCurrentSettingsSubpageEntry();

    if (previousEntry) {
      previousEntry.scrollTop =
        drawer.scrollTop;
    }

    const layer =
      createSettingsSubpageLayer(
        moduleName,
      );

    layer.style.visibility =
      "hidden";

    setSettingsSubpageLayerPosition(
      layer,
      previousEntry
        ? "absolute"
        : "relative",
    );

    mount.style.position =
      "relative";

    mount.appendChild(
      layer,
    );

    const loaded =
      await window
        .loadSettingsModule(
          moduleName,
          "subpage",
          layer,
        );

    if (
      !loaded ||

      navigationRevision !==
        settingsSubpageNavigationRevision ||

      !settingsSubpageState
    ) {
      runDestroyFunction(
        config.destroy,
        moduleName,
      );

      removeSettingsPortaledToasts(
        layer.id,
      );

      layer.remove();

      if (
        navigationRevision ===
          settingsSubpageNavigationRevision &&

        settingsSubpageState
      ) {
        settingsSubpageState
          .isTransitioning =
            false;

        if (isFirstSubpage) {
          cleanupSettingsSubpage(
            false,
          );
        }
      }

      return false;
    }

    const entry = {
      moduleName,

      parentModuleName:
        parentModuleName ||
        previousEntry
          ?.moduleName ||
        null,

      triggerElement:
        triggerElement instanceof
          HTMLElement
          ? triggerElement
          : null,

      layer,

      scrollTop:
        0,
    };

    settingsSubpageState
      .stack
      .push(
        entry,
      );

    syncSettingsSubpageState();

    drawer.hidden =
      false;

    drawer.setAttribute(
      "aria-hidden",
      "false",
    );

    drawer.setAttribute(
      "aria-label",
      moduleName.replaceAll(
        "_",
        " ",
      ),
    );

    layer.style.visibility =
      "visible";

    if (!previousEntry) {
      layer.style.transform =
        "translateX(0)";

      drawer.scrollTop =
        0;

      void drawer.offsetWidth;

      window.requestAnimationFrame(
        () => {
          window.requestAnimationFrame(
            () => {
              if (
                navigationRevision !==
                  settingsSubpageNavigationRevision ||

                !settingsSubpageState
              ) {
                return;
              }

              drawer
                .classList
                .add(
                  "is-open",
                );

              drawer
                .classList
                .remove(
                  "is-closing",
                );

              setSettingsPrimaryContentOpen(
                primaryContent,
                true,
              );
            },
          );
        },
      );
    } else {
      const oldHeight =
        previousEntry
          .layer
          .scrollHeight;

      const newHeight =
        layer.scrollHeight;

      mount.style.height =
        `${Math.max(
          oldHeight,
          newHeight,
        )}px`;

      setSettingsSubpageLayerPosition(
        previousEntry.layer,
        "absolute",
      );

      // Put the incoming layer in its final layout mode before it becomes
      // visible. The transition then changes only its transform, not geometry.
      setSettingsSubpageLayerPosition(
        layer,
        "relative",
      );

      previousEntry
        .layer
        .style
        .display =
          "block";

      previousEntry
        .layer
        .style
        .visibility =
          "visible";

      previousEntry
        .layer
        .style
        .transform =
          "translateX(0)";

      previousEntry
        .layer
        .style
        .willChange =
          "transform";

      previousEntry
        .layer
        .inert =
          true;

      previousEntry
        .layer
        .setAttribute(
          "aria-hidden",
          "true",
        );

      layer.style.transform =
        "translateX(100%)";

      drawer.scrollTop =
        0;

      void layer.offsetWidth;

      window.requestAnimationFrame(
        () => {
          window.requestAnimationFrame(
            () => {
              if (
                navigationRevision !==
                  settingsSubpageNavigationRevision ||

                !settingsSubpageState
              ) {
                return;
              }

              previousEntry
                .layer
                .style
                .transform =
                  "translateX(-100%)";

              layer.style.transform =
                "translateX(0)";
            },
          );
        },
      );
    }

    const transitionDuration =
      getSettingsSubpageTransitionDuration();

    settingsSubpageCloseTimer =
      window.setTimeout(
        () => {
          settingsSubpageCloseTimer =
            null;

          if (
            navigationRevision !==
              settingsSubpageNavigationRevision ||

            !settingsSubpageState
          ) {
            return;
          }

          if (previousEntry) {
            previousEntry
              .layer
              .style
              .display =
                "none";

            previousEntry
              .layer
              .style
              .removeProperty(
                "will-change",
              );
          }

          finishSettingsSubpageLayer(
            layer,
          );

          mount.style.removeProperty(
            "height",
          );

          settingsSubpageState
            .isTransitioning =
              false;

          layer
            .querySelector(
              "button, [href], input, select, textarea, [tabindex]:not([tabindex=\"-1\"])",
            )
            ?.focus({
              preventScroll:
                true,
            });
        },

        transitionDuration,
      );

    return true;
  };

window.closeSettingsSubpage =
  function (
    parentModuleName = null,
  ) {
    if (!settingsSubpageState) {
      if (
        parentModuleName &&
        typeof window.switchTab ===
          "function"
      ) {
        window.switchTab(
          null,
          parentModuleName,
        );
      }

      return;
    }

    if (
      settingsSubpageState
        .isTransitioning
    ) {
      return;
    }

    const {
      drawer,
      mount,
      primaryContent,
    } = getSettingsSubpageElements();

    if (
      !drawer ||
      !mount
    ) {
      cleanupSettingsSubpage(
        true,
      );

      return;
    }

    clearSettingsSubpageTimer();

    document.activeElement
      ?.blur?.();

    const stack =
      settingsSubpageState
        .stack;

    const currentEntry =
      getCurrentSettingsSubpageEntry();

    const previousEntry =
      stack.length > 1
        ? stack[
          stack.length - 2
        ]
        : null;

    const navigationRevision =
      ++settingsSubpageNavigationRevision;

    settingsSubpageState
      .isTransitioning =
        true;

    const transitionDuration =
      getSettingsSubpageTransitionDuration();

    if (previousEntry) {
      const targetParent =
        parentModuleName ||
        currentEntry
          ?.parentModuleName;

      if (
        targetParent &&
        previousEntry
          .moduleName !==
          targetParent
      ) {
        console.warn(
          `[Settings] Expected parent module "${targetParent}", but "${previousEntry.moduleName}" is the previous subpage.`,
        );
      }

      const currentHeight =
        currentEntry
          .layer
          .scrollHeight;

      const previousHeight =
        previousEntry
          .layer
          .scrollHeight;

      mount.style.height =
        `${Math.max(
          currentHeight,
          previousHeight,
        )}px`;

      setSettingsSubpageLayerPosition(
        currentEntry.layer,
        "absolute",
      );

      currentEntry
        .layer
        .style
        .display =
          "block";

      currentEntry
        .layer
        .style
        .visibility =
          "visible";

      currentEntry
        .layer
        .style
        .transform =
          "translateX(0)";

      currentEntry
        .layer
        .style
        .willChange =
          "transform";

      currentEntry
        .layer
        .inert =
          true;

      currentEntry
        .layer
        .setAttribute(
          "aria-hidden",
          "true",
        );

      // The returning layer participates in layout from the beginning of the
      // animation so it does not switch from absolute to relative afterwards.
      setSettingsSubpageLayerPosition(
        previousEntry.layer,
        "relative",
      );

      previousEntry
        .layer
        .style
        .display =
          "block";

      previousEntry
        .layer
        .style
        .visibility =
          "visible";

      previousEntry
        .layer
        .style
        .transform =
          "translateX(-100%)";

      previousEntry
        .layer
        .style
        .willChange =
          "transform";

      previousEntry
        .layer
        .inert =
          false;

      previousEntry
        .layer
        .setAttribute(
          "aria-hidden",
          "false",
        );

      void previousEntry
        .layer
        .offsetWidth;

      window.requestAnimationFrame(
        () => {
          window.requestAnimationFrame(
            () => {
              if (
                navigationRevision !==
                  settingsSubpageNavigationRevision ||

                !settingsSubpageState
              ) {
                return;
              }

              currentEntry
                .layer
                .style
                .transform =
                  "translateX(100%)";

              previousEntry
                .layer
                .style
                .transform =
                  "translateX(0)";
            },
          );
        },
      );

      settingsSubpageCloseTimer =
        window.setTimeout(
          () => {
            settingsSubpageCloseTimer =
              null;

            if (
              navigationRevision !==
                settingsSubpageNavigationRevision ||

              !settingsSubpageState
            ) {
              return;
            }

            stack.pop();

            destroySettingsSubpageEntry(
              currentEntry,
            );

            finishSettingsSubpageLayer(
              previousEntry.layer,
            );

            mount.style.removeProperty(
              "height",
            );

            drawer.scrollTop =
              previousEntry
                .scrollTop ||
              0;

            settingsSubpageState
              .isTransitioning =
                false;

            syncSettingsSubpageState();

            currentEntry
              .triggerElement
              ?.focus?.({
                preventScroll:
                  true,
              });
          },

          transitionDuration,
        );

      return;
    }

    if (!currentEntry) {
      cleanupSettingsSubpage(
        true,
      );

      return;
    }

    setSettingsPrimaryContentOpen(
      primaryContent,
      false,
    );

    drawer
      .classList
      .remove(
        "is-open",
      );

    drawer
      .classList
      .add(
        "is-closing",
      );

    settingsSubpageCloseTimer =
      window.setTimeout(
        () => {
          settingsSubpageCloseTimer =
            null;

          if (
            navigationRevision !==
            settingsSubpageNavigationRevision
          ) {
            return;
          }

          cleanupSettingsSubpage(
            true,
          );
        },

        transitionDuration,
      );
  };

function handleSettingsSubpageNavigation(
  event,
) {
  const navigationTarget =
    event.target.closest?.(
      "[data-settings-target]",
    );

  if (navigationTarget) {
    const settingsContent =
      navigationTarget.closest(
        ".settings-content",
      );

    if (!settingsContent) {
      return;
    }

    const moduleName =
      navigationTarget
        .dataset
        .settingsTarget;

    if (!moduleName) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const currentEntry =
      getCurrentSettingsSubpageEntry();

    const parentModuleName =
      currentEntry
        ?.moduleName ||

      navigationTarget
        .closest(
          ".tab-content",
        )
        ?.id ||

      null;

    void window
      .openSettingsSubpage(
        moduleName,
        parentModuleName,
        navigationTarget,
      );

    return;
  }

  const backTarget =
    event.target.closest?.(
      "[data-settings-back]",
    );

  if (!backTarget) {
    return;
  }

  const {
    drawer,
  } = getSettingsSubpageElements();

  if (
    !drawer ||
    !drawer.contains(
      backTarget,
    )
  ) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();

  window.closeSettingsSubpage(
    getCurrentSettingsSubpageEntry()
      ?.parentModuleName ||
    null,
  );
}

window.goBackToSettingsMenu =
  function () {
    if (
      typeof window.switchTab !==
      "function"
    ) {
      console.error(
        "Settings tab navigation is not available.",
      );

      return;
    }

    window.switchTab(
      null,
      "edit-profile",
    );
  };

window.switchTab =
  function (
    event,
    tabId,
  ) {
    event?.preventDefault?.();

    closeOverlayVisualOnly();

    cleanupSettingsSubpage(
      false,
    );

    const tabs =
      document.querySelectorAll(
        ".tab-content",
      );

    tabs.forEach((tab) => {
      tab.style.display =
        "none";
    });

    const navItems =
      document.querySelectorAll(
        ".settings-nav-item, .meta-box",
      );

    navItems.forEach((item) => {
      item.classList.remove(
        "active",
      );
    });

    const selectedTab =
      document.getElementById(
        tabId,
      );

    if (selectedTab) {
      selectedTab.style.display =
        "block";

      window.loadSettingsModule(
        tabId,
        "tab",
      );
    } else {
      window.loadSettingsModule(
        tabId,
        "tab",
      );
    }

    if (
      event &&
      event.currentTarget
    ) {
      event.currentTarget
        .classList
        .add(
          "active",
        );
    } else {
      const autoLink =
        document.querySelector(
          `.settings-nav-item[onclick*="'${tabId}'"], .settings-nav-item[data-page="${tabId}"]`,
        );

      if (autoLink) {
        autoLink
          .classList
          .add(
            "active",
          );

        setTimeout(
          () => {
            autoLink.scrollIntoView({
              behavior:
                "smooth",

              block:
                "center",
            });
          },

          10,
        );
      }
    }
  };

window.loadContent =
  function (
    pageName,
  ) {
    const selectedTab =
      document.getElementById(
        pageName,
      );

    if (
      selectedTab &&
      selectedTab.style.display ===
        "block"
    ) {
      return;
    }

    window.switchTab(
      null,
      pageName,
    );
  };

window.loadOverlay =
  async function (
    event,
    moduleName,
  ) {
    if (
      typeof event === "string" &&
      moduleName === undefined
    ) {
      moduleName =
        event;

      event =
        null;
    }

    event?.preventDefault?.();

    const config =
      settingsPaths[
        moduleName
      ];

    if (
      !config ||
      config.type !== "overlay"
    ) {
      console.error(
        `[Settings] Invalid overlay module: ${moduleName}`,
      );

      return false;
    }

    let container =
      document.getElementById(
        "settings-overlay-container",
      );

    if (!container) {
      console.error(
        "[Settings] The legal overlay container is missing.",
      );

      return false;
    }

    cleanupSettingsSubpage(
      false,
    );

    if (
      container.parentElement !==
      document.body
    ) {
      document.body.appendChild(
        container,
      );
    }

    const navItems =
      document.querySelectorAll(
        ".settings-nav-item, .meta-box",
      );

    navItems.forEach((item) => {
      item.classList.remove(
        "active",
      );
    });

    if (
      event &&
      event.currentTarget
    ) {
      event.currentTarget
        .classList
        .add(
          "active",
        );
    } else {
      const autoLink =
        document.querySelector(
          `.settings-nav-item[onclick*="'${moduleName}'"], .settings-nav-item[data-page="${moduleName}"]`,
        );

      if (autoLink) {
        autoLink
          .classList
          .add(
            "active",
          );

        setTimeout(
          () => {
            autoLink.scrollIntoView({
              behavior:
                "smooth",

              block:
                "center",
            });
          },

          10,
        );
      }
    }

    container.style.display =
      "block";

    history.pushState(
      {
        overlay:
          moduleName,
      },

      "",

      `#${moduleName}`,
    );

    const loaded =
      await window
        .loadSettingsModule(
          moduleName,
          "overlay",
        );

    if (!loaded) {
      closeOverlayVisualOnly();

      if (
        window.location.hash ===
        `#${moduleName}`
      ) {
        history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}`,
        );
      }

      return false;
    }

    return true;
  };

window.closeOverlay =
  function () {
    const container =
      document.getElementById(
        "settings-overlay-container",
      );

    if (
      container?.style.display !==
      "block"
    ) {
      return;
    }

    if (
      history.state?.overlay
    ) {
      history.back();

      return;
    }

    closeOverlayVisualOnly();
  };

window.loadSettingsModule =
  async function (
    moduleName,
    mode = "tab",
    targetContainer = null,
  ) {
    const config =
      settingsPaths[
        moduleName
      ];

    if (!config) {
      console.error(
        `[Settings] Unknown module: ${moduleName}`,
      );

      return;
    }

    const usesOverlay =
      mode === "overlay" ||
      config.type === "overlay";

    const usesSubpage =
      mode === "subpage";

    const targetId =
      targetContainer?.id ||

      (
        usesOverlay
          ? "settings-overlay-container"
          : usesSubpage
            ? "settings-subpage-content"
            : moduleName
      );

    const container =
      targetContainer ||

      document.getElementById(
        targetId,
      );

    if (!container) {
      console.error(
        `[Settings] Container #${targetId} was not found for module "${moduleName}".`,
      );

      return false;
    }

    const requestKey =
      container;

    const requestId =
      (
        settingsContainerRequests
          .get(requestKey) ||
        0
      ) + 1;

    settingsContainerRequests.set(
      requestKey,
      requestId,
    );

    const isCurrentRequest =
      () => {
        return (
          settingsContainerRequests
            .get(requestKey) ===
          requestId
        );
      };

    const shouldFetchHtml =
      Boolean(config.html) &&

      (
        isLocalhost ||
        usesOverlay ||
        container
          .innerHTML
          .trim() ===
          ""
      );

    try {
      if (shouldFetchHtml) {
        const htmlPath =
          getVersionedSettingsPath(
            config.html,
            Date.now().toString(),
          );

        const response =
          await fetch(
            htmlPath,

            isLocalhost
              ? {
                cache:
                  "no-store",
              }
              : undefined,
          );

        if (!response.ok) {
          throw new Error(
            `HTTP ${response.status} while loading ${config.html}`,
          );
        }

        const html =
          await response.text();

        if (
          !isCurrentRequest()
        ) {
          return false;
        }

        runDestroyFunction(
          config.destroy,
          moduleName,
        );

        removeSettingsPortaledToasts(
          targetId,
        );

        container.innerHTML =
          html.replace(
            /<link\b[^>]*>/gi,
            "",
          );
      }

      await ensureSettingsAsset(
        "css",
        config.style,
        false,
        isLocalhost,
      );

      await ensureSettingsAsset(
        "js",
        config.script,
        config.isModule,
      );

      if (config.extraScript) {
        await ensureSettingsAsset(
          "js",
          config.extraScript,
          config.extraScriptIsModule,
        );
      }

      if (
        !isCurrentRequest()
      ) {
        return false;
      }

      await runInitFunction(
        config.init,
        targetId,
        moduleName,
        config.autoInit,
      );

      if (
        !isCurrentRequest()
      ) {
        return false;
      }

      portalSettingsToasts(
        container,
        targetId,
      );

      window.LanguageProvider
        ?.translatePage?.();

      return true;
    } catch (error) {
      if (
        !isCurrentRequest()
      ) {
        return false;
      }

      console.error(
        `[Settings] Module "${moduleName}" failed to load:`,
        error,
      );

      return false;
    }
  };

function ensureSettingsAsset(
  type,
  path,
  isModule = false,
  forceReload = false,
) {
  if (!path) {
    return Promise.resolve();
  }

  if (type === "css") {
    const existingLink =
      findSettingsAsset(
        "css",
        path,
      );

    const cssPath =
      getVersionedSettingsPath(
        path,

        forceReload
          ? Date.now().toString()
          : SETTINGS_ASSET_SESSION_VERSION,
      );

    if (existingLink) {
      existingLink.dataset.settingsAsset =
        path;

      if (forceReload) {
        existingLink.dataset.settingsStatus =
          "loading";

        return new Promise(
          (
            resolve,
            reject,
          ) => {
            existingLink.addEventListener(
              "load",
              () => {
                existingLink.dataset.settingsStatus =
                  "loaded";

                resolve();
              },
              {
                once:
                  true,
              },
            );

            existingLink.addEventListener(
              "error",
              () => {
                existingLink.dataset.settingsStatus =
                  "error";

                reject(
                  new Error(
                    `Failed to load stylesheet: ${path}`,
                  ),
                );
              },
              {
                once:
                  true,
              },
            );

            existingLink.href =
              cssPath;
          },
        );
      }

      if (
        existingLink
          .dataset
          .settingsStatus ===
        "error"
      ) {
        return Promise.reject(
          new Error(
            `Failed to load stylesheet: ${path}`,
          ),
        );
      }

      if (
        existingLink
          .dataset
          .settingsStatus ===
          "loading" ||

        !existingLink.sheet
      ) {
        return new Promise(
          (
            resolve,
            reject,
          ) => {
            existingLink.addEventListener(
              "load",
              resolve,
              {
                once:
                  true,
              },
            );

            existingLink.addEventListener(
              "error",
              () =>
                reject(
                  new Error(
                    `Failed to load stylesheet: ${path}`,
                  ),
                ),
              {
                once:
                  true,
              },
            );
          },
        );
      }

      existingLink.dataset.settingsStatus =
        "loaded";

      return Promise.resolve();
    }

    const link =
      document.createElement(
        "link",
      );

    link.rel =
      "stylesheet";

    link.href =
      cssPath;

    link.dataset.settingsAsset =
      path;

    link.dataset.settingsStatus =
      "loading";

    return new Promise(
      (
        resolve,
        reject,
      ) => {
        link.addEventListener(
          "load",
          () => {
            link.dataset.settingsStatus =
              "loaded";

            resolve();
          },
          {
            once:
              true,
          },
        );

        link.addEventListener(
          "error",
          () => {
            link.dataset.settingsStatus =
              "error";

            reject(
              new Error(
                `Failed to load stylesheet: ${path}`,
              ),
            );
          },
          {
            once:
              true,
          },
        );

        document.head.appendChild(
          link,
        );
      },
    );
  }

  if (type !== "js") {
    return Promise.reject(
      new Error(
        `Unsupported settings asset type: ${type}`,
      ),
    );
  }

  const existingScript =
    findSettingsAsset(
      "js",
      path,
    );

  if (existingScript) {
    existingScript.dataset.settingsAsset =
      path;

    if (
      existingScript
        .dataset
        .settingsStatus ===
      "loading"
    ) {
      return new Promise(
        (
          resolve,
          reject,
        ) => {
          existingScript.addEventListener(
            "load",

            () => {
              resolve();
            },

            {
              once:
                true,
            },
          );

          existingScript.addEventListener(
            "error",

            () => {
              reject(
                new Error(
                  `Settings script failed to load: ${path}`,
                ),
              );
            },

            {
              once:
                true,
            },
          );
        },
      );
    }

    if (
      existingScript
        .dataset
        .settingsStatus ===
      "failed"
    ) {
      existingScript.remove();

      return ensureSettingsAsset(
        type,
        path,
        isModule,
        forceReload,
      );
    }

    return Promise.resolve();
  }

  return new Promise(
    (
      resolve,
      reject,
    ) => {
      const script =
        document.createElement(
          "script",
        );

      script.src =
        getVersionedSettingsPath(
          path,
        );

      script.dataset.settingsAsset =
        path;

      script.dataset.settingsStatus =
        "loading";

      if (isModule) {
        script.type =
          "module";
      }

      script.onload =
        () => {
          script.dataset.settingsStatus =
            "loaded";

          resolve();
        };

      script.onerror =
        () => {
          script.dataset.settingsStatus =
            "failed";

          reject(
            new Error(
              `Settings script failed to load: ${path}`,
            ),
          );
        };

      document.body.appendChild(
        script,
      );
    },
  );
}

window.injectAsset =
  function (
    type,
    path,
    callback,
    isModule = false,
    forceReload = false,
  ) {
    const request =
      ensureSettingsAsset(
        type,
        path,
        isModule,
        forceReload,
      );

    request
      .then(() => {
        callback?.();
      })
      .catch((error) => {
        console.error(
          "[Settings] Asset injection failed:",
          error,
        );
      });

    return request;
  };

function runDestroyFunction(
  funcName,
  moduleName,
) {
  if (!funcName) {
    return;
  }

  const destroyer =
    window[funcName];

  if (
    typeof destroyer !==
    "function"
  ) {
    return;
  }

  try {
    destroyer();
  } catch (error) {
    console.error(
      `[Settings] Cleanup failed for module "${moduleName}":`,
      error,
    );
  }
}

async function runInitFunction(
  funcName,
  elementId,
  moduleName,
  autoInit = false,
) {
  if (!funcName) {
    if (autoInit) {
      return;
    }

    throw new Error(
      `No initializer is configured for module "${moduleName}".`,
    );
  }

  const deadline =
    Date.now() +
    SETTINGS_INIT_TIMEOUT_MS;

  while (
    typeof window[funcName] !==
      "function" &&

    Date.now() <
      deadline
  ) {
    await new Promise(
      (resolve) => {
        window.setTimeout(
          resolve,
          50,
        );
      },
    );
  }

  const initializer =
    window[funcName];

  if (
    typeof initializer !==
    "function"
  ) {
    throw new Error(
      `Initializer "${funcName}" was not registered by module "${moduleName}".`,
    );
  }

  await initializer(
    elementId,
  );
}

document.addEventListener(
  "click",
  handleSettingsSubpageNavigation,
  true,
);

function initSettingsStartup() {
  if (
    window.location.hash ===
    "#undefined"
  ) {
    history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}`,
    );
  }

  if (
    settingsPaths.theme_manager
  ) {
    window.injectAsset(
      "js",

      settingsPaths
        .theme_manager
        .script,

      null,

      settingsPaths
        .theme_manager
        .isModule,
    );
  }

  if (
    settingsPaths
      .language_manager
  ) {
    window.injectAsset(
      "js",

      settingsPaths
        .language_manager
        .script,

      null,

      settingsPaths
        .language_manager
        .isModule,
    );
  }

  const startCheck =
    setInterval(
      () => {
        const profileContainer =
          document.getElementById(
            "edit-profile",
          );

        if (!profileContainer) {
          return;
        }

        clearInterval(
          startCheck,
        );

        const requestedTab =
          sessionStorage.getItem(
            "settings_initial_tab",
          );

        if (requestedTab) {
          window.switchTab(
            null,
            requestedTab,
          );

          sessionStorage.removeItem(
            "settings_initial_tab",
          );

          return;
        }

        window.switchTab(
          null,
          "edit-profile",
        );
      },

      100,
    );
}

if (
  document.readyState ===
  "loading"
) {
  document.addEventListener(
    "DOMContentLoaded",
    initSettingsStartup,
  );
} else {
  initSettingsStartup();
}