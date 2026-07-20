import {
    auth,
    db
} from "../login/firebase-config.js";

import {
    doc,
    getDoc,
    serverTimestamp,
    setDoc
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";


const COUNTRY_STORAGE_KEY =
    "appCountryCode";


const COUNTRY_CODES = [
    "AD", "AE", "AF", "AG", "AL", "AM", "AO", "AR",
    "AT", "AU", "AZ", "BA", "BB", "BD", "BE", "BF",
    "BG", "BH", "BI", "BJ", "BN", "BO", "BR", "BS",
    "BT", "BW", "BY", "BZ", "CA", "CD", "CF", "CG",
    "CH", "CI", "CL", "CM", "CN", "CO", "CR", "CU",
    "CV", "CY", "CZ", "DE", "DJ", "DK", "DM", "DO",
    "DZ", "EC", "EE", "EG", "ER", "ES", "ET", "FI",
    "FJ", "FM", "FR", "GA", "GB", "GD", "GE", "GH",
    "GM", "GN", "GQ", "GR", "GT", "GW", "GY", "HN",
    "HR", "HT", "HU", "ID", "IE", "IL", "IN", "IQ",
    "IR", "IS", "IT", "JM", "JO", "JP", "KE", "KG",
    "KH", "KI", "KM", "KN", "KP", "KR", "KW", "KZ",
    "LA", "LB", "LC", "LI", "LK", "LR", "LS", "LT",
    "LU", "LV", "LY", "MA", "MC", "MD", "ME", "MG",
    "MH", "MK", "ML", "MM", "MN", "MR", "MT", "MU",
    "MV", "MW", "MX", "MY", "MZ", "NA", "NE", "NG",
    "NI", "NL", "NO", "NP", "NR", "NZ", "OM", "PA",
    "PE", "PG", "PH", "PK", "PL", "PS", "PT", "PW",
    "PY", "QA", "RO", "RS", "RU", "RW", "SA", "SB",
    "SC", "SD", "SE", "SG", "SI", "SK", "SL", "SM",
    "SN", "SO", "SR", "SS", "ST", "SV", "SY", "SZ",
    "TD", "TG", "TH", "TJ", "TL", "TM", "TN", "TO",
    "TR", "TT", "TV", "TW", "TZ", "UA", "UG", "US",
    "UY", "UZ", "VA", "VC", "VE", "VN", "VU", "WS",
    "YE", "ZA", "ZM", "ZW",

    /*
     * Regiuni și teritorii utilizate frecvent.
     */
    "AI", "AS", "AW", "BM", "BQ", "CW", "FK", "FO",
    "GF", "GG", "GI", "GL", "GP", "GU", "HK", "IM",
    "JE", "KY", "MO", "MQ", "NC", "PF", "PR", "RE",
    "SX", "VI", "VG", "XK", "YT"
];


const FALLBACK_COUNTRY_NAMES = {
    RO: "Romania",
    MD: "Moldova",
    US: "United States",
    GB: "United Kingdom",
    DE: "Germany",
    FR: "France",
    IT: "Italy",
    ES: "Spain",
    HU: "Hungary",
    TR: "Türkiye",
    JP: "Japan",
    CN: "China",
    CA: "Canada",
    AU: "Australia"
};


let currentUser = null;
let selectedCountryCode = null;
let searchTerm = "";

let authUnsubscribe = null;
let countryEventController = null;
let initializationVersion = 0;


/* ============================================================ */
/* HELPERS                                                      */
/* ============================================================ */

function getElement(id) {
    return document.getElementById(id);
}


function getTranslation(
    key,
    fallback
) {
    const translated =
        window.LanguageProvider
            ?.getText?.(key);

    if (
        !translated ||
        translated === key
    ) {
        return fallback;
    }

    return translated;
}


function getCurrentLocale() {
    const appLanguage =
        localStorage.getItem("appLang");

    if (appLanguage) {
        return appLanguage;
    }

    return (
        navigator.language ||
        "en"
    );
}


function createDisplayNames() {
    if (!Intl.DisplayNames) {
        return null;
    }

    try {
        return new Intl.DisplayNames(
            [getCurrentLocale(), "en"],
            {
                type: "region"
            }
        );
    } catch (error) {
        console.warn(
            "Country names localization is unavailable:",
            error
        );

        return null;
    }
}


function getCountryName(
    code,
    displayNames
) {
    try {
        const translated =
            displayNames?.of(code);

        if (
            translated &&
            translated !== code
        ) {
            return translated;
        }
    } catch (error) {
        // Folosim fallback-ul de mai jos.
    }

    return (
        FALLBACK_COUNTRY_NAMES[code] ||
        code
    );
}


function getCountryFlag(code) {
    if (
        !code ||
        code.length !== 2 ||
        code === "XK"
    ) {
        return code === "XK"
            ? "🇽🇰"
            : "🌍";
    }

    return code
        .toUpperCase()
        .split("")
        .map((character) =>
            String.fromCodePoint(
                127397 +
                character.charCodeAt(0)
            )
        )
        .join("");
}


function normalizeSearchValue(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(
            /[\u0300-\u036f]/g,
            ""
        )
        .toLocaleLowerCase(
            getCurrentLocale()
        )
        .trim();
}


function isSupportedCountry(code) {
    return COUNTRY_CODES.includes(
        String(code || "")
            .toUpperCase()
    );
}


function detectCountryCode() {
    const savedCode =
        localStorage.getItem(
            COUNTRY_STORAGE_KEY
        )?.toUpperCase();

    if (isSupportedCountry(savedCode)) {
        return savedCode;
    }

    try {
        const browserLocale =
            new Intl.Locale(
                navigator.language ||
                "en-US"
            );

        const browserRegion =
            browserLocale.region
                ?.toUpperCase();

        if (
            isSupportedCountry(
                browserRegion
            )
        ) {
            return browserRegion;
        }
    } catch (error) {
        console.warn(
            "Browser region detection failed:",
            error
        );
    }

    return "US";
}


function getCountries() {
    const displayNames =
        createDisplayNames();

    const collator =
        new Intl.Collator(
            getCurrentLocale(),

            {
                sensitivity: "base",
                usage: "sort"
            }
        );

    return COUNTRY_CODES
        .map((code) => ({
            code,

            name:
                getCountryName(
                    code,
                    displayNames
                ),

            flag:
                getCountryFlag(code)
        }))
        .sort((left, right) =>
            collator.compare(
                left.name,
                right.name
            )
        );
}


/* ============================================================ */
/* TRADUCERI                                                    */
/* ============================================================ */

function applyTranslations() {
    window.LanguageProvider
        ?.translatePage?.();

    document
        .querySelectorAll(
            ".country-region-settings [data-i18n-aria-label]"
        )
        .forEach((element) => {
            const key =
                element.dataset
                    .i18nAriaLabel;

            element.setAttribute(
                "aria-label",

                getTranslation(
                    key,
                    "Countries and regions"
                )
            );
        });
}


/* ============================================================ */
/* FEEDBACK                                                     */
/* ============================================================ */

function hideFeedback() {
    const feedback =
        getElement(
            "country-feedback"
        );

    if (feedback) {
        feedback.hidden =
            true;

        feedback.removeAttribute(
            "data-state"
        );
    }
}


function showSaveError() {
    const feedback =
        getElement(
            "country-feedback"
        );

    if (!feedback) {
        return;
    }

    feedback.hidden =
        false;

    feedback.dataset.state =
        "error";
}


/* ============================================================ */
/* RANDARE LISTĂ                                                */
/* ============================================================ */

function createCountryCard(country) {
    const isSelected =
        country.code ===
        selectedCountryCode;

    const item =
        document.createElement(
            "button"
        );

    item.type =
        "button";

    item.className =
        "country-region-item";

    item.dataset.countryCode =
        country.code;

    item.setAttribute(
        "role",
        "listitem"
    );

    item.setAttribute(
        "aria-pressed",
        String(isSelected)
    );

    item.classList.toggle(
        "is-selected",
        isSelected
    );


    const information =
        document.createElement(
            "span"
        );

    information.className =
        "country-region-item__information";


    const flag =
        document.createElement(
            "span"
        );

    flag.className =
        "country-region-item__flag";

    flag.setAttribute(
        "aria-hidden",
        "true"
    );

    flag.textContent =
        country.flag;


    const copy =
        document.createElement(
            "span"
        );

    copy.className =
        "country-region-item__copy";


    const name =
        document.createElement(
            "strong"
        );

    name.textContent =
        country.name;


    const code =
        document.createElement(
            "small"
        );

    const codeTemplate =
        getTranslation(
            "country_code_label",
            "Regional code: {code}"
        );

    code.textContent =
        codeTemplate.replace(
            "{code}",
            country.code
        );


    const selection =
        document.createElement(
            "span"
        );

    selection.className =
        "country-region-item__selection";

    selection.setAttribute(
        "aria-hidden",
        "true"
    );


    const check =
        document.createElement(
            "i"
        );

    check.className =
        "fa-solid fa-check";


    copy.append(
        name,
        code
    );

    information.append(
        flag,
        copy
    );

    selection.appendChild(
        check
    );

    item.append(
        information,
        selection
    );

    return item;
}


function renderCountryList({
    revealSelected = false
} = {}) {
    const list =
        getElement(
            "country-list-wrapper"
        );

    const emptyState =
        getElement(
            "country-empty-state"
        );

    if (
        !list ||
        !emptyState
    ) {
        return;
    }

    const normalizedTerm =
        normalizeSearchValue(
            searchTerm
        );

    const countries =
        getCountries()
            .filter((country) => {
                if (!normalizedTerm) {
                    return true;
                }

                return (
                    normalizeSearchValue(
                        country.name
                    ).includes(
                        normalizedTerm
                    ) ||
                    country.code
                        .toLocaleLowerCase()
                        .includes(
                            normalizedTerm
                        )
                );
            });

    const fragment =
        document.createDocumentFragment();

    countries.forEach((country) => {
        fragment.appendChild(
            createCountryCard(country)
        );
    });

    list.replaceChildren(
        fragment
    );

    const hasResults =
        countries.length > 0;

    list.hidden =
        !hasResults;

    emptyState.hidden =
        hasResults;

    if (
        revealSelected &&
        !normalizedTerm &&
        hasResults
    ) {
        window.requestAnimationFrame(() => {
            const selectedItem =
                list.querySelector(
                    ".country-region-item.is-selected"
                );

            if (selectedItem) {
                list.scrollTop =
                    Math.max(
                        0,
                        selectedItem.offsetTop -
                        list.offsetTop -
                        12
                    );
            }
        });
    }
}


/* ============================================================ */
/* SALVARE                                                      */
/* ============================================================ */

async function saveCountryToCloud(
    country
) {
    if (
        !currentUser ||
        !db
    ) {
        return;
    }

    try {
        await setDoc(
            doc(
                db,
                "user_settings",
                currentUser.uid
            ),

            {
                country:
                    country.name,

                country_code:
                    country.code,

                last_updated:
                    serverTimestamp()
            },

            {
                merge: true
            }
        );
    } catch (error) {
        console.error(
            "Country save failed:",
            error
        );

        showSaveError();
    }
}


function selectCountry(code) {
    const normalizedCode =
        String(code || "")
            .toUpperCase();

    if (
        !isSupportedCountry(
            normalizedCode
        )
    ) {
        return;
    }

    hideFeedback();

    selectedCountryCode =
        normalizedCode;

    localStorage.setItem(
        COUNTRY_STORAGE_KEY,
        normalizedCode
    );

    renderCountryList();

    const country =
        getCountries()
            .find((item) =>
                item.code ===
                normalizedCode
            );

    if (!country) {
        return;
    }

    window.dispatchEvent(
        new CustomEvent(
            "vibelink:country-changed",

            {
                detail: {
                    code:
                        country.code,

                    name:
                        country.name
                }
            }
        )
    );

    void saveCountryToCloud(
        country
    );
}


/* ============================================================ */
/* FIREBASE SYNC                                                */
/* ============================================================ */

async function syncCountryFromCloud(
    user,
    version
) {
    try {
        const snapshot =
            await getDoc(
                doc(
                    db,
                    "user_settings",
                    user.uid
                )
            );

        if (
            version !==
            initializationVersion
        ) {
            return;
        }

        if (!snapshot.exists()) {
            return;
        }

        const cloudCode =
            String(
                snapshot.data()
                    ?.country_code ||
                ""
            )
                .toUpperCase();

        if (
            !isSupportedCountry(
                cloudCode
            )
        ) {
            return;
        }

        if (
            cloudCode ===
            selectedCountryCode
        ) {
            return;
        }

        selectedCountryCode =
            cloudCode;

        localStorage.setItem(
            COUNTRY_STORAGE_KEY,
            cloudCode
        );

        renderCountryList({
            revealSelected: true
        });
    } catch (error) {
        console.error(
            "Country synchronization failed:",
            error
        );
    }
}


/* ============================================================ */
/* EVENIMENTE                                                   */
/* ============================================================ */

function bindCountryEvents() {
    countryEventController?.abort();

    countryEventController =
        new AbortController();

    const {
        signal
    } = countryEventController;

    const searchInput =
        getElement(
            "country-search-input"
        );

    const list =
        getElement(
            "country-list-wrapper"
        );

    searchInput?.addEventListener(
        "input",

        (event) => {
            searchTerm =
                event.target.value;

            renderCountryList();
        },

        {
            signal
        }
    );

    list?.addEventListener(
        "click",

        (event) => {
            const item =
                event.target.closest(
                    ".country-region-item"
                );

            if (!item) {
                return;
            }

            selectCountry(
                item.dataset.countryCode
            );
        },

        {
            signal
        }
    );
}


/* ============================================================ */
/* DESTROY                                                      */
/* ============================================================ */

export function destroyCountryRegion() {
    countryEventController?.abort();

    countryEventController =
        null;

    authUnsubscribe?.();

    authUnsubscribe =
        null;

    currentUser =
        null;

    searchTerm =
        "";

    initializationVersion += 1;
}


/* ============================================================ */
/* INIT                                                         */
/* ============================================================ */

export function initCountryRegion() {
    const root =
        document.querySelector(
            ".country-region-settings"
        );

    if (!root) {
        return;
    }

    destroyCountryRegion();

    const version =
        initializationVersion;

    selectedCountryCode =
        detectCountryCode();

    searchTerm =
        "";

    const searchInput =
        getElement(
            "country-search-input"
        );

    if (searchInput) {
        searchInput.value =
            "";
    }

    applyTranslations();
    bindCountryEvents();

    renderCountryList({
        revealSelected: true
    });

    authUnsubscribe =
        onAuthStateChanged(
            auth,

            (user) => {
                if (
                    version !==
                        initializationVersion ||
                    !root.isConnected
                ) {
                    return;
                }

                currentUser =
                    user;

                if (!user) {
                    return;
                }

                void syncCountryFromCloud(
                    user,
                    version
                );
            }
        );
}


/* ============================================================ */
/* GLOBAL EXPORTS                                               */
/* ============================================================ */

window.initCountryRegion =
    initCountryRegion;

window.destroyCountryRegion =
    destroyCountryRegion;