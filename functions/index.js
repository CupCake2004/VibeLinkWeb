const {
    onDocumentUpdated,
    onDocumentWritten
} = require("firebase-functions/v2/firestore");

const {
    onCall,
    HttpsError
} = require("firebase-functions/v2/https");

const {
    beforeUserSignedIn
} = require(
    "firebase-functions/v2/identity"
);

const { setGlobalOptions } = require("firebase-functions/v2");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const {
    applicationDefault,
    initializeApp
} = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const {
    FieldValue,
    getFirestore,
    Timestamp
} = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const { logger } = require("firebase-functions");
const { ZipArchive } = require("archiver");

const {
    closeLoginActivitySession,
    recordLoginActivityBeforeSignIn,
    ensureLoginActivitySession,
    getLoginActivity,
    revokeLoginSession,
    revokeOtherLoginSessions
} = require("./login_activity.functions");
const {
    getTrustedDevices,
    removeAllTrustedDevices,
    removeTrustedDevice,
    trustCurrentDevice
} = require("./trusted_devices.functions");
const {
    acknowledgeSecurityAlertEntry,
    getSecurityAlertOverview,
    getSecurityPushConfiguration,
    markAllSecurityAlertsReviewed,
    recordAccountDeletionRequestSecurityAlert,
    recordAccountDeletionStatusSecurityAlert,
    recordSecurityAction,
    recordSecurityLoginSession,
    registerSecurityPushEndpoint,
    reportSecurityAlertEntry,
    unregisterSecurityPushEndpoint,
    updateSecurityAlertSettings
} = require("./security_alerts.functions");
const {
    processSecurityAlertDelivery,
    retrySecurityAlertDeliveries
} = require("./security_alert_delivery");

const {
  getSecurityCheckup,
} = require("./security_checkup.functions");

const {
    completeTwoStepAccessVerification,
    getTwoStepVerificationOverview,
    reconcileTwoStepVerificationState,
    requestTwoStepEmailVerification,
    verifyTwoStepEmailCode
} = require("./two_step_verification.functions");

const {
    cleanupAccountRecoveryCases,
    completeAccountRecoveryFollowup,
    completeAccountRecoveryPassword,
    decideTrustedSessionRecovery,
    disableRecoveryCodes,
    getAccountRecoveryCaseStatus,
    getAccountRecoveryFollowup,
    getRecoveryMethodsOverview,
    getTrustedSessionRecoveryRequests,
    listAccountRecoveryReviewQueue,
    regenerateRecoveryCodes,
    reviewAccountRecoveryCase,
    selectAccountRecoveryMethod,
    selectAccountRecoveryIdentityMethod,
    startAccountRecovery,
    updateAccountRecoveryReason,
    verifyAccountRecoveryMethod
} = require("./account_recovery.functions");

const {
    beginRememberedDeviceRegistration,
    beginRememberedDeviceSignIn,
    cleanupExpiredRememberedDevices,
    completeRememberedDeviceRegistration,
    completeRememberedDeviceSignIn,
    refreshRememberedDeviceSecurityContext,
    revokeAllRememberedDeviceCredentials,
    revokeRememberedDeviceCredential
} = require("./remembered_device.functions");

const {
    cleanupExpiredRememberedBrowsers,
    rememberedDeviceGateway
} = require("./remembered_browser.functions");

const {
    decideRecoveryContactApproval,
    ensureProfileUsername,
    getRecoveryContactsOverview,
    inviteRecoveryContact,
    removeRecoveryContact,
    respondToRecoveryContactInvite
} = require("./recovery_contacts.functions");

const {
    deactivateAccount,
    getAccountLifecycleState,
    reactivateAccount
} = require("./account_lifecycle.functions");

const {
    cancelAccountDeletion,
    processExpiredAccountDeletions,
    requestAccountDeletion
} = require("./account_deletion.functions");

const {
    getAccessInformationOverview
} = require("./access_information.functions");

const {
    backfillPublicProfileSearchIndex,
    searchPublicProfiles,
    syncPublicProfileSearchIndex
} = require("./people_search.functions");

const conversationFunctions = require("./conversation.functions");
const reciprocityPilotFunctions = require("./conversation.reciprocity-pilot.functions");
const conversationE2eeFunctions = require("./conversation.e2ee.functions");
const conversationE2eeRetentionFunctions = require("./conversation.e2ee.retention.functions");
const { DURATIONS: CONVERSATION_DURATIONS } = require("./conversation.logic");

const {
    assertAccountActive,
    isAccountDeactivated,
    requireActiveAuthenticatedRequest
} = require("./account_state_guard");

const {
    SECURITY_ALERT_TYPES,
    createSecurityAlert
} = require("./security_alert_engine");
const crypto = require("node:crypto");

initializeApp();

const authAdmin = getAuth();
const db = getFirestore();

function getStorageBucket() {
    return getStorage().bucket();
}

setGlobalOptions({
    region: "us-central1"
});

const EMAIL_CHANGE_RESUME_TTL_MS =
    60 * 60 * 1000;

const EMAIL_CHANGE_RECENT_LOGIN_SECONDS =
    10 * 60;

async function recordSecurityAlertSafely(
    payload,
    context = "unknown"
) {
    try {
        return await createSecurityAlert(payload);
    } catch (error) {
        logger.error(
            "Security alert recording failed without blocking the account operation.",
            {
                context,
                uid: payload?.uid || null,
                type: payload?.type || null,
                errorCode:
                    error?.code || null,
                errorMessage:
                    error?.message ||
                    String(error)
            }
        );

        return null;
    }
}

function normalizeAccountEmail(value) {
    return String(value || "")
        .trim()
        .toLowerCase();
}

function hashEmailChangeSecret(secret) {
    return crypto
        .createHash("sha256")
        .update(secret)
        .digest("hex");
}

function parseEmailChangeResumeToken(value) {
    const token =
        String(value || "").trim();

    const separatorIndex =
        token.indexOf(".");

    if (
        separatorIndex <= 0 ||
        separatorIndex ===
            token.length - 1
    ) {
        throw new HttpsError(
            "invalid-argument",
            "Tokenul de reluare este invalid."
        );
    }

    return {
        uid:
            token.slice(
                0,
                separatorIndex
            ),

        secret:
            token.slice(
                separatorIndex + 1
            )
    };
}

function emailChangeSecretMatches(
    storedHash,
    secret
) {
    const expected =
        Buffer.from(
            String(storedHash || ""),
            "hex"
        );

    const received =
        Buffer.from(
            hashEmailChangeSecret(secret),
            "hex"
        );

    return (
        expected.length > 0 &&
        expected.length ===
            received.length &&
        crypto.timingSafeEqual(
            expected,
            received
        )
    );
}

exports.prepareEmailChangeResume = onCall(
    async (request) => {
        await requireActiveAuthenticatedRequest(request);

        const authTime =
            Number(
                request.auth.token
                    ?.auth_time
            );

        const nowSeconds =
            Math.floor(
                Date.now() / 1000
            );

        if (
            !Number.isFinite(authTime) ||
            nowSeconds - authTime >
                EMAIL_CHANGE_RECENT_LOGIN_SECONDS
        ) {
            throw new HttpsError(
                "failed-precondition",
                "Autentificarea recentă este necesară."
            );
        }

        const newEmail =
            normalizeAccountEmail(
                request.data?.newEmail
            );

        if (
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/
                .test(newEmail)
        ) {
            throw new HttpsError(
                "invalid-argument",
                "Noua adresă de email este invalidă."
            );
        }

        const user =
            await authAdmin.getUser(
                request.auth.uid
            );

        const currentEmail =
            normalizeAccountEmail(
                user.email
            );

        const hasPasswordProvider =
            user.providerData.some(
                (provider) =>
                    provider.providerId ===
                    "password"
            );

        if (
            !currentEmail ||
            !hasPasswordProvider
        ) {
            throw new HttpsError(
                "failed-precondition",
                "Contul nu poate folosi schimbarea adresei de email."
            );
        }

        if (currentEmail === newEmail) {
            throw new HttpsError(
                "already-exists",
                "Noua adresă este identică cu adresa actuală."
            );
        }

        const secret =
            crypto
                .randomBytes(32)
                .toString("base64url");

        const expiresAt =
            Timestamp.fromMillis(
                Date.now() +
                    EMAIL_CHANGE_RESUME_TTL_MS
            );

        await db
            .collection(
                "email_change_sessions"
            )
            .doc(user.uid)
            .set({
                uid: user.uid,
                currentEmail,
                newEmail,
                secretHash:
                    hashEmailChangeSecret(
                        secret
                    ),
                createdAt:
                    FieldValue
                        .serverTimestamp(),
                expiresAt,
                consumed: false
            });

        await recordSecurityAlertSafely(
            {
                uid: user.uid,
                type:
                    SECURITY_ALERT_TYPES
                        .EMAIL_CHANGE_REQUESTED,
                sourceEventId:
                    `email-change-request:${hashEmailChangeSecret(secret)}`,
                language:
                    request.data?.language,
                recipientOverrides: [
                    currentEmail
                ]
            },
            "prepare-email-change"
        );

        return {
            uid: user.uid,
            newEmail,

            resumeToken:
                `${user.uid}.${secret}`,

            expiresAt:
                expiresAt
                    .toDate()
                    .toISOString()
        };
    }
);

