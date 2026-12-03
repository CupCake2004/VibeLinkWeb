import { auth, db } from '../login/firebase-config.js';
import { handleBillingReturn } from '../billing/billing.navigation.js';
import { directPilotRequested } from '../analysis/direct-base/pilot/gate.mjs';
import { reciprocityCloudQaRequested, structuralQaOrigin, structuralQaOwner } from './structural-cloud-qa.mjs';
import {
    closeCurrentSecuritySession,
    startSecurityAlertsBootstrap
} from '../security_alerts.bootstrap.js';
import {
    deleteUser,
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import {
    doc,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
console.log("App Logic Loaded & Ready");

if (!structuralQaOrigin()) {
    await import('../time_management/time_tracker.script.js');
    startSecurityAlertsBootstrap();
}

const BASE_PATH = new URL('../', import.meta.url).pathname.replace(/\/$/, '');
const EMAIL_CHANGE_PENDING_KEY =
    'vibelink_email_change_pending';
const EMAIL_CHANGE_PENDING_MAX_AGE_MS =
    24 * 60 * 60 * 1000;

let isClosingUnsupportedSession = false;
let accountLifecycleUnsubscribe = null;
let isClosingDeactivatedSession = false;

function stopAccountLifecycleWatch() {
    accountLifecycleUnsubscribe?.();
    accountLifecycleUnsubscribe = null;
}

async function closeRestrictedAccountSession(userId) {
    if (
        isClosingDeactivatedSession ||
        auth.currentUser?.uid !== userId
    ) {
        return;
    }

    isClosingDeactivatedSession = true;
    isClosingUnsupportedSession = true;
    stopAccountLifecycleWatch();

    try {
        const clearPresence =
            window.VibeLinkPresence
                ?.clearCurrentConnection;

        if (typeof clearPresence === 'function') {
            await clearPresence();
        }

        await signOut(auth);
    } catch (error) {
        console.warn(
            'The restricted account session could not be closed cleanly.',
            error
        );
    } finally {
        window.location.replace(
            `${BASE_PATH}/login/index.html`
        );
    }
}

function startAccountLifecycleWatch(user) {
    stopAccountLifecycleWatch();

    if (!user || user.isAnonymous) {
        return;
    }

    accountLifecycleUnsubscribe = onSnapshot(
        doc(
            db,
            'user_account_lifecycle',
            user.uid
        ),
        (snapshot) => {
            if (
                [
                    'deactivated',
                    'pending_deletion',
                    'processing_deletion'
                ].includes(
                    snapshot.data()?.status
                )
            ) {
                void closeRestrictedAccountSession(
                    user.uid
                );
            }
        },
        (error) => {
            console.warn(
                'Account lifecycle monitoring stopped.',
                error
            );
        }
    );
}

function getPendingEmailChange() {
    try {
        const value = JSON.parse(
            localStorage.getItem(
                EMAIL_CHANGE_PENDING_KEY
            ) || 'null'
        );

        const requestedAt = Number(
            value?.requestedAt
        );

        if (
            !value?.uid ||
            !value?.newEmail ||
            !Number.isFinite(requestedAt) ||
            Date.now() - requestedAt >
                EMAIL_CHANGE_PENDING_MAX_AGE_MS
        ) {
            localStorage.removeItem(
                EMAIL_CHANGE_PENDING_KEY
            );

            return null;
        }

        return value;
    } catch (error) {
        localStorage.removeItem(
            EMAIL_CHANGE_PENDING_KEY
        );

        return null;
    }
}

function matchesPendingEmailAddress(
    pendingChange,
    email
) {
    const normalizedEmail = String(
        email || ''
    )
        .trim()
        .toLowerCase();

    if (!pendingChange || !normalizedEmail) {
        return false;
    }

    return [
        pendingChange.previousEmail,
        pendingChange.newEmail
    ].some(
        (candidate) =>
            String(candidate || '')
                .trim()
                .toLowerCase() ===
            normalizedEmail
    );
}

function notifyEmailChangeSessionRequired(
    reason
) {
    window.dispatchEvent(
        new CustomEvent(
            'vibelink:email-change-session-required',
            {
                detail: {
                    reason,
                    pending:
                        getPendingEmailChange()
                }
            }
        )
    );
}

function redirectToLogin() {
    isClosingUnsupportedSession = true;

    window.location.replace(
        `${BASE_PATH}/login/index.html`
    );
}

function isSupportedAuthSession(user) {
    if (!user || user.isAnonymous) {
        return true;
    }

    return (
        user.providerData.length > 0 &&
        user.providerData.every(
            (provider) =>
                provider.providerId ===
                'password'
        )
    );
}

onAuthStateChanged(
    auth,
    async (user) => {
        if (isClosingUnsupportedSession) {
            return;
        }

        stopAccountLifecycleWatch();

        const pendingEmailChange =
            getPendingEmailChange();

        if (!user) {
            if (pendingEmailChange) {
                notifyEmailChangeSessionRequired(
                    'signed-out'
                );
                return;
            }

            redirectToLogin();
            return;
        }

        if (structuralQaOrigin() && (!user.emailVerified || !structuralQaOwner(user.uid))) {
            try { await signOut(auth); }
            finally { redirectToLogin(); }
            return;
        }

        if (
            pendingEmailChange &&
            user.uid !==
                pendingEmailChange.uid
        ) {
            if (
                matchesPendingEmailAddress(
                    pendingEmailChange,
                    user.email
                )
            ) {
                localStorage.removeItem(
                    EMAIL_CHANGE_PENDING_KEY
                );
            } else {
                try {
                    await signOut(auth);
                } finally {
                    notifyEmailChangeSessionRequired(
                        'uid-mismatch'
                    );
                }

                return;
            }
        }

        if (
            isSupportedAuthSession(user)
        ) {
            if (!reciprocityCloudQaRequested()) startAccountLifecycleWatch(user);
            return;
        }

        if (pendingEmailChange) {
            try {
                await signOut(auth);
            } finally {
                notifyEmailChangeSessionRequired(
                    'unsupported-provider'
                );
            }

            return;
        }

        isClosingUnsupportedSession = true;

        try {
            await signOut(auth);
        } finally {
            window.location.replace(
                `${BASE_PATH}/login/index.html`
            );
        }
    }
);

const initializeApplication = () => {
    const rawProverbs = [
        {
            key: "prov_1",
            text: "Energia pe care o emiți este cartea ta de vizită."
        },
        {
            key: "prov_2",
            text: "Oamenii uită ce le-ai spus, dar nu uită cum i-ai făcut să se simtă."
        },
        {
            key: "prov_3",
            text: "Cuvintele pot minți, dar vibrația unui om spune mereu adevărul."
        }
    ];

    const proverbContainer =
        document.querySelector('.proverb-marquee-container');

    if (proverbContainer) {
        proverbContainer.innerHTML = '';
        proverbContainer.style.position = 'relative';
        proverbContainer.style.height = '100%';
        proverbContainer.style.display = 'flex';
        proverbContainer.style.alignItems = 'center';

        function spawnProverb() {
            const proverb =
                rawProverbs[
                    Math.floor(
                        Math.random() * rawProverbs.length
                    )
                ];

            let textToShow = proverb.text;

            if (window.LanguageProvider) {
                textToShow =
                    window.LanguageProvider.getText(
                        proverb.key
                    );
            }

            const element =
                document.createElement('div');

            element.className = 'proverb-text';
            element.textContent =
                `✨ ${textToShow} ✨`;

            element.style.position = 'absolute';
            element.style.whiteSpace = 'nowrap';
            element.style.left = '100%';
            element.style.transition = 'left 35s linear';

            proverbContainer.appendChild(element);

            setTimeout(() => {
                element.style.left = '-100%';
            }, 50);

            setTimeout(() => {
                if (element.parentNode) {
                    element.remove();
                }

                const nextWait =
                    Math.floor(
                        Math.random() *
                        (60000 - 20000 + 1)
                    ) + 20000;

                setTimeout(
                    spawnProverb,
                    nextWait
                );
            }, 35000);
        }

        setTimeout(
            spawnProverb,
            1500
        );
    }

    const overlayContainer =
        document.getElementById(
            'overlay-container'
        );

    const overlayContent =
        document.getElementById(
            'dynamic-overlay-content'
        );

    const moreBtn =
        document.getElementById(
            'more-menu-btn'
        );

    const dropdown =
        document.getElementById(
            'more-dropdown'
        );

    const navButtons =
        document.querySelectorAll(
            '.nav-action'
        );

    const views =
        document.querySelectorAll(
            '.view-section'
        );

    const pendingAppLoads = new WeakMap();
    const appModuleScripts = new Map();
    const failedAppScripts = new Set();
    let retryScriptVersion = 0;

    if (reciprocityCloudQaRequested()) {
        // Same Analytics route, but no Home/matchmaking, overlays, games or billing.
        for (const control of document.querySelectorAll('.nav-action:not([data-page="analytics"]), #more-menu-btn, #open-search-button, #btn-live-feed, #btn-notifications, #btn-profile-menu')) {
            control.hidden = true;
            control.inert = true;
        }
        switchPage('analytics');
        return;
    }

    if (moreBtn && dropdown) {
        moreBtn.addEventListener(
            'click',
            (event) => {
                event.stopPropagation();
                dropdown.classList.toggle('show');
            }
        );

        document.addEventListener(
            'click',
            (event) => {
                if (
                    !moreBtn.contains(event.target) &&
                    !dropdown.contains(event.target)
                ) {
                    dropdown.classList.remove('show');
                }
            }
        );
    }

    const dropdownPaths = {
        feed: {
            html:
                `${BASE_PATH}/app_feed/app_feed.html`,
            css:
                `${BASE_PATH}/app_feed/app_feed.style.css`,
            js:
                `${BASE_PATH}/app_feed/app_feed.script.js`
        },

        notif: {
            html:
                `${BASE_PATH}/app_notifications/app_notifications.html`,
            css:
                `${BASE_PATH}/app_notifications/app_notifications.style.css`,
            js:
                `${BASE_PATH}/app_notifications/app_notifications.script.js`
        },

        profile: {
            html:
                `${BASE_PATH}/app_profile/app_profile.html?v=20260915-profile-dnd-v13`,
            css:
                `${BASE_PATH}/app_profile/app_profile.style.css?v=20260915-profile-dnd-v13`,
            js:
                `${BASE_PATH}/app_profile/app_profile.script.js?v=20260915-profile-dnd-v13`
        }
    };

    let activeDropdown = null;

    function closeHeaderDropdowns() {
        activeDropdown?.controller.abort();
        activeDropdown = null;
        window.destroy_feed?.();
        window.destroy_notif?.();
        window.destroy_profile?.();
        document.querySelectorAll('.header-dropdown-container').forEach((container) => {
            container.replaceChildren();
            container.removeAttribute('aria-busy');
        });
    }

    async function toggleHeaderDropdown(type, containerId) {
        const container = document.getElementById(containerId);
        const config = dropdownPaths[type];
        const wasOpen = activeDropdown?.type === type &&
            (container?.hasChildNodes() || container?.getAttribute('aria-busy') === 'true');
        closeHeaderDropdowns();
        if (!container || !config || wasOpen) return;

        const controller = new AbortController();
        const request = { type, controller };
        activeDropdown = request;
        container.setAttribute('aria-busy', 'true');
        ensureAppStylesheet(config.css);

        try {
            const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]);
            const [html] = await Promise.all([fetchAppHtml(config.html, signal), loadAppScript(config.js)]);
            if (activeDropdown !== request) return;
            container.innerHTML = html;
            window.LanguageProvider?.translatePage?.();
            window[`init_${type}`]();
        } catch (error) {
            if (activeDropdown !== request) return;
            console.error(`Header dropdown "${type}" could not be loaded:`, error);
            showAppLoadError(container, () => {
                closeHeaderDropdowns();
                void toggleHeaderDropdown(type, containerId);
            }, true);
        } finally {
            if (activeDropdown === request) container.removeAttribute('aria-busy');
        }
    }

    const btnFeed =
        document.getElementById(
            'btn-live-feed'
        );

    const btnNotif =
        document.getElementById(
            'btn-notifications'
        );

    const btnProfile =
        document.getElementById(
            'btn-profile-menu'
        );

    if (btnFeed) {
        btnFeed.addEventListener(
            'click',
            (event) => {
                event.stopPropagation();

                toggleHeaderDropdown(
                    'feed',
                    'dropdown-container-feed'
                );
            }
        );
    }

    if (btnNotif) {
        btnNotif.addEventListener(
            'click',
            (event) => {
                event.stopPropagation();

                toggleHeaderDropdown(
                    'notif',
                    'dropdown-container-notif'
                );
            }
        );
    }

    if (btnProfile) {
        btnProfile.addEventListener(
            'click',
            (event) => {
                event.stopPropagation();

                toggleHeaderDropdown(
                    'profile',
                    'dropdown-container-profile'
                );
            }
        );
    }

    document.addEventListener(
        'click',
        (event) => {
            if (
                !event.target.closest(
                    '.header-action-wrapper'
                )
            ) {
                closeHeaderDropdowns();
            }
        }
    );

    const logoutBtn =
        document.querySelector(
            '.dropdown-item.logout'
        );

    const logoutModal =
        document.getElementById(
            'logout-modal'
        );

    const cancelLogoutBtn =
        document.getElementById(
            'cancel-logout-btn'
        );

    const confirmLogoutBtn =
        document.getElementById(
            'confirm-logout-btn'
        );

    if (logoutBtn && logoutModal) {
        logoutBtn.addEventListener(
            'click',
            (event) => {
                event.stopPropagation();

                if (dropdown) {
                    dropdown.classList.remove('show');
                }

                logoutModal.style.display = 'flex';
            }
        );
    }

    if (cancelLogoutBtn && logoutModal) {
        cancelLogoutBtn.addEventListener(
            'click',
            () => {
                logoutModal.style.display = 'none';
            }
        );
    }

    if (logoutModal) {
        logoutModal.addEventListener(
            'click',
            (event) => {
                if (event.target === logoutModal) {
                    logoutModal.style.display = 'none';
                }
            }
        );
    }

    async function performLogout(
        triggerButton
    ) {
                if (triggerButton.disabled) {
                    return;
                }

                const user =
                    auth.currentUser;

                if (!user) {
                    window.location.href =
                        `${BASE_PATH}/login/index.html`;

                    return;
                }

                if (confirmLogoutBtn) {
                    confirmLogoutBtn.disabled = true;
                }

                triggerButton.setAttribute(
                    'aria-busy',
                    'true'
                );
                try {
                    if (user.isAnonymous) {
                        await deleteUser(user);
                    } else {
                        await closeCurrentSecuritySession(
                            user
                        );
                        await signOut(auth);
                    }

                    window.location.href =
                        `${BASE_PATH}/login/index.html`;
                } catch (error) {
                    if (confirmLogoutBtn) {
                        confirmLogoutBtn.disabled = false;
                    }

                    triggerButton.removeAttribute(
                        'aria-busy'
                    );
                    console.error(
                        'Logout Error:',
                        error
                    );

                    alert(
                        `Firebase Error: ${error.message}`
                    );
                }
    }

    if (confirmLogoutBtn) {
        confirmLogoutBtn.addEventListener(
            'click',
            () => {
                void performLogout(
                    confirmLogoutBtn
                );
            }
        );
    }

    navButtons.forEach((button) => {
        button.addEventListener(
            'click',
            (event) => {
                event.stopPropagation();

                const page =
                    button.dataset.page;

                const type =
                    button.dataset.type;

                if (!page) {
                    return;
                }

                if (dropdown) {
                    dropdown.classList.remove('show');
                }

                closeHeaderDropdowns();

                if (type === 'overlay') {
                    if (page === 'settings') {
                        sessionStorage.removeItem(
                            'settings_initial_tab'
                        );
                    }

                    openSettingsOverlay(page);
                    return;
                }

                closeSettingsOverlay();
                switchPage(page);
                updateActiveSidebar(button);
            }
        );
    });

    if (
        window.location.hash === '#feed' || window.location.hash.startsWith(
            '#feed-post-'
        )
    ) {
        if (btnFeed) {
            setTimeout(() => {
                btnFeed.click();
            }, 500);
        }
    }

    let stopPilotDelivery = null;
    let pilotDeliveryMount = 0;
    function disposePilotDelivery() {
        ++pilotDeliveryMount;
        stopPilotDelivery?.();
        stopPilotDelivery = null;
    }

    const startupParameters = new URLSearchParams(
        window.location.search
    );

    const requestedSettingsSubpage =
        startupParameters.get('openSettings');

    const requestedProfileUserId = String(
        startupParameters.get('profile') || ''
    ).trim();

    if (
        requestedSettingsSubpage ===
        'security_alerts'
    ) {
        sessionStorage.setItem(
            'settings_initial_tab',
            'advanced_settings'
        );

        sessionStorage.setItem(
            'settings_initial_subpage',
            requestedSettingsSubpage
        );

        openSettingsOverlay('settings');
    } else if (
        requestedProfileUserId &&
        /^[A-Za-z0-9:_-]{1,128}$/.test(requestedProfileUserId)
    ) {
        void openAppPageFromSearch(
            'profil',
            { userId: requestedProfileUserId }
        );
    } else {
        switchPage('home');
    }

    function destroyAchievementsSafely() {
        try {
            window.destroyAchievements?.();
        } catch (error) {
            console.error(
                'Achievement view cleanup failed.',
                error
            );
        }
    }

    function switchPage(pageId) {
        const target = document.getElementById(`${pageId}-view`);

        if (!target) {
            console.error(`Unknown VibeLink page: ${pageId}`);
            return false;
        }

        if (pageId !== 'achievements') {
            destroyAchievementsSafely();
        }
        if (pageId !== 'discovery') window.destroyDiscovery?.();
        if (pageId !== 'analytics') {
            disposePilotDelivery();
            window.disposeConversationAnalytics?.();
        }

        views.forEach((view) => {
            view.style.display = 'none';
            view.classList.add('hidden');
        });

        target.style.display = '';
        target.classList.remove('hidden');

        return loadModule(pageId, target);
    }

    async function openSettingsOverlay(moduleName, tab) {
        destroyAchievementsSafely();
        window.destroyDiscovery?.();
        disposePilotDelivery();
        window.disposeConversationAnalytics?.();
        if (!overlayContainer || !overlayContent) return false;

        views.forEach((view) => {
            view.style.display = 'none';
            view.classList.add('hidden');
        });
        overlayContainer.style.display = 'flex';
        overlayContainer.classList.add('active');

        const loaded = await loadModule(moduleName, overlayContent);
        if (!loaded || !overlayContainer.classList.contains('active')) return false;
        if (moduleName === 'settings') return window.initSettingsStartup(tab);
        return true;
    }

    function closeSettingsOverlay() {
        if (!overlayContainer) return;

        pendingAppLoads.get(overlayContent)?.controller.abort();
        pendingAppLoads.delete(overlayContent);
        window.closeSettingsScreens?.();
        overlayContainer.classList.remove('active');
        overlayContainer.style.display = 'none';
    }

    function updateActiveSidebar(
        clickedButton
    ) {
        document
            .querySelectorAll(
                '.sidebar-area .nav-item'
            )
            .forEach((button) => {
                button.classList.remove('active');
            });

        if (!clickedButton) {
            return;
        }

        if (
            clickedButton.classList.contains(
                'nav-item'
            )
        ) {
            clickedButton.classList.add('active');
            return;
        }

        const page =
            clickedButton.dataset.page;

        const sidebarButton =
            document.querySelector(
                `.sidebar-area .nav-item[data-page="${page}"]`
            );

        if (sidebarButton) {
            sidebarButton.classList.add('active');
        }
    }

    async function fetchAppHtml(path, signal) {
        const response = await fetch(path, { signal });
        if (!response.ok) throw new Error('HTTP ' + response.status + ' while loading ' + path);
        return response.text();
    }

    function ensureAppStylesheet(path) {
        if (document.querySelector('link[href="' + path + '"]')) return;

        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = path;
        link.addEventListener('error', () => link.remove(), { once: true });
        document.head.appendChild(link);
    }

    function loadAppScript(path) {
        if (appModuleScripts.has(path)) return appModuleScripts.get(path);

        const request = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            const url = new URL(path, window.location.href);
            if (failedAppScripts.has(path)) url.searchParams.set('retry', String(++retryScriptVersion));
            script.src = url.href;
            script.type = 'module';
            const timeout = window.setTimeout(() => fail(), 12000);

            function fail() {
                window.clearTimeout(timeout);
                failedAppScripts.add(path);
                appModuleScripts.delete(path);
                script.remove();
                reject(new Error('Script could not be loaded: ' + path));
            }

            script.onload = () => {
                window.clearTimeout(timeout);
                failedAppScripts.delete(path);
                resolve();
            };
            script.onerror = fail;
            document.body.appendChild(script);
        });

        appModuleScripts.set(path, request);
        return request;
    }

    function showAppLoadError(container, retry, isDropdown = false) {
        const state = document.createElement('div');
        state.className = isDropdown ? 'dropdown-panel app-module-error' : 'app-module-error';
        const message = document.createElement('p');
        message.setAttribute('role', 'status');
        message.dataset.i18n = 'app_module_load_error';
        message.textContent = 'This screen couldn’t load.';
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.i18n = 'search_retry';
        button.textContent = 'Try again';
        button.addEventListener('click', retry, { once: true });
        state.append(message, button);
        container.replaceChildren(state);
        window.LanguageProvider?.translatePage?.();
    }

    async function loadModule(name, container) {
        if (container.dataset.loaded === name) {
            if (name === 'achievements') reInitializeModule(name);
            if (name === 'discovery') reInitializeModule(name);
            if (name === 'analytics') reInitializeModule(name);
            return true;
        }

        const pending = pendingAppLoads.get(container);
        if (pending?.name === name) return pending.promise;
        pending?.controller.abort();

        const controller = new AbortController();
        const request = { name, controller };
        pendingAppLoads.set(container, request);
        const isCurrent = () => pendingAppLoads.get(container) === request && container.isConnected &&
            !container.classList.contains('hidden') &&
            (container !== overlayContent || overlayContainer.classList.contains('active'));

        const pathBase = BASE_PATH + '/' + name + '/' + name;
        const version = ['home', 'analytics'].includes(name)
            ? '20261203-analysis-handoff'
            : '20260928-integrated-analysis-v2';
        const htmlPath = pathBase + '.html?v=' + version;
        const stylePath = pathBase + '.style.css?v=' + version;
        const scriptPath = pathBase + '.script.js?v=' + version;
        container.setAttribute('aria-busy', 'true');

        request.promise = (async () => {
            try {
                const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]);
                const html = await fetchAppHtml(htmlPath, signal);
                if (!isCurrent()) return false;

                container.innerHTML = html
                    .replace(/<!--\s*Code injected by live-server\s*-->[\s\S]*?<\/script>/gi, '')
                    .replace(/<link\b[^>]*>/gi, '');
                if (name !== 'home') ensureAppStylesheet(stylePath);
                window.LanguageProvider?.translatePage?.();

                await loadAppScript(scriptPath);
                if (!isCurrent()) return false;

                reInitializeModule(name);
                container.dataset.loaded = name;
                return true;
            } catch (error) {
                if (!isCurrent()) return false;

                console.error('Module "' + name + '" could not be loaded:', error);
                showAppLoadError(container, () => {
                    if (container === overlayContent) void openSettingsOverlay(name);
                    else void loadModule(name, container);
                });
                return false;
            } finally {
                if (pendingAppLoads.get(container) === request) {
                    pendingAppLoads.delete(container);
                    container.removeAttribute('aria-busy');
                }
            }
        })();

        return request.promise;
    }

    function reInitializeModule(name) {
        const initializationFunctions = {
            premium: 'initPremiumView',
            home: 'initHome',
            profil: 'initProfileView',
            analytics: 'initCharts',
            vibe_journal: 'initVibeJournal',
            achievements: 'initAchievements',
            discovery: 'initDiscovery',
            accessibility: 'initAccessibility',
            activity_log: 'initActivityLog',
            saved_content: 'initSavedContent'
        };

        const initFunctionName =
            initializationFunctions[name];

        if (
            initFunctionName &&
            typeof window[initFunctionName] ===
            'function'
        ) {
            window[initFunctionName]();
            if (name === 'analytics' && directPilotRequested()) {
                disposePilotDelivery();
                const mount = pilotDeliveryMount;
                const root = document.querySelector('#analytics-view #conversation-analytics');
                const routeActive = () => mount === pilotDeliveryMount && !!root?.isConnected
                    && !root.closest('.view-section')?.classList.contains('hidden');
                if (!routeActive()) return;
                void import('../analysis/direct-base/pilot/delivery-view.mjs').then(({mountPilotDeliveryView}) => {
                    if (routeActive()) stopPilotDelivery = mountPilotDeliveryView(root, routeActive);
                }).catch(() => { /* Existing local result view stays available. */ });
            }
        }
    }

    async function openAppPageFromSearch(
        pageId,
        options = {}
    ) {
        const target = document.getElementById(`${pageId}-view`);

        if (!target) {
            throw new Error(`Unknown VibeLink page: ${pageId}`);
        }

        closeSettingsOverlay();
        const loaded = switchPage(pageId);

        const sidebarButton = document.querySelector(
            `.sidebar-area .nav-item[data-page="${pageId}"]`
        );

        updateActiveSidebar(sidebarButton);

        if (pageId !== 'profil') {
            const currentUrl = new URL(window.location.href);
            if (currentUrl.searchParams.has('profile')) {
                currentUrl.searchParams.delete('profile');
                window.history.replaceState({}, '', currentUrl);
            }
        }

        if (!await loaded || target.classList.contains('hidden')) return false;
        if (pageId === 'profil' && options.userId) await window.initProfileView(options.userId);
        return true;
    }

    async function openSettingsFromSearch({
        tab = 'edit-profile',
        subpages = []
    } = {}) {
        if (!await openSettingsOverlay('settings', tab)) return false;

        let parentModuleName = tab;
        for (const moduleName of subpages) {
            if (!overlayContainer.classList.contains('active')) return false;

            const opened = await window.openSettingsSubpage(moduleName, parentModuleName, null);
            if (!opened) return false;
            parentModuleName = moduleName;
        }

        return true;
    }

    window.VibeLinkNavigation = Object.freeze({
        openPage: openAppPageFromSearch,
        openSettings: openSettingsFromSearch
    });
    // Screen links reuse the existing router and its cleanup, not another shell.
    document.addEventListener('click', event => {
        const link = event.target.closest?.('button[data-app-page]');
        if (!link || !['home', 'discovery', 'analytics'].includes(link.dataset.appPage)) return;
        void openAppPageFromSearch(link.dataset.appPage).catch(error => console.error('Page link failed.', error));
    });
    void handleBillingReturn();
};
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeApplication, {once:true});
} else {
    initializeApplication();
}
