// firebase-config.js

// Importăm funcțiile necesare din SDK-uri
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, signInAnonymously } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-firestore.js";

// Configurare Firebase (Proiectul VibeLink3)
const firebaseConfig = {
  apiKey: "AIzaSyDBCdtiar9mhpJOUvQZlhHj5Vv38PSZhjE",
  authDomain: "vibelink3-888ba.firebaseapp.com",
  projectId: "vibelink3-888ba",
  storageBucket: "vibelink3-888ba.firebasestorage.app",
  messagingSenderId: "349281218255",
  appId: "1:349281218255:web:66a74d8efb342ab8f411ba",
  measurementId: "G-L7GD2L3PV3"
};

// Inițializează aplicația
const app = initializeApp(firebaseConfig);

// Inițializăm serviciile
export const auth = getAuth(app);
export const db = getFirestore(app);

// --- CONFIGURARE GOOGLE AUTH ---
export const googleProvider = new GoogleAuthProvider();

// AICI ESTE TRUCUL: Această linie forțează Google să îți arate lista de conturi de fiecare dată
googleProvider.setCustomParameters({
  prompt: 'select_account'
});

// Exportăm funcțiile
export { 
  signInWithPopup, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  signInAnonymously,
  doc, 
  getDoc
};