exports.resumeEmailChangeSession = onCall(
    async (request) => {
        const {
            uid,
            secret
        } =
            parseEmailChangeResumeToken(
                request.data?.resumeToken
            );

        await assertAccountActive(uid);

        if (
            request.auth &&
            request.auth.uid !== uid
        ) {
            throw new HttpsError(
                "permission-denied",
                "Sesiunea autentificată nu corespunde UID-ului original."
            );
        }

        const resumeRef =
            db
                .collection(
                    "email_change_sessions"
                )
                .doc(uid);

        const snapshot =
            await resumeRef.get();

        if (!snapshot.exists) {
            throw new HttpsError(
                "not-found",
                "Sesiunea de reluare nu mai există."
            );
        }

        const resumeData =
            snapshot.data();

        if (
            resumeData.consumed ||
            !emailChangeSecretMatches(
                resumeData.secretHash,
                secret
            ) ||
            resumeData.expiresAt
                ?.toMillis?.() <=
                Date.now()
        ) {
            throw new HttpsError(
                "permission-denied",
                "Sesiunea de reluare este invalidă sau expirată."
            );
        }

        const user =
            await authAdmin.getUser(uid);

        const updatedEmail =
            normalizeAccountEmail(
                user.email
            );

        if (
            !updatedEmail ||
            updatedEmail !==
                resumeData.newEmail ||
            !user.emailVerified
        ) {
            throw new HttpsError(
                "failed-precondition",
                "Noua adresă nu a fost încă confirmată."
            );
        }

        const customToken =
            await authAdmin
                .createCustomToken(uid);

        const batch =
            db.batch();

        batch.set(
            db
                .collection("users")
                .doc(uid),
            {
                email:
                    user.email || null
            },
            {
                merge: true
            }
        );

        batch.set(
            db
                .collection("home")
                .doc(uid),
            {
                email:
                    user.email || null
            },
            {
                merge: true
            }
        );

        await batch.commit();

        await db.runTransaction(
            async (transaction) => {
                const currentSnapshot =
                    await transaction.get(
                        resumeRef
                    );

                if (
                    !currentSnapshot.exists
                ) {
                    throw new HttpsError(
                        "not-found",
                        "Sesiunea de reluare nu mai există."
                    );
                }

                const currentData =
                    currentSnapshot.data();

                if (
                    currentData.consumed ||
                    !emailChangeSecretMatches(
                        currentData.secretHash,
                        secret
                    ) ||
                    currentData.expiresAt
                        ?.toMillis?.() <=
                        Date.now()
                ) {
                    throw new HttpsError(
                        "permission-denied",
                        "Sesiunea de reluare a fost deja folosită."
                    );
                }

                transaction.update(
                    resumeRef,
                    {
                        consumed: true,
                        consumedAt:
                            FieldValue
                                .serverTimestamp()
                    }
                );
            }
        );

        await recordSecurityAlertSafely(
            {
                uid,
                type:
                    SECURITY_ALERT_TYPES
                        .EMAIL_CHANGED,
                sourceEventId:
                    `email-change-completed:${resumeData.secretHash}`,
                language:
                    request.data?.language,
                recipientOverrides: [
                    resumeData.currentEmail,
                    resumeData.newEmail
                ]
            },
            "complete-email-change"
        );

        return {
            customToken,
            uid,
            email:
                user.email || "",
            emailVerified:
                Boolean(user.emailVerified)
        };
    }
);

exports.getEmailChangeStatus = onCall(
    async (request) => {
        await requireActiveAuthenticatedRequest(request);

        const expectedEmail =
            normalizeAccountEmail(
                request.data?.expectedEmail
            );

        const user =
            await authAdmin.getUser(
                request.auth.uid
            );

        const currentEmail =
            normalizeAccountEmail(
                user.email
            );

        const matchesExpected =
            Boolean(
                expectedEmail &&
                currentEmail ===
                    expectedEmail
            );

        logger.info(
            "Email change status resolved.",
            {
                uid: user.uid,
                matchesExpected,
                emailVerified:
                    Boolean(
                        user.emailVerified
                    )
            }
        );

        if (
            matchesExpected &&
            user.emailVerified
        ) {
            const emailFingerprint =
                crypto
                    .createHash("sha256")
                    .update(currentEmail)
                    .digest("hex");

            await recordSecurityAlertSafely(
                {
                    uid: user.uid,
                    type:
                        SECURITY_ALERT_TYPES
                            .EMAIL_CHANGED,
                    sourceEventId:
                        `email-change-status:${emailFingerprint}`,
                    recipientOverrides: [
                        user.email
                    ]
                },
                "confirmed-email-status"
            );
        }

        return {
            uid: user.uid,
            email: user.email || "",
            emailVerified:
                Boolean(user.emailVerified),
            matchesExpected
        };
    }
);

exports.enforceAuthProviderBeforeSignIn =
    beforeUserSignedIn(
        {
            region:
                "us-central1"
        },

        recordLoginActivityBeforeSignIn
    );

exports.ensureLoginActivitySession =
    ensureLoginActivitySession;
exports.closeLoginActivitySession =
    closeLoginActivitySession;
exports.getLoginActivity =
    getLoginActivity;

exports.revokeOtherLoginSessions =
    revokeOtherLoginSessions;

exports.revokeLoginSession =
    revokeLoginSession;

exports.getTrustedDevices =
    getTrustedDevices;

exports.trustCurrentDevice =
    trustCurrentDevice;

exports.removeTrustedDevice =
    removeTrustedDevice;

exports.removeAllTrustedDevices =
    removeAllTrustedDevices;

exports.recordSecurityLoginSession =
    recordSecurityLoginSession;

exports.getSecurityAlertOverview =
    getSecurityAlertOverview;

exports.updateSecurityAlertSettings =
    updateSecurityAlertSettings;

exports.acknowledgeSecurityAlertEntry =
    acknowledgeSecurityAlertEntry;

exports.markAllSecurityAlertsReviewed =
    markAllSecurityAlertsReviewed;

exports.recordAccountDeletionRequestSecurityAlert =
    recordAccountDeletionRequestSecurityAlert;

exports.recordAccountDeletionStatusSecurityAlert =
    recordAccountDeletionStatusSecurityAlert;

exports.registerSecurityPushEndpoint =
    registerSecurityPushEndpoint;

exports.unregisterSecurityPushEndpoint =
    unregisterSecurityPushEndpoint;

exports.getSecurityPushConfiguration =
    getSecurityPushConfiguration;

exports.recordSecurityAction =
    recordSecurityAction;

exports.reportSecurityAlertEntry =
    reportSecurityAlertEntry;

exports.processSecurityAlertDelivery =
    processSecurityAlertDelivery;

exports.retrySecurityAlertDeliveries =
    retrySecurityAlertDeliveries;

exports.getSecurityCheckup =
  getSecurityCheckup;

exports.getTwoStepVerificationOverview =
    getTwoStepVerificationOverview;

exports.reconcileTwoStepVerificationState =
    reconcileTwoStepVerificationState;

exports.requestTwoStepEmailVerification =
    requestTwoStepEmailVerification;

exports.verifyTwoStepEmailCode =
    verifyTwoStepEmailCode;

exports.completeTwoStepAccessVerification =
    completeTwoStepAccessVerification;

exports.startAccountRecovery =
    startAccountRecovery;

exports.updateAccountRecoveryReason =
    updateAccountRecoveryReason;

exports.selectAccountRecoveryMethod =
    selectAccountRecoveryMethod;

exports.verifyAccountRecoveryMethod =
    verifyAccountRecoveryMethod;

exports.completeAccountRecoveryPassword =
    completeAccountRecoveryPassword;

exports.selectAccountRecoveryIdentityMethod =
    selectAccountRecoveryIdentityMethod;

exports.getAccountRecoveryCaseStatus =
    getAccountRecoveryCaseStatus;

exports.getTrustedSessionRecoveryRequests =
    getTrustedSessionRecoveryRequests;

exports.decideTrustedSessionRecovery =
    decideTrustedSessionRecovery;

exports.listAccountRecoveryReviewQueue =
    listAccountRecoveryReviewQueue;

exports.reviewAccountRecoveryCase =
    reviewAccountRecoveryCase;

exports.getAccountRecoveryFollowup =
    getAccountRecoveryFollowup;

exports.completeAccountRecoveryFollowup =
    completeAccountRecoveryFollowup;

exports.getRecoveryMethodsOverview =
    getRecoveryMethodsOverview;

exports.regenerateRecoveryCodes =
    regenerateRecoveryCodes;

exports.disableRecoveryCodes =
    disableRecoveryCodes;

exports.cleanupAccountRecoveryCases =
    cleanupAccountRecoveryCases;

exports.getRecoveryContactsOverview =
    getRecoveryContactsOverview;

exports.ensureProfileUsername =
    ensureProfileUsername;

exports.inviteRecoveryContact =
    inviteRecoveryContact;

exports.respondToRecoveryContactInvite =
    respondToRecoveryContactInvite;

exports.removeRecoveryContact =
    removeRecoveryContact;

exports.decideRecoveryContactApproval =
    decideRecoveryContactApproval;

exports.beginRememberedDeviceRegistration =
    beginRememberedDeviceRegistration;

exports.completeRememberedDeviceRegistration =
    completeRememberedDeviceRegistration;

exports.beginRememberedDeviceSignIn =
    beginRememberedDeviceSignIn;

exports.completeRememberedDeviceSignIn =
    completeRememberedDeviceSignIn;

exports.refreshRememberedDeviceSecurityContext =
    refreshRememberedDeviceSecurityContext;

