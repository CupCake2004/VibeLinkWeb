console.log("🚀 Search: Global Navigation Fixed & Optimized");

// REQUIRED IMPORTS
import { getFirestore, collection, getDocs, query, limit } 
    from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import Fuse from "https://cdn.jsdelivr.net/npm/fuse.js@7.0.0/dist/fuse.mjs";

const db = getFirestore();

// UI ELEMENTS
const searchDrawer = document.getElementById('search-drawer');
const searchOverlay = document.getElementById('search-overlay');
const resultsContainer = document.querySelector('.search-results-container');
const inputField = document.getElementById('user-search-input');
const clearBtn = document.querySelector('.search-clear-btn');
const tabs = document.querySelectorAll('.filter-tab');
const sidebar = document.querySelector('.sidebar-area');
const layoutContainer = document.querySelector('.layout-container');
const navButtons = document.querySelectorAll('.nav-item:not([onclick*="openSearchDrawer"])');

let currentFilter = 'users'; 
let usersCache = []; 
let contentCache = []; 
let userFuse = null;
let contentFuse = null;
const DEFAULT_AVATAR = "https://firebasestorage.googleapis.com/v0/b/vibelink3-888ba.appspot.com/o/default_profile_pic.png?alt=media";

// LISTENERS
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

// SEARCH ENGINE
function indexPageContent() {
    if (contentCache.length > 0) return;

    console.log("Indexing page content...");
    const elements = document.querySelectorAll('.layout-container h1, .layout-container h2, .layout-container h3, .layout-container p, .layout-container button span, .layout-container label, .nav-item span');
    
    elements.forEach(el => {
        // Exclude chat elements to prevent search engine from indexing conversations
        if (el.closest('[id*="chat"], [class*="chat"], [id*="mesaj"], [class*="mesaj"], [id*="message"], [class*="message"]')) {
            return;
        }

        const text = el.innerText.trim();
        if (text.length > 2) {
            let parentSection = el.closest('.view-section');
            let locationName = "Aplicație";
            
            if (parentSection) locationName = parentSection.id.replace('-view', '').toUpperCase();
            else if (el.closest('.sidebar-area')) locationName = "Meniu";
            
            contentCache.push({ text: text, location: locationName, element: el });
        }
    });
    contentFuse = new Fuse(contentCache, { includeScore: true, threshold: 0.4, ignoreLocation: true, keys: ['text'] });
}

async function initUserSearchEngine() {
    if (usersCache.length > 0) return; 
    
    try {
        console.log("Initializing user search engine...");
        const q = query(collection(db, "users_profile"), limit(100));
        const snapshot = await getDocs(q);
        usersCache = [];
        snapshot.forEach(doc => {
            const d = doc.data();

            if (d.accountStatus === "deactivated" || d.isDeactivated === true) {
                return;
            }

            const correctPhoto = d.photoUrl || d.photoURL || null;
            usersCache.push({ id: doc.id, name: d.name || "Anonim", username: d.username || "user", photoUrl: correctPhoto });
        });
        userFuse = new Fuse(usersCache, { includeScore: true, threshold: 0.3, keys: ['name', 'username'] });
        console.log("Indexed users:", usersCache.length);
    } catch (e) { console.error("Error indexing users:", e); }
}

