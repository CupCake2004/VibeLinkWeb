// Real sources for Saved (owner request 2026-12-18): Journal artwork is saved as media and
// visited profiles as links, into saved_items (owner-only rules; account export and deletion
// already cover the collection). The document id comes from the content, so saving the same
// thing again refreshes the existing entry instead of adding a duplicate.
import { auth, db } from '../login/firebase-config.js';
import {
    collection,
    doc,
    getCountFromServer,
    query,
    serverTimestamp,
    setDoc,
    where
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

export const SAVED_CAPACITY = 500;
export const SAVED_IMAGE_DATA_URL = /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i;
// Firestore documents are limited to 1 MiB; Journal artwork already fits in its own entry.
const MAX_CONTENT_LENGTH = 900000;

async function contentDigest(text) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(bytes)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
}

function validContent(type, content) {
    if (typeof content !== 'string' || !content || content.length > MAX_CONTENT_LENGTH) return false;
    if (type === 'media') return SAVED_IMAGE_DATA_URL.test(content) || /^https:\/\/[^\s]+$/i.test(content);
    if (type === 'link') return /^https?:\/\/[^\s]+$/i.test(content);
    return false;
}

// Returns 'saved', 'full', 'invalid', 'signed-out' or 'error'.
export async function saveToSaved({ type, content, title = '', mediaType = 'image', source = '' }) {
    const user = auth.currentUser;
    if (!user) return 'signed-out';
    if (!validContent(type, content)) return 'invalid';
    try {
        const count = await getCountFromServer(
            query(collection(db, 'saved_items'), where('uid', '==', user.uid))
        );
        if (count.data().count >= SAVED_CAPACITY) return 'full';
        const id = `${user.uid}_${type}_${await contentDigest(content)}`;
        await setDoc(doc(db, 'saved_items', id), {
            uid: user.uid,
            type,
            content,
            title: String(title || '').slice(0, 120),
            ...(type === 'media' ? { mediaType: mediaType === 'video' ? 'video' : 'image' } : {}),
            source: String(source || '').slice(0, 40),
            timestamp: serverTimestamp()
        });
        return 'saved';
    } catch (error) {
        console.error('Saving to Saved failed:', error);
        return 'error';
    }
}

const MESSAGES = {
    saved: ['Saved. Find it in Settings > Saved.', 'Salvat. Îl găsești în Setări > Salvate.'],
    full: ['Saved is full (500 items). Remove something first.', 'Salvate e plin (500). Șterge ceva mai întâi.'],
    invalid: ['This item cannot be saved.', 'Acest element nu poate fi salvat.'],
    'signed-out': ['Sign in to save.', 'Conectează-te ca să salvezi.'],
    error: ['Saving failed. Try again.', 'Salvarea nu a reușit. Încearcă din nou.']
};

export async function saveWithToast(item) {
    const status = await saveToSaved(item);
    const english = window.LanguageProvider?.currentLang === 'en';
    const [en, ro] = MESSAGES[status] || MESSAGES.error;
    window.VibeLinkNotifications?.showToast?.({ type: status === 'saved' ? 'success' : 'error', title: english ? en : ro });
    return status;
}
