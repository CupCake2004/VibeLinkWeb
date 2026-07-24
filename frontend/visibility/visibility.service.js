// frontend/visibility/visibility.service.js

import {
    db
} from '../login/firebase-config.js';

import {
    doc,
    getDoc,
    onSnapshot,
    serverTimestamp,
    setDoc
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';


export const VISIBILITY_COLLECTION =
    'user_visibility';

export const VISIBILITY_SCHEMA_VERSION =
    1;

export const VISIBILITY_MODES =
    Object.freeze({
        PUBLIC: 'public',
        RESTRICTED: 'restricted'
    });

export const PROFILE_AUDIENCES =
    Object.freeze({
        EVERYONE: 'everyone',
        CONNECTIONS: 'connections'
    });

export const NON_CONNECTION_MEDIA =
    Object.freeze({
        VISIBLE: 'visible',
        BLURRED: 'blurred'
    });

export const NON_CONNECTION_MESSAGES =
    Object.freeze({
        INBOX: 'inbox',
        REQUESTS: 'requests'
    });


function assertUserId(userId) {
    if (
        typeof userId !== 'string' ||
        !userId.trim()
    ) {
        throw new TypeError(
            'A valid user ID is required.'
        );
    }

    return userId.trim();
}


function getVisibilityReference(userId) {
    return doc(
        db,
        VISIBILITY_COLLECTION,
        assertUserId(userId)
    );
}


export function createVisibilityPolicy(
    isPrivate = false,
    metadata = {}
) {
    const restricted =
        isPrivate === true;

    return {
        uid:
            typeof metadata.uid === 'string'
                ? metadata.uid
                : '',

        isPrivate:
            restricted,

        mode:
            restricted
                ? VISIBILITY_MODES.RESTRICTED
                : VISIBILITY_MODES.PUBLIC,

        profileAudience:
            restricted
                ? PROFILE_AUDIENCES.CONNECTIONS
                : PROFILE_AUDIENCES.EVERYONE,

        mediaForNonConnections:
            restricted
                ? NON_CONNECTION_MEDIA.BLURRED
                : NON_CONNECTION_MEDIA.VISIBLE,

        messagesFromNonConnections:
            restricted
                ? NON_CONNECTION_MESSAGES.REQUESTS
                : NON_CONNECTION_MESSAGES.INBOX,

        connectionApprovalRequired:
            restricted,

        schemaVersion:
            VISIBILITY_SCHEMA_VERSION,

        createdAt:
            metadata.createdAt || null,

        updatedAt:
            metadata.updatedAt || null
    };
}


export function normalizeVisibilityPolicy(
    data,
    userId = ''
) {
    const source =
        data &&
        typeof data === 'object'
            ? data
            : {};

    const restricted =
        source.isPrivate === true ||
        source.mode ===
            VISIBILITY_MODES.RESTRICTED;

    return createVisibilityPolicy(
        restricted,
        {
            uid:
                typeof source.uid === 'string' &&
                source.uid
                    ? source.uid
                    : userId,

            createdAt:
                source.createdAt || null,

            updatedAt:
                source.updatedAt || null
        }
    );
}


function requiresMigration(
    data,
    userId
) {
    const policy =
        normalizeVisibilityPolicy(
            data,
            userId
        );

    return (
        !data ||
        data.uid !== userId ||
        data.isPrivate !==
            policy.isPrivate ||
        data.mode !==
            policy.mode ||
        data.profileAudience !==
            policy.profileAudience ||
        data.mediaForNonConnections !==
            policy.mediaForNonConnections ||
        data.messagesFromNonConnections !==
            policy.messagesFromNonConnections ||
        data.connectionApprovalRequired !==
            policy.connectionApprovalRequired ||
        data.schemaVersion !==
            VISIBILITY_SCHEMA_VERSION ||
        !data.createdAt
    );
}


function createWritePayload(
    userId,
    isPrivate,
    includeCreatedAt = false
) {
    const policy =
        createVisibilityPolicy(
            isPrivate,
            {
                uid: userId
            }
        );

    const payload = {
        uid:
            userId,

        isPrivate:
            policy.isPrivate,

        mode:
            policy.mode,

        profileAudience:
            policy.profileAudience,

        mediaForNonConnections:
            policy.mediaForNonConnections,

        messagesFromNonConnections:
            policy.messagesFromNonConnections,

        connectionApprovalRequired:
            policy.connectionApprovalRequired,

        schemaVersion:
            VISIBILITY_SCHEMA_VERSION,

        updatedAt:
            serverTimestamp()
    };

    if (includeCreatedAt) {
        payload.createdAt =
            serverTimestamp();
    }

    return payload;
}


export async function getVisibilityPolicy(
    userId
) {
    const normalizedUserId =
        assertUserId(userId);

    const snapshot =
        await getDoc(
            getVisibilityReference(
                normalizedUserId
            )
        );

    if (!snapshot.exists()) {
        return createVisibilityPolicy(
            false,
            {
                uid:
                    normalizedUserId
            }
        );
    }

    return normalizeVisibilityPolicy(
        snapshot.data(),
        normalizedUserId
    );
}


export async function ensureVisibilityPolicy(
    userId
) {
    const normalizedUserId =
        assertUserId(userId);

    const reference =
        getVisibilityReference(
            normalizedUserId
        );

    const snapshot =
        await getDoc(reference);

    if (!snapshot.exists()) {
        const payload =
            createWritePayload(
                normalizedUserId,
                false,
                true
            );

        await setDoc(
            reference,
            payload
        );

        return createVisibilityPolicy(
            false,
            {
                uid:
                    normalizedUserId
            }
        );
    }

    const data =
        snapshot.data();

    const policy =
        normalizeVisibilityPolicy(
            data,
            normalizedUserId
        );

    if (
        requiresMigration(
            data,
            normalizedUserId
        )
    ) {
        const payload =
            createWritePayload(
                normalizedUserId,
                policy.isPrivate,
                !data.createdAt
            );

        await setDoc(
            reference,
            payload,
            {
                merge: true
            }
        );
    }

    return policy;
}


export async function saveVisibilityPolicy(
    userId,
    isPrivate
) {
    const normalizedUserId =
        assertUserId(userId);

    const reference =
        getVisibilityReference(
            normalizedUserId
        );

    const snapshot =
        await getDoc(reference);

    const includeCreatedAt =
        !snapshot.exists() ||
        !snapshot.data()?.createdAt;

    const payload =
        createWritePayload(
            normalizedUserId,
            isPrivate,
            includeCreatedAt
        );

    await setDoc(
        reference,
        payload,
        {
            merge: true
        }
    );

    return createVisibilityPolicy(
        isPrivate,
        {
            uid:
                normalizedUserId,

            createdAt:
                snapshot.data()
                    ?.createdAt || null
        }
    );
}


export function subscribeToVisibilityPolicy(
    userId,
    onPolicy,
    onError
) {
    const normalizedUserId =
        assertUserId(userId);

    if (typeof onPolicy !== 'function') {
        throw new TypeError(
            'A visibility callback is required.'
        );
    }

    return onSnapshot(
        getVisibilityReference(
            normalizedUserId
        ),
        (snapshot) => {
            const policy =
                snapshot.exists()
                    ? normalizeVisibilityPolicy(
                        snapshot.data(),
                        normalizedUserId
                    )
                    : createVisibilityPolicy(
                        false,
                        {
                            uid:
                                normalizedUserId
                        }
                    );

            onPolicy(
                policy,
                snapshot
            );
        },
        typeof onError === 'function'
            ? onError
            : undefined
    );
}


export function evaluateVisibilityPolicy(
    policy,
    context = {}
) {
    const normalizedPolicy =
        normalizeVisibilityPolicy(
            policy,
            context.ownerId || ''
        );

    const isOwner =
        Boolean(
            context.viewerId &&
            context.ownerId &&
            context.viewerId ===
                context.ownerId
        );

    const isConnection =
        context.isConnection === true;

    const trusted =
        isOwner ||
        isConnection;

    const restricted =
        normalizedPolicy.isPrivate === true;

    return Object.freeze({
        isRestricted:
            restricted,

        canViewFullProfile:
            !restricted ||
            trusted,

        shouldBlurMedia:
            restricted &&
            !trusted,

        messageDestination:
            restricted &&
            !trusted
                ? NON_CONNECTION_MESSAGES.REQUESTS
                : NON_CONNECTION_MESSAGES.INBOX,

        requiresConnectionApproval:
            restricted &&
            !trusted
    });
}