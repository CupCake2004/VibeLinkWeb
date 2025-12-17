import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("👤 Profile Script: STANDARD MODE ACTIVE");

let currentUser = null;

// --- 1. RADARUL (Verifică constant dacă pagina s-a deschis) ---
setInterval(() => {
    // Căutăm câmpul de nume
    const nameInput = document.getElementById('inp-name');
    
    // Dacă nu există HTML-ul, nu facem nimic (așteptăm)
    if (!nameInput) return;

    // Verificăm dacă am încărcat deja datele (ca să nu le încărcăm de 100 de ori)
    const isLoaded = nameInput.getAttribute('data-loaded') === 'true';

    // Dacă HTML-ul e gol și avem userul logat -> ÎNCĂRCĂM DATELE
    if (!isLoaded && currentUser) {
        console.log(">> Formular detectat. Populez datele...");
        loadData(currentUser);
        setupEvents(); // Activăm butonul de salvare
    }
}, 500); // Verifică de 2 ori pe secundă

// --- 2. AUTENTIFICAREA (O singură dată) ---
if (auth) {
    onAuthStateChanged(auth, (user) => {
        if (user) {
            currentUser = user;
            // Încercare imediată (dacă HTML-ul e deja acolo)
            const nameInput = document.getElementById('inp-name');
            if (nameInput) loadData(user);
        }
    });
}

// --- 3. ÎNCĂRCAREA DATELOR DIN FIREBASE ---
async function loadData(user) {
    try {
        const snap = await getDoc(doc(db, "users", user.uid));
        if (snap.exists()) {
            const d = snap.data();
            
            // Funcție simplă de pus text în input
            const set = (id, val) => { 
                const el = document.getElementById(id); 
                if(el) el.value = val || ''; 
            };

            // Punem datele (Fără Username, cum ai cerut)
            set('inp-name', d.name);
            set('inp-website', d.website);
            set('inp-bio', d.bio);
            set('inp-gender', d.gender);
            
            // Toggle și Poza
            if(document.getElementById('inp-suggestions')) {
                document.getElementById('inp-suggestions').checked = d.showSuggestions === true;
            }
            if(d.photoUrl && document.getElementById('preview-avatar')) {
                document.getElementById('preview-avatar').src = d.photoUrl;
            }
            if(d.bio && document.getElementById('char-count')) {
                document.getElementById('char-count').innerText = d.bio.length;
            }

            // PUNEM ȘTAMPILA CĂ AM TERMINAT
            const nameInput = document.getElementById('inp-name');
            if(nameInput) nameInput.setAttribute('data-loaded', 'true');
        }
    } catch(e) { console.error("Eroare încărcare:", e); }
}

// --- 4. ACTIVAREA BUTOANELOR ---
function setupEvents() {
    const btn = document.getElementById('btn-save-profile');
    
    // Dacă butonul există, îi punem funcția de salvare
    if (btn) {
        // Folosim .onclick direct ca să fim siguri că nu se dublează
        btn.onclick = (e) => {
            e.preventDefault();
            saveData();
        };
    }

    // Upload Poză
    window.triggerUpload = () => {
        const fileIn = document.getElementById('file-upload-input');
        if(fileIn) fileIn.click();
    };

    // Contor Caractere Bio
    const bio = document.getElementById('inp-bio');
    if (bio) {
        bio.oninput = (e) => {
            const c = document.getElementById('char-count');
            if(c) c.innerText = e.target.value.length;
        };
    }
}

// --- 5. SALVAREA DATELOR ---
async function saveData() {
    if(!currentUser) return;
    
    const btn = document.getElementById('btn-save-profile');
    const oldText = btn.innerText;
    
    btn.innerText = "Se salvează...";
    btn.disabled = true;

    const data = {
        name: document.getElementById('inp-name').value,
        website: document.getElementById('inp-website').value,
        bio: document.getElementById('inp-bio').value,
        gender: document.getElementById('inp-gender').value,
        showSuggestions: document.getElementById('inp-suggestions')?.checked,
        lastUpdated: new Date().toISOString()
    };

    try {
        await setDoc(doc(db, "users", currentUser.uid), data, { merge: true });
        
        btn.innerText = "Salvat!";
        // Resetăm butonul după 2 secunde
        setTimeout(() => { 
            btn.innerText = oldText; 
            btn.disabled = false;
        }, 2000);
    } catch(e) {
        console.error(e);
        btn.innerText = "Eroare";
        setTimeout(() => { 
            btn.innerText = oldText; 
            btn.disabled = false;
        }, 2000);
    }
}