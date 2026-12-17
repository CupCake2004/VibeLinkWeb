/*
 * Completezi linkurile când creezi conturile oficiale.
 * Până atunci, butoanele fără link sunt ascunse (hideMissingSocialLinks).
 */
const ABOUT_SOCIAL_URLS = {
    instagram: '',
    tiktok: '',
    youtube: '',
    x: ''
};

let aboutRoot = null;
let aboutController = null;
let aboutStatusTimer = null;

function aboutTranslate(key) {
    return (
        window.LanguageProvider?.getText?.(key) ||
        key
    );
}

function translateAboutPage() {
    window.LanguageProvider?.translatePage?.();

    aboutRoot
        ?.querySelectorAll('[data-i18n-aria-label]')
        .forEach((element) => {
            element.setAttribute(
                'aria-label',
                aboutTranslate(
                    element.dataset.i18nAriaLabel
                )
            );
        });
}

function showAboutStatus(key) {
    const status = aboutRoot?.querySelector(
        '#about-social-status'
    );

    if (!status) {
        return;
    }

    if (aboutStatusTimer) {
        window.clearTimeout(
            aboutStatusTimer
        );
    }

    status.textContent = aboutTranslate(key);

    aboutStatusTimer = window.setTimeout(() => {
        status.textContent = '';
        aboutStatusTimer = null;
    }, 3500);
}

function openSocialLink(network) {
    const url = ABOUT_SOCIAL_URLS[network];

    if (!url) {
        showAboutStatus(
            'about_social_coming_soon'
        );
        return;
    }

    let parsedUrl;

    try {
        parsedUrl = new URL(url);
    } catch {
        showAboutStatus(
            'about_social_link_error'
        );
        return;
    }

    if (
        !['https:', 'http:'].includes(
            parsedUrl.protocol
        )
    ) {
        showAboutStatus(
            'about_social_link_error'
        );
        return;
    }

    window.open(
        parsedUrl.href,
        '_blank',
        'noopener,noreferrer'
    );
}

function handleAboutClick(event) {
    const socialButton = event.target.closest(
        '[data-social]'
    );

    if (socialButton) {
        openSocialLink(
            socialButton.dataset.social
        );
    }
}

function destroyAboutApp() {
    aboutController?.abort();
    aboutController = null;

    if (aboutStatusTimer) {
        window.clearTimeout(
            aboutStatusTimer
        );
    }

    aboutStatusTimer = null;

    aboutRoot?.removeAttribute(
        'data-ready'
    );

    aboutRoot = null;
}

// A social button is shown only once its official link exists: no "coming soon" buttons.
function hideMissingSocialLinks(root) {
    let visible = 0;

    root.querySelectorAll('[data-social]').forEach((button) => {
        const hasLink = Boolean(ABOUT_SOCIAL_URLS[button.dataset.social]);
        button.hidden = !hasLink;
        button.style.display = hasLink ? '' : 'none';
        visible += hasLink ? 1 : 0;
    });

    root.querySelectorAll('.about-links, #about-social-status').forEach((element) => {
        element.hidden = visible === 0;
        element.style.display = visible === 0 ? 'none' : '';
    });
}

function initAboutApp() {
    const root = document.getElementById(
        'about-app'
    );

    if (
        !root ||
        root.dataset.ready === 'true'
    ) {
        return;
    }

    aboutRoot = root;
    aboutRoot.dataset.ready = 'true';

    aboutController =
        new AbortController();

    translateAboutPage();
    hideMissingSocialLinks(aboutRoot);

    aboutRoot.addEventListener(
        'click',
        handleAboutClick,
        {
            signal: aboutController.signal
        }
    );
}

window.initAboutApp = initAboutApp;
window.destroyAboutApp = destroyAboutApp;

if (document.getElementById('about-app')) {
    initAboutApp();
}