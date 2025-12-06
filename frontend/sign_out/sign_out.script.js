/* frontend/sign_out/sign_out.script.js */

// Importăm din folderul login (urcăm un nivel cu ..)
import { auth } from '../login/firebase-config.js';
import { signOut } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("🚀 Sign Out Script Loaded from /sign_out/ folder ✅");

document.addEventListener('DOMContentLoaded', () => {
    
    // Selectăm elementele (Ele există în app.html, deci le putem găsi)
    const modal = document.getElementById('logout-modal');
    const cancelBtn = document.getElementById('cancel-logout-btn');
    const confirmBtn = document.getElementById('confirm-logout-btn');

    // Verificare de siguranță
    if (!modal || !confirmBtn) {
        console.error("❌ EROARE: Nu găsesc modalul de logout în HTML.");
        return;
    }

    console.log("✅ Butoane Logout găsite & conectate.");

    // Funcție pentru închiderea modalului
    window.closeLogoutModal = function() {
        if (modal) {
            modal.classList.remove('show');
            setTimeout(() => { modal.style.display = 'none'; }, 300);
        }
    };

    // Funcție globală pentru deschidere (apelată din app.script.js)
    window.openLogoutModal = function() {
        if (modal) {
            modal.style.display = 'flex';
            setTimeout(() => modal.classList.add('show'), 10);
        }
    };

    // Eveniment: Anulează
    if (cancelBtn) {
        cancelBtn.addEventListener('click', (e) => {
            e.preventDefault();
            console.log("Click Cancel");
            window.closeLogoutModal();
        });
    }

    // Eveniment: Confirmă Deconectarea
    if (confirmBtn) {
        confirmBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            console.log("Click Confirm Logout");
            
            confirmBtn.innerText = "Se deconectează...";
            
            try {
                await signOut(auth);
                console.log("✅ Deconectat cu succes.");
                
                // Curățăm datele locale
                localStorage.clear();
                
                // Reset vizual
                document.documentElement.style = "";
                document.body.className = "";
                
                // Redirect la Login (ieșim din /app/ și intrăm în /login/)
                window.location.href = '../login/index.html';
                
            } catch (error) {
                console.error("Eroare la deconectare:", error);
                alert("Eroare: " + error.message);
                confirmBtn.innerText = "Deconectare";
            }
        });
    }

    // Închide la click pe fundal
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) window.closeLogoutModal();
        });
    }
});