exports.revokeRememberedDeviceCredential =
    revokeRememberedDeviceCredential;

exports.revokeAllRememberedDeviceCredentials =
    revokeAllRememberedDeviceCredentials;

exports.cleanupExpiredRememberedDevices =
    cleanupExpiredRememberedDevices;

exports.rememberedDeviceGateway =
    rememberedDeviceGateway;

exports.cleanupExpiredRememberedBrowsers =
    cleanupExpiredRememberedBrowsers;

exports.getAccountLifecycleState =
    getAccountLifecycleState;

exports.deactivateAccount =
    deactivateAccount;

exports.reactivateAccount =
    reactivateAccount;

exports.requestAccountDeletion =
    requestAccountDeletion;

exports.cancelAccountDeletion =
    cancelAccountDeletion;

exports.processExpiredAccountDeletions =
    processExpiredAccountDeletions;

exports.getAccessInformationOverview =
    getAccessInformationOverview;

exports.searchPublicProfiles =
    searchPublicProfiles;

exports.syncPublicProfileSearchIndex =
    syncPublicProfileSearchIndex;

exports.backfillPublicProfileSearchIndex =
    backfillPublicProfileSearchIndex;

Object.assign(exports, conversationFunctions);
Object.assign(exports, reciprocityPilotFunctions);
Object.assign(exports, conversationE2eeFunctions);
Object.assign(exports, require('./conversation.structural-web.functions'));
Object.assign(exports, conversationE2eeRetentionFunctions);
Object.assign(exports, require('./conversation.activities.functions'));
Object.assign(exports, require('./connections.functions'));
exports.chatBlocksV1 = require('./conversation.blocks.functions').chatBlocksV1;
const { updateTrendingOnLegacyMessage, updateTrendingOnV2Message } = require('./trending.functions');
exports.updateTrendingOnLegacyMessage = updateTrendingOnLegacyMessage;
exports.updateTrendingOnV2Message = updateTrendingOnV2Message;
// Trending from finished chat games (messages are end-to-end encrypted), 2026-12-18.
exports.updateTrendingOnActivity = require('./trending.activity').updateTrendingOnActivity;


async function callGemini(
    promptText,
    systemInstruction = null,
    isJson = false
) {
    const projectId =
        "vibelink3-888ba";

    const modelId =
        "gemini-2.5-flash-lite";

    const endpoint =
        `https://aiplatform.googleapis.com/v1/projects/${projectId}` +
        `/locations/global/publishers/google/models/${modelId}:generateContent`;

    const accessToken = await applicationDefault()
        .getAccessToken();

    const requestBody = {
        contents: [
            {
                role: "user",
                parts: [
                    {
                        text: promptText
                    }
                ]
            }
        ],

        generationConfig: {}
    };

    if (systemInstruction) {
        requestBody.systemInstruction = {
            parts: [
                {
                    text: systemInstruction
                }
            ]
        };
    }

    if (isJson) {
        requestBody
            .generationConfig
            .responseMimeType =
                "application/json";
    }

    const response = await fetch(
        endpoint,
        {
            method: "POST",

            headers: {
                Authorization:
                    `Bearer ${accessToken.access_token}`,

                "Content-Type":
                    "application/json"
            },

            body:
                JSON.stringify(
                    requestBody
                )
        }
    );

    if (!response.ok) {
        const errorText =
            await response.text();

        throw new Error(
            `Gemini API Fetch Error: ` +
            `${response.status} - ` +
            `${errorText}`
        );
    }

    const data =
        await response.json();

    const responseText =
        data
            ?.candidates
            ?.[0]
            ?.content
            ?.parts
            ?.[0]
            ?.text;

    if (
        typeof responseText === "string" &&
        responseText.trim()
    ) {
        return responseText;
    }

    throw new Error(
        "Invalid Gemini response structure"
    );
}


const JOURNAL_CALLABLE_OPTIONS = {
    enforceAppCheck: true,
    maxInstances: 5,
    timeoutSeconds: 120
};

const JOURNAL_MAX_INPUT_CHARACTERS = 5000;


exports.getDailyPrompt = onCall(
    JOURNAL_CALLABLE_OPTIONS,
    async (request) => {
        await requireActiveAuthenticatedRequest(request);

        try {
            // The app is in Romanian or English; the prompt follows the user's language.
            const romanian = request.data?.language === "ro";
            const promptText =
                "Generate a single, deep, cinematic, and introspective journaling " +
                "prompt (maximum 15 words). Speak directly to the user. Do not use " +
                "quotes. Example: What silent victory did you achieve today?" +
                (romanian ? " Write the prompt in natural Romanian with correct diacritics." : "");

            const responseText =
                await callGemini(
                    promptText,
                    null,
                    false
                );

            return {
                success: true,
                prompt: responseText.trim()
            };
        } catch (error) {
            logger.error(
                "Daily Prompt Error:",
                error.message
            );

            return {
                success: false,

                prompt:
                    "What is taking up the most space in your mind today?"
            };
        }
    }
);


async function generateImage(
    promptText
) {
    const projectId =
        "vibelink3-888ba";

    const location =
        "global";

    const modelId =
        "gemini-3.1-flash-lite-image";

    const endpoint =
        `https://aiplatform.googleapis.com/v1/projects/${projectId}` +
        `/locations/${location}/publishers/google/models/${modelId}:generateContent`;

    const accessToken = await applicationDefault()
        .getAccessToken();

    const requestBody = {
        contents: [
            {
                role: "user",
                parts: [
                    {
                        text: promptText
                    }
                ]
            }
        ],

        generationConfig: {
            responseModalities: [
                "TEXT",
                "IMAGE"
            ],
            candidateCount: 1,
            imageConfig: {
                aspectRatio: "16:9",
                imageOutputOptions: {
                    mimeType: "image/jpeg",
                    compressionQuality: 82
                }
            }
        }
    };

    const startedAt = Date.now();

    logger.info(
        "Journal image generation started",
        {
            imageCount: 1,
            modelId
        }
    );

    const response = await fetch(
        endpoint,
        {
            method: "POST",

            headers: {
                Authorization:
                    `Bearer ${accessToken.access_token}`,

                "Content-Type":
                    "application/json"
            },

            body:
                JSON.stringify(
                    requestBody
                )
        }
    );

    if (!response.ok) {
        const errorText =
            await response.text();

        throw new Error(
            `Image generation API error: ` +
            `${response.status} - ` +
            `${errorText}`
        );
    }

    const data =
        await response.json();

    const imagePart =
        data
            ?.candidates
            ?.[0]
            ?.content
            ?.parts
            ?.find((part) => (
                typeof part?.inlineData?.data === "string" &&
                /^image\/(?:jpeg|png|webp)$/i.test(
                    String(part.inlineData.mimeType || "")
                )
            ));

    const encodedImage =
        imagePart?.inlineData?.data;

    const imageMimeType =
        String(
            imagePart?.inlineData?.mimeType ||
            "image/jpeg"
        ).toLowerCase();

    if (
        typeof encodedImage === "string" &&
        encodedImage.length > 0
    ) {
        logger.info(
            "Journal image generation completed",
            {
                durationMs:
                    Date.now() - startedAt,
                imageCount: 1,
                modelId
            }
        );

        return `data:${imageMimeType};base64,${encodedImage}`;
    }

    throw new Error(
        "Image model returned no usable image"
    );
}


exports.analyzeVibe = onCall(
    {
        ...JOURNAL_CALLABLE_OPTIONS,
        timeoutSeconds: 300
    },
    async (request) => {
        await requireActiveAuthenticatedRequest(request);

        const userText = String(
            request.data?.text || ""
        ).trim();

        const wordCount =
            userText
                .split(/\s+/)
                .filter(Boolean)
                .length;

        if (userText.length > JOURNAL_MAX_INPUT_CHARACTERS) {
            return {
                success: false,
                error:
                    "Your reflection must contain 5,000 characters or fewer."
            };
        }

        if (
            wordCount < 3 ||
            wordCount > 100
        ) {
            return {
                success: false,
                error:
                    "Your reflection must contain between 3 and 100 words."
            };
        }

        let rawOutput = "";

        try {
            const systemPrompt = `
You are a cinematic mood journal AI. Analyze the following text from the user: "${userText}".
Respond ONLY with a valid JSON object. Do not use markdown tags like \`\`\`json.
The JSON must contain exactly these three keys:
1. "palette": Choose exactly one from: "weeping-grey", "golden-hour", "crimson-passion", "restless-blue", "enigmatic-dark", "emerald-calm".
2. "reflection": A poetic, cinematic, and empathetic 2-sentence reflection on the user's mood. Speak directly to the user.${request.data?.language === "ro" ? " Write the reflection in natural Romanian with correct diacritics." : ""}
3. "visualPrompt": A descriptive, comma-separated prompt for an AI image generator to create abstract, moody art matching this emotion.
`;

            rawOutput =
                await callGemini(
                    userText,
                    systemPrompt,
                    true
                );

            const cleanedText =
                rawOutput
                    .replace(
                        /```json/gi,
                        ""
                    )
                    .replace(
                        /```/g,
                        ""
                    )
                    .trim();

            const aiData =
                JSON.parse(
                    cleanedText
                );

            if (
                typeof aiData.palette !== "string" ||
                typeof aiData.reflection !== "string" ||
                typeof aiData.visualPrompt !== "string" ||
                !aiData.visualPrompt.trim()
            ) {
                throw new Error(
                    "Gemini returned an incomplete journal response"
                );
            }

            const image =
                await generateImage(
                    aiData.visualPrompt
                );

            return {
                success: true,
                palette: aiData.palette,
                reflection:
                    aiData.reflection,
                visualPrompt:
                    aiData.visualPrompt,
                image
            };
        } catch (error) {
            logger.error(
                "AI Generation Error:",
                error.message
            );

            return {
                success: false,

                error:
                    "The AI is resting. Try again later."
            };
        }
    }
);


