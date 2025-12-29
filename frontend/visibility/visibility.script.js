console.log("✅ Visibility Module Loaded (Synced Version)");

// 1. IMPORTURI CORECTE (Versiunea 10.11.1 pentru a se potrivi cu logarea)
import { getFirestore, doc, getDoc, setDoc, serverTimestamp } 
from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { getAuth, onAuthStateChanged } 
from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

const db = getFirestore();
const auth = getAuth();

// Variabilă globală pentru a reține utilizatorul curent
let currentUser = null;

// Funcția de start apelată de Settings Controller
window.initVisibility = function(containerId) {
    console.log(`🚀 Init Visibility Logic in: ${containerId}`);
    
    const toggle = document.getElementById('private-account-toggle');
    if(toggle) toggle.disabled = true; // Dezactivăm până la detectarea userului

    // Așteptăm sincronizarea Auth înainte de a face orice
    onAuthStateChanged(auth, (user) => {
        if (user) {
            currentUser = user;
            console.log(`👤 Auth Detected for Visibility: ${user.uid}`);
            
            // 1. Încărcăm starea din baza de date
            loadPrivacySetting();

            // 2. Activăm ascultătorul pentru buton (Event Listener)
            setupEventListeners();
        } else {
            console.log("❌ No user logged in (Visibility Script)");
            if(toggle) toggle.disabled = true;
        }
    });
};

function setupEventListeners() {
    const toggle = document.getElementById('private-account-toggle');
    
    if (toggle) {
        // Folosim o abordare care previne listeneri multipli (cloneNode e opțional, dar aici suprascriem onchange e mai safe rapid)
        toggle.onchange = function() {
            handlePrivacyToggle(this.checked);
        };
        console.log("👂 Event Listener attached to toggle");
    } else {
        console.error("❌ Butonul #private-account-toggle nu a fost găsit!");
    }
}

// 1. Încărcăm setarea din colecția 'user_visibility'
async function loadPrivacySetting() {
    if (!currentUser) return;

    const toggle = document.getElementById('private-account-toggle');
    
    try {
        const userRef = doc(db, "user_visibility", currentUser.uid);
        const docSnap = await getDoc(userRef);

        if (docSnap.exists()) {
            const data = docSnap.data();
            const isPrivate = data.isPrivate === true; 
            
            console.log(`📥 Loaded Privacy Status: ${isPrivate}`);

            if(toggle) {
                toggle.checked = isPrivate;
                toggle.disabled = false; // Activăm butonul
            }
        } else {
            console.log("📥 No privacy doc found, creating default Public (false)");
            // Dacă nu există documentul, îl creăm acum pentru a evita erori viitoare
            await setDoc(userRef, {
                isPrivate: false,
                updatedAt: serverTimestamp(),
                uid: currentUser.uid
            }, { merge: true });

            if(toggle) {
                toggle.checked = false;
                toggle.disabled = false;
            }
        }
    } catch (error) {
        console.error("Error loading privacy settings:", error);
        if(toggle) toggle.disabled = false;
    }
}

// 2. Salvăm setarea în colecția 'user_visibility'
async function handlePrivacyToggle(isChecked) {
    if (!currentUser) {
        alert("Eroare: Nu ești autentificat!");
        return;
    }

    console.log(`🔄 Attempting to save: isPrivate = ${isChecked} for UID: ${currentUser.uid}`);

    // Feedback vizual imediat (opțional, poți adăuga un spinner mic dacă vrei)
    
    try {
        const userRef = doc(db, "user_visibility", currentUser.uid);
        
        await setDoc(userRef, {
            isPrivate: isChecked, 
            updatedAt: serverTimestamp(),
            uid: currentUser.uid
        }, { merge: true });

        console.log(`✅ Privacy setting SAVED successfully in DB as: ${isChecked}`);

    } catch (error) {
        console.error("❌ Error updating privacy:", error);
        
        // Dacă eșuează, dăm switch-ul înapoi vizual
        const toggle = document.getElementById('private-account-toggle');
        if(toggle) toggle.checked = !isChecked;
        
        alert("Eroare la salvare. Verifică conexiunea.");
    }
}