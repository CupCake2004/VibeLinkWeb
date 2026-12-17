import {
    auth,
    db
} from '../login/firebase-config.js';

import {
    doc,
    getDoc,
    setDoc,
    serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';


const LANGUAGE_STORAGE_KEY =
    'appLang';

const DEFAULT_LANGUAGE =
    'en';


const LANGUAGES = Object.freeze([
    {
        code: 'en',
        nativeName: 'English',
        enabled: true
    },
    {
        code: 'ro',
        nativeName: 'Română',
        enabled: true
    },
    {
        code: 'es',
        nativeName: 'Español',
        enabled: false
    },
    {
        code: 'fr',
        nativeName: 'Français',
        enabled: false
    },
    {
        code: 'de',
        nativeName: 'Deutsch',
        enabled: false
    },
    {
        code: 'it',
        nativeName: 'Italiano',
        enabled: false
    },
    {
        code: 'pt',
        nativeName: 'Português',
        enabled: false
    },
    {
        code: 'nl',
        nativeName: 'Nederlands',
        enabled: false
    },
    {
        code: 'pl',
        nativeName: 'Polski',
        enabled: false
    },
    {
        code: 'cs',
        nativeName: 'Čeština',
        enabled: false
    },
    {
        code: 'sk',
        nativeName: 'Slovenčina',
        enabled: false
    },
    {
        code: 'hu',
        nativeName: 'Magyar',
        enabled: false
    },
    {
        code: 'bg',
        nativeName: 'Български',
        enabled: false
    },
    {
        code: 'el',
        nativeName: 'Ελληνικά',
        enabled: false
    },
    {
        code: 'sv',
        nativeName: 'Svenska',
        enabled: false
    },
    {
        code: 'no',
        nativeName: 'Norsk',
        enabled: false
    },
    {
        code: 'da',
        nativeName: 'Dansk',
        enabled: false
    },
    {
        code: 'fi',
        nativeName: 'Suomi',
        enabled: false
    },
    {
        code: 'is',
        nativeName: 'Íslenska',
        enabled: false
    },
    {
        code: 'et',
        nativeName: 'Eesti',
        enabled: false
    },
    {
        code: 'lv',
        nativeName: 'Latviešu',
        enabled: false
    },
    {
        code: 'lt',
        nativeName: 'Lietuvių',
        enabled: false
    },
    {
        code: 'uk',
        nativeName: 'Українська',
        enabled: false
    },
    {
        code: 'ru',
        nativeName: 'Русский',
        enabled: false
    },
    {
        code: 'sr',
        nativeName: 'Српски',
        enabled: false
    },
    {
        code: 'hr',
        nativeName: 'Hrvatski',
        enabled: false
    },
    {
        code: 'sl',
        nativeName: 'Slovenščina',
        enabled: false
    },
    {
        code: 'sq',
        nativeName: 'Shqip',
        enabled: false
    },
    {
        code: 'tr',
        nativeName: 'Türkçe',
        enabled: false
    },
    {
        code: 'ar',
        nativeName: 'العربية',
        enabled: false
    },
    {
        code: 'he',
        nativeName: 'עברית',
        enabled: false
    },
    {
        code: 'fa',
        nativeName: 'فارسی',
        enabled: false
    },
    {
        code: 'hi',
        nativeName: 'हिन्दी',
        enabled: false
    },
    {
        code: 'ur',
        nativeName: 'اردو',
        enabled: false
    },
    {
        code: 'bn',
        nativeName: 'বাংলা',
        enabled: false
    },
    {
        code: 'pa',
        nativeName: 'ਪੰਜਾਬੀ',
        enabled: false
    },
    {
        code: 'ta',
        nativeName: 'தமிழ்',
        enabled: false
    },
    {
        code: 'te',
        nativeName: 'తెలుగు',
        enabled: false
    },
    {
        code: 'mr',
        nativeName: 'मराठी',
        enabled: false
    },
    {
        code: 'gu',
        nativeName: 'ગુજરાતી',
        enabled: false
    },
    {
        code: 'zh',
        nativeName: '中文',
        enabled: false
    },
    {
        code: 'ja',
        nativeName: '日本語',
        enabled: false
    },
    {
        code: 'ko',
        nativeName: '한국어',
        enabled: false
    },
    {
        code: 'vi',
        nativeName: 'Tiếng Việt',
        enabled: false
    },
    {
        code: 'th',
        nativeName: 'ไทย',
        enabled: false
    },
    {
        code: 'id',
        nativeName: 'Bahasa Indonesia',
        enabled: false
    },
    {
        code: 'ms',
        nativeName: 'Bahasa Melayu',
        enabled: false
    },
    {
        code: 'fil',
        nativeName: 'Filipino',
        enabled: false
    },
    {
        code: 'sw',
        nativeName: 'Kiswahili',
        enabled: false
    },
    {
        code: 'am',
        nativeName: 'አማርኛ',
        enabled: false
    },
    {
        code: 'zu',
        nativeName: 'isiZulu',
        enabled: false
    }
]);

// Only the languages the app is translated into are offered (no list of "coming soon" options).
const OFFERED_LANGUAGES = Object.freeze(
    LANGUAGES.filter((language) => language.enabled)
);


function findLanguage(code) {
    return LANGUAGES.find(
        (language) =>
            language.code === code
    ) || null;
}


function isEnabledLanguage(code) {
    const language =
        findLanguage(code);

    return Boolean(
        language?.enabled
    );
}


function getStoredLanguage() {
    try {
        const storedLanguage =
            localStorage.getItem(
                LANGUAGE_STORAGE_KEY
            );

        return isEnabledLanguage(
            storedLanguage
        )
            ? storedLanguage
            : null;
    } catch (error) {
        console.error(
            'Language storage read failed:',
            error
        );

        return null;
    }
}


function storeLanguage(code) {
    try {
        localStorage.setItem(
            LANGUAGE_STORAGE_KEY,
            code
        );

        return true;
    } catch (error) {
        console.error(
            'Language storage write failed:',
            error
        );

        return false;
    }
}


function detectBrowserLanguage() {
    const browserLanguages = [
        ...(navigator.languages || []),
        navigator.language
    ].filter(Boolean);

    for (
        const browserLanguage
        of browserLanguages
    ) {
        const languageCode =
            String(browserLanguage)
                .split('-')[0]
                .toLowerCase();

        if (
            isEnabledLanguage(
                languageCode
            )
        ) {
            return languageCode;
        }
    }

    return DEFAULT_LANGUAGE;
}


function resolveInitialLanguage() {
    const storedLanguage =
        getStoredLanguage();

    if (storedLanguage) {
        return storedLanguage;
    }

    const detectedLanguage =
        detectBrowserLanguage();

    storeLanguage(
        detectedLanguage
    );

    return detectedLanguage;
}


const LanguagePage = {
    root: null,
    backButton: null,
    list: null,
    searchInput: null,
    feedback: null,
    emptyState: null,

    currentUser: null,
    selectedLanguage: null,
    searchTerm: '',

    eventController: null,
    authUnsubscribe: null,

    isChanging: false,
    selectionRevision: 0,
    syncRevision: 0,


    getTranslation(key) {
        const value =
            window.LanguageProvider
                ?.getText?.(key);

        if (
            !value ||
            value === key
        ) {
            return null;
        }

        return value;
    },


    getTranslatedLanguageName(code) {
        return (
            this.getTranslation(
                `lang_name_${code}`
            ) ||
            findLanguage(code)
                ?.nativeName ||
            code
        );
    },


    translatePage() {
        window.LanguageProvider
            ?.translatePage?.();

        this.root
            ?.querySelectorAll(
                '[data-i18n-placeholder]'
            )
            .forEach((element) => {
                const translation =
                    this.getTranslation(
                        element.dataset
                            .i18nPlaceholder
                    );

                if (translation) {
                    element.setAttribute(
                        'placeholder',
                        translation
                    );
                }
            });

        this.root
            ?.querySelectorAll(
                '[data-i18n-aria-label]'
            )
            .forEach((element) => {
                const translation =
                    this.getTranslation(
                        element.dataset
                            .i18nAriaLabel
                    );

                if (translation) {
                    element.setAttribute(
                        'aria-label',
                        translation
                    );
                }
            });
    },


    goBack() {
        if (
            typeof window
                .goBackToSettingsMenu ===
                'function'
        ) {
            window
                .goBackToSettingsMenu();

            return;
        }

        console.error(
            'Settings back navigation is not available.'
        );
    },


    getFilteredLanguages() {
        if (!this.searchTerm) {
            return OFFERED_LANGUAGES;
        }

        return OFFERED_LANGUAGES.filter(
            (language) => {
                const nativeName =
                    language.nativeName
                        .toLocaleLowerCase();

                const translatedName =
                    this
                        .getTranslatedLanguageName(
                            language.code
                        )
                        .toLocaleLowerCase();

                return (
                    language.code
                        .toLocaleLowerCase()
                        .includes(
                            this.searchTerm
                        ) ||

                    nativeName.includes(
                        this.searchTerm
                    ) ||

                    translatedName.includes(
                        this.searchTerm
                    )
                );
            }
        );
    },


    createSelectionIndicator() {
        const indicator =
            document.createElement(
                'span'
            );

        indicator.className =
            'language-option__selection';

        indicator.setAttribute(
            'aria-hidden',
            'true'
        );

        const check =
            document.createElement(
                'i'
            );

        check.className =
            'fa-solid fa-check';

        indicator.appendChild(
            check
        );

        return indicator;
    },


    createComingSoonBadge() {
        const badge =
            document.createElement(
                'span'
            );

        badge.className =
            'language-option__coming-soon';

        badge.textContent =
            this.getTranslation(
                'lang_coming_soon'
            ) ||
            '';

        return badge;
    },


    createLanguageOption(language) {
        const isSelected =
            language.code ===
            this.selectedLanguage;

        const option =
            document.createElement(
                'button'
            );

        option.type = 'button';

        option.className =
            'language-option';

        option.dataset.languageCode =
            language.code;

        option.setAttribute(
            'role',
            'radio'
        );

        option.setAttribute(
            'aria-checked',
            String(isSelected)
        );

        option.classList.toggle(
            'is-selected',
            isSelected
        );

        option.classList.toggle(
            'is-unavailable',
            !language.enabled
        );

        option.disabled =
            !language.enabled ||
            this.isChanging;


        const translatedName =
            this.getTranslatedLanguageName(
                language.code
            );

        const comingSoonText =
            this.getTranslation(
                'lang_coming_soon'
            );

        option.setAttribute(
            'aria-label',
            [
                language.nativeName,
                translatedName,
                !language.enabled
                    ? comingSoonText
                    : null
            ]
                .filter(Boolean)
                .join(', ')
        );


        const code =
            document.createElement(
                'span'
            );

        code.className =
            'language-option__code';

        code.textContent =
            language.code
                .toUpperCase();


        const information =
            document.createElement(
                'span'
            );

        information.className =
            'language-option__information';


        const nativeName =
            document.createElement(
                'strong'
            );

        nativeName.className =
            'language-option__native';

        nativeName.lang =
            language.code;

        nativeName.dir =
            'auto';

        nativeName.textContent =
            language.nativeName;


        const secondaryName =
            document.createElement(
                'span'
            );

        secondaryName.className =
            'language-option__translated';

        secondaryName.textContent =
            translatedName;


        const state =
            document.createElement(
                'span'
            );

        state.className =
            'language-option__state';


        information.append(
            nativeName,
            secondaryName
        );

        if (language.enabled) {
            state.appendChild(
                this.createSelectionIndicator()
            );
        } else {
            state.appendChild(
                this.createComingSoonBadge()
            );
        }

        option.append(
            code,
            information,
            state
        );

        return option;
    },


    renderList() {
        if (
            !this.list ||
            !this.emptyState
        ) {
            return;
        }

        const languages =
            this.getFilteredLanguages();

        const fragment =
            document.createDocumentFragment();

        languages.forEach(
            (language) => {
                fragment.appendChild(
                    this.createLanguageOption(
                        language
                    )
                );
            }
        );

        this.list.replaceChildren(
            fragment
        );

        this.list.hidden =
            languages.length === 0;

        this.emptyState.hidden =
            languages.length !== 0;
    },


    filterList(term) {
        this.searchTerm =
            String(term || '')
                .trim()
                .toLocaleLowerCase();

        this.renderList();
    },


    setChanging(isChanging) {
        this.isChanging =
            isChanging;

        this.root?.setAttribute(
            'aria-busy',
            String(isChanging)
        );

        if (this.searchInput) {
            this.searchInput.disabled =
                isChanging;
        }

        this.list
            ?.querySelectorAll(
                '.language-option'
            )
            .forEach((option) => {
                const language =
                    findLanguage(
                        option.dataset
                            .languageCode
                    );

                option.disabled =
                    isChanging ||
                    !language?.enabled;
            });
    },


    hideFeedback() {
        if (this.feedback) {
            this.feedback.hidden =
                true;
        }
    },


    showSyncError() {
        if (!this.feedback) {
            return;
        }

        const text =
            this.feedback.querySelector(
                'span'
            );

        const translation =
            this.getTranslation(
                'lang_sync_error'
            );

        if (
            text &&
            translation
        ) {
            text.textContent =
                translation;
        }

        this.feedback.hidden =
            false;
    },


    async applyLanguage(code) {
        if (
            window.LanguageProvider
                ?.setLanguage
        ) {
            await Promise.resolve(
                window.LanguageProvider
                    .setLanguage(code)
            );
        } else {
            window.LanguageProvider
                ?.translatePage?.();
        }

        document.documentElement.lang =
            code;
    },


    async persistLanguage(
        code,
        user
    ) {
        if (!user) {
            return;
        }

        await setDoc(
            doc(
                db,
                'user_settings',
                user.uid
            ),
            {
                language: code,

                languageUpdatedAt:
                    serverTimestamp()
            },
            {
                merge: true
            }
        );
    },


    async selectLanguage(code) {
        if (
            this.isChanging ||
            !isEnabledLanguage(code) ||
            code === this.selectedLanguage
        ) {
            return;
        }

        const previousLanguage =
            this.selectedLanguage;

        this.hideFeedback();
        this.setChanging(true);

        if (!storeLanguage(code)) {
            this.setChanging(false);
            this.showSyncError();

            return;
        }

        try {
            this.selectedLanguage =
                code;

            this.selectionRevision += 1;

            await this.applyLanguage(
                code
            );

            this.translatePage();
            this.renderList();

            try {
                const user =
                    this.currentUser ||
                    auth.currentUser;

                await this.persistLanguage(
                    code,
                    user
                );
            } catch (syncError) {
                console.error(
                    'Language cloud save failed:',
                    syncError
                );

                this.showSyncError();
            }

        } catch (error) {
            console.error(
                'Language change failed:',
                error
            );

            this.selectedLanguage =
                previousLanguage;

            storeLanguage(
                previousLanguage ||
                DEFAULT_LANGUAGE
            );

            await this.applyLanguage(
                previousLanguage ||
                DEFAULT_LANGUAGE
            ).catch(() => {});

            this.translatePage();
            this.renderList();
            this.showSyncError();
        } finally {
            this.setChanging(false);
        }
    },


    async syncFromCloud(
        user,
        syncId
    ) {
        const selectionAtStart =
            this.selectionRevision;

        try {
            const reference =
                doc(
                    db,
                    'user_settings',
                    user.uid
                );

            const snapshot =
                await getDoc(reference);

            if (
                syncId !==
                    this.syncRevision ||
                selectionAtStart !==
                    this.selectionRevision
            ) {
                return;
            }

            const cloudLanguage =
                snapshot.exists()
                    ? snapshot.data()
                        ?.language
                    : null;

            if (
                isEnabledLanguage(
                    cloudLanguage
                )
            ) {
                if (
                    cloudLanguage !==
                    this.selectedLanguage
                ) {
                    this.selectedLanguage =
                        cloudLanguage;

                    storeLanguage(
                        cloudLanguage
                    );

                    await this.applyLanguage(
                        cloudLanguage
                    );

                    this.translatePage();
                    this.renderList();

                }

                return;
            }

            await this.persistLanguage(
                this.selectedLanguage,
                user
            );
        } catch (error) {
            console.error(
                'Language synchronization failed:',
                error
            );
        }
    },


    handleListClick(event) {
        const option =
            event.target.closest(
                '[data-language-code]'
            );

        if (
            !option ||
            !this.list?.contains(option)
        ) {
            return;
        }

        this.selectLanguage(
            option.dataset.languageCode
        );
    },


    init() {
        const root =
            document.querySelector(
                '.language-settings'
            );

        if (!root) {
            return;
        }

        if (
            this.root &&
            this.root !== root
        ) {
            this.destroy();
        }

        if (
            root.dataset.ready ===
            'true'
        ) {
            return;
        }

        const backButton =
            root.querySelector(
                '#language-back-button'
            );

        const list =
            root.querySelector(
                '#language-list-wrapper'
            );

        const searchInput =
            root.querySelector(
                '#language-search-input'
            );

        const feedback =
            root.querySelector(
                '#language-feedback'
            );

        const emptyState =
            root.querySelector(
                '#language-empty-state'
            );

        if (
            !backButton ||
            !list ||
            !searchInput ||
            !feedback ||
            !emptyState
        ) {
            console.error(
                'Language page structure is incomplete.'
            );

            return;
        }

        this.root = root;
        this.backButton =
            backButton;
        this.list = list;
        this.searchInput = searchInput;
        this.feedback = feedback;
        this.emptyState = emptyState;

        this.currentUser =
            auth.currentUser;

        this.selectedLanguage =
            resolveInitialLanguage();

        this.searchTerm = '';
        this.isChanging = false;

        this.eventController =
            new AbortController();

        const { signal } =
            this.eventController;

        root.dataset.ready =
            'true';

        document.documentElement.lang =
            this.selectedLanguage;

        this.translatePage();
        this.renderList();

        backButton.addEventListener(
            'click',
            () => {
                this.goBack();
            },
            {
                signal
            }
        );

        searchInput.addEventListener(
            'input',
            (event) => {
                this.filterList(
                    event.target.value
                );
            },
            {
                signal
            }
        );

        list.addEventListener(
            'click',
            (event) => {
                this.handleListClick(
                    event
                );
            },
            {
                signal
            }
        );

        this.authUnsubscribe =
            onAuthStateChanged(
                auth,
                (user) => {
                    this.currentUser =
                        user;

                    this.syncRevision += 1;

                    const syncId =
                        this.syncRevision;

                    if (user) {
                        this.syncFromCloud(
                            user,
                            syncId
                        );
                    }
                }
            );
    },


    destroy() {
        this.eventController
            ?.abort();

        this.eventController =
            null;

        this.authUnsubscribe
            ?.();

        this.authUnsubscribe =
            null;

        this.syncRevision += 1;

        this.root
            ?.removeAttribute(
                'data-ready'
            );

        this.root = null;
        this.backButton = null;
        this.list = null;
        this.searchInput = null;
        this.feedback = null;
        this.emptyState = null;

        this.currentUser = null;
        this.selectedLanguage = null;
        this.searchTerm = '';
        this.isChanging = false;
    }
};


export function initLanguageList() {
    LanguagePage.init();
}


export function destroyLanguageList() {
    LanguagePage.destroy();
}


window.initLanguageList =
    initLanguageList;

window.destroyLanguageList =
    destroyLanguageList;

window.filterLanguages =
    function filterLanguages(term) {
        LanguagePage.filterList(term);
    };