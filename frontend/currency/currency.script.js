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


// Premium checkout bills in Romanian lei only (functions/billing.logic.js accepts RON prices);
// the page says so instead of promising purchases in the chosen currency.
(function registerCurrencyText(text) {
    const tables = window.LanguageProvider?.translations;
    if (!tables) return;
    for (const [key, [ro, en]] of Object.entries(text)) {
        (tables.ro ||= {})[key] = ro;
        (tables.en ||= {})[key] = en;
    }
})({
    curr_eyebrow: ['PREFERINȚE', 'PREFERENCES'],
    curr_desc: [
        'Alege moneda preferată; se salvează în contul tău. Abonamentul Premium, când plățile vor porni, se facturează în lei (RON).',
        'Choose your preferred currency; it is saved to your account. Premium, once payments open, is billed in Romanian lei (RON).'
    ]
});


const CURRENCY_STORAGE_KEY =
    'appCurrency';

const CURRENCY_RETURN_TARGET_KEY =
    'currencyReturnTarget';

const CURRENCY_PAGE_TARGET =
    'currency';


const SUPPORTED_CURRENCIES = Object.freeze([
    { code: 'USD', symbol: '$' },
    { code: 'EUR', symbol: '€' },
    { code: 'RON', symbol: 'L' },
    { code: 'GBP', symbol: '£' },
    { code: 'JPY', symbol: '¥' },
    { code: 'CHF', symbol: 'CHF' },
    { code: 'CAD', symbol: 'C$' },
    { code: 'AUD', symbol: 'A$' },
    { code: 'NZD', symbol: 'NZ$' },

    { code: 'CNY', symbol: '¥' },
    { code: 'HKD', symbol: 'HK$' },
    { code: 'SGD', symbol: 'S$' },
    { code: 'TWD', symbol: 'NT$' },
    { code: 'KRW', symbol: '₩' },
    { code: 'INR', symbol: '₹' },

    { code: 'BRL', symbol: 'R$' },
    { code: 'MXN', symbol: 'MX$' },
    { code: 'ARS', symbol: 'AR$' },
    { code: 'CLP', symbol: 'CL$' },
    { code: 'COP', symbol: 'CO$' },
    { code: 'PEN', symbol: 'S/' },

    { code: 'ZAR', symbol: 'R' },
    { code: 'EGP', symbol: 'E£' },
    { code: 'NGN', symbol: '₦' },
    { code: 'KES', symbol: 'KSh' },
    { code: 'MAD', symbol: 'MAD' },

    { code: 'AED', symbol: 'د.إ' },
    { code: 'SAR', symbol: 'ر.س' },
    { code: 'QAR', symbol: 'ر.ق' },
    { code: 'ILS', symbol: '₪' },
    { code: 'TRY', symbol: '₺' },

    { code: 'PLN', symbol: 'zł' },
    { code: 'CZK', symbol: 'Kč' },
    { code: 'HUF', symbol: 'Ft' },
    { code: 'BGN', symbol: 'лв' },
    { code: 'SEK', symbol: 'kr' },
    { code: 'NOK', symbol: 'kr' },
    { code: 'DKK', symbol: 'kr' },
    { code: 'ISK', symbol: 'kr' },

    { code: 'UAH', symbol: '₴' },
    { code: 'MDL', symbol: 'L' },
    { code: 'RSD', symbol: 'дин' },
    { code: 'GEL', symbol: '₾' },
    { code: 'KZT', symbol: '₸' },

    { code: 'THB', symbol: '฿' },
    { code: 'MYR', symbol: 'RM' },
    { code: 'IDR', symbol: 'Rp' },
    { code: 'PHP', symbol: '₱' },
    { code: 'VND', symbol: '₫' },
    { code: 'PKR', symbol: 'Rs' },
    { code: 'BDT', symbol: '৳' }
]);


function isSupportedCurrency(code) {
    return SUPPORTED_CURRENCIES.some(
        (currency) =>
            currency.code === code
    );
}


function getStoredCurrency() {
    try {
        const code =
            localStorage.getItem(
                CURRENCY_STORAGE_KEY
            );

        return isSupportedCurrency(code)
            ? code
            : null;
    } catch (error) {
        console.error(
            'Currency storage read failed:',
            error
        );

        return null;
    }
}


function storeCurrency(code) {
    try {
        if (code) {
            localStorage.setItem(
                CURRENCY_STORAGE_KEY,
                code
            );
        } else {
            localStorage.removeItem(
                CURRENCY_STORAGE_KEY
            );
        }

        return true;
    } catch (error) {
        console.error(
            'Currency storage write failed:',
            error
        );

        return false;
    }
}


function isValidReturnTarget(target) {
    return (
        typeof target === 'string' &&
        /^[a-zA-Z0-9_-]{1,80}$/.test(target) &&
        target !== CURRENCY_PAGE_TARGET
    );
}


