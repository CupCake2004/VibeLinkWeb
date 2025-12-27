// 1. IMPORTĂM SERVICIILE
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getFirestore, collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js";

// 2. CONFIGURAREA TA
const firebaseConfig = {
  apiKey: "AIzaSyDBCdtiar9mhpJOUvQZlhHj5Vv38PSZhjE",
  authDomain: "vibelink3-888ba.firebaseapp.com",
  projectId: "vibelink3-888ba",
  storageBucket: "vibelink3-888ba.firebasestorage.app",
  messagingSenderId: "349281218255",
  appId: "1:349281218255:web:66a74d8efb342ab8f411ba",
  measurementId: "G-L7GD2L3PV3"
};

// 3. INIȚIALIZARE APLICAȚIE
const app = initializeApp(firebaseConfig);

// 4. INIȚIALIZARE SERVICII
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

// 5. CONFIGURARE GOOGLE AUTH
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account'
});

console.log("🔥 Firebase Config Initialized: Auth, DB, Storage ready.");

// ============================================================
// 6. MODUL SALVARE ELEMENTE (HELPER GLOBAL)
// ============================================================

// NOTĂ: Aici avem 'export' în față, deci NU o mai punem în lista de jos
export async function saveItemToCollection(type, content) {
    const user = auth.currentUser;
    if (!user) {
        console.error("⛔ Eroare Salvare: Trebuie să fii autentificat!");
        alert("Te rog să te autentifici.");
        return;
    }

    const validTypes = ['media', 'link', 'sticker'];
    if (!validTypes.includes(type)) {
        console.error(`⛔ Tip invalid: ${type}`);
        return;
    }

    try {
        await addDoc(collection(db, "saved_items"), {
            uid: user.uid,
            type: type,
            content: content,
            timestamp: serverTimestamp()
        });

        console.log(`✅ Element salvat: [${type}]`);
        alert("Element salvat cu succes!");

    } catch (error) {
        console.error("❌ Eroare la salvare:", error);
        alert("Eroare la salvare. Vezi consola.");
    }
}

// O punem pe window pentru teste
window.saveItemToCollection = saveItemToCollection;

// 7. EXPORTĂM INSTANȚELE
// MODIFICARE: Am scos 'saveItemToCollection' de aici pentru că e deja exportată sus
export { auth, db, googleProvider, app, storage };