exports.addFAQQuestion = onCall(
    async (request) => {
        const uid = await requireActiveAuthenticatedRequest(request);

        const question = String(
            request.data?.question || ""
        ).trim();

        const sourceLanguage = String(
            request.data?.sourceLanguage || ""
        )
            .trim()
            .toLowerCase();

        if (
            question.length < 10 ||
            question.length > 300
        ) {
            throw new HttpsError(
                "invalid-argument",

                "Întrebarea trebuie să conțină între 10 și 300 de caractere."
            );
        }

        const faqRef = db
            .collection("faqs")
            .doc();

        const notificationRef = db
            .collection("notifications")
            .doc(
                `faq_submitted_${faqRef.id}`
                            );

        const timestamp =
            FieldValue
                .serverTimestamp();

        const batch =
            db.batch();

        batch.set(
            faqRef,
            {
                q_base: question,
                category: "community",
                status: "pending",
                userId: uid,

                sourceLanguage:
                    sourceLanguage || null,

                likes: 0,
                likedBy: [],
                createdAt: timestamp,
                updatedAt: timestamp
            }
        );

        batch.set(
            notificationRef,
            {
                userId: uid,
                type: "faq_status",
                status: "pending",
                faqId: faqRef.id,

                titleKey:
                    "notification_faq_submitted_title",

                messageKey:
                    "notification_faq_submitted_message",

                read: false,
                createdAt: timestamp
            }
        );

        await batch.commit();

        return {
            success: true,
            faqId: faqRef.id,
            status: "pending"
        };
    }
);


function faqHasAnswer(data) {
    if (
        typeof data?.a_base === "string" &&
        data.a_base.trim()
    ) {
        return true;
    }

    if (
        data?.answer &&
        typeof data.answer === "object" &&
        !Array.isArray(data.answer)
    ) {
        return Object
            .values(data.answer)
            .some(
                (value) =>
                    typeof value === "string" &&
                    value.trim()
            );
    }

    return false;
}


exports.publishFAQAnswerNotification =
    onDocumentUpdated(
        "faqs/{faqId}",

        async (event) => {
            const before =
                event.data
                    ?.before
                    .data();

            const after =
                event.data
                    ?.after
                    .data();

            if (!before || !after) {
                return null;
            }

            if (
                after.category !==
                "community"
            ) {
                return null;
            }

            if (
                faqHasAnswer(before) ||
                !faqHasAnswer(after)
            ) {
                return null;
            }

            if (
                typeof after.userId !==
                    "string" ||
                !after.userId
            ) {
                return null;
            }

            const faqRef =
                event.data.after.ref;

            const notificationRef = db
                .collection(
                    "notifications"
                )
                .doc(
                    `faq_answered_${event.params.faqId}`
                );

            const accountDeactivated =
                await isAccountDeactivated(after.userId);

            const timestamp =
                FieldValue
                    .serverTimestamp();

            const batch =
                db.batch();

            batch.update(
                faqRef,
                {
                    status: "published",
                    publishedAt: timestamp,
                    updatedAt: timestamp
                }
            );

            if (!accountDeactivated) {
                batch.set(
                    notificationRef,
                    {
                    userId: after.userId,
                    type: "faq_status",
                    status: "published",

                    faqId:
                        event.params.faqId,

                    titleKey:
                        "notification_faq_published_title",

                    messageKey:
                        "notification_faq_published_message",

                        read: false,
                        createdAt: timestamp
                    }
                );
            }

            await batch.commit();

            return null;
        }
    );


/* =========================================================
   PERSONAL DATA EXPORT
   ========================================================= */

const DATA_EXPORT_VERSION = 1;

const DATA_EXPORT_RETENTION_DAYS = 7;

const DATA_EXPORT_MAX_MEDIA_BYTES =
    250 * 1024 * 1024;

const DATA_EXPORT_ACTIVE_STATES =
    new Set([
        "pending",
        "queued",
        "processing"
    ]);

const DATA_EXPORT_SENSITIVE_KEY =
    /password|passhash|passwordhash|passwordsalt|secret|privatekey|accesstoken|refreshtoken|sessioncookie|sessiontoken|authtoken|fcmtoken/i;


/*
 * Acesta este registrul central
 * al datelor personale.
 *
 * Când apare o colecție nouă
 * în aplicație, ea se adaugă aici.
 */
const DATA_EXPORT_SOURCE_REGISTRY = [
    {
        key: "profile",
        file: "account/profile.json",
        mode: "documentByUid",

        collections: [
            "users",
            "profiles",
            "users_profile",
            "home",
            "connections",
            "waiting_users",
            "conversation_v2_pilots",
            "conversation_e2ee_pilots",
            "conversation_memberships",
            "conversation_wallets"
        ]
    },

    {
        key: "settings",
        file: "account/settings.json",
        mode: "documentByUid",

        collections: [
            "user_settings",
            "userSettings",
            "user_security",
            "user_permissions",
            "user_emotions",
            "user_time",
            "user_accessibility",
            "user_visibility",
            "usageHistory",
            "notification_settings",
            "privacy_settings",
            "accessibility_settings",
            "account_security"
        ]
    },

    {
        key: "blockedUsers",
        file:
            "account/blocked-users.json",
        mode: "queryByOwner",
        collection: "user_blocks",

        ownerFields: [
            "blockerId"
        ]
    },

    {
        key: "supportReports",
        file:
            "support/reports.json",
        mode: "queryByOwner",
        collection:
            "support_reports",

        ownerFields: [
            "uid",
            "userId"
        ]
    },

    {
        key:
            "legacyTechnicalIssues",

        file:
            "support/legacy-technical-issues.json",

        mode: "queryByOwner",
        collection:
            "technicalIssues",

        ownerFields: [
            "userId"
        ]
    },

    {
        key: "contactForms",
        file:
            "support/contact-forms.json",
        mode: "queryByOwner",
        collection:
            "contactForms",

        ownerFields: [
            "userId"
        ]
    },

    {
        key: "notifications",
        file:
            "activity/notifications.json",
        mode: "queryByOwner",
        collection:
            "notifications",

        ownerFields: [
            "userId",
            "uid"
        ]
    },

    {
        key: "conversationReports",
        file: "support/conversation-reports.json",
        mode: "queryByOwner",
        collection: "conversation_reports",
        ownerFields: ["uid"]
    },

    {
        key: "searchHistory",
        file: "activity/search-history.json",
        mode: "queryByOwner",
        collection: "search_history_entries",
        ownerFields: [
            "uid"
        ]
    },

    {
        key:
            "legacyFaqQuestions",

        file:
            "support/legacy-faq-questions.json",

        mode: "queryByOwner",
        collection:
            "addFAQQuestion",

        ownerFields: [
            "userId"
        ]
    },

    {
        key: "faqQuestions",
        file:
            "support/faq-questions.json",
        mode: "queryByOwner",
        collection: "faqs",

        ownerFields: [
            "userId",
            "uid"
        ]
    },

    {
        key: "liveFeed",
        file:
            "content/live-feed.json",
        mode: "queryByOwner",
        collection: "live_feed",

        ownerFields: [
            "uid",
            "userId",
            "authorId"
        ]
    },

    {
        key: "savedItems",
        file:
            "content/saved-items.json",
        mode: "queryByOwner",
        collection: "saved_items",

        ownerFields: [
            "uid",
            "userId"
        ]
    },

    {
        key: "posts",
        file:
            "content/posts.json",
        mode: "queryByOwner",
        collection: "posts",

        ownerFields: [
            "uid",
            "userId",
            "authorId"
        ]
    },

    {
        key: "comments",
        file:
            "content/comments.json",
        mode: "queryByOwner",
        collection: "comments",

        ownerFields: [
            "uid",
            "userId",
            "authorId"
        ]
    },

    {
        key: "activityLogs",

        file:
            "activity/account-history.json",

        mode: "queryByOwner",

        collection:
            "activity_logs",

        ownerFields: [
            "uid",
            "userId"
        ]
    },

    {
        key: "shareEvents",

        file:
            "activity/share-events.json",

        mode: "queryByOwner",

        collection:
            "share_events",

        ownerFields: [
            "uid",
            "userId"
        ]
    },

    {
        key: "accountDeletion",

        file:
            "account/deletion-request.json",

        mode:
            "documentByUid",

        collections: [
            "account_deletion_requests"
        ]
    },

    {
        key: "exportHistory",

        file:
            "account/data-export-request.json",

        mode:
            "documentByUid",

        collections: [
            "data_export_requests"
        ]
    },

    {
        key:
            "legacyExportHistory",

        file:
            "account/legacy-data-export-requests.json",

        mode: "queryByOwner",

        collection:
            "dataExportRequests",

        ownerFields: [
            "userId"
        ]
    }
];


