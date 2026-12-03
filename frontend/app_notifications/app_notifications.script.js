import { auth, db } from '../login/firebase-config.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';
import { collection, onSnapshot, orderBy, query, where, writeBatch } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

const LOAD_TIMEOUT_MS = 10000;
const WRITE_BATCH_LIMIT = 500;
const icons = new Map([
    ['like', 'fa-heart'],
    ['comment', 'fa-comment'],
    ['system', 'fa-circle-exclamation']
]);

let disposeNotifications;

function renderState(container, iconName, key, fallback) {
    const state = document.createElement('div');
    state.className = 'empty-state-dropdown';
    const icon = document.createElement('i');
    icon.className = `fa-solid ${iconName}`;
    icon.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('p');
    copy.dataset.i18n = key;
    copy.textContent = window.LanguageProvider?.getText?.(key) || fallback;
    state.append(icon, copy);
    container.replaceChildren(state);
}

function renderNotification(snapshot) {
    const data = snapshot.data();
    const row = document.createElement('article');
    row.className = 'notification-dropdown-item';
    row.classList.toggle('is-unread', !data.read);
    const icon = document.createElement('i');
    icon.className = `fa-solid ${icons.get(data.type) || 'fa-bell'}`;
    icon.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('div');
    const title = document.createElement('h4');
    title.textContent = data.title ?? '';
    const body = document.createElement('p');
    body.textContent = data.body ?? '';
    copy.append(title, body);
    row.append(icon, copy);
    return row;
}

window.destroy_notif = () => {
    disposeNotifications?.();
    disposeNotifications = null;
};

window.init_notif = () => {
    window.destroy_notif();
    const container = document.getElementById('notifications-container');
    const markRead = document.getElementById('mark-all-read-btn');
    const writeError = document.getElementById('notifications-write-error');
    if (!container || !markRead || !writeError) return;

    const events = new AbortController();
    let stopSnapshot;
    let waitTimer;
    let unread = [];
    let markingRead = false;
    let revision = 0;

    const updateButton = () => { markRead.disabled = markingRead || !unread.length; };
    const showLoadError = () => {
        container.setAttribute('aria-busy', 'false');
        renderState(container, 'fa-triangle-exclamation', 'notif_error', 'Error loading notifications.');
    };
    const stopCurrentWatch = () => {
        revision += 1;
        window.clearTimeout(waitTimer);
        stopSnapshot?.();
        stopSnapshot = null;
        unread = [];
        markingRead = false;
        writeError.hidden = true;
        updateButton();
    };

    container.setAttribute('aria-busy', 'true');
    waitTimer = window.setTimeout(showLoadError, LOAD_TIMEOUT_MS);

    const stopAuth = onAuthStateChanged(auth, (user) => {
        stopCurrentWatch();
        if (!user) {
            container.setAttribute('aria-busy', 'false');
            renderState(container, 'fa-envelope-open', 'notif_empty', 'You have no new notifications at the moment.');
            return;
        }

        const watchRevision = revision;
        container.setAttribute('aria-busy', 'true');
        renderState(container, 'fa-circle-notch fa-spin', 'notif_searching', 'Searching for notifications…');
        waitTimer = window.setTimeout(showLoadError, LOAD_TIMEOUT_MS);
        const notifications = query(collection(db, 'notifications'), where('userId', '==', user.uid), orderBy('timestamp', 'desc'));
        stopSnapshot = onSnapshot(notifications, { includeMetadataChanges: true }, (snapshot) => {
            if (watchRevision !== revision) return;
            if (snapshot.empty && snapshot.metadata.fromCache) return;
            window.clearTimeout(waitTimer);
            container.setAttribute('aria-busy', 'false');
            unread = snapshot.docs.filter((item) => !item.data().read).map((item) => item.ref);
            updateButton();
            if (snapshot.empty) {
                renderState(container, 'fa-envelope-open', 'notif_empty', 'You have no new notifications at the moment.');
                return;
            }
            container.replaceChildren(...snapshot.docs.map(renderNotification));
        }, (error) => {
            if (watchRevision !== revision) return;
            window.clearTimeout(waitTimer);
            unread = [];
            updateButton();
            showLoadError();
            console.error('Notifications could not be loaded:', error);
        });
    });

    markRead.addEventListener('click', async () => {
        if (markingRead || !unread.length) return;
        const markingRevision = revision;
        const pending = unread.slice();
        markingRead = true;
        writeError.hidden = true;
        updateButton();

        try {
            for (let start = 0; start < pending.length && markingRevision === revision; start += WRITE_BATCH_LIMIT) {
                const batch = writeBatch(db);
                const next = pending.slice(start, start + WRITE_BATCH_LIMIT);
                next.forEach((ref) => batch.update(ref, { read: true }));
                await batch.commit();
            }
        } catch (error) {
            console.error('Notifications could not be marked as read:', error);
            if (markingRevision === revision) writeError.hidden = false;
        } finally {
            if (markingRevision === revision) {
                markingRead = false;
                updateButton();
            }
        }
    }, { signal: events.signal });

    disposeNotifications = () => {
        events.abort();
        stopAuth();
        stopCurrentWatch();
    };
};
