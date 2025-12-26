import { auth, db } from '../login/firebase-config.js'; 
import { collection, query, where, getDocs, orderBy, deleteDoc, doc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

let currentUser = null;

export async function initSavedItems(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    // 1. Încărcăm HTML-ul
    const response = await fetch('../saved_content/saved_content.html');
    const htmlText = await response.text();
    container.innerHTML = htmlText;

    if (window.updateContent) window.updateContent();

    // 2. === CONECTĂM BUTOANELE AICI (Siguranță 100%) ===
    // Nu mai depindem de onclick din HTML
    attachTabListeners(container);

    // 3. Auth Listener
    onAuthStateChanged(auth, (user) => {
        if (user) {
            currentUser = user;
            loadDataForTab('media'); // Încărcăm default
        }
    });
}

// Această funcție leagă butoanele la logică
function attachTabListeners(container) {
    const btnMedia = container.querySelector('#sc-btn-media');
    const btnLink = container.querySelector('#sc-btn-link');
    const btnSticker = container.querySelector('#sc-btn-sticker');

    // Le spunem ce să facă la click
    if (btnMedia) btnMedia.onclick = () => scSwitchTab('media');
    if (btnLink) btnLink.onclick = () => scSwitchTab('link');
    if (btnSticker) btnSticker.onclick = () => scSwitchTab('sticker');
}

// === LOGICA DE SCHIMBARE TAB ===
async function scSwitchTab(type) {
    console.log("Switching tab to:", type); // Debug in consola

    // 1. Butoane (Vizual)
    document.querySelectorAll('.sc-tab-btn').forEach(btn => btn.classList.remove('active'));
    const activeBtn = document.getElementById(`sc-btn-${type}`);
    if(activeBtn) activeBtn.classList.add('active');

    // 2. Wrappere (Ascundem tot)
    document.getElementById('sc-wrapper-media').style.display = 'none';
    document.getElementById('sc-wrapper-link').style.display = 'none';
    document.getElementById('sc-wrapper-sticker').style.display = 'none';

    // 3. Afișăm cel selectat
    const targetWrapper = document.getElementById(`sc-wrapper-${type}`);
    if (targetWrapper) {
        targetWrapper.style.display = 'flex';
        
        // Resetăm starea
        const emptyDiv = document.getElementById(`sc-empty-${type}`);
        const gridDiv = document.getElementById(`sc-grid-${type}`);
        
        if(emptyDiv) emptyDiv.style.display = 'flex';
        if(gridDiv) gridDiv.style.display = 'none';
        
        // 4. Încărcăm datele
        await loadDataForTab(type);
    }
}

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
        console.error("Eroare incarcare:", e);
    }
}

function createCard(item, id, type) {
    const div = document.createElement('div');
    div.className = 'sc-item-card';
    
    // CLICK PE ELEMENT -> Deschide Mini-Pagina
    div.onclick = () => {
        console.log("Click pe item:", item.content);
        handleItemClick(item.content, type);
    };

    let content = '';
    if(type === 'link') {
         content = `
            <div class="sc-link-row">
                <i class="fa-solid fa-link"></i>
                <span>${item.content}</span>
            </div>`;
    } else {
        const imgClass = (type === 'sticker') ? 'sc-sticker-img' : 'sc-media-img';
        content = `<img src="${item.content}" class="${imgClass}">`;
    }

    div.innerHTML = `
        ${content}
        <button class="sc-del-btn">
            <i class="fa-solid fa-trash"></i>
        </button>
    `;

    // Atașăm evenimentul de ștergere manual (ca să evităm onclick string)
    const delBtn = div.querySelector('.sc-del-btn');
    delBtn.onclick = (e) => {
        e.stopPropagation(); // Să nu se deschidă linkul când ștergi
        scDeleteItem(id, type);
    };

    return div;
}

// Logica Mini-Paginii
function handleItemClick(content, type) {
    // Verificăm dacă există funcțiile în window (global)
    if (typeof window.openMiniPage === 'function') {
        window.openMiniPage(content);
    } else if (typeof window.openWebPage === 'function') {
        window.openWebPage(content);
    } else {
        // Fallback dacă nu găsește funcția de mini-pagină
        console.warn("Nu s-a găsit openMiniPage, deschid în tab nou.");
        window.open(content, '_blank');
    }
}

async function scDeleteItem(id, type) {
    if(confirm("Ștergi acest element?")) {
        await deleteDoc(doc(db, "saved_items", id));
        loadDataForTab(type); 
    }
}

window.initSavedItems = initSavedItems;