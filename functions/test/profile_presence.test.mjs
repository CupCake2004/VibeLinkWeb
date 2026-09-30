import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const presenceSource = read('frontend/profile_presence.runtime.js').replaceAll('export ', '');
const avatarSource = read('frontend/profile_avatar.runtime.js').replaceAll('export ', '')
    .replaceAll('import.meta.url', JSON.stringify('https://vibelink.test/profile_avatar.runtime.js'));
const profileSource = read('frontend/profil/profil.script.js');
const menuSource = read('frontend/app_profile/app_profile.script.js').replace(/^import\s[\s\S]*?;\s*/gm, '');

function element(attributes = {}) {
    const attrs = new Map(Object.entries(attributes));
    const classes = new Set();
    const events = new Map();
    const node = {
        style: {}, dataset: {}, hidden: false, disabled: false, textContent: '',
        isConnected: true, complete: false, naturalWidth: 0,
        classList: { add: value => classes.add(value), remove: value => classes.delete(value), contains: value => classes.has(value) },
        getAttribute: key => attrs.get(key) ?? null,
        setAttribute: (key, value) => attrs.set(key, value),
        removeAttribute: key => attrs.delete(key),
        querySelector: () => null,
        addEventListener(name, listener, options) {
            const callbacks = events.get(name) || [];
            callbacks.push(listener); events.set(name, callbacks);
            options?.signal?.addEventListener('abort', () => {
                const index = callbacks.indexOf(listener);
                if (index >= 0) callbacks.splice(index, 1);
            });
        },
        async click() {
            if (!node.disabled) for (const listener of [...(events.get('click') || [])]) await listener({ stopPropagation() {} });
        },
    };
    Object.defineProperty(node, 'src', { get: () => attrs.get('src'), set: value => {
        attrs.set('src', value); node.complete = false; node.naturalWidth = 0;
    } });
    return node;
}

function helpers(document, window = {}) {
    return runInNewContext(`${presenceSource}\n${avatarSource}\n({ getProfileStatusPresentation, renderProfilePresence, setProfileAvatarSource });`, { document, window, URL });
}

test('presence is symbol-only next to the name and Profile has no redundant title', () => {
    const html = read('frontend/profil/profil.html');
    const css = read('frontend/profil/profil.style.css');
    assert.match(html, /profile-identity-heading[\s\S]*id="display-name"[\s\S]*id="profile-presence-badge"/);
    assert.doesNotMatch(html.match(/profile-avatar-column[\s\S]*?profile-identity-column/)[0], /profile-presence-dot/);
    assert.doesNotMatch(html, /profile-connections-note|profile-connections-count|connections in your network/);
    assert.doesNotMatch(html, /data-presence-label|profile-page-title|My profile/);
    assert.match(html, /main class="profile-dashboard" aria-labelledby="display-name"/);
    assert.match(css, /data-status="dnd"[^}]+background:\s*#FF3B30/);
    assert.match(css, /data-status="offline"[^}]+background:\s*transparent/);
    assert.match(profileSource, /renderProfilePresence\(document\.getElementById\("profile-presence-badge"\), data\.activeStatus\)/);
});

test('presence labels support all saved values, localization and loading reset', () => {
    const text = element();
    const badge = element(); badge.querySelector = () => text;
    const ui = helpers({}, { LanguageProvider: { getText: key => key === 'status_dnd' ? 'Nu deranja' : key } });
    for (const [status, expected] of [['online', 'Online'], ['dnd', 'Nu deranja'], ['offline', 'Offline']]) {
        ui.renderProfilePresence(badge, status);
        assert.equal(badge.dataset.status, status);
        assert.equal(text.textContent, '');
        assert.equal(badge.getAttribute('aria-label'), expected);
        assert.equal(badge.hidden, false);
    }
    ui.renderProfilePresence(badge, null);
    assert.equal(badge.hidden, true);
    ui.renderProfilePresence(badge, 'legacy-invalid');
    assert.equal(badge.dataset.status, 'online');
});

test('broken saved photos fall back to account photo then canonical default, without loops', () => {
    const image = element();
    const ui = helpers({ baseURI: 'https://vibelink.test/app/app.html' });
    ui.setProfileAvatarSource(image, 'https://storage.test/deleted.webp', 'https://account.test/photo.jpg');
    assert.equal(image.src, 'https://storage.test/deleted.webp');
    image.onerror();
    assert.equal(image.src, 'https://account.test/photo.jpg');
    image.onerror();
    assert.equal(image.src, 'https://vibelink.test/assets/default_avatar.png');
    image.onload();
    assert.equal(image.classList.contains('loaded'), true);
    image.onerror();
    assert.equal(image.onerror, null);
});

