import {
  auth,
} from "../../../login/firebase-config.js";

import {
  EmailAuthProvider,
  PhoneAuthProvider,
  PhoneMultiFactorGenerator,
  RecaptchaVerifier,
  TotpMultiFactorGenerator,
  getMultiFactorResolver,
  multiFactor,
  reauthenticateWithCredential,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

const QR_CODE_LIBRARY_URL =
  "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";

let qrCodeLibraryPromise = null;

function assertSignedInUser(user) {
  if (!user?.uid) {
    throw new Error("two-step/auth-required");
  }
}

function normalizeCode(code) {
  return String(code || "").replace(/\D/g, "").slice(0, 6);
}

export function isMultiFactorRequiredError(error) {
  return error?.code === "auth/multi-factor-auth-required";
}

export function createMultiFactorResolver(error) {
  if (!isMultiFactorRequiredError(error)) {
    return null;
  }

  return getMultiFactorResolver(auth, error);
}

export function getFactorType(factor) {
  if (factor?.factorId === TotpMultiFactorGenerator.FACTOR_ID) {
    return "totp";
  }

  if (factor?.factorId === PhoneMultiFactorGenerator.FACTOR_ID) {
    return "phone";
  }

  return "unknown";
}

export function getLocalFactorOverview(user) {
  if (!user?.uid) {
    return [];
  }

  return multiFactor(user).enrolledFactors.map((factor) => ({
    uid: String(factor.uid || ""),
    factorId: String(factor.factorId || ""),
    type: getFactorType(factor),
    displayName: String(factor.displayName || ""),
    phoneNumber: String(factor.phoneNumber || ""),
    enrollmentTime: String(factor.enrollmentTime || ""),
  }));
}

export async function refreshCurrentUser(user = auth.currentUser) {
  assertSignedInUser(user);
  await user.reload();
  return auth.currentUser;
}

export async function reauthenticateWithPassword(user, password) {
  assertSignedInUser(user);

  if (!user.email) {
    throw new Error("two-step/password-provider-required");
  }

  const credential = EmailAuthProvider.credential(
    user.email,
    String(password || ""),
  );

  return reauthenticateWithCredential(user, credential);
}

export async function beginTotpEnrollment(user) {
  assertSignedInUser(user);

  const session = await multiFactor(user).getSession();
  const secret = await TotpMultiFactorGenerator.generateSecret(session);

  return {
    secret,
    secretKey: String(secret.secretKey || ""),
    qrCodeUrl: secret.generateQrCodeUrl(
      user.email || user.uid,
      "VibeLink",
    ),
    codeIntervalSeconds: Number(secret.codeIntervalSeconds || 30),
  };
}

export async function finishTotpEnrollment(
  user,
  secret,
  code,
  displayName = "Authenticator app",
) {
  assertSignedInUser(user);

  const assertion = TotpMultiFactorGenerator.assertionForEnrollment(
    secret,
    normalizeCode(code),
  );

  await multiFactor(user).enroll(assertion, displayName);
  await user.reload();

  return getLocalFactorOverview(auth.currentUser || user);
}

export function createInvisibleRecaptcha(containerId) {
  return new RecaptchaVerifier(
    auth,
    containerId,
    {
      size: "invisible",
    },
  );
}

export async function beginPhoneEnrollment(
  user,
  phoneNumber,
  recaptchaVerifier,
) {
  assertSignedInUser(user);

  const session = await multiFactor(user).getSession();
  const provider = new PhoneAuthProvider(auth);

  return provider.verifyPhoneNumber(
    {
      phoneNumber: String(phoneNumber || "").trim(),
      session,
    },
    recaptchaVerifier,
  );
}

export async function finishPhoneEnrollment(
  user,
  verificationId,
  code,
  displayName = "Text message",
) {
  assertSignedInUser(user);

  const credential = PhoneAuthProvider.credential(
    verificationId,
    normalizeCode(code),
  );

  const assertion = PhoneMultiFactorGenerator.assertion(credential);

  await multiFactor(user).enroll(assertion, displayName);
  await user.reload();

  return getLocalFactorOverview(auth.currentUser || user);
}

export async function removeEnrolledFactor(user, factorUid) {
  assertSignedInUser(user);

  const target = multiFactor(user).enrolledFactors.find(
    (factor) => factor.uid === factorUid,
  );

  if (!target) {
    throw new Error("two-step/factor-not-found");
  }

  let tokenExpired = false;

  try {
    await multiFactor(user).unenroll(target);
  } catch (error) {
    if (error?.code !== "auth/user-token-expired") {
      throw error;
    }

    tokenExpired = true;
  }

  if (!tokenExpired) {
    try {
      await user.reload();
    } catch (error) {
      if (error?.code !== "auth/user-token-expired") {
        throw error;
      }

      tokenExpired = true;
    }
  }

  const factors = tokenExpired
    ? getLocalFactorOverview(user).filter((factor) => factor.uid !== factorUid)
    : getLocalFactorOverview(auth.currentUser || user);

  return {
    factors,
    tokenExpired,
  };
}

export function getResolverFactors(resolver) {
  return (resolver?.hints || []).map((hint) => ({
    hint,
    uid: String(hint.uid || ""),
    factorId: String(hint.factorId || ""),
    type: getFactorType(hint),
    displayName: String(hint.displayName || ""),
    phoneNumber: String(hint.phoneNumber || ""),
  }));
}

export async function beginResolverPhoneChallenge(
  resolver,
  hint,
  recaptchaVerifier,
) {
  const provider = new PhoneAuthProvider(auth);

  return provider.verifyPhoneNumber(
    {
      multiFactorHint: hint,
      session: resolver.session,
    },
    recaptchaVerifier,
  );
}

export async function resolveTotpChallenge(resolver, hint, code) {
  const assertion = TotpMultiFactorGenerator.assertionForSignIn(
    hint.uid,
    normalizeCode(code),
  );

  return resolver.resolveSignIn(assertion);
}

export async function resolvePhoneChallenge(
  resolver,
  verificationId,
  code,
) {
  const credential = PhoneAuthProvider.credential(
    verificationId,
    normalizeCode(code),
  );

  const assertion = PhoneMultiFactorGenerator.assertion(credential);
  return resolver.resolveSignIn(assertion);
}

export async function renderQrCode(container, text) {
  if (!container) {
    throw new Error("two-step/qr-container-missing");
  }

  if (!window.QRCode) {
    if (!qrCodeLibraryPromise) {
      qrCodeLibraryPromise = new Promise((resolve, reject) => {
        const existing = document.querySelector(
          `script[src="${QR_CODE_LIBRARY_URL}"]`,
        );

        if (existing) {
          existing.addEventListener("load", resolve, { once: true });
          existing.addEventListener("error", reject, { once: true });
          return;
        }

        const script = document.createElement("script");
        script.src = QR_CODE_LIBRARY_URL;
        script.referrerPolicy = "no-referrer";
        script.addEventListener("load", resolve, { once: true });
        script.addEventListener("error", reject, { once: true });
        document.head.appendChild(script);
      }).catch((error) => {
        qrCodeLibraryPromise = null;
        throw error;
      });
    }

    await qrCodeLibraryPromise;
  }

  container.replaceChildren();

  new window.QRCode(container, {
    text,
    width: 208,
    height: 208,
    colorDark: "#111827",
    colorLight: "#ffffff",
    correctLevel: window.QRCode.CorrectLevel.M,
  });
}
