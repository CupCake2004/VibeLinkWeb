"use strict";

function getDisabledChannelResult(channel) {
  if (channel === "email") {
    return {
      state: "disabled",
      messageId: "",
      acceptedCount: 0,
      rejectedCount: 0,
      transientFailure: false,
      errorCode: "",
    };
  }

  return {
    state: "disabled",
    sentCount: 0,
    failureCount: 0,
    transientFailure: false,
    errorCode: "",
  };
}

function getUnexpectedChannelFailure(channel, error) {
  const errorCode = String(
    error?.code || error?.name || `${channel}-delivery-failed`,
  ).slice(0, 120);

  if (channel === "email") {
    return {
      state: "retry",
      messageId: "",
      acceptedCount: 0,
      rejectedCount: 0,
      transientFailure: true,
      errorCode,
    };
  }

  return {
    state: "retry",
    sentCount: 0,
    failureCount: 0,
    transientFailure: true,
    errorCode,
  };
}

async function executeSecurityDeliveryChannels({
  emailTask = null,
  pushTask = null,
  onChannelError = null,
} = {}) {
  const execute = async (channel, task) => {
    if (typeof task !== "function") {
      return getDisabledChannelResult(channel);
    }

    try {
      return await task();
    } catch (error) {
      onChannelError?.(channel, error);
      return getUnexpectedChannelFailure(channel, error);
    }
  };

  const [email, push] = await Promise.all([
    execute("email", emailTask),
    execute("push", pushTask),
  ]);

  return { email, push };
}

function isEligiblePushEndpoint(endpoint = {}, alert = {}) {
  if (!endpoint.registrationToken || endpoint.status !== "active") {
    return false;
  }

  return !(
    alert.installationId &&
    endpoint.installationId &&
    endpoint.installationId === alert.installationId
  );
}

module.exports = {
  executeSecurityDeliveryChannels,
  getDisabledChannelResult,
  isEligiblePushEndpoint,
};