const DATA_EXPORT_MEDIA_PREFIXES = [
    {
        key: "supportReports",

        prefix:
            (uid) =>
                `support_reports/${uid}/`,

        archiveFolder:
            "media/support-reports"
    },

    {
        key: "userUploads",

        prefix:
            (uid) =>
                `user_uploads/${uid}/`,

        archiveFolder:
            "media/uploads"
    },

    {
        key: "userFiles",

        prefix:
            (uid) =>
                `users/${uid}/`,

        archiveFolder:
            "media/account"
    },

    {
        key: "profileImages",

        prefix:
            (uid) =>
                `profile_images/${uid}/`,

        archiveFolder:
            "media/profile"
    }
];


function dataExportTimestamp() {
    return FieldValue
        .serverTimestamp();
}


function isDataExportActive(status) {
    return DATA_EXPORT_ACTIVE_STATES.has(
        String(status || "")
            .trim()
            .toLowerCase()
    );
}


function safeExportKey(key) {
    return !DATA_EXPORT_SENSITIVE_KEY.test(
        String(key || "")
    );
}


function serializeExportValue(
    value,
    seen = new WeakSet()
) {
    if (
        value === null ||
        value === undefined
    ) {
        return value ?? null;
    }

    if (
        typeof value === "string" ||
        typeof value === "number" ||
        typeof value === "boolean"
    ) {
        return value;
    }

    if (
        typeof value === "bigint"
    ) {
        return value.toString();
    }

    if (
        value instanceof Date
    ) {
        return value.toISOString();
    }

    if (
        Buffer.isBuffer(value)
    ) {
        return {
            encoding: "base64",

            value:
                value.toString(
                    "base64"
                )
        };
    }

    if (
        typeof value.toDate ===
        "function"
    ) {
        try {
            return value
                .toDate()
                                .toISOString();
        } catch {
            // Continuăm cu celelalte metode.
        }
    }

    if (
        typeof value.latitude ===
            "number" &&
        typeof value.longitude ===
            "number"
    ) {
        return {
            latitude:
                value.latitude,

            longitude:
                value.longitude
        };
    }

    if (
        typeof value.path ===
            "string" &&
        value.firestore
    ) {
        return {
            firestorePath:
                value.path
        };
    }

    if (
        Array.isArray(value)
    ) {
        return value.map(
            (item) =>
                serializeExportValue(
                    item,
                    seen
                )
        );
    }

    if (
        typeof value === "object"
    ) {
        if (
            seen.has(value)
        ) {
            return "[Circular]";
        }

        seen.add(value);

        const output = {};

        for (
            const [
                key,
                childValue
            ]
            of Object.entries(value)
        ) {
            if (
                !safeExportKey(key)
            ) {
                continue;
            }

            output[key] =
                serializeExportValue(
                    childValue,
                    seen
                );
        }

        seen.delete(value);

        return output;
    }

    return String(value);
}


function makeExportRecord(
    snapshot
) {
    return {
        id: snapshot.id,
        path: snapshot.ref.path,

        data:
            serializeExportValue(
                snapshot.data()
            )
    };
}


function appendJsonToArchive(
    archive,
    fileName,
    value
) {
    archive.append(
        Buffer.from(
            JSON.stringify(
                value,
                null,
                2
            ),
            "utf8"
        ),

        {
            name: fileName
        }
    );
}


function safeArchivePath(value) {
    return String(
        value || "file"
    )
        .split("/")
        .filter(
            (part) =>
                part &&
                part !== "." &&
                part !== ".."
        )
        .map(
            (part) =>
                part
                    .replace(
                        /[^a-zA-Z0-9._-]+/g,
                        "-"
                    )
                    .replace(
                        /-+/g,
                        "-"
                    )
                    .replace(
                        /^-|-$/g,
                        ""
                    ) ||
                "file"
        )
        .join("/");
}


function exportWarning(
    warnings,
    source,
    error
) {
    const code = String(
        error?.code || "unknown"
    );

    warnings.push({
        source,
        code,

        message:
            "This source could not be included automatically."
    });

    logger.warn(
        "Data export source skipped",

        {
            source,
            code,
            message: error?.message
        }
    );
}


async function loadDocumentByUidSource(
    uid,
    source
) {
    const records = [];

    for (
        const collectionName
        of source.collections
    ) {
        const snapshot = await db
            .collection(
                collectionName
            )
            .doc(uid)
            .get();

        if (snapshot.exists) {
            records.push(
                makeExportRecord(
                    snapshot
                )
            );
        }
    }

    return records;
}


async function loadQueryByOwnerSource(
    uid,
    source,
    warnings
) {
    const records = new Map();

    for (
        const ownerField
        of source.ownerFields
    ) {
        try {
            const snapshot = await db
                .collection(
                    source.collection
                )
                .where(
                    ownerField,
                    "==",
                    uid
                )
                .get();

            snapshot.docs.forEach(
                (documentSnapshot) => {
                    records.set(
                        documentSnapshot
                            .ref
                            .path,

                        makeExportRecord(
                            documentSnapshot
                        )
                    );
                }
            );
        } catch (error) {
            exportWarning(
                warnings,

                `${source.key}.${ownerField}`,

                error
            );
        }
    }

    return Array.from(
        records.values()
    );
}


async function loadRegisteredExportSource(
    uid,
    source,
    warnings
) {
    if (
        source.mode ===
        "documentByUid"
    ) {
        return loadDocumentByUidSource(
            uid,
            source
        );
    }

    if (
        source.mode ===
        "queryByOwner"
    ) {
        return loadQueryByOwnerSource(
            uid,
            source,
            warnings
        );
    }

    throw new Error(
        `Unknown export source mode: ${source.mode}`
    );
}


async function loadDocumentSubtree(
    documentReference
) {
    const records = [];

    async function visit(
        parentReference
    ) {
        const collections =
            await parentReference
                .listCollections();

        for (
            const childCollection
            of collections
        ) {
            const snapshot =
                await childCollection
                    .get();

            for (
                const childDocument
                of snapshot.docs
            ) {
                records.push(
                    makeExportRecord(
                        childDocument
                    )
                );

                await visit(
                    childDocument.ref
                );
            }
        }
    }

    await visit(
        documentReference
    );

    return records;
}


