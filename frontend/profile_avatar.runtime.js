const DEFAULT_PROFILE_AVATAR = new URL('./assets/default_avatar.png', import.meta.url).href;

// Profile photos can outlive a deleted Storage object or use an old default path.
// Keep a bounded fallback chain; never repeatedly reload a broken image.
export function setProfileAvatarSource(image, ...sources) {
    if (!image) return;
    const candidates = [];
    for (const source of sources) {
        const value = typeof source === 'string' ? source.trim() : '';
        if (!value || /default_(?:profile_pic|avatar)\.png/i.test(value)) continue;
        try {
            const url = new URL(value, document.baseURI);
            if (!['https:', 'http:', 'blob:'].includes(url.protocol)) continue;
            if (!candidates.includes(url.href)) candidates.push(url.href);
        } catch { /* An invalid legacy URL falls back to the default avatar. */ }
    }
    candidates.push(DEFAULT_PROFILE_AVATAR);
    let index = 0;
    const reveal = () => {
        image.classList.add('loaded');
        image.style.display = 'block';
    };
    const load = () => {
        if (image.getAttribute('src') !== candidates[index]) image.src = candidates[index];
        if (image.complete && image.naturalWidth > 0) reveal();
    };
    image.onload = reveal;
    image.onerror = () => {
        if (index + 1 < candidates.length) {
            index += 1;
            load();
        } else {
            image.onerror = null;
        }
    };
    const alreadyFailed = image.complete && image.naturalWidth === 0 &&
        image.getAttribute('src') === candidates[0];
    load();
    if (alreadyFailed) image.onerror();
}
