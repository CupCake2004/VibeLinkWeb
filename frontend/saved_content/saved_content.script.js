import { auth, db } from '../login/firebase-config.js'; 
import { collection, query, where, getDocs, orderBy, deleteDoc, doc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

let currentUser = null;

// === 1. HTML-ul integrat direct aici (pentru viteză și siguranță) ===
const savedContentHTML = `
<div class="sc-container">
    <h3 class="sc-title" data-i18n="saved_title">Elemente Salvate</h3>
    
    <div class="sc-tabs">
        <button class="sc-tab-btn active" id="sc-btn-media">
            <i class="fa-solid fa-photo-film"></i> 
            <span data-i18n="tab_media">Media</span>
        </button>
        <button class="sc-tab-btn" id="sc-btn-link">
            <i class="fa-solid fa-link"></i> 
            <span data-i18n="tab_links">Link-uri</span>
        </button>
        <button class="sc-tab-btn" id="sc-btn-sticker">
            <i class="fa-solid fa-face-smile-wink"></i> 
            <span data-i18n="tab_stickers">Stickere</span>
        </button>
    </div>

    <div class="sc-content-area">
        
        <div id="sc-wrapper-media" class="sc-tab-wrapper" style="display: flex;">
            <div id="sc-empty-media" class="sc-empty-view">
                <i class="fa-solid fa-photo-film"></i>
                <p data-i18n="empty_media">Nu ai nicio fotografie sau video salvat.</p>
            </div>
            <div id="sc-grid-media" class="sc-data-grid" style="display: none;"></div>
        </div>

        <div id="sc-wrapper-link" class="sc-tab-wrapper" style="display: none;">
            <div id="sc-empty-link" class="sc-empty-view">
                <i class="fa-solid fa-link"></i>
                <p data-i18n="empty_links">Nu ai niciun link salvat.</p>
            </div>
            <div id="sc-grid-link" class="sc-data-grid list-mode" style="display: none;"></div>
        </div>

        <div id="sc-wrapper-sticker" class="sc-tab-wrapper" style="display: none;">
            <div id="sc-empty-sticker" class="sc-empty-view">
                <i class="fa-solid fa-face-smile-wink"></i>
                <p data-i18n="empty_stickers">Nu ai niciun sticker salvat.</p>
            </div>
            <div id="sc-grid-sticker" class="sc-data-grid" style="display: none;"></div>
        </div>

    </div>
</div>
`;

// === 2. Inițializarea ===
export async function initSavedItems(containerId) {
    const container = document.getElementById(containerId);
    if (!container) {
        console.error("Nu s-a găsit containerul cu ID:", containerId);
        return;
    }

    // Injectăm HTML-ul direct (fără fetch)
    container.innerHTML = savedContentHTML;

    // Actualizăm traducerile dacă există funcția globală
    if (window.updateContent) window.updateContent();

    // Activăm butoanele
    attachTabListeners(container);

    // Verificăm userul
    onAuthStateChanged(auth, (user) => {
        if (user) {
            currentUser = user;
            loadDataForTab('media'); // Încărcăm tab-ul implicit
        } else {
            currentUser = null;
        }
    });
}

// Această funcție leagă butoanele la logică
function attachTabListeners(container) {
    // Folosim container.querySelector pentru a fi siguri că luăm butoanele create acum
    const btnMedia = container.querySelector('#sc-btn-media');
    const btnLink = container.querySelector('#sc-btn-link');
    const btnSticker = container.querySelector('#sc-btn-sticker');

    if (btnMedia) btnMedia.onclick = () => scSwitchTab('media');
    if (btnLink) btnLink.onclick = () => scSwitchTab('link');
    if (btnSticker) btnSticker.onclick = () => scSwitchTab('sticker');
}

// === 3. Logica de schimbare TAB ===
async function scSwitchTab(type) {
    // 1. Vizual - Butoane
    document.querySelectorAll('.sc-tab-btn').forEach(btn => btn.classList.remove('active'));
    
    const activeBtn = document.getElementById(`sc-btn-${type}`);
    if(activeBtn) activeBtn.classList.add('active');

    // 2. Ascundem toate wrapperele
    const wrappers = ['media', 'link', 'sticker'];
    wrappers.forEach(w => {
        const el = document.getElementById(`sc-wrapper-${w}`);
        if(el) el.style.display = 'none';
    });

    // 3. Afișăm doar cel selectat
    const targetWrapper = document.getElementById(`sc-wrapper-${type}`);
    if (targetWrapper) {
        targetWrapper.style.display = 'flex';
        
        // Resetăm starea internă (Grid vs Empty) înainte de încărcare
        const emptyDiv = document.getElementById(`sc-empty-${type}`);
        const gridDiv = document.getElementById(`sc-grid-${type}`);
        
        // Ascundem grid-ul temporar până se încarcă datele
        if(gridDiv) gridDiv.innerHTML = ''; 
        
        // 4. Încărcăm datele reale din Firebase
        await loadDataForTab(type);
    }
}

// === 4. Încărcare Date Firebase ===
async function loadDataForTab(type) {
    if(!currentUser) return;

    // Afișăm un loader sau ceva (opțional), momentan lăsăm gol
    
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
            // Pentru link-uri folosim flex (listă), pentru restul grid
            gridDiv.style.display = (type === 'link') ? 'flex' : 'grid';
            
            gridDiv.innerHTML = ''; // Curățăm înainte de a adăuga

            snapshot.forEach(doc => {
                gridDiv.appendChild(createCard(doc.data(), doc.id, type));
            });
        } else {
            gridDiv.style.display = 'none';
            emptyDiv.style.display = 'flex';
        }
    } catch (e) {
        console.error("Eroare incarcare date:", e);
    }
}

// === 5. Creare Carduri ===
function createCard(item, id, type) {
    const div = document.createElement('div');
    div.className = 'sc-item-card';
    
    // CLICK PE ELEMENT -> Deschide Mini-Pagina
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

    // Ștergere element
    const delBtn = div.querySelector('.sc-del-btn');
    delBtn.onclick = (e) => {
        e.stopPropagation(); // Oprim propagarea click-ului ca să nu se deschidă și elementul
        scDeleteItem(id, type);
    };

    return div;
}

function handleItemClick(content, type) {
    console.log("Deschidere:", content);
    if (typeof window.openMiniPage === 'function') {
        window.openMiniPage(content);
    } else if (typeof window.openWebPage === 'function') {
        window.openWebPage(content);
    } else {
        window.open(content, '_blank');
    }
}

async function scDeleteItem(id, type) {
    if(confirm("Ești sigur că vrei să ștergi acest element salvat?")) {
        try {
            await deleteDoc(doc(db, "saved_items", id));
            // Reîncărcăm doar tab-ul curent
            loadDataForTab(type); 
        } catch(e) {
            console.error("Eroare la ștergere:", e);
            alert("Eroare la ștergere.");
        }
    }
}

// Exportăm funcția global pentru a putea fi apelată din HTML dacă e nevoie
window.initSavedItems = initSavedItems;