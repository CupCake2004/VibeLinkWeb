import "../../advanced_settings_placeholder.script.js";

import {
    auth,
    db
} from '../../../login/firebase-config.js';

import {
    collection,
    deleteDoc,
    doc,
    getDocs,
    limit,
    onSnapshot,
    query,
    where,
    writeBatch
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';


const HISTORY_COLLECTION = 'search_history_entries';
const HISTORY_PAGE_LIMIT = 100;
const DELETE_BATCH_LIMIT = 400;

const SearchHistoryPage = {
    root: null,
    user: null,
    entries: [],
    events: null,
    unsubscribeAuth: null,
    unsubscribeHistory: null,
    toastTimer: null,
    confirmTrigger: null,

    element(id) {
        return document.getElementById(id);
    },

    text(key, fallback = '') {
        const translated = window.LanguageProvider?.getText?.(key);
        return translated && translated !== key
            ? translated
            : (fallback || key);
    },

    translate() {
        window.LanguageProvider?.translatePage?.();

        this.root
            ?.querySelectorAll('[data-i18n-aria-label]')
            .forEach((element) => {
                element.setAttribute(
                    'aria-label',
                    this.text(element.dataset.i18nAriaLabel)
                );
            });

        if (this.entries.length) {
            this.renderEntries();
        }
    },

    toDate(value) {
        if (!value) return null;
        if (typeof value.toDate === 'function') return value.toDate();
        const parsed = new Date(value);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    },

    isExpired(entry) {
        const expiresAt = this.toDate(entry.expiresAt);
        return Boolean(expiresAt && expiresAt.getTime() <= Date.now());
    },

    formatDate(value) {
        const date = this.toDate(value);
        if (!date) return this.text('search_history_date_unknown', 'Unknown date');

        const language =
            window.LanguageProvider?.currentLang ||
            document.documentElement.lang ||
            'en';

        try {
            return new Intl.DateTimeFormat(language, {
                dateStyle: 'medium',
                timeStyle: 'short'
            }).format(date);
        } catch {
            return date.toLocaleString();
        }
    },

    setView(state) {
        const content = this.element('search-history-content');
        const views = {
            loading: this.element('search-history-loading'),
            empty: this.element('search-history-empty'),
            error: this.element('search-history-error'),
            list: this.element('search-history-list')
        };

        Object.entries(views).forEach(([name, element]) => {
            if (element) element.hidden = name !== state;
        });

        if (content) {
            content.setAttribute('aria-busy', String(state === 'loading'));
        }
    },

    setTooltipOpen(open) {
        const wrapper = this.root?.querySelector('.search-history__info');
        const button = this.element('search-history-info');
        if (!wrapper || !button) return;
        wrapper.classList.toggle('is-open', open);
        button.setAttribute('aria-expanded', String(open));
    },

    showToast(state, key) {
        this.clearToast();

        const region = document.createElement('div');
        const toast = document.createElement('div');
        const iconBox = document.createElement('span');
        const icon = document.createElement('i');
        const message = document.createElement('span');

        region.className = 'search-history__toast-region';
        region.dataset.settingsToastOwner = 'settings-subpage-content';
        region.setAttribute('aria-live', 'polite');
        region.setAttribute('aria-atomic', 'true');

        toast.className = 'search-history__toast';
        toast.dataset.state = state;
        toast.setAttribute('role', state === 'error' ? 'alert' : 'status');

        iconBox.className = 'search-history__toast-icon';
        iconBox.setAttribute('aria-hidden', 'true');
        icon.className = state === 'error'
            ? 'fa-solid fa-circle-exclamation'
            : 'fa-solid fa-circle-check';
        iconBox.append(icon);

        message.className = 'search-history__toast-message';
        message.textContent = this.text(key);
        toast.append(iconBox, message);
        region.append(toast);
        document.body.append(region);

        this.toastTimer = window.setTimeout(() => this.clearToast(), 4500);
    },

    clearToast() {
        if (this.toastTimer) {
            window.clearTimeout(this.toastTimer);
            this.toastTimer = null;
        }
        document.querySelector('.search-history__toast-region')?.remove();
    },

    createEntry(entry, index) {
        const item = document.createElement('li');
        const marker = document.createElement('span');
        const copy = document.createElement('span');
        const term = document.createElement('strong');
        const meta = document.createElement('span');
        const categoryLabel = document.createElement('span');
        const searchedAt = document.createElement('time');
        const remove = document.createElement('button');
        const removeIcon = document.createElement('i');

        item.className = 'search-history__item';
        item.dataset.entryId = entry.id;

        marker.className = 'search-history__item-marker';
        marker.setAttribute('aria-hidden', 'true');
        marker.textContent = String(index + 1).padStart(2, '0');

        copy.className = 'search-history__item-copy';
        term.textContent = entry.query;

        const category = this.text(
            entry.category === 'app'
                ? 'search_history_category_app'
                : 'search_history_category_people'
        );

        meta.className = 'search-history__item-meta';
        categoryLabel.className = 'search-history__item-category';
        categoryLabel.textContent = category;
        searchedAt.className = 'search-history__item-date';
        searchedAt.textContent = this.formatDate(entry.searchedAt);
        const date = this.toDate(entry.searchedAt);
        if (date) searchedAt.dateTime = date.toISOString();
        meta.append(categoryLabel, searchedAt);
        copy.append(term, meta);

        remove.className = 'search-history__remove';
        remove.type = 'button';
        remove.dataset.searchHistoryRemove = entry.id;
        remove.setAttribute(
            'aria-label',
            this.text('search_history_remove_aria', 'Remove search')
                .replace('{query}', entry.query)
        );
        removeIcon.className = 'fa-regular fa-trash-can';
        removeIcon.setAttribute('aria-hidden', 'true');
        remove.append(removeIcon);

        item.append(marker, copy, remove);
        return item;
    },

    renderEntries() {
        const list = this.element('search-history-list');
        const clearAll = this.element('search-history-clear-all');
        if (!list || !clearAll) return;

        const activeEntries = this.entries
            .filter((entry) => !this.isExpired(entry))
            .sort((left, right) => (
                (this.toDate(right.searchedAt)?.getTime() || 0) -
                (this.toDate(left.searchedAt)?.getTime() || 0)
            ))
            .slice(0, HISTORY_PAGE_LIMIT);

        this.entries = activeEntries;
        clearAll.disabled = activeEntries.length === 0;

        if (!activeEntries.length) {
            list.replaceChildren();
            this.setView('empty');
            return;
        }

        list.replaceChildren(...activeEntries.map((entry, index) => this.createEntry(entry, index)));
        this.setView('list');
    },

    watchHistory(user) {
        this.unsubscribeHistory?.();
        this.unsubscribeHistory = null;
        this.entries = [];

        if (!user || user.isAnonymous) {
            this.setView('empty');
            return;
        }

        this.setView('loading');

        const historyQuery = query(
            collection(db, HISTORY_COLLECTION),
            where('uid', '==', user.uid),
            limit(HISTORY_PAGE_LIMIT)
        );

        this.unsubscribeHistory = onSnapshot(
            historyQuery,
            (snapshot) => {
                this.entries = snapshot.docs.map((entry) => ({
                    id: entry.id,
                    ...entry.data()
                }));
                this.renderEntries();
            },
            (error) => {
                console.error('Search history could not be loaded:', error);
                this.entries = [];
                this.element('search-history-clear-all').disabled = true;
                this.setView('error');
            }
        );
    },

    retry() {
        if (this.user) this.watchHistory(this.user);
    },

    async removeEntry(entryId) {
        if (!this.user || !entryId) return;
        const item = this.root?.querySelector(`[data-entry-id="${CSS.escape(entryId)}"]`);
        item?.classList.add('is-deleting');

        try {
            await deleteDoc(doc(db, HISTORY_COLLECTION, entryId));
            this.showToast('success', 'search_history_removed_toast');
        } catch (error) {
            console.error('Search history entry could not be removed:', error);
            item?.classList.remove('is-deleting');
            this.showToast('error', 'search_history_remove_error');
        }
    },

    openConfirm(trigger) {
        const modal = this.element('search-history-confirm');
        if (!modal || !this.entries.length) return;
        this.confirmTrigger = trigger || null;
        modal.hidden = false;
        this.element('search-history-confirm-clear')?.focus({ preventScroll: true });
    },

    closeConfirm() {
        const modal = this.element('search-history-confirm');
        if (!modal || modal.hidden) return;
        modal.hidden = true;
        this.confirmTrigger?.focus?.({ preventScroll: true });
        this.confirmTrigger = null;
    },

    async clearAll() {
        if (!this.user || this.user.isAnonymous) return;
        const button = this.element('search-history-confirm-clear');
        if (button) button.disabled = true;

        try {
            let removed = 0;
            let hasMore = true;

            while (hasMore) {
                const snapshot = await getDocs(query(
                    collection(db, HISTORY_COLLECTION),
                    where('uid', '==', this.user.uid),
                    limit(DELETE_BATCH_LIMIT)
                ));

                if (snapshot.empty) break;

                const batch = writeBatch(db);
                snapshot.docs.forEach((entry) => batch.delete(entry.ref));
                await batch.commit();
                removed += snapshot.size;
                hasMore = snapshot.size === DELETE_BATCH_LIMIT;
            }

            this.closeConfirm();
            this.showToast(
                'success',
                removed
                    ? 'search_history_cleared_toast'
                    : 'search_history_already_empty_toast'
            );
        } catch (error) {
            console.error('Search history could not be cleared:', error);
            this.closeConfirm();
            this.showToast('error', 'search_history_clear_error');
        } finally {
            if (button) button.disabled = false;
        }
    },

    bindEvents() {
        const signal = this.events.signal;
        const infoButton = this.element('search-history-info');
        const infoWrapper = this.root.querySelector('.search-history__info');

        this.root.addEventListener('click', (event) => {
            const remove = event.target.closest('[data-search-history-remove]');
            if (remove) {
                this.removeEntry(remove.dataset.searchHistoryRemove);
                return;
            }

            if (event.target.closest('#search-history-clear-all')) {
                this.openConfirm(event.target.closest('#search-history-clear-all'));
                return;
            }

            if (event.target.closest('#search-history-retry')) {
                this.retry();
                return;
            }

            if (event.target.closest('#search-history-info')) {
                event.stopPropagation();
                this.setTooltipOpen(!infoWrapper.classList.contains('is-open'));
                return;
            }

            if (event.target.closest('[data-search-history-cancel]')) {
                this.closeConfirm();
                return;
            }

            if (event.target.closest('#search-history-confirm-clear')) {
                this.clearAll();
            }
        }, { signal });

        infoWrapper.addEventListener('focusout', (event) => {
            if (!infoWrapper.contains(event.relatedTarget)) this.setTooltipOpen(false);
        }, { signal });

        document.addEventListener('click', (event) => {
            if (!infoWrapper.contains(event.target)) this.setTooltipOpen(false);
        }, { signal });

        document.addEventListener('keydown', (event) => {
            if (event.key !== 'Escape') return;
            const modal = this.element('search-history-confirm');
            if (modal && !modal.hidden) {
                this.closeConfirm();
                return;
            }
            if (infoWrapper.classList.contains('is-open')) {
                this.setTooltipOpen(false);
                infoButton?.focus({ preventScroll: true });
            }
        }, { signal });

        window.addEventListener('vibelink:language-changed', () => this.translate(), { signal });
    },

    init(containerId = 'settings-subpage-content') {
        const container = document.getElementById(containerId);
        const root = container?.matches?.('#search-history')
            ? container
            : container?.querySelector?.('#search-history') || document.getElementById('search-history');

        if (!root) throw new Error('Search History root was not found.');
        if (root.dataset.ready === 'true') {
            this.root = root;
            this.translate();
            return;
        }

        this.destroy();
        this.root = root;
        this.events = new AbortController();
        root.dataset.ready = 'true';
        this.bindEvents();
        this.translate();
        this.setView('loading');

        this.unsubscribeAuth = onAuthStateChanged(auth, (user) => {
            this.user = user;
            this.watchHistory(user);
        });
    },

    destroy() {
        this.setTooltipOpen(false);
        this.closeConfirm();
        this.events?.abort();
        this.unsubscribeAuth?.();
        this.unsubscribeHistory?.();
        this.clearToast();
        this.root?.removeAttribute('data-ready');
        this.root = null;
        this.user = null;
        this.entries = [];
        this.events = null;
        this.unsubscribeAuth = null;
        this.unsubscribeHistory = null;
        this.confirmTrigger = null;
    }
};

export function initSearchHistory(containerId = 'settings-subpage-content') {
    SearchHistoryPage.init(containerId);
}

export function destroySearchHistory() {
    SearchHistoryPage.destroy();
}

window.initSearchHistory = initSearchHistory;
window.destroySearchHistory = destroySearchHistory;
export {};