function saveReturnTarget(target) {
    try {
        if (isValidReturnTarget(target)) {
            sessionStorage.setItem(
                CURRENCY_RETURN_TARGET_KEY,
                target
            );

            return;
        }

        sessionStorage.removeItem(
            CURRENCY_RETURN_TARGET_KEY
        );
    } catch (error) {
        console.error(
            'Currency return target write failed:',
            error
        );
    }
}


function consumeReturnTarget() {
    try {
        const target =
            sessionStorage.getItem(
                CURRENCY_RETURN_TARGET_KEY
            );

        sessionStorage.removeItem(
            CURRENCY_RETURN_TARGET_KEY
        );

        return isValidReturnTarget(target)
            ? target
            : null;
    } catch (error) {
        console.error(
            'Currency return target read failed:',
            error
        );

        return null;
    }
}


const CurrencyPage = {
    root: null,
    backButton: null,
    list: null,
    searchInput: null,
    emptyState: null,
    feedback: null,

    currentUser: null,
    selectedCurrency: null,
    searchTerm: '',

    eventController: null,
    authUnsubscribe: null,

    isSaving: false,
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


    getCurrencyName(code) {
        return (
            this.getTranslation(
                `curr_${code}`
            ) ||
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
                const value =
                    this.getTranslation(
                        element.dataset
                            .i18nPlaceholder
                    );

                if (value) {
                    element.setAttribute(
                        'placeholder',
                        value
                    );
                }
            });

        this.root
            ?.querySelectorAll(
                '[data-i18n-aria-label]'
            )
            .forEach((element) => {
                const value =
                    this.getTranslation(
                        element.dataset
                            .i18nAriaLabel
                    );

                if (value) {
                    element.setAttribute(
                        'aria-label',
                        value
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


    getFilteredCurrencies() {
        if (!this.searchTerm) {
            return SUPPORTED_CURRENCIES;
        }

        return SUPPORTED_CURRENCIES.filter(
            (currency) => {
                const name =
                    this.getCurrencyName(
                        currency.code
                    ).toLocaleLowerCase();

                return (
                    currency.code
                        .toLocaleLowerCase()
                        .includes(this.searchTerm) ||

                    currency.symbol
                        .toLocaleLowerCase()
                        .includes(this.searchTerm) ||

                    name.includes(
                        this.searchTerm
                    )
                );
            }
        );
    },


    createCurrencyOption(currency) {
        const isSelected =
            currency.code ===
            this.selectedCurrency;

        const option =
            document.createElement(
                'button'
            );

        option.type = 'button';
        option.className =
            'currency-option';

        option.dataset.currencyCode =
            currency.code;

        option.setAttribute(
            'role',
            'radio'
        );

        option.setAttribute(
            'aria-checked',
            String(isSelected)
        );

        option.setAttribute(
            'aria-label',
            `${currency.code}, ${this.getCurrencyName(currency.code)}`
        );

        option.disabled =
            this.isSaving;

        option.classList.toggle(
            'is-selected',
            isSelected
        );


        const symbol =
            document.createElement(
                'span'
            );

        symbol.className =
            'currency-option__symbol';

        symbol.textContent =
            currency.symbol;


        const information =
            document.createElement(
                'span'
            );

        information.className =
            'currency-option__information';


        const code =
            document.createElement(
                'strong'
            );

        code.className =
            'currency-option__code';

        code.textContent =
            currency.code;


        const name =
            document.createElement(
                'span'
            );

        name.className =
            'currency-option__name';

        name.textContent =
            this.getCurrencyName(
                currency.code
            );


        const selection =
            document.createElement(
                'span'
            );

        selection.className =
            'currency-option__selection';

        selection.setAttribute(
            'aria-hidden',
            'true'
        );


        const check =
            document.createElement(
                'i'
            );

        check.className =
            'fa-solid fa-check';


        information.append(
            code,
            name
        );

        selection.appendChild(
            check
        );

        option.append(
            symbol,
            information,
            selection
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

        const currencies =
            this.getFilteredCurrencies();

        const fragment =
            document.createDocumentFragment();

        currencies.forEach(
            (currency) => {
                fragment.appendChild(
                    this.createCurrencyOption(
                        currency
                    )
                );
            }
        );

        this.list.replaceChildren(
            fragment
        );

        this.list.hidden =
            currencies.length === 0;

        this.emptyState.hidden =
            currencies.length !== 0;
    },


    filterList(term) {
        this.searchTerm =
            String(term || '')
                .trim()
                .toLocaleLowerCase();

        this.renderList();
    },


    setSaving(isSaving) {
        this.isSaving =
            isSaving;

        this.root?.classList.toggle(
            'is-saving',
            isSaving
        );

        this.root?.setAttribute(
            'aria-busy',
            String(isSaving)
        );

        if (this.searchInput) {
            this.searchInput.disabled =
                isSaving;
        }

        this.list
            ?.querySelectorAll(
                '.currency-option'
            )
            .forEach((option) => {
                option.disabled =
                    isSaving;
            });
    },


    hideFeedback() {
        if (this.feedback) {
            this.feedback.hidden =
                true;
        }
    },


    showSaveError() {
        if (!this.feedback) {
            return;
        }

        const text =
            this.feedback.querySelector(
                'span'
            );

        const translated =
            this.getTranslation(
                'curr_save_error'
            );

        if (
            text &&
            translated
        ) {
            text.textContent =
                translated;
        }

        this.feedback.hidden =
            false;
    },


    async persistCurrency(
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
                currency: code,

                currencyUpdatedAt:
                    serverTimestamp()
            },
            {
                merge: true
            }
        );
    },


    notifyCurrencyChanged(code) {
        window.dispatchEvent(
            new CustomEvent(
                'vibelink:currency-changed',
                {
                    detail: {
                        currency: code
                    }
                }
            )
        );
    },


    returnToCaller() {
        const target =
            consumeReturnTarget();

        if (!target) {
            return;
        }

        window.requestAnimationFrame(
            () => {
                if (
                    typeof window.switchTab ===
                    'function'
                ) {
                    window.switchTab(
                        null,
                        target
                    );

                    return;
                }

                window.history.back();
            }
        );
    },


    async selectCurrency(code) {
        if (
            this.isSaving ||
            !isSupportedCurrency(code)
        ) {
            return;
        }

        const previousCurrency =
            this.selectedCurrency;

        this.hideFeedback();

        this.selectedCurrency =
            code;

        this.selectionRevision += 1;

        this.renderList();
        this.setSaving(true);

        if (!storeCurrency(code)) {
            this.selectedCurrency =
                previousCurrency;

            storeCurrency(
                previousCurrency
            );

            this.setSaving(false);
            this.renderList();
            this.showSaveError();

            return;
        }

        try {
            const user =
                this.currentUser ||
                auth.currentUser;

            await this.persistCurrency(
                code,
                user
            );

            this.setSaving(false);
            this.renderList();

            this.notifyCurrencyChanged(
                code
            );

            this.returnToCaller();
        } catch (error) {
            console.error(
                'Currency save failed:',
                error
            );

            this.selectedCurrency =
                previousCurrency;

            storeCurrency(
                previousCurrency
            );

            this.setSaving(false);
            this.renderList();
            this.showSaveError();
        }
    },


    async syncFromCloud(
        user,
        syncId
    ) {
        const revisionAtStart =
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
                revisionAtStart !==
                    this.selectionRevision
            ) {
                return;
            }

            const cloudCurrency =
                snapshot.exists()
                    ? snapshot.data()
                        ?.currency
                    : null;

            if (
                isSupportedCurrency(
                    cloudCurrency
                )
            ) {
                this.selectedCurrency =
                    cloudCurrency;

                storeCurrency(
                    cloudCurrency
                );

                this.renderList();

                return;
            }

            if (this.selectedCurrency) {
                await this.persistCurrency(
                    this.selectedCurrency,
                    user
                );
            }
        } catch (error) {
            console.error(
                'Currency synchronization failed:',
                error
            );
        }
    },


    handleListClick(event) {
        const option =
            event.target.closest(
                '[data-currency-code]'
            );

        if (
            !option ||
            !this.list?.contains(option)
        ) {
            return;
        }

        this.selectCurrency(
            option.dataset.currencyCode
        );
    },


    init() {
        const root =
            document.querySelector(
                '.currency-settings'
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
                '#currency-back-button'
            );

        const list =
            root.querySelector(
                '#currency-list'
            );

        const searchInput =
            root.querySelector(
                '#currency-search-input'
            );

        const emptyState =
            root.querySelector(
                '#currency-empty-state'
            );

        const feedback =
            root.querySelector(
                '#currency-feedback'
            );

        if (
            !backButton ||
            !list ||
            !searchInput ||
            !emptyState ||
            !feedback
        ) {
            console.error(
                'Currency page structure is incomplete.'
            );

            return;
        }

        this.root = root;
        this.backButton =
            backButton;
        this.list = list;
        this.searchInput = searchInput;
        this.emptyState = emptyState;
        this.feedback = feedback;

        this.currentUser =
            auth.currentUser;

        this.selectedCurrency =
            getStoredCurrency();

        this.searchTerm = '';
        this.isSaving = false;

        this.eventController =
            new AbortController();

        const { signal } =
            this.eventController;

        root.dataset.ready =
            'true';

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
        this.emptyState = null;
        this.feedback = null;

        this.currentUser = null;
        this.selectedCurrency = null;
        this.searchTerm = '';
        this.isSaving = false;
    }
};


export function initCurrencyPage() {
    CurrencyPage.init();
}


export function destroyCurrencyPage() {
    CurrencyPage.destroy();
}


export function openCurrencySelector(
    returnTarget = null
) {
    saveReturnTarget(
        returnTarget
    );

    window.switchTab?.(
        null,
        CURRENCY_PAGE_TARGET
    );
}


window.initCurrencyPage =
    initCurrencyPage;

window.destroyCurrencyPage =
    destroyCurrencyPage;

window.openCurrencySelector =
    openCurrencySelector;

window.filterCurrencies =
    function filterCurrencies(term) {
        CurrencyPage.filterList(term);
    };