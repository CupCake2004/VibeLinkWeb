(() => {
    "use strict";

    const FIREBASE_VERSION = "10.11.1";
    const BLOCKS_COLLECTION = "user_blocks";
    const PROFILES_COLLECTION = "users_profile";
    const MAX_BLOCKED_USERS = 100;
    const PROFILE_REQUEST_CONCURRENCY = 8;

    let activeController = null;

    window.loadBlockedUsers = async function loadBlockedUsers(containerId) {
        const container = containerId
            ? document.getElementById(containerId)
            : document.querySelector(".settings-content");

        const root =
            container?.matches?.("[data-blocked-users-screen]")
                ? container
                : container?.querySelector?.(
                    "[data-blocked-users-screen]"
                ) ||
                  document.querySelector(
                      "[data-blocked-users-screen]"
                  );

        if (!root) {
            console.error(
                "[BlockedUsers] Screen container not found."
            );
            return;
        }

        if (activeController) {
            activeController.destroy();
        }

        activeController = createBlockedUsersController(root);
        await activeController.initialize();
    };

    window.destroyBlockedUsers = function destroyBlockedUsers() {
        if (!activeController) {
            return;
        }

        activeController.destroy();
        activeController = null;
    };

    function createBlockedUsersController(root) {
        const abortController = new AbortController();
        const signal = abortController.signal;

        const elements = {
            retryButton: root.querySelector(
                "#blocked-retry-button"
            ),

            loadingView: root.querySelector(
                "#blocked-loading-view"
            ),

            emptyView: root.querySelector(
                "#blocked-empty-view"
            ),

            errorView: root.querySelector(
                "#blocked-error-view"
            ),

            authView: root.querySelector(
                "#blocked-auth-view"
            ),

            usersList: root.querySelector(
                "#blocked-users-list"
            ),

            count: root.querySelector(
                "#blocked-count"
            ),

            countValue: root.querySelector(
                "#blocked-count-value"
            ),

            feedback: root.querySelector(
                "#blocked-feedback"
            ),

            feedbackIcon: root.querySelector(
                "#blocked-feedback-icon"
            ),

            feedbackSuccess: root.querySelector(
                "#blocked-feedback-success"
            ),

            feedbackError: root.querySelector(
                "#blocked-feedback-error"
            ),

            dialog: root.querySelector(
                "#blocked-confirm-dialog"
            ),

            dialogUserName: root.querySelector(
                "#blocked-dialog-user-name"
            ),

            dialogCancel: root.querySelector(
                "#blocked-dialog-cancel"
            ),

            dialogConfirm: root.querySelector(
                "#blocked-dialog-confirm"
            ),

            cardTemplate: root.querySelector(
                "#blocked-user-card-template"
            ),

            unknownUserCopy: root.querySelector(
                "#blocked-unknown-user-copy"
            ),

            unblockActionCopy: root.querySelector(
                "#blocked-unblock-action-copy"
            )
        };

        let firestoreApi = null;
        let authApi = null;
        let database = null;
        let authentication = null;
        let currentUser = null;
        let authUnsubscribe = null;
        let selectedBlockId = null;
        let requestVersion = 0;
        let feedbackTimeout = null;
        let destroyed = false;
        let dialogBusy = false;

        const records = new Map();

        async function initialize() {
            if (!hasRequiredElements()) {
                showView("error");
                return;
            }

            bindEvents();
            showView("loading");

            try {
                [firestoreApi, authApi] = await Promise.all([
                    import(
                        `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-firestore.js`
                    ),
                    import(
                        `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-auth.js`
                    )
                ]);

                if (destroyed) {
                    return;
                }

                database = firestoreApi.getFirestore();
                authentication = authApi.getAuth();

                authUnsubscribe = authApi.onAuthStateChanged(
                    authentication,
                    handleAuthStateChanged,
                    handleAuthError
                );
            } catch (error) {
                console.error(
                    "[BlockedUsers] Firebase initialization failed.",
                    error
                );

                showView("error");
            }
        }

        function hasRequiredElements() {
            return Boolean(
                elements.loadingView &&
                elements.emptyView &&
                elements.errorView &&
                elements.authView &&
                elements.usersList &&
                elements.dialog &&
                elements.dialogConfirm &&
                elements.dialogCancel &&
                elements.cardTemplate
            );
        }

        function bindEvents() {
            elements.retryButton?.addEventListener(
                "click",
                handleRetry,
                { signal }
            );

            elements.usersList?.addEventListener(
                "click",
                handleListClick,
                { signal }
            );

            elements.dialogCancel?.addEventListener(
                "click",
                closeDialog,
                { signal }
            );

            elements.dialogConfirm?.addEventListener(
                "click",
                confirmUnblock,
                { signal }
            );

            elements.dialog?.addEventListener(
                "click",
                handleDialogBackdropClick,
                { signal }
            );

            elements.dialog?.addEventListener(
                "cancel",
                handleDialogCancel,
                { signal }
            );

            elements.dialog?.addEventListener(
                "close",
                handleDialogClosed,
                { signal }
            );
        }

        async function handleAuthStateChanged(user) {
            currentUser = user;
            selectedBlockId = null;
            closeDialog();

            if (!user) {
                records.clear();
                clearRenderedUsers();
                updateCount();
                showView("auth");
                return;
            }

            await loadBlockedUsersFromFirebase();
        }

        function handleAuthError(error) {
            console.error(
                "[BlockedUsers] Authentication state failed.",
                error
            );

            showView("error");
        }

        async function loadBlockedUsersFromFirebase() {
            if (
                !currentUser ||
                !database ||
                !firestoreApi ||
                destroyed
            ) {
                return;
            }

            const localRequestVersion = ++requestVersion;

            records.clear();
            clearRenderedUsers();
            updateCount();
            hideFeedback();
            showView("loading");

            try {
                const blocksQuery = firestoreApi.query(
                    firestoreApi.collection(
                        database,
                        BLOCKS_COLLECTION
                    ),
                    firestoreApi.where(
                        "blockerId",
                        "==",
                        currentUser.uid
                    ),
                    firestoreApi.limit(MAX_BLOCKED_USERS)
                );

                const snapshot = await firestoreApi.getDocs(
                    blocksQuery
                );

                if (
                    destroyed ||
                    localRequestVersion !== requestVersion
                ) {
                    return;
                }

                const validDocuments = snapshot.docs.filter(
                    (blockDocument) => {
                        const blockData = blockDocument.data();

                        return (
                            blockData &&
                            blockData.blockerId === currentUser.uid &&
                            typeof blockData.blockedId === "string" &&
                            blockData.blockedId.trim().length > 0
                        );
                    }
                );

                const [loadedProfiles, chatRecords] = await Promise.all([
                    mapWithConcurrency(
                        validDocuments,
                        PROFILE_REQUEST_CONCURRENCY,
                        resolveBlockedUserRecord
                    ),
                    loadChatBlocks()
                ]);
                const loadedRecords = [...loadedProfiles, ...chatRecords];

                if (
                    destroyed ||
                    localRequestVersion !== requestVersion
                ) {
                    return;
                }

                loadedRecords
                    .filter(Boolean)
                    .sort(compareBlockedUsers)
                    .forEach((record) => {
                        records.set(record.blockId, record);
                        renderBlockedUser(record);
                    });

                updateCount();

                if (records.size === 0) {
                    showView("empty");
                    return;
                }

                showView("list");
            } catch (error) {
                if (
                    destroyed ||
                    localRequestVersion !== requestVersion
                ) {
                    return;
                }

                console.error(
                    "[BlockedUsers] Block list request failed.",
                    error
                );

                showView("error");
            }
        }

        // Blocks made in an anonymous chat are server-only: the callable returns
        // only an opaque id and a date, never who the partner was.
        async function callChatBlocks(data) {
            const functionsApi = await import(
                `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-functions.js`
            );
            const callable = functionsApi.httpsCallable(
                functionsApi.getFunctions(database.app, "us-central1"),
                "chatBlocksV1"
            );
            return (await callable(data)).data;
        }

        async function loadChatBlocks() {
            try {
                const result = await callChatBlocks({ action: "list" });
                const english =
                    (window.LanguageProvider?.currentLang ||
                        localStorage.getItem("appLang")) === "en";
                return (result?.blocks || [])
                    .filter((entry) => typeof entry?.blockId === "string")
                    .map((entry) => ({
                        blockId: `chat:${entry.blockId}`,
                        chatBlockId: entry.blockId,
                        kind: "chat",
                        blockedUserId: "",
                        displayName: english
                            ? "Anonymous partner (blocked in chat)"
                            : "Partener anonim (blocat din chat)",
                        username: "",
                        photoUrl: "",
                        blockedAt: Number(entry.blockedAtMs) || 0
                    }));
            } catch (error) {
                console.warn("[BlockedUsers] Chat blocks are unavailable.", error?.code || error);
                return [];
            }
        }

        async function resolveBlockedUserRecord(blockDocument) {
            const blockData = blockDocument.data();
            const blockedUserId = blockData.blockedId.trim();

            // A block made from an anonymous conversation must never reveal
            // who the partner was: no profile lookup, no name, no photo.
            if (
                blockData.source === "conversation-v2" ||
                typeof blockData.roomId === "string"
            ) {
                const english =
                    (window.LanguageProvider?.currentLang ||
                        localStorage.getItem("appLang")) === "en";

                return {
                    blockId: blockDocument.id,
                    blockedUserId,
                    displayName: english
                        ? "Anonymous partner (blocked in chat)"
                        : "Partener anonim (blocat din chat)",
                    username: "",
                    photoUrl: ""
                };
            }

            let displayName = firstValidString(
                blockData.blockedDisplayName,
                blockData.blockedName
            );

            let username = normalizeUsername(
                firstValidString(
                    blockData.blockedUsername,
                    blockData.username
                )
            );

            let photoUrl = firstValidString(
                blockData.blockedPhotoUrl,
                blockData.photoUrl
            );

            if (!displayName || !username || !photoUrl) {
                try {
                    const profileReference = firestoreApi.doc(
                        database,
                        PROFILES_COLLECTION,
                        blockedUserId
                    );

                    const profileSnapshot =
                        await firestoreApi.getDoc(
                            profileReference
                        );

                    if (profileSnapshot.exists()) {
                        const profileData =
                            profileSnapshot.data();

                        displayName =
                            displayName ||
                            firstValidString(
                                profileData.displayName,
                                profileData.name,
                                profileData.fullName
                            );

                        username =
                            username ||
                            normalizeUsername(
                                firstValidString(
                                    profileData.username,
                                    profileData.userName
                                )
                            );

                        photoUrl =
                            photoUrl ||
                            firstValidString(
                                profileData.photoURL,
                                profileData.photoUrl,
                                profileData.profilePicture,
                                profileData.profileImage
                            );
                    }
                } catch (error) {
                    console.warn(
                        "[BlockedUsers] Profile could not be loaded.",
                        blockedUserId,
                        error
                    );
                }
            }

            return {
                blockId: blockDocument.id,
                blockedUserId,

                displayName:
                    displayName ||
                    getTranslatedText(
                        "blocked_unknown_user",
                        elements.unknownUserCopy
                    ),

                username,
                photoUrl: getSafeImageUrl(photoUrl),
                blockedAt: getTimestampValue(
                    blockData.blockedAt
                )
            };
        }

        function renderBlockedUser(record) {
            const fragment =
                elements.cardTemplate.content.cloneNode(true);

            const card = fragment.querySelector(
                ".blocked-user-card"
            );

            if (!card) {
                return;
            }

            card.dataset.blockId = record.blockId;

            const nameElement = card.querySelector(
                ".blocked-user-name"
            );

            const usernameElement = card.querySelector(
                ".blocked-user-username"
            );

            const imageElement = card.querySelector(
                ".blocked-avatar"
            );

            const fallbackElement = card.querySelector(
                ".blocked-avatar-fallback"
            );

            const unblockLabel = card.querySelector(
                '[data-i18n="blocked_unblock_action"]'
            );

            if (nameElement) {
                nameElement.textContent = record.displayName;
            }

            if (usernameElement && record.username) {
                usernameElement.textContent =
                    `@${record.username}`;

                usernameElement.hidden = false;
            }

            if (unblockLabel) {
                unblockLabel.textContent = getTranslatedText(
                    "blocked_unblock_action",
                    elements.unblockActionCopy
                );
            }

            if (
                imageElement &&
                fallbackElement &&
                record.photoUrl
            ) {
                imageElement.alt = record.displayName;

                imageElement.addEventListener(
                    "load",
                    () => {
                        imageElement.hidden = false;
                        fallbackElement.hidden = true;
                    },
                    { once: true }
                );

                imageElement.addEventListener(
                    "error",
                    () => {
                        imageElement.hidden = true;
                        fallbackElement.hidden = false;
                        imageElement.removeAttribute("src");
                    },
                    { once: true }
                );

                imageElement.src = record.photoUrl;
            }

            elements.usersList.appendChild(fragment);
        }

        function handleListClick(event) {
            const button = event.target.closest(
                '[data-action="unblock"]'
            );

            if (
                !button ||
                !elements.usersList.contains(button)
            ) {
                return;
            }

            const card = button.closest(
                ".blocked-user-card"
            );

            const blockId = card?.dataset.blockId;
            const record = records.get(blockId);

            if (!record) {
                return;
            }

            openDialog(record);
        }

        function openDialog(record) {
            selectedBlockId = record.blockId;

            if (elements.dialogUserName) {
                elements.dialogUserName.textContent =
                    record.displayName;
            }

            setDialogBusy(false);

            if (
                typeof elements.dialog.showModal === "function"
            ) {
                if (!elements.dialog.open) {
                    elements.dialog.showModal();
                }

                return;
            }

            elements.dialog.setAttribute("open", "");
        }

        function closeDialog() {
            if (!elements.dialog || dialogBusy) {
                return;
            }

            if (
                elements.dialog.open &&
                typeof elements.dialog.close === "function"
            ) {
                elements.dialog.close();
                return;
            }

            elements.dialog.removeAttribute("open");
            selectedBlockId = null;
        }

        async function confirmUnblock() {
            if (
                dialogBusy ||
                !selectedBlockId ||
                !currentUser ||
                !database ||
                !firestoreApi
            ) {
                return;
            }

            const blockId = selectedBlockId;
            const record = records.get(blockId);

            if (!record) {
                closeDialog();
                return;
            }

            setDialogBusy(true);
            hideFeedback();

            try {
                if (record.kind === "chat") {
                    await callChatBlocks({ action: "unblock", blockId: record.chatBlockId });
                } else {
                    const blockReference = firestoreApi.doc(
                        database,
                        BLOCKS_COLLECTION,
                        blockId
                    );

                    await firestoreApi.deleteDoc(blockReference);
                }

                if (destroyed) {
                    return;
                }

                records.delete(blockId);

                const card = Array.from(
                    elements.usersList.querySelectorAll(
                        ".blocked-user-card"
                    )
                ).find(
                    (userCard) =>
                        userCard.dataset.blockId === blockId
                );

                card?.remove();

                selectedBlockId = null;
                setDialogBusy(false);
                closeDialog();
                updateCount();
                showFeedback("success");

                if (records.size === 0) {
                    showView("empty");
                } else {
                    showView("list");
                }
            } catch (error) {
                console.error(
                    "[BlockedUsers] Unblock request failed.",
                    error
                );

                setDialogBusy(false);
                closeDialog();
                showFeedback("error");
            }
        }

        function setDialogBusy(isBusy) {
            dialogBusy = isBusy;

            if (elements.dialogConfirm) {
                elements.dialogConfirm.disabled = isBusy;

                elements.dialogConfirm.classList.toggle(
                    "is-loading",
                    isBusy
                );

                elements.dialogConfirm.setAttribute(
                    "aria-busy",
                    String(isBusy)
                );
            }

            if (elements.dialogCancel) {
                elements.dialogCancel.disabled = isBusy;
            }
        }

        function handleDialogBackdropClick(event) {
            if (
                event.target === elements.dialog &&
                !dialogBusy
            ) {
                closeDialog();
            }
        }

        function handleDialogCancel(event) {
            if (dialogBusy) {
                event.preventDefault();
            }
        }

        function handleDialogClosed() {
            if (!dialogBusy) {
                selectedBlockId = null;
            }
        }

        function handleRetry() {
            if (currentUser) {
                loadBlockedUsersFromFirebase();
                return;
            }

            showView("auth");
        }

        function showView(viewName) {
            const views = {
                loading: elements.loadingView,
                empty: elements.emptyView,
                error: elements.errorView,
                auth: elements.authView,
                list: elements.usersList
            };

            Object.values(views).forEach((view) => {
                if (view) {
                    view.hidden = true;
                }
            });

            const activeView = views[viewName];

            if (activeView) {
                activeView.hidden = false;
            }

            if (elements.count) {
                elements.count.hidden =
                    viewName === "loading" ||
                    viewName === "error" ||
                    viewName === "auth";
            }
        }

        function updateCount() {
            if (elements.countValue) {
                elements.countValue.textContent =
                    String(records.size);
            }
        }

        function clearRenderedUsers() {
            if (elements.usersList) {
                elements.usersList.replaceChildren();
            }
        }

        function showFeedback(type) {
            if (!elements.feedback) {
                return;
            }

            window.clearTimeout(feedbackTimeout);

            const isSuccess = type === "success";

            elements.feedback.hidden = false;

            elements.feedback.classList.toggle(
                "is-success",
                isSuccess
            );

            elements.feedback.classList.toggle(
                "is-error",
                !isSuccess
            );

            if (elements.feedbackSuccess) {
                elements.feedbackSuccess.hidden = !isSuccess;
            }

            if (elements.feedbackError) {
                elements.feedbackError.hidden = isSuccess;
            }

            if (elements.feedbackIcon) {
                elements.feedbackIcon.className = isSuccess
                    ? "fa-solid fa-circle-check"
                    : "fa-solid fa-circle-exclamation";
            }

            feedbackTimeout = window.setTimeout(() => {
                hideFeedback();
            }, 5000);
        }

        function hideFeedback() {
            window.clearTimeout(feedbackTimeout);
            feedbackTimeout = null;

            if (elements.feedback) {
                elements.feedback.hidden = true;

                elements.feedback.classList.remove(
                    "is-success",
                    "is-error"
                );
            }
        }

        function getTranslatedText(key, fallbackElement) {
            const provider = window.LanguageProvider;

            if (provider) {
                const supportedMethods = [
                    "t",
                    "getTranslation",
                    "getText"
                ];

                for (const methodName of supportedMethods) {
                    if (
                        typeof provider[methodName] !== "function"
                    ) {
                        continue;
                    }

                    try {
                        const translatedValue =
                            provider[methodName](key);

                        if (
                            typeof translatedValue === "string" &&
                            translatedValue.trim() &&
                            translatedValue !== key
                        ) {
                            return translatedValue.trim();
                        }
                    } catch (error) {
                        console.warn(
                            "[BlockedUsers] Translation lookup failed.",
                            key,
                            error
                        );
                    }
                }
            }

            return fallbackElement?.textContent?.trim() || key;
        }

        function getSafeImageUrl(value) {
            if (
                typeof value !== "string" ||
                !value.trim()
            ) {
                return "";
            }

            try {
                const url = new URL(
                    value.trim(),
                    window.location.origin
                );

                const isSecureUrl =
                    url.protocol === "https:";

                const isSameOriginUrl =
                    url.origin === window.location.origin;

                const isLocalDevelopment =
                    (
                        url.hostname === "localhost" ||
                        url.hostname === "127.0.0.1"
                    ) &&
                    url.protocol === "http:";

                if (
                    isSecureUrl ||
                    isSameOriginUrl ||
                    isLocalDevelopment
                ) {
                    return url.href;
                }
            } catch (error) {
                return "";
            }

            return "";
        }

        function normalizeUsername(value) {
            if (typeof value !== "string") {
                return "";
            }

            return value.trim().replace(/^@+/, "");
        }

        function firstValidString(...values) {
            for (const value of values) {
                if (
                    typeof value === "string" &&
                    value.trim().length > 0
                ) {
                    return value.trim();
                }
            }

            return "";
        }

        function getTimestampValue(value) {
            if (
                value &&
                typeof value.toMillis === "function"
            ) {
                return value.toMillis();
            }

            if (value instanceof Date) {
                return value.getTime();
            }

            if (typeof value === "number") {
                return value;
            }

            return 0;
        }

        function compareBlockedUsers(
            firstRecord,
            secondRecord
        ) {
            if (
                firstRecord.blockedAt !==
                secondRecord.blockedAt
            ) {
                return (
                    secondRecord.blockedAt -
                    firstRecord.blockedAt
                );
            }

            return firstRecord.displayName.localeCompare(
                secondRecord.displayName,
                document.documentElement.lang || undefined,
                { sensitivity: "base" }
            );
        }

        async function mapWithConcurrency(
            items,
            concurrency,
            mapper
        ) {
            const results = new Array(items.length);
            let currentIndex = 0;

            async function worker() {
                while (currentIndex < items.length) {
                    const itemIndex = currentIndex;
                    currentIndex += 1;

                    results[itemIndex] = await mapper(
                        items[itemIndex],
                        itemIndex
                    );
                }
            }

            const workerCount = Math.min(
                concurrency,
                items.length
            );

            await Promise.all(
                Array.from(
                    { length: workerCount },
                    () => worker()
                )
            );

            return results;
        }

        function destroy() {
            if (destroyed) {
                return;
            }

            destroyed = true;
            requestVersion += 1;

            abortController.abort();

            if (typeof authUnsubscribe === "function") {
                authUnsubscribe();
                authUnsubscribe = null;
            }

            window.clearTimeout(feedbackTimeout);
            feedbackTimeout = null;

            if (
                elements.dialog?.open &&
                typeof elements.dialog.close === "function"
            ) {
                dialogBusy = false;
                elements.dialog.close();
            }

            records.clear();

            if (activeController?.root === root) {
                activeController = null;
            }
        }

        return {
            root,
            initialize,
            destroy
        };
    }
})();