test('legacy/default/unsafe URLs and already cached avatars are handled safely', () => {
    const image = element({ src: 'https://account.test/photo.jpg' });
    image.complete = true; image.naturalWidth = 80;
    const ui = helpers({ baseURI: 'https://vibelink.test/app/app.html' });
    ui.setProfileAvatarSource(image, '../assets/default_profile_pic.png', 'javascript:alert(1)', image.src);
    assert.equal(image.src, 'https://account.test/photo.jpg');
    assert.equal(image.style.display, 'block');
    ui.setProfileAvatarSource(image, '', '../assets/default_avatar.png');
    assert.equal(image.src, 'https://vibelink.test/assets/default_avatar.png');
    image.complete = true; image.naturalWidth = 0;
    ui.setProfileAvatarSource(image);
    assert.equal(image.onerror, null);
});

function menuHarness() {
    const ids = new Map(['dropdown-profile-avatar', 'dropdown-profile-name', 'current-status-text',
        'profile-status-feedback', 'profile-main-menu', 'profile-status-menu', 'btn-open-status', 'btn-back-main',
        'profile-presence-badge'].map(id => [id, element()]));
    const label = element();
    ids.get('profile-presence-badge').querySelector = () => label;
    const dot = element();
    const options = ['online', 'dnd', 'offline'].map(status => element({ 'data-status': status }));
    const document = {
        baseURI: 'https://vibelink.test/app/app.html',
        getElementById: id => ids.get(id) || null,
        querySelector: selector => selector === '#current-status-badge .status-dot' ? dot : null,
        querySelectorAll: selector => selector === '.status-option' ? options : [],
    };
    const auth = { currentUser: { uid: 'owner', isAnonymous: true, displayName: 'Alex', photoURL: 'https://account.test/photo.jpg' } };
    const window = { setTimeout() {} };
    const ui = helpers(document, window);
    let data = { name: 'Alex', activeStatus: 'online', photoUrl: 'https://storage.test/avatar.webp' };
    const subscriptions = new Set();
    const authCallbacks = new Set();
    let rejectWrite = false;
    const writes = [];
    const snapshot = () => ({ exists: () => true, data: () => data });
    const context = {
        window, document, auth, db: {}, ...ui, AbortController, Set,
        console: { error() {}, warn() {} },
        doc: (_db, collection, uid) => ({ collection, uid }),
        onAuthStateChanged: (_auth, callback) => { authCallbacks.add(callback); return () => authCallbacks.delete(callback); },
        onSnapshot: (ref, callback) => {
            const subscription = { ref, callback }; subscriptions.add(subscription);
            callback(snapshot()); return () => subscriptions.delete(subscription);
        },
        setDoc: async (ref, patch, config) => {
            if (rejectWrite) throw new Error('permission-denied');
            writes.push({ ref, patch, config }); data = { ...data, ...patch };
            for (const subscription of subscriptions) subscription.callback(snapshot());
        },
        activeProfileUserId: null, profileUnsubscribe: null, usernameRepairAttempts: new Set(),
        stopProfileListener: () => context.profileUnsubscribe?.(),
        listenToProfileStats() {}, listenToConnections() {}, configureProfileOptions() {},
        resolveOwnerProfile: value => value, getAuthFallbackProfile: () => ({ activeStatus: 'online' }),
        updateAvatarVisuals() {}, forceProfileLayoutRefresh() {},
    };
    const updateStart = profileSource.indexOf('function updateUI(');
    const updateEnd = profileSource.indexOf('function configureProfileOptions(', updateStart);
    const listenStart = profileSource.indexOf('function startRealTimeListener(');
    const listenEnd = profileSource.indexOf('window.initProfileView', listenStart);
    runInNewContext(`${profileSource.slice(updateStart, updateEnd)}\n${profileSource.slice(listenStart, listenEnd)}\nstartRealTimeListener(auth.currentUser);\n${menuSource}`, context);
    for (const callback of authCallbacks) callback(auth.currentUser);
    return { window, options, ids, label, dot, writes, subscriptions, authCallbacks,
        failWrites: () => { rejectWrite = true; } };
}

