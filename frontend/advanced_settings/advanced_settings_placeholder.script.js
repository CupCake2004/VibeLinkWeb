let activePlaceholderRoot = null;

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

  window.LanguageProvider?.translatePage?.();
}

export function destroyAdvancedSettingsPlaceholder() {
  activePlaceholderRoot?.removeAttribute("data-ready");
  activePlaceholderRoot = null;
}

window.initAdvancedSettingsPlaceholder = initAdvancedSettingsPlaceholder;
window.destroyAdvancedSettingsPlaceholder = destroyAdvancedSettingsPlaceholder;
