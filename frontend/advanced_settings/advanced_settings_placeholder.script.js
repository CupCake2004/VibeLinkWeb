let activePlaceholderRoot = null;

function translatePlaceholder(root) {
  window.LanguageProvider?.translatePage?.();

  root
    ?.querySelectorAll("[data-i18n-aria-label]")
    .forEach((element) => {
      const key = element.dataset.i18nAriaLabel;
      const label = window.LanguageProvider?.getText?.(key);

      if (label) {
        element.setAttribute("aria-label", label);
      }
    });
}

function findPlaceholderRoot(containerId) {
  const container = document.getElementById(containerId);

  if (!container) {
    return null;
  }

  return container.matches(".advanced-settings-placeholder")
    ? container
    : container.querySelector(".advanced-settings-placeholder");
}

export function initAdvancedSettingsPlaceholder(containerId) {
  const root = findPlaceholderRoot(containerId);

  if (!root) {
    throw new Error(
      `Advanced Settings placeholder was not found in #${containerId}.`,
    );
  }

  if (activePlaceholderRoot && activePlaceholderRoot !== root) {
    activePlaceholderRoot.removeAttribute("data-ready");
  }

  activePlaceholderRoot = root;
  activePlaceholderRoot.dataset.ready = "true";

  translatePlaceholder(activePlaceholderRoot);
}

export function destroyAdvancedSettingsPlaceholder() {
  activePlaceholderRoot?.removeAttribute("data-ready");
  activePlaceholderRoot = null;
}

window.initAdvancedSettingsPlaceholder = initAdvancedSettingsPlaceholder;
window.destroyAdvancedSettingsPlaceholder = destroyAdvancedSettingsPlaceholder;
