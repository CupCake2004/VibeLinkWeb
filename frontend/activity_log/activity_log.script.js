let activityCurrentUser = null;
let activityAuth = null;
let activityDb = null;
let activityAuthModule = null;
let activityFirestoreModule = null;

let activityFirebasePromise = null;
let activityAuthUnsubscribe = null;
let activityLogsUnsubscribe = null;
let activityEventController = null;

let activityLogs = [];
let activityLoading = true;
let activityLoadError = false;

// Conversations (2026-12-18): finished anonymous conversations from the server receipts
// (getConversationHistoryV2: end time and length only, never message text or the partner).
let conversationEntries = null;
let conversationLoadError = false;
let conversationRequest = 0;

(function registerConversationText(text) {
    const tables = window.LanguageProvider?.translations;
    if (!tables) return;
    for (const [key, [ro, en]] of Object.entries(text)) {
        (tables.ro ||= {})[key] = ro;
        (tables.en ||= {})[key] = en;
    }
})({
    al_conv_title: ['Conversații', 'Conversations'],
    al_conv_desc: ['Conversațiile anonime încheiate.', 'Your finished anonymous conversations.'],
    al_conv_note: ['Ultimele 10 conversații încheiate. Mesajele sunt criptate și nu apar aici.',
        'Your last 10 finished conversations. Messages are encrypted and never shown here.'],
    al_conv_entry_title: ['Conversație cu un partener anonim', 'Conversation with an anonymous partner'],
    al_conv_entry_meta: ['Încheiată', 'Ended'],
    al_conv_recent: ['Ultimele conversații', 'Latest conversations'],
    al_no_conv: ['Nicio conversație încheiată', 'No finished conversations yet'],
    // State texts used by both sections (they had no translation keys).
    al_loading_title: ['Se încarcă', 'Loading'],
    al_loading_desc: ['Activitatea ta se încarcă.', 'Your activity is loading.'],
    al_sign_in_title: ['Conectează-te', 'Sign in'],
    al_sign_in_desc: ['Conectează-te ca să-ți vezi activitatea.', 'Sign in to see your activity.'],
    al_error_title: ['Activitatea nu s-a putut încărca', 'Activity could not be loaded'],
    al_error_desc: ['Verifică conexiunea și deschide din nou pagina.', 'Check your connection and open the page again.'],
    al_no_conv_all_desc: ['După ce închei o conversație pe Acasă, apare aici cu data și durata.',
        'When you finish a conversation on Home, it appears here with its date and length.']
});

function formatConversationEntry(entry) {
    const english = window.LanguageProvider?.currentLang === 'en';
    const when = new Intl.DateTimeFormat(english ? 'en-GB' : 'ro-RO', {
        day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
    }).format(new Date(entry.endedAtMs));
    const minutes = Math.round(entry.durationSeconds / 60);
    const length = minutes < 1 ? '< 1 min' : `${minutes} min`;
    return `${when} · ${length}`;
}

async function loadConversationHistory(user) {
    const request = ++conversationRequest;
    conversationEntries = null;
    conversationLoadError = false;
    window.renderConversations?.();
    if (!user) return;
    try {
        const [{ app }, functionsModule] = await Promise.all([
            import('../login/firebase-config.js'),
            import('https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js')
        ]);
        const page = (await functionsModule.httpsCallable(
            functionsModule.getFunctions(app), 'getConversationHistoryV2'
        )()).data;
        if (request !== conversationRequest) return;
        conversationEntries = (Array.isArray(page?.entries) ? page.entries : []).filter((entry) =>
            Number.isSafeInteger(entry?.endedAtMs) &&
            Number.isSafeInteger(entry?.durationSeconds) &&
            entry.durationSeconds >= 0);
    } catch (error) {
        if (request !== conversationRequest) return;
        console.error('Conversation history could not be loaded:', error);
        conversationLoadError = true;
    }
    window.renderConversations?.();
}


function getActivityElement(id) {
    return document.getElementById(id);
}


function getActivityRoot() {
    return document.querySelector(
        '.al-container'
    );
}


function translateActivity(
    key,
    replacements = {}
) {
    let value =
        window.LanguageProvider?.getText?.(key) ||
        key;

    Object.entries(replacements).forEach(
        ([name, replacement]) => {
            value = value.replaceAll(
                `{${name}}`,
                String(replacement)
            );
        }
    );

    return value;
}


