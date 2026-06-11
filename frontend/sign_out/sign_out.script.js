import { auth, db } from '../login/firebase-config.js';
import { signOut, deleteUser } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getDatabase, ref, remove } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-database.js";
import { doc, updateDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

console.log("Sign Out Script Loaded from /sign_out/ folder");

document.addEventListener('DOMContentLoaded', () => {
    const modal = document.getElementById('logout-modal');
    const cancelBtn = document.getElementById('cancel-logout-btn');
    const confirmBtn = document.getElementById('confirm-logout-btn');

    if (!modal || !confirmBtn) {
        console.error("Error: Logout modal not found in HTML.");
        return;
    }

    window.closeLogoutModal = function() {
        if (modal) {
            modal.classList.remove('show');
            setTimeout(() => { modal.style.display = 'none'; }, 300);
        }
    };

    window.openLogoutModal = function() {
        if (modal) {
            modal.style.display = 'flex';
            setTimeout(() => modal.classList.add('show'), 10);
        }
    };

    if (cancelBtn) {
        cancelBtn.addEventListener('click', (e) => {
            e.preventDefault();
            window.closeLogoutModal();
        });
    }

    if (confirmBtn) {
        confirmBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            confirmBtn.innerText = "Logging out...";
            
            try {
                const currentUser = auth.currentUser;
                
                if (currentUser) {
                    try {
                        const statusRef = doc(db, 'status', currentUser.uid);
                        await updateDoc(statusRef, { state: 'offline' });
                    } catch (dbError) {
                        console.warn("Status update skipped due to permissions.", dbError);
                    }

                    const dbRT = getDatabase();
                    await remove(ref(dbRT, `status/${currentUser.uid}`));

                    if (currentUser.isAnonymous) {
                        await deleteUser(currentUser);
                    } else {
                        await signOut(auth);
                    }
                } else {
                    await signOut(auth);
                }
                
                localStorage.clear();
                document.documentElement.style = "";
                document.body.className = "";
                
                window.location.href = '../login/index.html';
                
            } catch (error) {
                console.error("Logout error:", error);
                alert("Firebase Error: " + error.message);
                confirmBtn.innerText = "Log Out";
            }
        });
    }

    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) window.closeLogoutModal();
        });
    }
});