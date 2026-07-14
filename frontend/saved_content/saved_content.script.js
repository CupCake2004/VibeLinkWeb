import { auth, db } from '../login/firebase-config.js'; 
import { collection, query, where, getDocs, orderBy, deleteDoc, doc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

let currentUser = null;
const MAX_STORAGE_BYTES = 1073741824; // 1 GB in bytes

// === 1. HTML injected directly ===
const savedContentHTML = `
<div class="sc-container">
    <h3 class="sc-title" data-i18n="saved_title">Saved Items</h3>
    
    <!-- === STORAGE PANEL === -->
    <div class="sc-storage-panel">
        <div class="sc-storage-header">
            <span class="sc-storage-title"><i class="fa-solid fa-cloud"></i> <span data-i18n="storage_usage">Cloud Storage</span></span>
            <span class="sc-storage-text" id="sc-storage-text">0 MB / 1 GB</span>
        </div>
        <div class="sc-storage-bar-bg">
            <div class="sc-storage-bar-fill" id="sc-storage-fill" style="width: 0%;"></div>
        </div>
        <div class="sc-storage-footer">
            <span id="sc-storage-desc" data-i18n="storage_desc">Calculating space...</span>
        </div>
    </div>
    
    <div class="sc-tabs">
        <button class="sc-tab-btn active" id="sc-btn-media">
            <i class="fa-solid fa-photo-film"></i> 
            <span data-i18n="tab_media">Media</span>
        </button>
        <button class="sc-tab-btn" id="sc-btn-link">
            <i class="fa-solid fa-link"></i> 
            <span data-i18n="tab_links">Links</span>
        </button>
        <button class="sc-tab-btn" id="sc-btn-sticker">
            <i class="fa-solid fa-face-smile-wink"></i> 
            <span data-i18n="tab_stickers">Stickers</span>
        </button>
    </div>

    <div class="sc-content-area">
        
        <div id="sc-wrapper-media" class="sc-tab-wrapper" style="display: flex;">
            <div id="sc-empty-media" class="sc-empty-view">
                <i class="fa-solid fa-photo-film"></i>
                <p data-i18n="empty_media">No media saved yet.</p>
            </div>
            <div id="sc-grid-media" class="sc-data-grid" style="display: none;"></div>
        </div>

        <div id="sc-wrapper-link" class="sc-tab-wrapper" style="display: none;">
            <div id="sc-empty-link" class="sc-empty-view">
                <i class="fa-solid fa-link"></i>
                <p data-i18n="empty_links">No links saved yet.</p>
            </div>
            <div id="sc-grid-link" class="sc-data-grid list-mode" style="display: none;"></div>
        </div>

        <div id="sc-wrapper-sticker" class="sc-tab-wrapper" style="display: none;">
            <div id="sc-empty-sticker" class="sc-empty-view">
                <i class="fa-solid fa-face-smile-wink"></i>
                <p data-i18n="empty_stickers">No stickers saved yet.</p>
            </div>
            <div id="sc-grid-sticker" class="sc-data-grid" style="display: none;"></div>
        </div>

    </div>
</div>
`;

// Helper for translations (Fixed context issue)
const t = (key, fallback) => {
    return (window.LanguageProvider && typeof window.LanguageProvider.getText === 'function') 
        ? window.LanguageProvider.getText(key) 
        : fallback;
};

// === 2. Initialization ===
export async function initSavedItems(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = savedContentHTML;
    if (window.updateContent) window.updateContent();
    attachTabListeners(container);

    onAuthStateChanged(auth, (user) => {
        if (user) {
            currentUser = user;
            loadDataForTab('media');
            calculateTotalStorage(); 
        } else {
            currentUser = null;
        }
    });
}

function attachTabListeners(container) {
    const btnMedia = container.querySelector('#sc-btn-media');
    const btnLink = container.querySelector('#sc-btn-link');
    const btnSticker = container.querySelector('#sc-btn-sticker');

    if (btnMedia) btnMedia.onclick = () => scSwitchTab('media');
    if (btnLink) btnLink.onclick = () => scSwitchTab('link');
    if (btnSticker) btnSticker.onclick = () => scSwitchTab('sticker');
}

// === 3. STORAGE CALCULATION (1 GB Bar) ===
async function calculateTotalStorage() {
    if (!currentUser) return;
    
    let totalBytes = 0;

    try {
        const q = query(
            collection(db, "saved_items"),
            where("uid", "==", currentUser.uid)
        );
        const snapshot = await getDocs(q);
        
        snapshot.forEach(doc => {
            const data = doc.data();
            
            // Estimate size per Firestore document
            let docSize = JSON.stringify(data).length; 
            
            // If it's Media, estimate photo weight (default ~2.5MB if actual file size not provided)
            if(data.type === 'media') {
                docSize += (data.fileSize || 2621440); 
            }
            
            totalBytes += docSize;
        });

        updateStorageUI(totalBytes);

    } catch (e) {
        console.error("Error calculating storage: ", e);
        const descEl = document.getElementById('sc-storage-desc');
        if(descEl) descEl.innerText = "Error calculating storage.";
    }
}

function updateStorageUI(usedBytes) {
    const textEl = document.getElementById('sc-storage-text');
    const fillEl = document.getElementById('sc-storage-fill');
    const descEl = document.getElementById('sc-storage-desc');
    if(!textEl || !fillEl || !descEl) return;

    const usedMB = (usedBytes / (1024 * 1024)).toFixed(2);
    const percent = Math.min((usedBytes / MAX_STORAGE_BYTES) * 100, 100).toFixed(1);

    textEl.innerText = `${usedMB} MB / 1 GB`;
    fillEl.style.width = `${percent}%`;

    // Change bar color if almost full (>85%)
    if (percent > 85) {
        fillEl.style.background = "linear-gradient(90deg, #ff9a9e, #ff4757)";
        fillEl.style.boxShadow = "0 0 10px rgba(255, 71, 87, 0.4)";
    } else {
        fillEl.style.background = "linear-gradient(90deg, var(--nav-icon-active), color-mix(in srgb, var(--nav-icon-active) 70%, white))";
        fillEl.style.boxShadow = "0 0 10px color-mix(in srgb, var(--nav-icon-active) 30%, transparent)";
    }

    descEl.innerText = t('storage_used', 'You have used {p}% of your free space.').replace('{p}', percent);
}


// === 4. TAB SWITCH LOGIC ===
async function scSwitchTab(type) {
    document.querySelectorAll('.sc-tab-btn').forEach(btn => btn.classList.remove('active'));
    
    const activeBtn = document.getElementById(`sc-btn-${type}`);
    if(activeBtn) activeBtn.classList.add('active');

    const wrappers = ['media', 'link', 'sticker'];
    wrappers.forEach(w => {
        const el = document.getElementById(`sc-wrapper-${w}`);
        if(el) el.style.display = 'none';
    });

    const targetWrapper = document.getElementById(`sc-wrapper-${type}`);
    if (targetWrapper) {
        targetWrapper.style.display = 'flex';
        const emptyDiv = document.getElementById(`sc-empty-${type}`);
        const gridDiv = document.getElementById(`sc-grid-${type}`);
        
        if(gridDiv) gridDiv.innerHTML = ''; 
        await loadDataForTab(type);
    }
}

// === 5. LOAD DATA FROM FIREBASE ===
async function loadDataForTab(type) {
    if(!currentUser) return;
    
    const q = query(
        collection(db, "saved_items"),
        where("uid", "==", currentUser.uid),
        where("type", "==", type),
        orderBy("timestamp", "desc")
    );

    try {
        const snapshot = await getDocs(q);
        const emptyDiv = document.getElementById(`sc-empty-${type}`);
        const gridDiv = document.getElementById(`sc-grid-${type}`);

        if (!gridDiv || !emptyDiv) return;

        if (!snapshot.empty) {
            emptyDiv.style.display = 'none';
            gridDiv.style.display = (type === 'link') ? 'flex' : 'grid';
            gridDiv.innerHTML = ''; 

            snapshot.forEach(doc => {
                gridDiv.appendChild(createCard(doc.data(), doc.id, type));
            });
        } else {
            gridDiv.style.display = 'none';
            emptyDiv.style.display = 'flex';
        }
    } catch (e) {
        console.error("Error loading data:", e);
    }
}

// === 6. CREATE CARDS ===
function createCard(item, id, type) {
    const div = document.createElement('div');
    div.className = 'sc-item-card';
    
    div.onclick = () => {
        handleItemClick(item.content, type);
    };

    let contentHTML = '';
    if(type === 'link') {
         contentHTML = `
            <div class="sc-link-row">
                <i class="fa-solid fa-link"></i>
                <span>${item.content}</span>
            </div>`;
    } else {
        const imgClass = (type === 'sticker') ? 'sc-sticker-img' : 'sc-media-img';
        contentHTML = `<img src="${item.content}" class="${imgClass}" loading="lazy">`;
    }

    div.innerHTML = `
        ${contentHTML}
        <button class="sc-del-btn">
            <i class="fa-solid fa-trash"></i>
        </button>
    `;

    const delBtn = div.querySelector('.sc-del-btn');
    delBtn.onclick = async (e) => {
        e.stopPropagation(); 
        await scDeleteItem(id, type);
    };

    return div;
}

function handleItemClick(content, type) {
    if (typeof window.openMiniPage === 'function') {
        window.openMiniPage(content);
    } else if (typeof window.openWebPage === 'function') {
        window.openWebPage(content);
    } else {
        window.open(content, '_blank');
    }
}

async function scDeleteItem(id, type) {
    if(confirm(t('storage_del_confirm', 'Are you sure you want to delete this saved item?'))) {
        try {
            await deleteDoc(doc(db, "saved_items", id));
            loadDataForTab(type); 
            calculateTotalStorage(); // Recalculate storage after deletion
        } catch(e) {
            console.error("Error deleting:", e);
            alert(t('storage_del_error', 'Error deleting.'));
        }
    }
}

window.initSavedItems = initSavedItems;
window.initSavedContent = (containerId = 'saved_content') => {
    const targetId = document.getElementById(containerId) ? containerId : 'saved_content_root';
    return initSavedItems(targetId);
};