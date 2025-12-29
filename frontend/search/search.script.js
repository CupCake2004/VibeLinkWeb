/* frontend/search/search.script.js */
console.log("🚀 Search: Logică Strictă (Fără Desenare HTML)");

import { getFirestore, collection, getDocs, query, limit } 
    from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import Fuse from "https://cdn.jsdelivr.net/npm/fuse.js@7.0.0/dist/fuse.mjs";

const db = getFirestore();

// =========================================================
// 1. SELECTARE ELEMENTE (NU LE MAI CREĂM, LE LUĂM DIN PAGINĂ)
// =========================================================
const searchDrawer = document.getElementById('search-drawer');
const searchOverlay = document.getElementById('search-overlay');
const resultsContainer = document.querySelector('.search-results-container');
const inputField = document.getElementById('user-search-input');
const clearBtn = document.querySelector('.search-clear-btn');
const tabs = document.querySelectorAll('.filter-tab');

// Elemente externe (Sidebar, Layout)
const sidebar = document.querySelector('.sidebar-area');
const layoutContainer = document.querySelector('.layout-container');
const navButtons = document.querySelectorAll('.nav-item:not([onclick*="openSearchDrawer"])');

// STARE
let currentFilter = 'users'; 
let usersCache = []; 
let userFuse = null;

// =========================================================
// 2. LOGICĂ UI (EVENTS)
// =========================================================

// A. Ascultă ce scrii în Input
if (inputField) {
    inputField.addEventListener('input', (e) => {
        // Arată/Ascunde butonul X
        if(e.target.value.length > 0) {
            if(clearBtn) clearBtn.classList.add('visible');
        } else {
            if(clearBtn) clearBtn.classList.remove('visible');
        }
        
        // Căutare cu întârziere (Debounce)
        clearTimeout(window.searchDebounce);
        window.searchDebounce = setTimeout(() => {
             const term = e.target.value.trim();
             if (term.length > 0) performSearch(term);
             else if(resultsContainer) resultsContainer.innerHTML = '';
        }, 150);
    });
}

// B. Click pe Butonul X (Clear)
if (clearBtn) {
    clearBtn.addEventListener('click', () => {
        if(inputField) {
            inputField.value = '';
            inputField.focus();
        }
        clearBtn.classList.remove('visible');
        if(resultsContainer) resultsContainer.innerHTML = '';
    });
}

// C. Click pe Tab-uri (Conturi / Aplicație)
tabs.forEach(tab => {
    tab.addEventListener('click', (e) => {
        // UI: Schimbă clasa active
        tabs.forEach(t => t.classList.remove('active'));
        e.target.classList.add('active');
        
        // Logică: Schimbă filtrul
        currentFilter = e.target.getAttribute('data-filter');
        
        // Reface căutarea dacă există text
        const term = inputField ? inputField.value.trim() : '';
        if (term.length > 0) performSearch(term);
        else if(resultsContainer) resultsContainer.innerHTML = '';
    });
});

// =========================================================
// 3. CACHE DATE (Căutare)
// =========================================================

// Încărcare Useri din Firebase
async function initUserSearchEngine() {
    if (usersCache.length > 0) return; 
    try {
        const q = query(collection(db, "users_profile"), limit(100));
        const snapshot = await getDocs(q);
        usersCache = [];
        snapshot.forEach(doc => {
            const d = doc.data();
            usersCache.push({
                id: doc.id,
                name: d.name || "Anonim",
                username: d.username || "user",
                photoUrl: d.photoUrl,
                searchString: `${d.name} ${d.username}` 
            });
        });
        userFuse = new Fuse(usersCache, { includeScore: true, threshold: 0.4, keys: ['name', 'username'] });
    } catch (e) { console.error(e); }
}

// Indexare Navigație Aplicație
function getAppNavData() {
    const data = [];
    document.querySelectorAll('.nav-action').forEach(btn => {
        const span = btn.querySelector('span');
        const page = btn.getAttribute('data-page');
        if(span && page) {
            data.push({ 
                title: span.innerText, 
                type: 'nav', 
                target: page, 
                icon: btn.querySelector('i')?.className || 'fa-solid fa-circle'
            });
        }
    });
    // Adăugăm manual acțiuni de sistem
    data.push({ title: 'Deconectare', type: 'action', target: 'logout', icon: 'fa-solid fa-power-off' });
    data.push({ title: 'Setări', type: 'action', target: 'settings', icon: 'fa-solid fa-gear' });
    return data;
}
const appFuse = new Fuse(getAppNavData(), { includeScore: true, threshold: 0.4, keys: ['title'] });

