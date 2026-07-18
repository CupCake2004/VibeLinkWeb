const APP_UPDATES = [
    {
        version: '1.0.0 Beta',
        dateKey: 'update_date_launch',
        titleKey: 'update_title_launch',
        introKey: 'update_intro_launch',
        latest: true,
        changes: [
            {
                icon: 'fa-solid fa-flag',
                textKey: 'update_msg_welcome'
            },
            {
                icon: 'fa-solid fa-code-branch',
                textKey: 'update_msg_beta'
            }
        ]
    }
];

let updatesRoot = null;
let updatesController = null;

function updatesTranslate(key) {
    return (
        window.LanguageProvider?.getText?.(key) ||
        key
    );
}

function translateUpdatesPage() {
    window.LanguageProvider?.translatePage?.();

    updatesRoot
        ?.querySelectorAll('[data-i18n-aria-label]')
        .forEach((element) => {
            element.setAttribute(
                'aria-label',
                updatesTranslate(
                    element.dataset.i18nAriaLabel
                )
            );
        });
}

function createTranslatedElement(
    tag,
    key,
    className = ''
) {
    const element =
        document.createElement(tag);

    if (className) {
        element.className = className;
    }

    element.dataset.i18n = key;
    element.textContent =
        updatesTranslate(key);

    return element;
}

function createUpdateRelease(update) {
    const article =
        document.createElement('article');

    const top =
        document.createElement('div');

    const identity =
        document.createElement('div');

    const version =
        document.createElement('span');

    const date = createTranslatedElement(
        'time',
        update.dateKey,
        'updates-date'
    );

    const title = createTranslatedElement(
        'h3',
        update.titleKey,
        'updates-release__title'
    );

    const intro = createTranslatedElement(
        'p',
        update.introKey,
        'updates-release__intro'
    );

    const changesLabel =
        createTranslatedElement(
            'span',
            'updates_changes_label',
            'updates-changes-label'
        );

    const list =
        document.createElement('ul');

    article.className =
        'updates-release';

    top.className =
        'updates-release__top';

    identity.className =
        'updates-release__identity';

    version.className =
        'updates-version';

    version.textContent =
        update.version;

    list.className =
        'updates-list';

    identity.appendChild(version);

    if (update.latest) {
        const latest =
            createTranslatedElement(
                'span',
                'updates_latest',
                'updates-latest'
            );

        const latestIcon =
            document.createElement('i');

        latestIcon.className =
            'fa-solid fa-star';

        latestIcon.setAttribute(
            'aria-hidden',
            'true'
        );

        latest.prepend(latestIcon);
        identity.appendChild(latest);
    }

    update.changes.forEach((change) => {
        const item =
            document.createElement('li');

        const iconBox =
            document.createElement('span');

        const icon =
            document.createElement('i');

        const text =
            createTranslatedElement(
                'span',
                change.textKey
            );

        iconBox.className =
            'updates-change-icon';

        iconBox.setAttribute(
            'aria-hidden',
            'true'
        );

        icon.className =
            change.icon;

        iconBox.appendChild(icon);

        item.append(
            iconBox,
            text
        );

        list.appendChild(item);
    });

    top.append(
        identity,
        date
    );

    article.append(
        top,
        title,
        intro,
        changesLabel,
        list
    );

    return article;
}

function renderAppUpdates() {
    const timeline =
        updatesRoot?.querySelector(
            '#updates-timeline'
        );

    if (!timeline) {
        return;
    }

    timeline.replaceChildren();

    if (!APP_UPDATES.length) {
        const state =
            document.createElement('div');

        const icon =
            document.createElement('i');

        icon.className =
            'fa-solid fa-clock-rotate-left';

        state.className =
            'updates-state';

        state.append(
            icon,
            createTranslatedElement(
                'h3',
                'updates_empty_title'
            ),
            createTranslatedElement(
                'p',
                'updates_empty_description'
            )
        );

        timeline.appendChild(state);
        translateUpdatesPage();
        return;
    }

    APP_UPDATES.forEach((update) => {
        timeline.appendChild(
            createUpdateRelease(update)
        );
    });

    translateUpdatesPage();
}

function handleUpdatesClick(event) {
    if (
        !event.target.closest(
            '#updates-back-button'
        )
    ) {
        return;
    }

    window.switchTab?.(
        event,
        'edit-profile'
    );

    window.loadContent?.(
        'edit-profile'
    );
}

function destroyAppUpdates() {
    updatesController?.abort();
    updatesController = null;

    updatesRoot?.removeAttribute(
        'data-ready'
    );

    updatesRoot = null;
}

function initAppUpdates(
    containerId = 'app-updates'
) {
    const root =
        document.getElementById(
            containerId
        );

    if (
        !root ||
        root.dataset.ready === 'true'
    ) {
        return;
    }

    updatesRoot = root;
    updatesRoot.dataset.ready = 'true';

    updatesController =
        new AbortController();

    renderAppUpdates();

    updatesRoot.addEventListener(
        'click',
        handleUpdatesClick,
        {
            signal:
                updatesController.signal
        }
    );
}

window.initAppUpdates = initAppUpdates;
window.destroyAppUpdates = destroyAppUpdates;

if (
    document.getElementById(
        'app-updates'
    )
) {
    initAppUpdates();
}