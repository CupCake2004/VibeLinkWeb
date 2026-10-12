import { auth, db } from '../login/firebase-config.js';
import { handleBillingReturn } from '../billing/billing.navigation.js';
import '../time_management/time_tracker.script.js';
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

startSecurityAlertsBootstrap();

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
            startAccountLifecycleWatch(user);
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

document.addEventListener('DOMContentLoaded', () => {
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

    function toggleHeaderDropdown(
        type,
        containerId
    ) {
        const container =
            document.getElementById(
                containerId
            );

        const allContainers =
            document.querySelectorAll(
                '.header-dropdown-container'
            );

        if (!container) {
            return;
        }

        const isCurrentlyOpen =
            container.innerHTML.trim() !== '';

        window.destroy_profile?.();
        allContainers.forEach(
            (currentContainer) => {
                currentContainer.innerHTML = '';
            }
        );

        if (isCurrentlyOpen) {
            return;
        }

        const config =
            dropdownPaths[type];

        if (!config) {
            return;
        }

        if (
            !document.querySelector(
                `link[href="${config.css}"]`
            )
        ) {
            const link =
                document.createElement('link');

            link.rel = 'stylesheet';
            link.href = config.css;

            document.head.appendChild(link);
        }

        fetch(config.html)
            .then((response) => {
                if (!response.ok) {
                    throw new Error(
                        `Missing file: ${config.html}`
                    );
                }

                return response.text();
            })
            .then((html) => {
                container.innerHTML = html;

                if (
                    window.LanguageProvider &&
                    typeof window.LanguageProvider
                        .translatePage === 'function'
                ) {
                    window.LanguageProvider.translatePage();
                }

                if (
                    !document.querySelector(
                        `script[src="${config.js}"]`
                    )
                ) {
                    const script =
                        document.createElement(
                            'script'
                        );

                    script.src = config.js;
                    script.type = 'module';

                    document.body.appendChild(script);
                } else if (
                    typeof window[`init_${type}`] ===
                    'function'
                ) {
                    window[`init_${type}`]();
                }
            })
            .catch((error) => {
                console.error(
                    `Header dropdown "${type}" could not be loaded:`,
                    error
                );
            });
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
                window.destroy_profile?.();
                document
                    .querySelectorAll(
                        '.header-dropdown-container'
                    )
                    .forEach((container) => {
                        container.innerHTML = '';
                    });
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

                window.destroy_profile?.();
                document
                    .querySelectorAll(
                        '.header-dropdown-container'
                    )
                    .forEach((container) => {
                        container.innerHTML = '';
                    });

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
        if (pageId !== 'analytics') window.disposeConversationAnalytics?.();

        views.forEach((view) => {
            view.style.display = 'none';
            view.classList.add('hidden');
        });

        target.style.display = '';
        target.classList.remove('hidden');

        loadModule(
            pageId,
            target
        );

        return true;
    }

    function openSettingsOverlay(
        moduleName
    ) {
        destroyAchievementsSafely();
        window.destroyDiscovery?.();
        window.disposeConversationAnalytics?.();
        if (
            !overlayContainer ||
            !overlayContent
        ) {
            return;
        }

        views.forEach((view) => {
            view.style.display = 'none';
            view.classList.add('hidden');
        });

        overlayContainer.style.display = 'flex';
        overlayContainer.classList.add('active');

        if (
            overlayContent.getAttribute(
                'data-loaded'
            ) === moduleName
        ) {
            if (moduleName === 'settings') {
                const targetTab =
                    sessionStorage.getItem(
                        'settings_initial_tab'
                    ) || 'edit-profile';

                if (
                    typeof window.switchTab ===
                    'function'
                ) {
                    window.switchTab(
                        null,
                        targetTab
                    );
                }
            }

            return;
        }

        loadModule(
            moduleName,
            overlayContent
        );
    }

    function closeSettingsOverlay() {
        if (!overlayContainer) {
            return;
        }

        overlayContainer.classList.remove(
            'active'
        );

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

    function loadModule(
        name,
        container
    ) {
        if (
            container.getAttribute(
                'data-loaded'
            ) === name
        ) {
            if (name === 'achievements') reInitializeModule(name);
            if (name === 'discovery') reInitializeModule(name);
            if (name === 'analytics') reInitializeModule(name);
            return;
        }

        const pathBase =
            `${BASE_PATH}/${name}/${name}`;
        const moduleVersion = name === 'home'
            ? '20261010-timebank-extension-v2'
            : name === 'analytics'
                ? '20261010-analytics-module-recovery'
                : '20260928-integrated-analysis-v2';
        const htmlPath =
            `${pathBase}.html?v=${moduleVersion}`;
        const stylePath =
            `${pathBase}.style.css?v=${moduleVersion}`;
        const scriptPath =
            `${pathBase}.script.js?v=${moduleVersion}`;

        fetch(htmlPath)
            .then((response) => {
                if (!response.ok) {
                    throw new Error(
                        `Missing file: ${pathBase}.html`
                    );
                }

                return response.text();
            })
            .then((html) => {
                const cleanHtml = html
                    .replace(
                        /<!--\s*Code injected by live-server\s*-->[\s\S]*?<\/script>/gi,
                        ''
                    )
                    .replace(/<link\b[^>]*>/gi, '');
                container.innerHTML = cleanHtml;

                container.setAttribute(
                    'data-loaded',
                    name
                );

                if (
                    window.LanguageProvider &&
                    typeof window.LanguageProvider
                        .translatePage === 'function'
                ) {
                    window.LanguageProvider.translatePage();
                }

                if (
                    name !== 'home' &&
                    !document.querySelector(
                        `link[href="${stylePath}"]`
                    )
                ) {
                        const link =
                            document.createElement(
                                'link'
                            );

                        link.rel = 'stylesheet';
                        link.href = stylePath;

                    document.head.appendChild(link);
                }

                if (
                    !document.querySelector(
                        `script[src="${scriptPath}"]`
                    )
                ) {
                    const script =
                        document.createElement(
                            'script'
                        );

                    script.src = scriptPath;

                    script.async = true;
                    script.type = 'module';

                    script.onload = () => {
                        reInitializeModule(name);

                        if (name === 'settings') {
                            const targetTab =
                                sessionStorage.getItem(
                                    'settings_initial_tab'
                                ) || 'edit-profile';

                            if (
                                typeof window.switchTab ===
                                'function'
                            ) {
                                window.switchTab(
                                    null,
                                    targetTab
                                );
                            }
                        }
                    };

                    script.onerror = () => {
                        container.removeAttribute('data-loaded');
                        script.remove();
                        console.error(
                            `Script could not be loaded: ${pathBase}.script.js`
                        );
                    };

                    document.body.appendChild(script);
                    return;
                }

                reInitializeModule(name);

                if (name === 'settings') {
                    const targetTab =
                        sessionStorage.getItem(
                            'settings_initial_tab'
                        ) || 'edit-profile';

                    if (
                        typeof window.switchTab ===
                        'function'
                    ) {
                        window.switchTab(
                            null,
                            targetTab
                        );
                    }
                }
            })
            .catch((error) => {
                console.error(
                    `Module "${name}" could not be loaded:`,
                    error
                );
            });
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
        }
    }

    function waitForNavigationCondition(
        predicate,
        timeoutMs = 6000
    ) {
        const startedAt = Date.now();

        return new Promise((resolve, reject) => {
            const check = () => {
                if (predicate()) {
                    resolve(true);
                    return;
                }

                if (Date.now() - startedAt >= timeoutMs) {
                    reject(new Error('Navigation target did not become ready in time.'));
                    return;
                }

                window.setTimeout(check, 40);
            };

            check();
        });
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
        switchPage(pageId);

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

        if (pageId === 'profil' && options.userId) {
            await waitForNavigationCondition(
                () =>
                    target.getAttribute('data-loaded') === 'profil' &&
                    typeof window.initProfileView === 'function'
            );

            window.initProfileView(options.userId);
        }

        return true;
    }

    async function openSettingsFromSearch({
        tab = 'edit-profile',
        subpages = []
    } = {}) {
        openSettingsOverlay('settings');

        await waitForNavigationCondition(
            () =>
                typeof window.switchTab === 'function' &&
                typeof window.openSettingsSubpage === 'function' &&
                Boolean(document.getElementById('settings-primary-content'))
        );

        window.switchTab(null, tab);

        if (!Array.isArray(subpages) || subpages.length === 0) {
            return true;
        }

        let parentModuleName = tab;

        for (const moduleName of subpages) {
            const opened = await window.openSettingsSubpage(
                moduleName,
                parentModuleName,
                null
            );

            if (!opened) {
                throw new Error(`Settings route could not be opened: ${moduleName}`);
            }

            await waitForNavigationCondition(
                () => {
                    const layer = document.querySelector(
                        `.settings-subpage-stage[data-settings-module="${moduleName}"]`
                    );

                    return Boolean(
                        layer &&
                        layer.style.visibility !== 'hidden' &&
                        !layer.inert
                    );
                }
            );

            parentModuleName = moduleName;

            if (
                !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
                !document.documentElement.classList.contains('reduce-motion')
            ) {
                await new Promise((resolve) => window.setTimeout(resolve, 500));
            }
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
});
