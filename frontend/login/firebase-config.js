// 1. IMPORTĂM SERVICIILE (Adăugăm și STORAGE pentru poze)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js"; // <--- LINIE NOUĂ

// 2. CONFIGURAREA TA (Proiectul VibeLink3)
const firebaseConfig = {
  apiKey: "AIzaSyDBCdtiar9mhpJOUvQZlhHj5Vv38PSZhjE",
  authDomain: "vibelink3-888ba.firebaseapp.com",
  projectId: "vibelink3-888ba",
  storageBucket: "vibelink3-888ba.firebasestorage.app", // Aici se vor duce pozele
  messagingSenderId: "349281218255",
  appId: "1:349281218255:web:66a74d8efb342ab8f411ba",
  measurementId: "G-L7GD2L3PV3"
};

// 3. INIȚIALIZARE APLICAȚIE
const app = initializeApp(firebaseConfig);

// 4. INIȚIALIZARE SERVICII
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app); // <--- LINIE NOUĂ (Activează încărcarea de fișiere)

// 5. CONFIGURARE GOOGLE AUTH
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account'
});

console.log("🔥 Firebase Config Initialized: Auth, DB, Storage, GoogleProvider ready.");

// 6. EXPORTĂM INSTANȚELE (Inclusiv storage)
export { auth, db, googleProvider, app, storage };