function translateActivityPage() {
    window.LanguageProvider?.translatePage?.();

    document
        .querySelectorAll(
            '.al-container [data-i18n-aria-label]'
        )
        .forEach((element) => {
            element.setAttribute(
                'aria-label',
                translateActivity(
                    element.dataset.i18nAriaLabel
                )
            );
        });
}


function createTranslatedElement(
    tagName,
    translationKey,
    className = ''
) {
    const element =
        document.createElement(tagName);

    if (className) {
        element.className = className;
    }

    element.dataset.i18n =
        translationKey;

    element.textContent =
        translateActivity(
            translationKey
        );

    return element;
}


async function loadActivityFirebase() {
    if (activityFirebasePromise) {
        return activityFirebasePromise;
    }

    activityFirebasePromise =
        Promise.all([
            import(
                '../login/firebase-config.js'
            ),

            import(
                'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js'
            ),

            import(
                'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js'
            )
        ])
            .then(([
                firebaseConfigModule,
                firebaseAuthModule,
                firebaseFirestoreModule
            ]) => {
                activityAuth =
                    firebaseConfigModule.auth;

                activityDb =
                    firebaseConfigModule.db;

                activityAuthModule =
                    firebaseAuthModule;

                activityFirestoreModule =
                    firebaseFirestoreModule;

                return {
                    auth: activityAuth,
                    db: activityDb,
                    authModule:
                        activityAuthModule,
                    firestoreModule:
                        activityFirestoreModule
                };
            })
            .catch((error) => {
                activityFirebasePromise =
                    null;

                throw error;
            });

    return activityFirebasePromise;
}


function activateActivitySection(target) {
    const root =
        getActivityRoot();

    if (!root) {
        return;
    }

    const navigationItems =
        root.querySelectorAll(
            '.al-nav-item'
        );

    const sections =
        root.querySelectorAll(
            '.al-section'
        );

    navigationItems.forEach((item) => {
        const active =
            item.dataset.target ===
            target;

        item.classList.toggle(
            'active',
            active
        );

        item.setAttribute(
            'aria-selected',
            String(active)
        );

        item.tabIndex =
            active
                ? 0
                : -1;
    });

    sections.forEach((section) => {
        const active =
            section.id ===
            `sec-${target}`;

        section.classList.toggle(
            'active',
            active
        );

        section.hidden =
            !active;
    });
}


function setConversationFilter(filter) {
    const root =
        getActivityRoot();

    if (!root) {
        return;
    }

    root
        .querySelectorAll(
            '.al-filter-btn'
        )
        .forEach((button) => {
            const active =
                button.dataset.filter ===
                filter;

            button.classList.toggle(
                'active',
                active
            );

            button.setAttribute(
                'aria-pressed',
                String(active)
            );
        });

    window.renderConversations(filter);
}


function createEmptyState(
    iconClass,
    titleKey,
    descriptionKey
) {
    const card =
        document.createElement('div');

    const iconContainer =
        document.createElement('span');

    const icon =
        document.createElement('i');

    const title =
        createTranslatedElement(
            'h4',
            titleKey
        );

    const description =
        createTranslatedElement(
            'p',
            descriptionKey
        );

    card.className =
        'al-empty-card';

    iconContainer.className =
        'al-empty-icon';

    iconContainer.setAttribute(
        'aria-hidden',
        'true'
    );

    icon.className =
        `fa-solid ${iconClass}`;

    iconContainer.appendChild(icon);

    card.append(
        iconContainer,
        title,
        description
    );

    return card;
}


function getSafeTranslationKey(
    key,
    fallback
) {
    const value =
        String(key || '');

    return /^[a-zA-Z0-9_.-]+$/.test(value)
        ? value
        : fallback;
}


function getSafeIconClasses(iconClasses) {
    const classes =
        String(iconClasses || '')
            .split(/\s+/)
            .filter((className) =>
                /^fa-[a-z0-9-]+$/i.test(
                    className
                )
            );

    if (!classes.length) {
        return [
            'fa-solid',
            'fa-clock-rotate-left'
        ];
    }

    const hasStyle =
        classes.some((className) =>
            [
                'fa-solid',
                'fa-regular',
                'fa-brands'
            ].includes(className)
        );

    if (!hasStyle) {
        classes.unshift(
            'fa-solid'
        );
    }

    return classes;
}


function createGroupTitle(
    translationKey
) {
    return createTranslatedElement(
        'div',
        translationKey,
        'al-group-title'
    );
}


