/* frontend/search/search.script.js */
console.log("🚀 Search Module Loaded: Isolated Mode");

import { getFirestore, collection, getDocs, query, limit } 
    from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import Fuse from "https://cdn.jsdelivr.net/npm/fuse.js@7.0.0/dist/fuse.mjs";

const db = getFirestore();

// --- ELEMENTE UI ---
const searchDrawer = document.getElementById('search-drawer');
const searchOverlay = document.getElementById('search-overlay');
const resultsContainer = document.querySelector('.search-results-container');
const inputField = document.getElementById('user-search-input');
const clearBtn = document.querySelector('.search-clear-btn');
const tabs = document.querySelectorAll('.filter-tab');
const sidebar = document.querySelector('.sidebar-area'); // Sidebar-ul global
const navButtons = document.querySelectorAll('.nav-item:not([onclick*="openSearchDrawer"])');

let currentFilter = 'users'; 
let usersCache = []; 
let contentCache = []; 
let userFuse = null;
let contentFuse = null;
const DEFAULT_AVATAR = "https://firebasestorage.googleapis.com/v0/b/vibelink3-888ba.appspot.com/o/default_profile_pic.png?alt=media";

// --- LISTENERS ---
if (inputField) {
    inputField.addEventListener('input', (e) => {
        if(e.target.value.length > 0) { if(clearBtn) clearBtn.classList.add('visible'); } 
        else { if(clearBtn) clearBtn.classList.remove('visible'); }
        
        clearTimeout(window.searchDebounce);
        window.searchDebounce = setTimeout(() => {
             const term = e.target.value.trim();
             if (term.length > 0) performSearch(term);
             else if(resultsContainer) resultsContainer.innerHTML = '';
        }, 250);
    });
}

if (clearBtn) {
    clearBtn.addEventListener('click', () => {
        if(inputField) { inputField.value = ''; inputField.focus(); }
        clearBtn.classList.remove('visible');
        if(resultsContainer) resultsContainer.innerHTML = '';
    });
}

tabs.forEach(tab => {
    tab.addEventListener('click', (e) => {
        tabs.forEach(t => t.classList.remove('active'));
        e.target.classList.add('active');
        currentFilter = e.target.getAttribute('data-filter');
        
        if(currentFilter === 'app' && contentCache.length === 0) {
            indexPageContent();
        }

        const term = inputField ? inputField.value.trim() : '';
        if (term.length > 0) performSearch(term);
        else if(resultsContainer) resultsContainer.innerHTML = '';
    });
});

// --- DRAWER OPEN/CLOSE LOGIC ---
window.openSearchDrawer = () => {
    if(searchDrawer && searchOverlay) {
        // 1. Activăm sertarul
        searchDrawer.classList.add('active');
        searchOverlay.classList.add('active');
        
        // 2. Modificăm Sidebar-ul GLOBAL (fără să stricăm app.css)
        if(sidebar) sidebar.classList.add('narrow');
        document.body.classList.add('search-active'); 
        
        // 3. Focus și Init
        setTimeout(() => { if(inputField) inputField.focus(); }, 300);
        initUserSearchEngine();
    }
};

window.closeSearchDrawer = () => { closeSearch(); };

function closeSearch() {
    if(searchDrawer && searchOverlay) {
        // 1. Dezactivăm sertarul
        searchDrawer.classList.remove('active');
        searchOverlay.classList.remove('active');
        
        // 2. Revenim la Sidebar-ul normal
        if(sidebar) sidebar.classList.remove('narrow');
        document.body.classList.remove('search-active');

        // 3. Resetăm inputul
        setTimeout(() => {
            if(inputField) { inputField.value = ''; if(clearBtn) clearBtn.classList.remove('visible'); }
            if(resultsContainer) resultsContainer.innerHTML = ''; 
        }, 300);
    }
}

// Închidere la click pe overlay sau Escape
if (searchOverlay) searchOverlay.addEventListener('click', closeSearch);
document.addEventListener('keydown', (e) => { if (e.key === "Escape" && searchDrawer && searchDrawer.classList.contains('active')) closeSearch(); });

