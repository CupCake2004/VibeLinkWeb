"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildSecurityLoginDecision,
} = require("../security_alert_logic");

const {
  executeSecurityDeliveryChannels,
  isEligiblePushEndpoint,
} = require("../security_alert_delivery_logic");

test("known device and known context do not create a security alert", () => {
  const decision = buildSecurityLoginDecision({
    newInstallation: false,
    newBrowser: false,
    newOperatingSystem: false,
    newNetwork: false,
    previouslyReported: false,
  }, false);

  assert.equal(decision.shouldCreateAlert, false);
  assert.equal(decision.reason, "known_context_without_risk_signals");
  assert.deepEqual(decision.triggerSignals, []);
  assert.ok(decision.contextSignals.includes("known_installation"));
  assert.ok(decision.contextSignals.includes("known_network"));
});

test("new device creates a security alert decision", () => {
  const decision = buildSecurityLoginDecision({
    newInstallation: true,
    newBrowser: true,
    newOperatingSystem: true,
    newNetwork: true,
    previouslyReported: false,
  }, false);

  assert.equal(decision.shouldCreateAlert, true);
  assert.equal(decision.reason, "risk_signals_detected");
  assert.ok(decision.triggerSignals.includes("new_installation"));
  assert.ok(decision.triggerSignals.includes("new_browser"));
});

test("push excludes the source installation for every security event", () => {
  const sourceEndpoint = {
    status: "active",
    installationId: "phone-installation",
    registrationToken: "source-token",
  };
  const laptopEndpoint = {
    status: "active",
    installationId: "laptop-installation",
    registrationToken: "laptop-token",
  };
  const alert = {
    type: "new_sign_in",
    installationId: "phone-installation",
  };

  assert.equal(isEligiblePushEndpoint(sourceEndpoint, alert), false);
  assert.equal(isEligiblePushEndpoint(laptopEndpoint, alert), true);

  assert.equal(isEligiblePushEndpoint(sourceEndpoint, {
    type: "other_sessions_revoked",
    installationId: "phone-installation",
  }), false);
  assert.equal(isEligiblePushEndpoint(laptopEndpoint, {
    type: "other_sessions_revoked",
    installationId: "phone-installation",
  }), true);
});

test("email failure does not prevent push delivery", async () => {
  let pushWasCalled = false;
  const result = await executeSecurityDeliveryChannels({
    emailTask: async () => {
      const error = new Error("SMTP unavailable");
      error.code = "EAUTH";
      throw error;
    },
    pushTask: async () => {
      pushWasCalled = true;
      return {
        state: "sent",
        sentCount: 1,
        failureCount: 0,
        transientFailure: false,
        errorCode: "",
      };
    },
  });

  assert.equal(pushWasCalled, true);
  assert.equal(result.email.state, "retry");
  assert.equal(result.email.errorCode, "EAUTH");
  assert.equal(result.push.state, "sent");
  assert.equal(result.push.sentCount, 1);
});

test("multiple installations remain independently eligible for push", () => {
  const endpoints = [
    {
      id: "source",
      status: "active",
      installationId: "phone-installation",
      registrationToken: "phone-token",
    },
    {
      id: "laptop-one",
      status: "active",
      installationId: "laptop-installation-one",
      registrationToken: "laptop-one-token",
    },
    {
      id: "laptop-two",
      status: "active",
      installationId: "laptop-installation-two",
      registrationToken: "laptop-two-token",
    },
    {
      id: "revoked",
      status: "revoked",
      installationId: "old-installation",
      registrationToken: "old-token",
    },
  ];
  const eligibleIds = endpoints
    .filter((endpoint) => isEligiblePushEndpoint(endpoint, {
      type: "high_risk_sign_in",
      installationId: "phone-installation",
    }))
    .map((endpoint) => endpoint.id);

  assert.deepEqual(eligibleIds, ["laptop-one", "laptop-two"]);
});