function createActivityCard(
    log,
    clickable = true
) {
    const targetModule =
        String(
            log?.targetModule ||
            ''
        );

    const canOpen =
        clickable &&
        targetModule &&
        /^[a-zA-Z0-9_-]+$/.test(
            targetModule
        );

    const card =
        document.createElement(
            canOpen
                ? 'button'
                : 'div'
        );

    const left =
        document.createElement('div');

    const iconContainer =
        document.createElement('span');

    const icon =
        document.createElement('i');

    const details =
        document.createElement('span');

    const titleKey =
        getSafeTranslationKey(
            log?.textKey,
            'al_account_updated'
        );

    const metaKey =
        getSafeTranslationKey(
            log?.metaTextKey,
            'al_account_updated_desc'
        );

    const title =
        createTranslatedElement(
            'span',
            titleKey,
            'al-log-text'
        );

    const meta =
        document.createElement('span');

    const metaLabel =
        createTranslatedElement(
            'span',
            metaKey
        );

    const metaValue =
        document.createElement('strong');

    card.className =
        'al-log-card';

    left.className =
        'al-log-left';

    iconContainer.className =
        'al-log-icon';

    iconContainer.setAttribute(
        'aria-hidden',
        'true'
    );

    icon.className =
        getSafeIconClasses(
            log?.iconClass
        ).join(' ');

    details.className =
        'al-log-details';

    meta.className =
        'al-log-meta';

    metaValue.textContent =
        String(
            log?.metaStrongText ||
            ''
        );

    meta.append(
        metaLabel,
        document.createTextNode(' '),
        metaValue,
        document.createTextNode('.')
    );

    iconContainer.appendChild(icon);

    details.append(
        title,
        meta
    );

    left.append(
        iconContainer,
        details
    );

    card.appendChild(left);

    if (canOpen) {
        const chevron =
            document.createElement('i');

        card.type = 'button';

        card.dataset.targetModule =
            targetModule;

        chevron.className =
            'fa-solid fa-chevron-right al-chevron';

        chevron.setAttribute(
            'aria-hidden',
            'true'
        );

        card.appendChild(chevron);
    }

    return card;
}


function formatAccountDate(user) {
    const creationTime =
        user?.metadata?.creationTime;

    if (!creationTime) {
        return translateActivity(
            'al_unknown_date'
        );
    }

    const date =
        new Date(creationTime);

    if (
        Number.isNaN(
            date.getTime()
        )
    ) {
        return translateActivity(
            'al_unknown_date'
        );
    }

    const selectedLanguage =
        window.LanguageProvider
            ?.currentLang ||
        navigator.language ||
        'ro';

    return new Intl.DateTimeFormat(
        selectedLanguage,
        {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        }
    ).format(date);
}


function createAccountCreationCard(user) {
    return createActivityCard(
        {
            iconClass:
                'fa-solid fa-user-plus',

            textKey:
                'al_acc_created',

            metaTextKey:
                'al_acc_created_desc',

            metaStrongText:
                formatAccountDate(user)
        },
        false
    );
}


function renderActivityState(
    container,
    icon,
    titleKey,
    descriptionKey
) {
    container.replaceChildren(
        createEmptyState(
            icon,
            titleKey,
            descriptionKey
        )
    );

    translateActivityPage();
}


window.renderConversations =
function renderConversations() {
    const container =
        getActivityElement(
            'timeline-conversations'
        );

    if (!container) {
        return;
    }

    if (!activityCurrentUser && !activityLoading) {
        renderActivityState(
            container,
            'fa-user-lock',
            'al_sign_in_title',
            'al_sign_in_desc'
        );
        return;
    }

    if (conversationLoadError) {
        renderActivityState(
            container,
            'fa-triangle-exclamation',
            'al_error_title',
            'al_error_desc'
        );
        return;
    }

    if (conversationEntries === null) {
        renderActivityState(
            container,
            'fa-spinner fa-spin',
            'al_loading_title',
            'al_loading_desc'
        );
        return;
    }

    container.replaceChildren();

    if (!conversationEntries.length) {
        container.appendChild(
            createEmptyState(
                'fa-message',
                'al_no_conv',
                'al_no_conv_all_desc'
            )
        );
        translateActivityPage();
        return;
    }

    container.appendChild(
        createGroupTitle(
            'al_conv_recent'
        )
    );

    conversationEntries.forEach((entry) => {
        container.appendChild(
            createActivityCard({
                textKey: 'al_conv_entry_title',
                metaTextKey: 'al_conv_entry_meta',
                metaStrongText: formatConversationEntry(entry),
                iconClass: 'fa-solid fa-user-secret'
            }, false)
        );
    });

    translateActivityPage();
};


