"use strict";

function isExactInstallationSession(
  sessionInstallationId,
  requestedInstallationId,
) {
  const stored = String(sessionInstallationId || "").trim();
  const requested = String(requestedInstallationId || "").trim();

  return Boolean(stored && requested && stored === requested);
}

module.exports = {
  isExactInstallationSession,
};
