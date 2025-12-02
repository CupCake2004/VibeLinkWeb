console.log("🔥 Firebase Data Manager Loaded");

// Funcție generică de SALVARE
// collectionName: ex 'user_settings', 'user_emotions'
// data: obiectul cu date { notifications: true, theme: 'dark' }
window.saveToFirestore = async function(collectionName, data) {
    const user = firebase.auth().currentUser;
    
    if (!user) {
        console.warn("⚠️ Utilizator neautentificat. Salvez în LocalStorage ca fallback.");
        // Fallback: Salvăm local dacă nu e logat
        localStorage.setItem(collectionName, JSON.stringify(data));
        return;
    }

    try {
        const db = firebase.firestore();
        // Folosim set cu { merge: true } ca să nu ștergem alte câmpuri existente
        await db.collection(collectionName).doc(user.uid).set(data, { merge: true });
        console.log(`✅ Salvat în Firestore [${collectionName}]:`, data);
    } catch (error) {
        console.error("🚨 Eroare la salvarea în Firestore:", error);
    }
};

// Funcție generică de ÎNCĂRCARE
// Returnează datele sau null
window.loadFromFirestore = async function(collectionName) {
    const user = firebase.auth().currentUser;

    if (!user) {
        console.warn("⚠️ Utilizator neautentificat. Încarc din LocalStorage.");
        const localData = localStorage.getItem(collectionName);
        return localData ? JSON.parse(localData) : null;
    }

    try {
        const db = firebase.firestore();
        const doc = await db.collection(collectionName).doc(user.uid).get();

        if (doc.exists) {
            console.log(`📥 Încărcat din Firestore [${collectionName}]:`, doc.data());
            return doc.data();
        } else {
            console.log(`ℹ️ Nicio dată găsită în [${collectionName}].`);
            return null;
        }
    } catch (error) {
        console.error("🚨 Eroare la citirea din Firestore:", error);
        return null;
    }
};

// Funcție helper pentru a aștepta logarea (Firebase Auth e asincron)
window.ensureAuth = function() {
    return new Promise((resolve) => {
        const unsubscribe = firebase.auth().onAuthStateChanged((user) => {
            unsubscribe();
            resolve(user);
        });
    });
};