window.renderAccountHistory =
function renderAccountHistory(user) {
    const container =
        getActivityElement(
            'timeline-account'
        );

    if (!container) {
        return;
    }

    if (activityLoading) {
        renderActivityState(
            container,
            'fa-spinner fa-spin',
            'al_loading_title',
            'al_loading_desc'
        );

        return;
    }

    if (!user) {
        renderActivityState(
            container,
            'fa-user-lock',
            'al_sign_in_title',
            'al_sign_in_desc'
        );

        return;
    }

    if (activityLoadError) {
        renderActivityState(
            container,
            'fa-triangle-exclamation',
            'al_error_title',
            'al_error_desc'
        );

        return;
    }

    const accountLogs =
        activityLogs.filter(
            (log) =>
                log.category ===
                'account'
        );

    container.replaceChildren();

    if (accountLogs.length) {
        container.appendChild(
            createGroupTitle(
                'al_recent'
            )
        );

        accountLogs.forEach((log) => {
            container.appendChild(
                createActivityCard(log)
            );
        });
    }

    container.appendChild(
        createGroupTitle(
            'al_earlier'
        )
    );

    container.appendChild(
        createAccountCreationCard(
            user
        )
    );

    translateActivityPage();
};


function renderAllActivity() {
    const activeFilter =
        getActivityRoot()
            ?.querySelector(
                '.al-filter-btn.active'
            )
            ?.dataset.filter ||
        'all';

    window.renderConversations(
        activeFilter
    );

    window.renderAccountHistory(
        activityCurrentUser
    );
}


function stopActivityLogsListener() {
    activityLogsUnsubscribe?.();
    activityLogsUnsubscribe = null;
}


function subscribeToActivityLogs(user) {
    stopActivityLogsListener();

    activityCurrentUser = user;
    activityLogs = [];
    activityLoadError = false;

    if (!user || !activityDb) {
        activityLoading = false;
        renderAllActivity();
        return;
    }

    activityLoading = true;
    renderAllActivity();

    const {
        collection,
        limit,
        onSnapshot,
        orderBy,
        query
    } = activityFirestoreModule;

    const activityQuery =
        query(
            collection(
                activityDb,
                'users',
                user.uid,
                'activity_logs'
            ),
            orderBy(
                'createdAt',
                'desc'
            ),
            limit(100)
        );

    activityLogsUnsubscribe =
        onSnapshot(
            activityQuery,
            (snapshot) => {
                activityLogs =
                    snapshot.docs.map(
                        (documentSnapshot) => ({
                            id:
                                documentSnapshot.id,

                            ...documentSnapshot.data()
                        })
                    );

                activityLoading = false;
                activityLoadError = false;

                renderAllActivity();
            },
            (error) => {
                console.error(
                    'Activity history could not be loaded:',
                    error
                );

                activityLogs = [];
                activityLoading = false;
                activityLoadError = true;

                renderAllActivity();
            }
        );
}


window.logActivity =
async function logActivity(
    category,
    iconClass,
    textKey,
    metaTextKey,
    metaStrongText,
    targetModule = null,
    options = {}
) {
    try {
        await loadActivityFirebase();

        const user =
            activityAuth?.currentUser;

        if (!user) {
            console.warn(
                'Activity was not saved because the user is not authenticated.'
            );

            return false;
        }

        const allowedCategories = [
            'account',
            'conversation'
        ];

        if (
            !allowedCategories.includes(
                category
            )
        ) {
            console.warn(
                `Unsupported activity category: ${category}`
            );

            return false;
        }

        const safeIconClass =
            getSafeIconClasses(
                iconClass
            )
                .join(' ')
                .slice(0, 80);

        const safeTextKey =
            getSafeTranslationKey(
                textKey,
                'al_account_updated'
            )
                .slice(0, 100);

        const safeMetaTextKey =
            getSafeTranslationKey(
                metaTextKey,
                'al_account_updated_desc'
            )
                .slice(0, 100);

        const safeMetaStrongText =
            String(
                metaStrongText ||
                ''
            )
                .trim()
                .slice(0, 300);

        const safeTargetModule =
            targetModule &&
            /^[a-zA-Z0-9_-]+$/.test(
                String(targetModule)
            )
                ? String(targetModule)
                    .slice(0, 80)
                : null;

        await activityFirestoreModule.addDoc(
            activityFirestoreModule.collection(
                activityDb,
                'users',
                user.uid,
                'activity_logs'
            ),
            {
                category,
                iconClass:
                    safeIconClass,

                textKey:
                    safeTextKey,

                metaTextKey:
                    safeMetaTextKey,

                metaStrongText:
                    safeMetaStrongText,

                targetModule:
                    safeTargetModule,

                saved:
                    options?.saved ===
                    true,

                createdAt:
                    activityFirestoreModule
                        .serverTimestamp()
            }
        );

        return true;
    } catch (error) {
        console.error(
            'Activity could not be saved in Firebase:',
            error
        );

        return false;
    }
};


