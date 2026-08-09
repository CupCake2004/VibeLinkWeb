"use strict";

const LOGIN_DECISION_SIGNAL_NAMES = Object.freeze([
  ["newInstallation", "new_installation", "known_installation"],
  ["newBrowser", "new_browser", "known_browser"],
  ["newOperatingSystem", "new_operating_system", "known_operating_system"],
  ["newNetwork", "new_network", "known_network"],
  ["previouslyReported", "previously_reported", "not_previously_reported"],
  ["sessionBurst", "session_burst", "normal_session_volume"],
]);

function buildSecurityLoginDecision(installationState = {}, sessionBurst = false) {
  const context = {
    ...installationState,
    sessionBurst: Boolean(sessionBurst),
  };
  const triggerSignals = LOGIN_DECISION_SIGNAL_NAMES
    .filter(([property]) => Boolean(context[property]))
    .map(([, positiveSignal]) => positiveSignal);
  const contextSignals = LOGIN_DECISION_SIGNAL_NAMES.map(
    ([property, positiveSignal, negativeSignal]) =>
      context[property] ? positiveSignal : negativeSignal,
  );

  return {
    shouldCreateAlert: triggerSignals.length > 0,
    reason: triggerSignals.length > 0
      ? "risk_signals_detected"
      : "known_context_without_risk_signals",
    triggerSignals,
    contextSignals,
  };
}

module.exports = {
  buildSecurityLoginDecision,
};