async function loadConversationData(
    uid,
    warnings
) {
    const conversations =
        new Map();

    const messages =
        new Map();

    const events = new Map();
    const messageOperations = new Map();
    const e2eeEnvelopes = new Map();
    const e2eeSendOperations = new Map();
    const moderation = new Map();
    const pulses = new Map();
    const pulseAnswers = new Map();
    const guessGames = new Map();
    const guessAnswers = new Map();
    const extensions = new Map();
    const queue = [];
    const requests = [];
    const analysisSources = [];
    const analysisMeta = [];
    const timeReservations = [];
    const timeQuestRewards = [];

    const participantFields = [
        "participants",
        "participantIds",
        "members"
    ];

    const conversationCollections = [
        "conversations",
        "chats",
        "chat_rooms",
        "conversation_sessions"
    ];

    for (
        const collectionName
        of conversationCollections
    ) {
        for (
            const participantField
            of participantFields
        ) {
            try {
                const snapshot =
                    await db
                        .collection(
                            collectionName
                        )
                        .where(
                            participantField,
                            "array-contains",
                            uid
                        )
                        .get();

                snapshot.docs.forEach(
                    (documentSnapshot) => {
                        conversations.set(
                            documentSnapshot
                                .ref
                                .path,

                            makeExportRecord(
                                documentSnapshot
                            )
                        );
                    }
                );
            } catch (error) {
                exportWarning(
                    warnings,

                    `${collectionName}.${participantField}`,

                    error
                );
            }
        }
    }

    for (
        const conversation
        of conversations.values()
    ) {
        if (conversation.path.startsWith("conversation_sessions/")) {
            for (const [collection, target] of [["events", events], ["message_operations", messageOperations], ["moderation", moderation], ["pulses", pulses], ["pulse_answers", pulseAnswers], ["guess_games", guessGames], ["guess_answers", guessAnswers], ["extensions", extensions]]) {
                try {
                    let query = db.doc(conversation.path).collection(collection);
                    if (collection === "moderation" || collection === "message_operations") query = query.where("actorUid", "==", uid);
                    if (collection === "pulse_answers" || collection === "guess_answers") query = query.where("uid", "==", uid);
                    const snapshot = await query.get();
                    snapshot.docs.forEach(documentSnapshot => target.set(documentSnapshot.ref.path, makeExportRecord(documentSnapshot)));
                } catch (error) {
                    exportWarning(warnings, `${conversation.path}.${collection}`, error);
                }
            }
            for (const [collection, target, field] of [
                ["e2ee_envelopes", e2eeEnvelopes, "senderUserId"],
                ["e2ee_envelopes", e2eeEnvelopes, "targetUserId"],
                ["e2ee_send_operations", e2eeSendOperations, "senderUserId"]
            ]) {
                try {
                    const snapshot = await db.doc(conversation.path).collection(collection)
                        .where(field, "==", uid).get();
                    snapshot.docs.forEach(documentSnapshot =>
                        target.set(documentSnapshot.ref.path, makeExportRecord(documentSnapshot)));
                } catch (error) {
                    exportWarning(warnings, `${conversation.path}.${collection}.${field}`, error);
                }
            }
        }
        try {
            const snapshot =
                await db
                    .doc(
                        conversation.path
                    )
                    .collection(
                        "messages"
                    )
                    .get();

            snapshot.docs.forEach(
                (documentSnapshot) => {
                    messages.set(
                        documentSnapshot
                            .ref
                            .path,

                        makeExportRecord(
                            documentSnapshot
                        )
                    );
                }
            );
        } catch (error) {
            exportWarning(
                warnings,

                `${conversation.path}.messages`,

                error
            );
        }
    }

    const conversationIds =
        Array.from(
            conversations.values()
        )
            .map(
                (conversation) =>
                    conversation.id
            );

    for (
        let index = 0;
        index < conversationIds.length;
        index += 30
    ) {
        const batch =
            conversationIds.slice(
                index,
                index + 30
            );

        if (!batch.length) {
            continue;
        }

        try {
            const snapshot =
                await db
                    .collection(
                        "messages"
                    )
                    .where(
                        "conversationId",
                        "in",
                        batch
                    )
                    .get();

            snapshot.docs.forEach(
                (documentSnapshot) => {
                    messages.set(
                        documentSnapshot
                            .ref
                            .path,

                        makeExportRecord(
                            documentSnapshot
                        )
                    );
                }
            );
        } catch (error) {
            exportWarning(
                warnings,
                "messages.conversationId",
                error
            );
        }
    }

    const senderFields = [
        "senderId",
        "userId",
        "uid"
    ];

    for (
        const senderField
        of senderFields
    ) {
        try {
            const snapshot =
                await db
                    .collection(
                        "messages"
                    )
                    .where(
                        senderField,
                        "==",
                        uid
                    )
                    .get();

            snapshot.docs.forEach(
                (documentSnapshot) => {
                    messages.set(
                        documentSnapshot
                            .ref
                            .path,

                        makeExportRecord(
                            documentSnapshot
                        )
                    );
                }
            );
        } catch (error) {
            exportWarning(
                warnings,

                `messages.${senderField}`,

                error
            );
        }
    }

    for (const duration of CONVERSATION_DURATIONS) {
        try {
            const snapshot = await db.doc(`conversation_match_pools/${duration}/members/${uid}`).get();
            if (snapshot.exists) queue.push(makeExportRecord(snapshot));
        } catch (error) {
            exportWarning(warnings, `conversation_match_pools/${duration}/members`, error);
        }
        try {
            const snapshot = await db.doc(`conversation_match_pools/${duration}/e2ee_members/${uid}`).get();
            if (snapshot.exists) queue.push(makeExportRecord(snapshot));
        } catch (error) {
            exportWarning(warnings, `conversation_match_pools/${duration}/e2ee_members`, error);
        }
        try {
            const snapshot = await db.doc(`conversation_match_pools/product_${duration}/e2ee_members/${uid}`).get();
            if (snapshot.exists) queue.push(makeExportRecord(snapshot));
        } catch (error) {
            exportWarning(warnings, `conversation_match_pools/product_${duration}/e2ee_members`, error);
        }
    }
    try {
        const snapshot = await db.collection(`conversation_memberships/${uid}/requests`).get();
        snapshot.docs.forEach(documentSnapshot => requests.push(makeExportRecord(documentSnapshot)));
    } catch (error) {
        exportWarning(warnings, "conversation_memberships.requests", error);
    }
    try {
        const snapshot = await db.collection(`conversation_memberships/${uid}/analysis_sources`).get();
        snapshot.docs.forEach(documentSnapshot => analysisSources.push(makeExportRecord(documentSnapshot)));
    } catch (error) {
        exportWarning(warnings, "conversation_memberships.analysis_sources", error);
    }
    try {
        const snapshot = await db.doc(`conversation_memberships/${uid}/analysis_meta/index`).get();
        if (snapshot.exists) analysisMeta.push(makeExportRecord(snapshot));
    } catch (error) {
        exportWarning(warnings, "conversation_memberships.analysis_meta", error);
    }
    try {
        const snapshot = await db.collection(`conversation_wallets/${uid}/reservations`).get();
        snapshot.docs.forEach(documentSnapshot => timeReservations.push(makeExportRecord(documentSnapshot)));
    } catch (error) {
        exportWarning(warnings, "conversation_wallets.reservations", error);
    }
    try {
        const snapshot = await db.collection(`conversation_wallets/${uid}/daily_quests`).get();
        snapshot.docs.forEach(documentSnapshot => timeQuestRewards.push(makeExportRecord(documentSnapshot)));
    } catch (error) {
        exportWarning(warnings, "conversation_wallets.daily_quests", error);
    }

    return {
        events: Array.from(events.values()),
        messageOperations: Array.from(messageOperations.values()),
        e2eeEnvelopes: Array.from(e2eeEnvelopes.values()),
        e2eeSendOperations: Array.from(e2eeSendOperations.values()),
        moderation: Array.from(moderation.values()),
        pulses: Array.from(pulses.values()),
        pulseAnswers: Array.from(pulseAnswers.values()),
        guessGames: Array.from(guessGames.values()),
        guessAnswers: Array.from(guessAnswers.values()),
        extensions: Array.from(extensions.values()),
        queue,
        requests,
        analysisSources,
        analysisMeta,
        timeReservations,
        timeQuestRewards,
        conversations:
            Array.from(
                conversations.values()
            ),

        messages:
            Array.from(
                messages.values()
            )
    };
}


async function getSafeAuthExport(uid) {
    const user =
        await authAdmin
            .getUser(uid);

    return {
        uid: user.uid,
        email: user.email || null,

        emailVerified:
            Boolean(
                user.emailVerified
            ),

        displayName:
            user.displayName || null,

        photoURL:
            user.photoURL || null,

        phoneNumber:
            user.phoneNumber || null,

        disabled:
            Boolean(user.disabled),

        tenantId:
            user.tenantId || null,
                    metadata: {
            creationTime:
                user.metadata
                    ?.creationTime ||
                null,

            lastSignInTime:
                user.metadata
                    ?.lastSignInTime ||
                null,

            lastRefreshTime:
                user.metadata
                    ?.lastRefreshTime ||
                null
        },

        providers:
            (
                user.providerData ||
                []
            )
                .map(
                    (provider) => ({
                        providerId:
                            provider
                                .providerId ||
                            null,

                        uid:
                            provider.uid ||
                            null,

                        displayName:
                            provider
                                .displayName ||
                            null,

                        email:
                            provider.email ||
                            null,

                        phoneNumber:
                            provider
                                .phoneNumber ||
                            null,

                        photoURL:
                            provider.photoURL ||
                            null
                    })
                )
    };
}


async function appendUserMedia(
    archive,
    uid,
    warnings
) {
    const includedFiles = [];
    const seenPaths = new Set();

    let totalBytes = 0;

    for (
        const source
        of DATA_EXPORT_MEDIA_PREFIXES
    ) {
        const prefix =
            source.prefix(uid);

        try {
            const [files] =
                await getStorageBucket()
                    .getFiles({
                        prefix
                    });

            for (
                const file
                of files
            ) {
                if (
                    seenPaths.has(
                        file.name
                    )
                ) {
                    continue;
                }

                seenPaths.add(
                    file.name
                );

                try {
                    const [metadata] =
                        await file
                            .getMetadata();

                    const size =
                        Number(
                            metadata.size ||
                            0
                        );

                    if (
                        size < 0 ||
                        totalBytes + size >
                            DATA_EXPORT_MAX_MEDIA_BYTES
                    ) {
                        warnings.push({
                            source:
                                source.key,

                            code:
                                "media-size-limit",

                            message:
                                "Some media files were omitted because the archive media limit was reached."
                        });

                        continue;
                    }

                    const relativeName =
                        file.name.slice(
                            prefix.length
                        );

                    const archiveName =
                        safeArchivePath(
                            `${source.archiveFolder}/${relativeName}`
                        );

                    archive.append(
                        file.createReadStream(),

                        {
                            name:
                                archiveName
                        }
                    );

                    totalBytes += size;

                    includedFiles.push({
                        storagePath:
                            file.name,

                        archivePath:
                            archiveName,

                        contentType:
                            metadata
                                .contentType ||
                            null,

                        size
                    });
                } catch (error) {
                    exportWarning(
                        warnings,

                        `${source.key}.${file.name}`,

                        error
                    );
                }
            }
        } catch (error) {
            exportWarning(
                warnings,
                source.key,
                error
            );
        }
    }

    return {
        files: includedFiles,
        totalBytes
    };
}


