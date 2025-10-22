console.log("SCRIPT-UL PENTRU PROFIL S-A ÎNCĂRCAT CORECT!");

// Aici va veni logica specifică paginii de profil:
// - Preluarea datelor utilizatorului din Firestore
// - Logica pentru butoanele de setări
// - Funcția de Deconectare (Logout)

// Adăugăm un mic test să vedem că funcționează
document.addEventListener('DOMContentLoaded', () => {
    const logoutButton = document.getElementById('logout-btn');
    if (logoutButton) {
        logoutButton.addEventListener('click', (event) => {
            event.preventDefault(); // Oprește link-ul din a naviga
            alert("Butonul de Deconectare a fost apăsat! Scriptul funcționează!");
            // Aici va veni logica reală de la Firebase pentru signOut
        });
    }
});