test('actual menu save and actual Profile snapshot update DND/offline, persist across reopen and clean up', async () => {
    const harness = menuHarness();
    await harness.options[1].click();
    assert.equal(harness.ids.get('profile-presence-badge').dataset.status, 'dnd');
    assert.equal(harness.ids.get('profile-presence-badge').getAttribute('aria-label'), 'Do Not Disturb');
    assert.equal(harness.label.textContent, '');
    assert.equal(harness.dot.style.backgroundColor, '#FF3B30');
    assert.equal(harness.writes.length, 1);
    assert.equal(harness.writes[0].ref.collection, 'users_profile');
    assert.equal(harness.writes[0].patch.activeStatus, 'dnd');
    assert.equal(harness.writes[0].config.merge, true);
    harness.window.destroy_profile();
    assert.equal(harness.subscriptions.size, 1); // The dashboard remains subscribed.
    assert.equal(harness.authCallbacks.size, 0);
    harness.window.init_profile();
    for (const callback of harness.authCallbacks) callback({ uid: 'owner', isAnonymous: true });
    assert.equal(harness.ids.get('current-status-text').innerText, 'Do Not Disturb');
    await harness.options[2].click();
    assert.equal(harness.writes.length, 2); // Re-init did not duplicate click handlers.
    assert.equal(harness.ids.get('profile-presence-badge').dataset.status, 'offline');
    assert.equal(harness.ids.get('dropdown-profile-avatar').src, 'https://storage.test/avatar.webp');
});

test('failed status writes restore the prior selection and show an error', async () => {
    const harness = menuHarness();
    harness.failWrites();
    await harness.options[1].click();
    assert.equal(harness.ids.get('current-status-text').innerText, 'Online');
    assert.equal(harness.ids.get('profile-presence-badge').dataset.status, 'online');
    assert.equal(harness.ids.get('profile-status-feedback').hidden, false);
    assert.match(harness.ids.get('profile-status-feedback').textContent, /Could not save status/);
    assert.equal(harness.options.every(option => !option.disabled), true);
});

function notificationHarness() {
    const source = read('frontend/notifications/notification_runtime.script.js')
        .replace(/^import\s[\s\S]*?;\s*/gm, '')
        .replace(/initNotificationRuntime\(\);\s*$/, '');
    const subscriptions = new Set();
    const events = [];
    const resumed = [];
    const window = { dispatchEvent: event => events.push(event) };
    const runtime = runInNewContext(`${source}\n({ canDeliver, notify, applyPolicy, destroyNotificationRuntime,
        setUser(user) { currentUser = user; watchUserPresence(user); },
        setPending(detail) { pendingDailyLimit = detail; },
        stubReminder() { deliverDailyLimit = detail => { resumed.push(detail); pendingDailyLimit = null; }; }
    });`, {
        window, auth: {}, db: {}, resumed,
        console: { error() {} },
        doc: (_db, collection, uid) => ({ collection, uid }),
        onSnapshot: (ref, callback) => {
            const subscription = { ref, callback }; subscriptions.add(subscription);
            return () => subscriptions.delete(subscription);
        },
        CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    });
    return { runtime, subscriptions, events, resumed,
        emit: (status, exists = true) => {
            for (const subscription of subscriptions) subscription.callback({ exists: () => exists, data: () => ({ activeStatus: status }) });
        } };
}

test('DND actually suppresses ordinary toast/browser/vibration delivery but never critical/security alerts', () => {
    const { runtime, subscriptions, emit, events } = notificationHarness();
    runtime.setUser({ uid: 'owner' });
    assert.equal([...subscriptions][0].ref.collection, 'users_profile');
    emit('dnd');
    for (const category of ['messages', 'comments', 'connections', 'timeReminders', 'productUpdates']) {
        assert.equal(runtime.canDeliver(category).allowed, false);
        assert.equal(runtime.canDeliver(category).reason, 'do-not-disturb');
    }
    assert.equal(runtime.notify({ category: 'messages', body: 'Test' }).delivered, false);
    assert.equal(events[0].type, 'vibelink:notification-suppressed');
    assert.equal(runtime.canDeliver('security').allowed, true);
    assert.equal(runtime.canDeliver('messages', { critical: true }).allowed, true);
    emit('online');
    assert.equal(runtime.canDeliver('messages').allowed, true);
    emit('offline');
    assert.equal(runtime.canDeliver('messages').allowed, true);
    runtime.applyPolicy({ messages: false });
    emit('dnd'); emit('online');
    assert.equal(runtime.canDeliver('messages').reason, 'category-disabled');
    runtime.destroyNotificationRuntime();
    assert.equal(subscriptions.size, 0);
});

test('pending time reminders resume only after DND ends and existing quiet/sleep preferences allow it', () => {
    const { runtime, emit, resumed } = notificationHarness();
    runtime.stubReminder();
    runtime.setUser({ uid: 'owner' }); emit('dnd');
    runtime.setPending({ limitMinutes: 30 });
    runtime.applyPolicy({ sleepModeEnabled: false });
    assert.equal(resumed.length, 0);
    emit('dnd'); assert.equal(resumed.length, 0);
    runtime.applyPolicy({ sleepModeEnabled: true });
    emit('online'); assert.equal(resumed.length, 0);
    runtime.applyPolicy({ sleepModeEnabled: false });
    assert.equal(resumed.length, 1);
    runtime.setUser(null);
    assert.equal(runtime.canDeliver('messages').allowed, true);
});
