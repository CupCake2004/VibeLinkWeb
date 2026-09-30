const PROFILE_STATUSES = {
    online: { key: 'status_online', label: 'Online', color: '#34C759' },
    dnd: { key: 'status_dnd', label: 'Do Not Disturb', color: '#FF3B30' },
    offline: { key: 'status_offline', label: 'Offline', color: '#8E8E93' },
};

export function getProfileStatusPresentation(value) {
    const status = Object.hasOwn(PROFILE_STATUSES, value) ? value : 'online';
    return { status, ...PROFILE_STATUSES[status] };
}

export function renderProfilePresence(badge, value) {
    if (!badge) return;
    badge.hidden = value === null;
    if (badge.hidden) return;

    const presentation = getProfileStatusPresentation(value);
    const translated = window.LanguageProvider?.getText?.(presentation.key);
    const label = translated && translated !== presentation.key
        ? translated : presentation.label;
    badge.dataset.status = presentation.status;
    badge.setAttribute('aria-label', label);
}
