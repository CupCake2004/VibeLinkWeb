// firebase-config.js

// Importăm funcțiile necesare din SDK-uri
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, signInAnonymously } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-firestore.js";

// Obiectul tău de configurare Firebase
const firebaseConfig = {
  apiKey: "AIzaSyAg5S9iaRoLdV-mU1QmkYJb9VKrXLQKJqI",
  authDomain: "vibelinkweb.firebaseapp.com",
  projectId: "vibelinkweb",
  storageBucket: "vibelinkweb.appspot.com",
  messagingSenderId: "340232340005",
  appId: "1:340232340005:web:a8ece36182fc84a16235cc",
  measurementId: "G-W5VWL0875B"
};

// Inițializează aplicația Firebase
const app = initializeApp(firebaseConfig);

// Exportăm serviciile pentru a le putea folosi în script.js
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();

// Exportăm și funcțiile specifice de care avem nevoie
export { 
  signInWithPopup, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  signInAnonymously,
  doc, 
  getDoc
};