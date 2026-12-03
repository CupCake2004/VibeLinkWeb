// 1. IMPORT SERVICES
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-app.js";
import { getAuth, connectAuthEmulator } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getFirestore, connectFirestoreEmulator, collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-app-check.js";
import {directEmulatorConfig} from '../analysis/direct-base/main-app/gate.mjs';
import {loadStructuralQaConfig, structuralQaOrigin, structuralQaRequested} from '../app/structural-cloud-qa.mjs';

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
const directEmulator=directEmulatorConfig();
const structuralQa = structuralQaOrigin() || structuralQaRequested() ||
  ['reciprocityOnlineQa','verifiedObservationsOnlineQa','deviceObservationsOnlineQa'].some(k=>new URLSearchParams(globalThis.location?.search || '').has(k)) ? await loadStructuralQaConfig() : null;
if (structuralQa?.firebase.apiKey === firebaseConfig.apiKey) throw new Error('structural-qa-production-api-key');
const app = initializeApp(structuralQa?.firebase ?? (directEmulator ? {apiKey:'demo-only-not-a-secret',projectId:directEmulator.projectId,authDomain:'localhost'} : firebaseConfig));

// 4. INITIALIZE APP CHECK (ANTI-BOT)
const appCheck = directEmulator ? null : initializeAppCheck(app, {
  provider: structuralQa ? new ReCaptchaEnterpriseProvider(structuralQa.appCheckSiteKey)
    : new ReCaptchaV3Provider('6Leq6SYtAAAAAAYtgVPOLbqXRtMxRhyy2-aBitgB'),
  isTokenAutoRefreshEnabled: true
});

// 5. SERVICES INITIALIZATION
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);
if(directEmulator){
  connectAuthEmulator(auth,directEmulator.authOrigin,{disableWarnings:true});
  connectFirestoreEmulator(db,'127.0.0.1',directEmulator.firestorePort);
}

// SDK initialization does not prove that the browser obtained a valid
// attestation. A local token smoke test is kept under tools/qa/.
console.log("Firebase SDK initialized; App Check attestation is verified separately.");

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
export { auth, db, app, storage, appCheck, structuralQa };