function handleActivityClick(event) {
    const navigationItem =
        event.target.closest(
            '.al-nav-item'
        );

    if (navigationItem) {
        activateActivitySection(
            navigationItem.dataset.target
        );

        return;
    }

    const filterButton =
        event.target.closest(
            '.al-filter-btn'
        );

    if (filterButton) {
        setConversationFilter(
            filterButton.dataset.filter
        );

        return;
    }

    const activityCard =
        event.target.closest(
            '[data-target-module]'
        );

    if (
        activityCard &&
        typeof window.switchTab ===
            'function'
    ) {
        window.switchTab(
            event,
            activityCard.dataset
                .targetModule
        );
    }
}


function handleNavigationKeydown(event) {
    const currentItem =
        event.target.closest(
            '.al-nav-item'
        );

    if (!currentItem) {
        return;
    }

    const items =
        Array.from(
            getActivityRoot()
                ?.querySelectorAll(
                    '.al-nav-item'
                ) ||
            []
        );

    const currentIndex =
        items.indexOf(currentItem);

    if (currentIndex < 0) {
        return;
    }

    let nextIndex = null;

    if (
        event.key ===
            'ArrowDown' ||
        event.key ===
            'ArrowRight'
    ) {
        nextIndex =
            (currentIndex + 1) %
            items.length;
    }

    if (
        event.key ===
            'ArrowUp' ||
        event.key ===
            'ArrowLeft'
    ) {
        nextIndex =
            (
                currentIndex -
                1 +
                items.length
            ) %
            items.length;
    }

    if (nextIndex === null) {
        return;
    }

    event.preventDefault();

    const nextItem =
        items[nextIndex];

    nextItem.focus();

    activateActivitySection(
        nextItem.dataset.target
    );
}


window.destroyActivityLog =
function destroyActivityLog() {
    activityEventController?.abort();
    activityEventController = null;

    activityAuthUnsubscribe?.();
    activityAuthUnsubscribe = null;

    stopActivityLogsListener();

    activityCurrentUser = null;
    activityLogs = [];
    activityLoading = true;
    activityLoadError = false;
    conversationRequest += 1;
    conversationEntries = null;
    conversationLoadError = false;

    const root =
        getActivityRoot();

    root?.removeAttribute(
        'data-ready'
    );
};


window.initActivityLog =
async function initActivityLog() {
    const root =
        getActivityRoot();

    if (
        !root ||
        root.dataset.ready ===
            'true'
    ) {
        return;
    }

    root.dataset.ready = 'true';

    activityEventController =
        new AbortController();

    const { signal } =
        activityEventController;

    activityLoading = true;
    translateActivityPage();
    setConversationFilter('all');
    renderAllActivity();

    root.addEventListener(
        'click',
        handleActivityClick,
        { signal }
    );

    root.addEventListener(
        'keydown',
        handleNavigationKeydown,
        { signal }
    );

    try {
        await loadActivityFirebase();

        activityAuthUnsubscribe =
            activityAuthModule
                .onAuthStateChanged(
                    activityAuth,
                    (user) => {
                        subscribeToActivityLogs(
                            user
                        );
                        void loadConversationHistory(
                            user
                        );
                    }
                );
    } catch (error) {
        console.error(
            'Firebase activity history could not be initialized:',
            error
        );

        activityCurrentUser = null;
        activityLoading = false;
        activityLoadError = true;

        renderAllActivity();
    }
};


if (
    document.readyState ===
    'loading'
) {
    document.addEventListener(
        'DOMContentLoaded',
        () => {
            window.initActivityLog?.();
        },
        { once: true }
    );
} else {
    window.initActivityLog?.();
}