async function createDataExportArchive(
    uid,
    requestId
) {
    const generatedAt =
        new Date();

    const datePart =
        generatedAt
            .toISOString()
            .slice(0, 10);

    const archiveFileName =
        `vibelink-data-${datePart}.zip`;

    const storagePath =
        `private_data_exports/${uid}/${requestId}/${archiveFileName}`;

    const destination =
        getStorageBucket().file(
            storagePath
        );

    const warnings = [];
    const sourceSummary = [];

    const output =
        destination
            .createWriteStream({
                resumable: false,

                metadata: {
                    contentType:
                        "application/zip",

                    contentDisposition:
                        `attachment; filename="${archiveFileName}"`,

                    cacheControl:
                        "private, no-store, max-age=0",

                    metadata: {
                        ownerUid: uid,
                        requestId,

                        exportVersion:
                            String(
                                DATA_EXPORT_VERSION
                            )
                    }
                }
            });

    const archive =
        new ZipArchive(
            {
                zlib: {
                    level: 9
                }
            }
        );

    const uploadFinished =
        new Promise(
            (resolve, reject) => {
                output.once(
                    "finish",
                    resolve
                );

                output.once(
                    "error",
                    reject
                );

                archive.once(
                    "error",
                    reject
                );
            }
        );

    archive.on(
        "warning",
        (error) => {
            exportWarning(
                warnings,
                "archive",
                error
            );
        }
    );

    archive.pipe(output);

    try {
        const authData =
            await getSafeAuthExport(
                uid
            );

        appendJsonToArchive(
            archive,

            "account/authentication.json",

            authData
        );

        sourceSummary.push({
            key: "authentication",

            file:
                "account/authentication.json",

            records: 1
        });

        for (
            const source
            of DATA_EXPORT_SOURCE_REGISTRY
        ) {
            try {
                const records =
                    await loadRegisteredExportSource(
                        uid,
                        source,
                        warnings
                    );

                if (records.length) {
                    appendJsonToArchive(
                        archive,
                        source.file,

                        {
                            exportedAt:
                                generatedAt
                                    .toISOString(),

                            records
                        }
                    );
                }

                sourceSummary.push({
                    key:
                        source.key,

                    file:
                        source.file,

                    records:
                        records.length
                });
            } catch (error) {
                exportWarning(
                    warnings,
                    source.key,
                    error
                );

                sourceSummary.push({
                    key:
                        source.key,

                    file:
                        source.file,

                    records: 0,
                    skipped: true
                });
            }
        }

        const subtreeSources = [
            {
                key: "e2eePublicKeys",
                file: "conversations/my-public-e2ee-keys.json",
                reference: db.collection("conversation_e2ee_accounts").doc(uid)
            },
            {
                key:
                    "userSubcollections",

                file:
                    "account/user-subcollections.json",

                reference:
                    db
                        .collection(
                            "users"
                        )
                        .doc(uid)
            },

            {
                key: "journal",

                file:
                    "content/journal.json",

                reference:
                    db
                        .collection(
                            "user_journal"
                        )
                        .doc(uid)
            }
        ];

        for (
            const subtree
            of subtreeSources
        ) {
            try {
                const records =
                    await loadDocumentSubtree(
                        subtree.reference
                    );

                if (records.length) {
                    appendJsonToArchive(
                        archive,
                        subtree.file,

                        {
                            exportedAt:
                                generatedAt
                                    .toISOString(),

                            records
                        }
                    );
                }

                sourceSummary.push({
                    key:
                        subtree.key,

                    file:
                        subtree.file,

                    records:
                        records.length
                });
            } catch (error) {
                exportWarning(
                    warnings,
                    subtree.key,
                    error
                );
            }
        }

        const conversationData =
            await loadConversationData(
                uid,
                warnings
            );

        for (const [key, file] of [
            ["events", "conversations/events-v2.json"],
            ["moderation", "conversations/my-moderation-v2.json"],
            ["pulses", "conversations/pulses-v2.json"],
            ["pulseAnswers", "conversations/my-pulse-answers-v2.json"],
            ["guessGames", "conversations/guess-games-v2.json"],
            ["guessAnswers", "conversations/my-guess-answers-v2.json"],
            ["extensions", "conversations/extensions-v2.json"],
            ["queue", "conversations/my-queue-v2.json"],
            ["requests", "conversations/my-requests-v2.json"],
            ["analysisSources", "conversations/my-analysis-sources-v2.json"],
            ["analysisMeta", "conversations/my-analysis-meta-v2.json"],
            ["timeReservations", "conversations/my-time-reservations-v2.json"],
            ["timeQuestRewards", "conversations/my-time-quest-rewards-v2.json"],
            ["messageOperations", "conversations/my-message-operations-v2.json"],
            ["e2eeEnvelopes", "conversations/my-e2ee-envelopes-v1.json"],
            ["e2eeSendOperations", "conversations/my-e2ee-send-operations-v1.json"]
        ]) {
            const records = conversationData[key];
            if (records.length) appendJsonToArchive(archive, file, { exportedAt: generatedAt.toISOString(), records });
            sourceSummary.push({ key: `conversationV2_${key}`, file, records: records.length });
        }

        if (
            conversationData
                .conversations
                .length
        ) {
            appendJsonToArchive(
                archive,

                "conversations/conversations.json",

                {
                    exportedAt:
                        generatedAt
                            .toISOString(),

                    records:
                        conversationData
                            .conversations
                }
            );
        }

        if (
            conversationData
                .messages
                .length
        ) {
            appendJsonToArchive(
                archive,

                "conversations/messages.json",

                {
                    exportedAt:
                        generatedAt
                            .toISOString(),

                    records:
                        conversationData
                            .messages
                }
            );
        }

        sourceSummary.push(
            {
                key:
                    "conversations",

                file:
                    "conversations/conversations.json",

                records:
                    conversationData
                        .conversations
                        .length
            },

            {
                key: "messages",

                file:
                    "conversations/messages.json",

                records:
                    conversationData
                        .messages
                        .length
            }
        );

        const media =
            await appendUserMedia(
                archive,
                uid,
                warnings
            );

        appendJsonToArchive(
            archive,

            "media/files.json",

            {
                exportedAt:
                    generatedAt
                        .toISOString(),

                totalBytes:
                    media.totalBytes,

                files:
                    media.files
            }
        );

        sourceSummary.push({
            key: "media",
            file: "media/files.json",

            records:
                media.files.length,

            totalBytes:
                media.totalBytes
        });

        appendJsonToArchive(
            archive,
            "manifest.json",

            {
                product: "VibeLink",

                exportVersion:
                    DATA_EXPORT_VERSION,

                requestId,
                userId: uid,

                generatedAt:
                    generatedAt
                        .toISOString(),

                format: "zip_json",
                sources: sourceSummary,
                warnings,

                notice:
                    "Passwords, authentication tokens, secrets and internal security credentials are excluded."
            }
        );

        await archive.finalize();
        await uploadFinished;

        const [metadata] =
            await destination
                .getMetadata();

        return {
            archiveFileName,
            storagePath,

            size:
                Number(
                    metadata.size ||
                    0
                ),

            generatedAt,
            sources: sourceSummary,
            warnings
        };
    } catch (error) {
        archive.abort();
                await destination
            .delete({
                ignoreNotFound: true
            })
            .catch(
                () => null
            );

        throw error;
    }
}


exports.requestDataExport = onCall(
    async (request) => {
        const uid = await requireActiveAuthenticatedRequest(request);

        const requestRef = db
            .collection(
                "data_export_requests"
            )
            .doc(uid);

        const requestId = db
            .collection(
                "data_export_request_ids"
            )
            .doc()
            .id;

        let supersededStoragePath = null;

        await db.runTransaction(
            async (transaction) => {
                const snapshot =
                    await transaction.get(
                        requestRef
                    );

                const existing =
                    snapshot.exists
                        ? snapshot.data()
                        : null;

                if (
                    existing &&
                    isDataExportActive(
                        existing.status
                    )
                ) {
                    throw new HttpsError(
                        "failed-precondition",

                        "Există deja o arhivă în curs de pregătire."
                    );
                }

                if (
                    typeof existing?.storagePath === "string" &&
                    existing.storagePath.startsWith(
                        `private_data_exports/${uid}/`
                    )
                ) {
                    supersededStoragePath =
                        existing.storagePath;
                }

                transaction.set(
                    requestRef,

                    {
                        uid,
                        requestId,
                        status: "pending",
                        format: "zip_json",

                        exportVersion:
                            DATA_EXPORT_VERSION,

                        requestedAt:
                            dataExportTimestamp()
                    }
                );
            }
        );

        if (supersededStoragePath) {
            await getStorageBucket()
                .file(supersededStoragePath)
                .delete({
                    ignoreNotFound: true
                })
                .catch((error) => {
                    logger.warn(
                        "Superseded data export could not be removed",
                        {
                            uid,
                            storagePath:
                                supersededStoragePath,
                            message:
                                error?.message
                        }
                    );
                });
        }

        return {
            success: true,
            requestId,
            status: "pending"
        };
    }
);