// =========================================================
// 4. EFECTUAREA CĂUTĂRII & RANDARE REZULTATE
// =========================================================
const performSearch = async (term) => {
    if (!resultsContainer) return;
    resultsContainer.innerHTML = ''; 
    let hasResults = false;

    // A. CĂUTARE APP (Navigație)
    if (currentFilter === 'app') {
        const res = appFuse.search(term);
        if(res.length > 0) {
            renderGroupTitle('Rezultate Aplicație');
            res.forEach(r => renderAppItem(r.item));
            hasResults = true;
        }
    } 
    // B. CĂUTARE UTILIZATORI
    else {
        if(!userFuse) await initUserSearchEngine();
        const res = userFuse.search(term);
        if(res.length > 0) {
            // Putem să nu punem titlu la useri, e implicit
            res.forEach(r => renderUserItem(r.item));
            hasResults = true;
        }
    }

    if (!hasResults) {
        resultsContainer.innerHTML = `<div class="placeholder-text">Nu am găsit rezultate pentru "${term}"</div>`;
    }
};

// --- Helperi Randare ---

function renderGroupTitle(txt) {
    const d = document.createElement('div');
    d.className = 'search-group-title'; d.innerText = txt;
    resultsContainer.appendChild(d);
}

function renderUserItem(u) {
    const el = document.createElement('div');
    el.className = 'search-result-item';
    el.onclick = () => { 
        closeSearch(); 
        if(window.loadUserProfile) window.loadUserProfile(u.id);
        
        // Navigare Logică
        document.querySelectorAll('.view-section').forEach(el => el.classList.add('hidden'));
        const pv = document.getElementById('profil-view');
        if(pv) pv.classList.remove('hidden');
    };

    const img = u.photoUrl || 'https://firebasestorage.googleapis.com/v0/b/vibelink3-888ba.appspot.com/o/default_profile_pic.png?alt=media';
    
    el.innerHTML = `
        <img src="${img}" class="result-avatar">
        <div class="result-info">
            <span class="result-name">${u.name}</span>
            <span class="result-email">@${u.username}</span>
        </div>
    `;
    resultsContainer.appendChild(el);
}

function renderAppItem(item) {
    const el = document.createElement('div');
    el.className = 'search-result-item';
    el.onclick = () => { 
        closeSearch(); 
        setTimeout(() => {
            if(item.type === 'nav') {
                const btn = document.querySelector(`.nav-action[data-page="${item.target}"]`);
                if(btn) btn.click();
            }
            if(item.target === 'logout') {
                const m = document.getElementById('logout-modal');
                if(m) { m.style.display='flex'; setTimeout(()=>m.classList.add('show'),10); }
            }
            if(item.target === 'settings') {
                const s = document.querySelector('.dropdown-item[data-page="settings"]');
                if(s) s.click();
            }
        }, 300);
    };

    el.innerHTML = `
        <div style="width:40px; height:40px; border-radius:50%; background:rgba(255,255,255,0.1); display:flex; align-items:center; justify-content:center; margin-right:15px; border:1px solid rgba(255,255,255,0.2);">
            <i class="${item.icon}" style="color:#fff; font-size:18px;"></i>
        </div>
        <div class="result-info">
            <span class="result-name">${item.title}</span>
            <span class="result-email">${item.type === 'nav' ? 'Pagină' : 'Acțiune'}</span>
        </div>
    `;
    resultsContainer.appendChild(el);
}

// =========================================================
// 5. OPEN / CLOSE DRAWER (GLOBAL)
// =========================================================

window.openSearchDrawer = () => {
    if(searchDrawer && searchOverlay) {
        if(sidebar) sidebar.classList.add('narrow');
        if(layoutContainer) layoutContainer.classList.add('sidebar-shrunk');
        
        // Doar inițiem motorul, nu redesenăm HTML-ul!
        initUserSearchEngine();

        searchDrawer.classList.add('active');
        searchOverlay.classList.add('active');
        
        setTimeout(() => { 
            if(inputField) inputField.focus(); 
        }, 300);
    }
};

window.closeSearchDrawer = () => { closeSearch(); };

function closeSearch() {
    if(searchDrawer && searchOverlay) {
        searchDrawer.classList.remove('active');
        searchOverlay.classList.remove('active');
        
        setTimeout(() => {
            if(sidebar) sidebar.classList.remove('narrow');
            if(layoutContainer) layoutContainer.classList.remove('sidebar-shrunk');
            
            // Reset Input
            if(inputField) {
                inputField.value = '';
                if(clearBtn) clearBtn.classList.remove('visible');
            }
            if(resultsContainer) resultsContainer.innerHTML = ''; 
            
        }, 300);
    }
}

// Închidere la click pe overlay sau ESC
if (searchOverlay) searchOverlay.addEventListener('click', closeSearch);
navButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        if (searchDrawer && searchDrawer.classList.contains('active')) closeSearch();
    });
});
document.addEventListener('keydown', (e) => {
    if (e.key === "Escape" && searchDrawer && searchDrawer.classList.contains('active')) closeSearch();
});