// Închidere când navigăm în altă parte
navButtons.forEach(btn => {
    btn.addEventListener('click', () => { if (searchDrawer && searchDrawer.classList.contains('active')) closeSearch(); });
});


// --- SEARCH ENGINE & RENDERING (Logic identical, just kept specifically for you) ---
function indexPageContent() {
    if (contentCache.length > 0) return;
    const elements = document.querySelectorAll('.layout-container h1, .layout-container h2, .layout-container h3, .layout-container p, .layout-container button span, .layout-container label, .nav-item span');
    elements.forEach(el => {
        const text = el.innerText.trim();
        if (text.length > 2) {
            let parentSection = el.closest('.view-section');
            let locationName = parentSection ? parentSection.id.replace('-view', '').toUpperCase() : "Meniu";
            contentCache.push({ text: text, location: locationName, element: el });
        }
    });
    contentFuse = new Fuse(contentCache, { includeScore: true, threshold: 0.4, ignoreLocation: true, keys: ['text'] });
}

async function initUserSearchEngine() {
    if (usersCache.length > 0) return; 
    try {
        const q = query(collection(db, "users_profile"), limit(100));
        const snapshot = await getDocs(q);
        usersCache = [];
        snapshot.forEach(doc => {
            const d = doc.data();
            usersCache.push({ id: doc.id, name: d.name || "Anonim", username: d.username || "user", photoUrl: d.photoUrl || d.photoURL || null });
        });
        userFuse = new Fuse(usersCache, { includeScore: true, threshold: 0.3, keys: ['name', 'username'] });
    } catch (e) { console.error("Err index useri:", e); }
}

const performSearch = async (term) => {
    if (!resultsContainer) return;
    resultsContainer.innerHTML = ''; 
    let hasResults = false;

    if (currentFilter === 'app') {
        if(!contentFuse) indexPageContent(); 
        if(contentFuse) {
            const res = contentFuse.search(term).slice(0, 20);
            if(res.length > 0) {
                renderGroupTitle('Rezultate din Aplicație');
                res.forEach(r => renderContentItem(r.item));
                hasResults = true;
            }
        }
    } else {
        if(!userFuse) await initUserSearchEngine();
        if(userFuse) {
            const res = userFuse.search(term);
            if(res.length > 0) {
                res.forEach(r => renderUserItem(r.item));
                hasResults = true;
            }
        }
    }
    if (!hasResults) resultsContainer.innerHTML = `<div class="placeholder-text">Nu am găsit "${term}"</div>`;
};

function renderGroupTitle(txt) {
    const d = document.createElement('div'); d.className = 'search-group-title'; d.innerText = txt; resultsContainer.appendChild(d);
}

function renderContentItem(item) {
    const el = document.createElement('div'); el.className = 'search-result-item';
    el.innerHTML = `<div class="icon-circle"><i class="fa-solid fa-bolt"></i></div><div class="result-info"><span class="result-name">${item.text}</span><span class="result-email">${item.location}</span></div>`;
    el.onclick = () => { 
        closeSearch(); 
        setTimeout(() => {
             const parent = item.element.closest('.view-section');
             if(parent) { document.querySelectorAll('.view-section').forEach(s => s.classList.add('hidden')); parent.classList.remove('hidden'); parent.style.display = 'block'; }
             item.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 300);
    };
    resultsContainer.appendChild(el);
}

function renderUserItem(u) {
    const el = document.createElement('div'); el.className = 'search-result-item';
    const imgSrc = (u.photoUrl && u.photoUrl.trim() !== "") ? u.photoUrl : DEFAULT_AVATAR;
    el.innerHTML = `<img src="${imgSrc}" class="result-avatar" onerror="this.src='${DEFAULT_AVATAR}'"><div class="result-info"><span class="result-name">${u.name}</span><span class="result-email">@${u.username}</span></div>`;
    el.onclick = () => { 
        closeSearch();
        if(window.navigateToUserProfile) window.navigateToUserProfile(u.id); // Folosim funcția globală dacă există
        else if(window.initProfileView) window.initProfileView(u.id);
    };
    resultsContainer.appendChild(el);
}