const performSearch = async (term) => {
    if (!resultsContainer) return;
    resultsContainer.innerHTML = ''; 
    let hasResults = false;

    if (currentFilter === 'app') {
        if(!contentFuse) indexPageContent(); 
        if(contentFuse) {
            const res = contentFuse.search(term);
            const limitedRes = res.slice(0, 20);
            if(limitedRes.length > 0) {
                renderGroupTitle('Rezultate din Aplicație');
                limitedRes.forEach(r => renderContentItem(r.item));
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
    const d = document.createElement('div');
    d.className = 'search-group-title'; d.innerText = txt;
    resultsContainer.appendChild(d);
}

function renderContentItem(item) {
    const el = document.createElement('div');
    el.className = 'search-result-item';
    el.onclick = () => { 
        closeSearch(); 
        setTimeout(() => {
            const parentSection = item.element.closest('.view-section');
            if(parentSection) {
                if (typeof window.switchPage === 'function') {
                    const pageId = parentSection.id.replace('-view', '');
                    window.switchPage(pageId);
                } else {
                    document.querySelectorAll('.view-section').forEach(s => s.classList.add('hidden'));
                    parentSection.classList.remove('hidden');
                    parentSection.style.display = 'block';
                }
            }
            if(item.element.tagName === 'BUTTON' || item.element.closest('button')) {
                item.element.click();
            } else {
                item.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                item.element.style.transition = "background 0.5s";
                item.element.style.backgroundColor = "rgba(255, 255, 0, 0.3)";
                setTimeout(() => { item.element.style.backgroundColor = ""; }, 1500);
            }
        }, 300);
    };
    
    let iconClass = 'fa-solid fa-paragraph';
    if(item.element.tagName === 'BUTTON') iconClass = 'fa-solid fa-hand-pointer';
    if(item.element.tagName.startsWith('H')) iconClass = 'fa-solid fa-heading';
    
    el.innerHTML = `<div style="width:40px; height:40px; border-radius:50%; background:color-mix(in srgb, var(--text-main) 10%, transparent); display:flex; align-items:center; justify-content:center; margin-right:15px; border:1px solid var(--border-color); flex-shrink:0;"><i class="${iconClass}" style="color:var(--nav-icon-active); font-size:16px;"></i></div><div class="result-info"><span class="result-name" style="font-size: 13px;">${item.text}</span><span class="result-email">Găsit în: ${item.location}</span></div>`;
    resultsContainer.appendChild(el);
}

function renderUserItem(u) {
    const el = document.createElement('div');
    el.className = 'search-result-item';
    el.onclick = () => { 
        navigateToUserProfile(u.id);
    };

    const imgSrc = (u.photoUrl && u.photoUrl.trim() !== "") ? u.photoUrl : DEFAULT_AVATAR;
    el.innerHTML = `<img src="${imgSrc}" class="result-avatar" onerror="this.onerror=null; this.src='${DEFAULT_AVATAR}';"><div class="result-info"><span class="result-name">${u.name}</span><span class="result-email">@${u.username}</span></div>`;
    resultsContainer.appendChild(el);
}

// DRAWER CONTROLS
window.openSearchDrawer = () => {
    if(searchDrawer && searchOverlay) {
        if(sidebar) sidebar.classList.add('narrow');
        if(layoutContainer) layoutContainer.classList.add('sidebar-shrunk');
        document.body.classList.add('search-active'); // Prevent horizontal scroll
        
        searchDrawer.classList.add('active');
        searchOverlay.classList.add('active');
        setTimeout(() => { if(inputField) inputField.focus(); }, 300);
        initUserSearchEngine();
    }
};

window.closeSearchDrawer = () => { closeSearch(); };

function closeSearch() {
    if(searchDrawer && searchOverlay) {
        searchDrawer.classList.remove('active');
        searchOverlay.classList.remove('active');
        if(sidebar) sidebar.classList.remove('narrow');
        if(layoutContainer) layoutContainer.classList.remove('sidebar-shrunk');
        document.body.classList.remove('search-active');

        setTimeout(() => {
            if(inputField) { inputField.value = ''; if(clearBtn) clearBtn.classList.remove('visible'); }
            if(resultsContainer) resultsContainer.innerHTML = ''; 
        }, 300);
    }
}

if (searchOverlay) searchOverlay.addEventListener('click', closeSearch);
navButtons.forEach(btn => {
    btn.addEventListener('click', () => { if (searchDrawer && searchDrawer.classList.contains('active')) closeSearch(); });
});
document.addEventListener('keydown', (e) => { if (e.key === "Escape" && searchDrawer && searchDrawer.classList.contains('active')) closeSearch(); });

// GLOBAL NAVIGATION
function navigateToUserProfile(targetUserId) {
    console.log("🚀 Navigating to profile (FORCE MODE):", targetUserId);

    closeSearch();

    const settingsContainer = document.getElementById('overlay-container');
    if (settingsContainer) {
        settingsContainer.classList.remove('active');
        settingsContainer.style.display = 'none';
    }

    if (typeof window.switchPage === 'function') {
        window.switchPage('profil'); 
    } else {
        document.querySelectorAll('.view-section').forEach(section => {
            section.style.display = 'none';
            section.classList.add('hidden');
        });
        const profilePage = document.getElementById('profil-view');
        if (profilePage) {
            profilePage.style.display = 'block';
            profilePage.classList.remove('hidden');
        }
    }

    document.querySelectorAll('.sidebar-area .nav-item').forEach(btn => btn.classList.remove('active'));
    const profileBtn = document.querySelector('.sidebar-area .nav-item[data-page="profil"]');
    if (profileBtn) {
        profileBtn.classList.add('active');
    }

    setTimeout(() => {
        if (typeof window.initProfileView === 'function') {
            window.initProfileView(targetUserId);
        } else {
            console.error("❌ Error: initProfileView is not defined!");
        }
    }, 100);
}