exports.processDataExport =
    onDocumentWritten(
        {
            document:
                "data_export_requests/{userId}",

            timeoutSeconds: 540,
            memory: "1GiB",
            maxInstances: 5
        },

        async (event) => {
            const afterSnapshot =
                event.data?.after;

            if (
                !afterSnapshot?.exists
            ) {
                return null;
            }

            const after =
                afterSnapshot.data();

            if (
                after.status !==
                "pending"
            ) {
                return null;
            }

            const uid =
                event.params.userId;

            const requestRef =
                afterSnapshot.ref;

            const requestId =
                after.requestId ||
                event.id;

            let claimed = false;

            await db.runTransaction(
                async (transaction) => {
                    const currentSnapshot =
                        await transaction.get(
                            requestRef
                        );

                    const current =
                        currentSnapshot.data();

                    if (
                        currentSnapshot.exists &&
                        current?.status ===
                            "pending" &&
                        (
                            current.requestId ||
                            requestId
                        ) === requestId
                    ) {
                        claimed = true;

                        transaction.update(
                            requestRef,

                            {
                                requestId,

                                status:
                                    "processing",

                                startedAt:
                                    dataExportTimestamp(),

                                errorCode:
                                    FieldValue
                                        .delete()
                            }
                        );
                    }
                }
            );

            if (!claimed) {
                return null;
            }

            try {
                const result =
                    await createDataExportArchive(
                        uid,
                        requestId
                    );

                const expiresAtDate =
                    new Date(
                        Date.now() +
                        DATA_EXPORT_RETENTION_DAYS *
                            24 *
                            60 *
                            60 *
                            1000
                    );

                await db.runTransaction(
                    async (transaction) => {
                        const currentSnapshot =
                            await transaction.get(
                                requestRef
                            );

                        const current =
                            currentSnapshot.data();

                        if (
                            !currentSnapshot.exists ||
                            current?.requestId !==
                                requestId
                        ) {
                            throw new Error(
                                "The export request changed during processing."
                            );
                        }

                        transaction.update(
                            requestRef,

                            {
                                status:
                                    "ready",

                                archiveFileName:
                                    result
                                        .archiveFileName,

                                archiveSize:
                                    result.size,

                                storagePath:
                                    result
                                        .storagePath,

                                completedAt:
                                    dataExportTimestamp(),

                                expiresAt:
                                    Timestamp
                                        .fromDate(
                                            expiresAtDate
                                        ),

                                sourceSummary:
                                    result
                                        .sources,

                                warningCount:
                                    result
                                        .warnings
                                        .length
                            }
                        );
                    }
                );

                if (!(await isAccountDeactivated(uid))) {
                    await db
                        .collection(
                            "notifications"
                        )
                        .doc(
                            `data_export_ready_${requestId}`
                        )
                        .set({
                        userId: uid,
                        type:
                            "data_export",
                        status: "ready",
                        requestId,

                        titleKey:
                            "notification_data_export_ready_title",

                        messageKey:
                            "notification_data_export_ready_message",

                        read: false,

                            createdAt:
                                dataExportTimestamp()
                        });
                }
            } catch (error) {
                logger.error(
                    "Data export generation failed",

                    {
                        uid,
                        requestId,

                        message:
                            error?.message,

                        stack:
                            error?.stack
                    }
                );

                await requestRef.set(
                    {
                        status: "failed",

                        failedAt:
                            dataExportTimestamp(),

                        errorCode:
                            "archive-generation-failed"
                    },

                    {
                        merge: true
                    }
                );

                if (!(await isAccountDeactivated(uid))) {
                    await db
                        .collection(
                            "notifications"
                        )
                        .doc(
                            `data_export_failed_${requestId}`
                        )
                        .set({
                        userId: uid,
                        type:
                            "data_export",
                        status: "failed",
                        requestId,

                        titleKey:
                            "notification_data_export_failed_title",

                        messageKey:
                            "notification_data_export_failed_message",

                        read: false,

                            createdAt:
                                dataExportTimestamp()
                        });
                }
            }

            return null;
        }
    );


exports.getDataExportDownloadUrl =
    onCall(
        async (request) => {
            const uid = await requireActiveAuthenticatedRequest(request);

            const requestRef = db
                .collection(
                    "data_export_requests"
                )
                .doc(uid);

            const snapshot =
                await requestRef.get();

            if (!snapshot.exists) {
                throw new HttpsError(
                    "not-found",

                    "Nu există nicio arhivă pregătită.",

                    {
                        reason:
                            "archive-request-missing"
                    }
                );
            }

            const data =
                snapshot.data();

            if (
                data.status !== "ready" ||
                typeof data.storagePath !==
                    "string" ||
                !data.storagePath.trim()
            ) {
                throw new HttpsError(
                    "failed-precondition",

                    "Arhiva nu este încă pregătită.",

                    {
                        reason:
                            "archive-not-ready"
                    }
                );
            }

            const requiredPrefix =
                `private_data_exports/${uid}/`;

            if (
                !data.storagePath
                    .startsWith(
                        requiredPrefix
                    )
            ) {
                logger.error(
                    "Invalid data export storage path",

                    {
                        uid,

                        storagePath:
                            data.storagePath
                    }
                );

                throw new HttpsError(
                    "internal",

                    "Calea arhivei nu este validă.",

                    {
                        reason:
                            "invalid-storage-path"
                    }
                );
            }

            const expiresAt =
                data.expiresAt
                    ?.toDate?.();

            if (
                !expiresAt ||
                expiresAt.getTime() <=
                    Date.now()
            ) {
                await requestRef.set(
                    {
                        status:
                            "expired",

                        expiredAt:
                            dataExportTimestamp()
                    },

                    {
                        merge: true
                    }
                );

                throw new HttpsError(
                    "failed-precondition",

                    "Perioada de descărcare a arhivei s-a încheiat.",

                    {
                        reason:
                            "archive-expired"
                    }
                );
            }

            const file =
                getStorageBucket().file(
                    data.storagePath
                );

            let exists = false;

            try {
                [exists] =
                    await file.exists();
            } catch (error) {
                logger.error(
                    "Data export file verification failed",

                    {
                        uid,

                        storagePath:
                            data.storagePath,

                        message:
                            error?.message
                    }
                                    );

                throw new HttpsError(
                    "internal",

                    "Fișierul arhivei nu a putut fi verificat.",

                    {
                        reason:
                            "archive-verification-failed"
                    }
                );
            }

            if (!exists) {
                logger.warn(
                    "Data export archive file is missing",

                    {
                        uid,

                        storagePath:
                            data.storagePath
                    }
                );

                throw new HttpsError(
                    "not-found",

                    "Fișierul arhivei nu mai este disponibil.",

                    {
                        reason:
                            "archive-file-missing"
                    }
                );
            }

            let url;

            try {
                const [metadata] =
                    await file
                        .getMetadata();

                const existingTokens =
                    String(
                        metadata
                            .metadata
                            ?.firebaseStorageDownloadTokens ||
                        ""
                    )
                        .split(",")
                        .map(
                            (token) =>
                                token.trim()
                        )
                        .filter(Boolean);

                const downloadToken =
                    existingTokens[0] ||
                    crypto.randomUUID();

                await file.setMetadata({
                    metadata: {
                        ...(
                            metadata.metadata ||
                            {}
                        ),

                        ownerUid: uid,

                        firebaseStorageDownloadTokens:
                            downloadToken
                    },

                    contentType:
                        "application/zip",

                    cacheControl:
                        "private, no-store, max-age=0",

                    contentDisposition:
                        `attachment; filename="${data.archiveFileName || "vibelink-data.zip"}"`
                });

                const encodedStoragePath =
                    encodeURIComponent(
                        data.storagePath
                    );

                const encodedToken =
                    encodeURIComponent(
                        downloadToken
                    );

                url =
                    `https://firebasestorage.googleapis.com/v0/b/` +
                    `${getStorageBucket().name}/o/${encodedStoragePath}` +
                    `?alt=media&token=${encodedToken}`;
            } catch (error) {
                logger.error(
                    "Data export download token failed",

                    {
                        uid,

                        storagePath:
                            data.storagePath,

                        message:
                            error?.message,

                        stack:
                            error?.stack
                    }
                );

                throw new HttpsError(
                    "internal",

                    "Linkul securizat nu a putut fi generat.",

                    {
                        reason:
                            "link-generation-failed"
                    }
                );
            }

            await requestRef.set(
                {
                    lastDownloadAt:
                        dataExportTimestamp()
                },

                {
                    merge: true
                }
            );

            return {
                success: true,
                url,

                fileName:
                    data.archiveFileName ||
                    "vibelink-data.zip",

                archiveSize:
                    Number(
                        data.archiveSize ||
                        0
                    ),

                linkExpiresAt:
                    expiresAt
                        .toISOString(),

                archiveExpiresAt:
                    expiresAt
                        .toISOString()
            };
        }
    );


exports.cleanupExpiredDataExports =
    onSchedule(
        {
            schedule:
                "every 24 hours",

            timeZone:
                "Etc/UTC",

            timeoutSeconds: 540,
            memory: "512MiB"
        },

        async () => {
            const now =
                Timestamp
                    .now();

            const snapshot =
                await db
                    .collection(
                        "data_export_requests"
                    )
                    .where(
                        "expiresAt",
                        "<=",
                        now
                    )
                    .limit(250)
                    .get();

            for (
                const documentSnapshot
                of snapshot.docs
            ) {
                const data =
                    documentSnapshot
                        .data();

                if (
                    data.status !==
                    "ready"
                ) {
                    continue;
                }

                if (
                    typeof data.storagePath ===
                        "string" &&

                    data.storagePath
                        .startsWith(
                            `private_data_exports/${documentSnapshot.id}/`
                        )
                ) {
                    await getStorageBucket()
                        .file(
                            data.storagePath
                        )
                        .delete({
                            ignoreNotFound:
                                true
                        })
                        .catch(
                            (error) => {
                                logger.warn(
                                    "Expired export file cleanup failed",

                                    {
                                        path:
                                            data.storagePath,

                                        message:
                                            error?.message
                                    }
                                );
                            }
                        );
                }

                await documentSnapshot
                    .ref
                    .set(
                        {
                            status:
                                "expired",

                            expiredAt:
                                dataExportTimestamp(),

                            storagePath:
                                FieldValue
                                    .delete()
                        },

                        {
                            merge: true
                        }
                    );
            }
        }
    );
Object.assign(exports, {
    getBillingConfiguration: require('./billing.functions').getBillingConfiguration,
    createCheckoutSession: require('./billing.functions').createCheckoutSession,
    createBillingPortalSession: require('./billing.functions').createBillingPortalSession,
    billingWebhook: require('./billing.webhook').billingWebhook,
    processBillingWebhookEvent: require('./billing.webhook').processBillingWebhookEvent,
});
// Prepared QA-only endpoint. No deployment/activation is implied by this export.
// The handler requires real App Check, both approved pilot UIDs and a complete
// server-owned approval/budget/retention configuration; missing config is closed.
exports.postanalyseDirectQaPilot = require('./postanalysis-direct/pilot.functions').postanalyseDirectQaPilot;
