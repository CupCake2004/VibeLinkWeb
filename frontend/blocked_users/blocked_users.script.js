console.log("🚀 Blocked Users: FORCE VISIBLE EMPTY STATE");

// HTML-ul intern (BACKUP)
const internalHTML = `
<div class="blocked-wrapper">
    <div class="header-area">
        <button class="back-btn" onclick="window.switchTab(null, 'edit-profile')">
            <i class="fa-solid fa-arrow-left"></i>
        </button>
        <h2 data-i18n="blocked_mgmt_title">Administrare Restricții</h2>
        <div style="width: 24px;"></div> 
    </div>

    <div class="content-area">
        <div class="vis-hero">
            <div class="vis-icon-box">
                <i class="fa-solid fa-user-slash"></i>
            </div>
            <div class="vis-hero-text">
                <h3 data-i18n="blocked_list_title">Registrul de Blocări</h3>
                <p data-i18n="blocked_list_desc">Persoanele de aici nu te mai pot vedea.</p>
            </div>
        </div>

        <div id="blocked-users-list" class="blocked-list-container" style="display: none;"></div>
        <div id="blocked-empty-view" class="empty-state-view" style="display: none;"></div>
    </div>
</div>
`;

window.loadBlockedUsers = async function(containerId) {
    let parent = document.getElementById(containerId) || document.querySelector('.settings-content');
    
    // 1. Injectăm structura doar dacă lipsește complet
    if (parent && !parent.querySelector('.blocked-wrapper')) {
        parent.innerHTML = internalHTML;
    }

    const elList = document.getElementById('blocked-users-list');
    let elEmpty = document.getElementById('blocked-empty-view');

    // 2. SIGURANȚĂ: Dacă elementul Empty lipsește din HTML-ul static, îl creăm dinamic
    if (!elEmpty && elList) {
        elEmpty = document.createElement('div');
        elEmpty.id = 'blocked-empty-view';
        elList.parentNode.appendChild(elEmpty);
    }

    // Resetăm vizibilitatea
    if(elList) elList.style.display = 'none';
    if(elEmpty) elEmpty.style.display = 'none';

    try {
        const { getFirestore, collection, query, where, getDocs, doc, getDoc, deleteDoc } 
            = await import("https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js");
        const { getAuth, onAuthStateChanged } 
            = await import("https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js");

        const db = getFirestore();
        const auth = getAuth();

        onAuthStateChanged(auth, (user) => {
            if (user) {
                fetchBlockedUsers(user, db, { collection, query, where, getDocs, doc, getDoc, deleteDoc }, { elList, elEmpty });
            } else {
                showEmptyState(elEmpty, "<i class='fa-solid fa-lock'></i><p>Trebuie să fii autentificat.</p>");
            }
        });

    } catch (error) {
        console.error("Eroare module Firebase:", error);
    }
};

// Funcție ajutătoare pentru a forța stilurile pe mesaj
function showEmptyState(el, htmlContent) {
    if (!el) return;
    
    el.innerHTML = htmlContent;
    
    // --- FORȚARE STILURI VIZUALE (CSS INLINE) ---
    // Asta rezolvă problema dacă clasa CSS lipsește sau nu se încarcă
    el.style.display = 'flex';
    el.style.flexDirection = 'column';
    el.style.alignItems = 'center';
    el.style.justifyContent = 'center';
    el.style.marginTop = '40px';
    el.style.padding = '20px';
    el.style.textAlign = 'center';
    el.style.color = 'rgba(255, 255, 255, 0.6)'; // Text alb-transparent
    el.style.fontSize = '1rem';
    
    // Stilizez si iconita daca exista
    const icon = el.querySelector('i');
    if(icon) {
        icon.style.fontSize = '48px';
        icon.style.marginBottom = '15px';
        icon.style.opacity = '0.8';
    }
}

async function fetchBlockedUsers(user, db, fb, ui) {
    const { collection, query, where, getDocs, doc, getDoc, deleteDoc } = fb;
    const { elList, elEmpty } = ui;

    try {
        const q = query(collection(db, "user_blocks"), where("blockerId", "==", user.uid));
        const snapshot = await getDocs(q);

        // --- CAZUL: LISTA GOALĂ ---
        if (snapshot.empty) {
            console.log("✅ Lista e goală. Forțez afișarea mesajului.");
            if(elList) elList.style.display = 'none';
            
            showEmptyState(elEmpty, `
                <i class="fa-solid fa-shield-cat"></i>
                <p data-i18n="blocked_empty_state">Nu ai niciun utilizator blocat.</p>
            `);
            return;
        }

        console.log(`✅ Găsite ${snapshot.size} elemente.`);
        
        // Cazul: Avem date
        if(elEmpty) elEmpty.style.display = 'none';
        if(elList) {
            elList.style.display = 'block'; // Sau flex
            elList.innerHTML = '';
        }

        for (const blockDoc of snapshot.docs) {
            const data = blockDoc.data();
            let name = "Utilizator";
            let avatar = "https://firebasestorage.googleapis.com/v0/b/vibelink3-888ba.appspot.com/o/default_profile_pic.png?alt=media";

            try {
                const profileSnap = await getDoc(doc(db, "users_profile", data.blockedId));
                if (profileSnap.exists()) {
                    const p = profileSnap.data();
                    if (p.name) name = p.name;
                    if (p.photoUrl) avatar = p.photoUrl;
                }
            } catch (e) {}

            const card = document.createElement('div');
            card.className = 'blocked-user-card';
            // Stiluri inline minime pentru card, restul din CSS
            card.style.cssText = "display: flex; align-items: center; justify-content: space-between; padding: 12px; background: rgba(255,255,255,0.05); margin-bottom: 8px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.1);";

            card.innerHTML = `
                <div style="display: flex; align-items: center; gap: 10px;">
                    <img src="${avatar}" style="width: 40px; height: 40px; border-radius: 50%; object-fit: cover;">
                    <span style="font-weight: bold; color: white;">${name}</span>
                </div>
                <button class="unblock-btn" style="background: transparent; border: 1px solid #ff3b30; color: #ff3b30; padding: 5px 12px; border-radius: 6px; cursor: pointer;">
                    Unblock
                </button>
            `;

            const btn = card.querySelector('button');
            btn.onclick = async () => {
                if(!confirm(`Deblochezi pe ${name}?`)) return;
                btn.innerText = "...";
                try {
                    await deleteDoc(doc(db, "user_blocks", blockDoc.id));
                    card.remove();
                    
                    // Verificăm dacă lista a devenit goală după ștergere
                    if(elList.children.length === 0) {
                        elList.style.display = 'none';
                        showEmptyState(elEmpty, `
                            <i class="fa-solid fa-shield-cat"></i>
                            <p data-i18n="blocked_empty_state">Nu ai niciun utilizator blocat.</p>
                        `);
                    }
                } catch(err) { alert(err.message); btn.innerText = "Unblock"; }
            };
            elList.appendChild(card);
        }

    } catch (error) {
        console.error("Eroare la fetch:", error);
    }
}