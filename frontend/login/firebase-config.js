// 1. IMPORT SERVICES
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getFirestore, collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-app-check.js";

// 2. YOUR CONFIGURATION
const firebaseConfig = {
  apiKey: "AIzaSyDBCdtiar9mhpJOUvQZlhHj5Vv38PSZhjE",
  authDomain: "vibelink3-888ba.firebaseapp.com",
  projectId: "vibelink3-888ba",
  storageBucket: "vibelink3-888ba.firebasestorage.app",
  messagingSenderId: "349281218255",
  appId: "1:349281218255:web:66a74d8efb342ab8f411ba",
  measurementId: "G-L7GD2L3PV3"
};

// 3. APP INITIALIZATION
const app = initializeApp(firebaseConfig);

// 4. INITIALIZE APP CHECK (ANTI-BOT)
const appCheck = initializeAppCheck(app, {
  provider: new ReCaptchaV3Provider('6Leq6SYtAAAAAAYtgVPOLbqXRtMxRhyy2-aBitgB'),
  isTokenAutoRefreshEnabled: true
});

// 5. SERVICES INITIALIZATION
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

// 6. GOOGLE AUTH CONFIGURATION
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account'
});

console.log("Firebase Config Initialized: Auth, DB, Storage, and App Check ready.");

// ============================================================
// 7. SAVE ITEM MODULE (GLOBAL HELPER)
// ============================================================

export async function saveItemToCollection(type, content) {
    const user = auth.currentUser;
    if (!user) {
        console.error("Error: You must be authenticated to save items.");
        alert("Please log in to continue.");
        return;
    }

    const validTypes = ['media', 'link', 'sticker'];
    if (!validTypes.includes(type)) {
        console.error(`Invalid item type: ${type}`);
        return;
    }

    try {
        await addDoc(collection(db, "saved_items"), {
            uid: user.uid,
            type: type,
            content: content,
            timestamp: serverTimestamp()
        });

        console.log(`Item saved successfully: [${type}]`);
        alert("Item saved successfully!");

    } catch (error) {
        console.error("Error saving item to collection:", error);
        alert("Error saving item. Please check the console for details.");
    }
}

// Add to window for testing purposes
window.saveItemToCollection = saveItemToCollection;

// 8. EXPORT INSTANCES
export { auth, db, googleProvider, app, storage, appCheck };