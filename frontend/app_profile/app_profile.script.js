import { auth, db } from '../login/firebase-config.js';
import { doc, updateDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

window.init_profile = function() {
    
    // 1. LOGOUT ACTION
    const logoutBtn = document.getElementById('dropdown-logout-btn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            document.querySelectorAll('.header-dropdown-container').forEach(c => c.innerHTML = '');
            const logoutModal = document.getElementById('logout-modal');
            if (logoutModal) logoutModal.style.display = 'flex';
        });
    }

    // 2. SETTINGS ACTION (AICI ERA PROBLEMA: "profil" în loc de "edit-profile")
    const settingsBtn = document.querySelector('.profile-menu-item[data-action="settings"]');
    if (settingsBtn) {
        settingsBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            document.querySelectorAll('.header-dropdown-container').forEach(c => c.innerHTML = '');
            sessionStorage.setItem('settings_initial_tab', 'profil'); // Reparat
            
            // Nu doar dăm click virtual pe buton, ci apelăm direct funcția globală
            if(window.switchTab) {
                window.switchTab(null, 'profil');
            }
            
            // Dacă modulul setărilor nu e deschis, îl deschidem acum
            const overlayContainer = document.getElementById('overlay-container');
            if (overlayContainer && !overlayContainer.classList.contains('active')) {
                 const moreBtn = document.querySelector('.dropdown-item.nav-action[data-page="settings"]');
                 if(moreBtn) moreBtn.click();
            }
        });
    }

    // 3. MENU TOGGLE ANIMATION
    const mainMenu = document.getElementById('profile-main-menu');
    const statusMenu = document.getElementById('profile-status-menu');
    const btnOpenStatus = document.getElementById('btn-open-status');
    const btnBackMain = document.getElementById('btn-back-main');

    if (btnOpenStatus && btnBackMain && mainMenu && statusMenu) {
        btnOpenStatus.addEventListener('click', (e) => {
            e.stopPropagation();
            mainMenu.classList.add('slide-out-left');
            statusMenu.classList.add('slide-in-right');
        });

        btnBackMain.addEventListener('click', (e) => {
            e.stopPropagation();
            mainMenu.classList.remove('slide-out-left');
            statusMenu.classList.remove('slide-in-right');
        });
    }

    // 4. STATUS SELECTION LOGIC
    const statusOptions = document.querySelectorAll('.status-option');
    statusOptions.forEach(option => {
        option.addEventListener('click', async (e) => {
            e.stopPropagation();
            const newStatus = option.getAttribute('data-status');
            
            updateStatusUI(newStatus);
            if (btnBackMain) btnBackMain.click();

            const currentUser = auth.currentUser;
            if (currentUser) {
                try {
                    const userRef = doc(db, "users_profile", currentUser.uid);
                    await updateDoc(userRef, { activeStatus: newStatus });
                } catch (error) {
                    console.error("Error updating active status in Firebase: ", error);
                }
            }
        });
    });

    // 5. LOAD CURRENT USER DATA
    const currentUser = auth.currentUser;
    const avatarImg = document.getElementById('dropdown-profile-avatar');
    const nameText = document.getElementById('dropdown-profile-name');

    if (currentUser) {
        if (nameText) {
            nameText.removeAttribute('data-i18n'); 
            nameText.innerText = currentUser.displayName || "Anonymous";
        }
        if (avatarImg && currentUser.photoURL) {
            avatarImg.src = currentUser.photoURL;
        }

        const userRef = doc(db, "users_profile", currentUser.uid);
        getDoc(userRef).then(docSnap => {
            if (docSnap.exists()) {
                const data = docSnap.data();

                const profileName =
                    typeof data.name === 'string' &&
                    data.name.trim()
                        ? data.name.trim()
                        : currentUser.displayName ||
                          currentUser.email
                              ?.split('@')[0]
                              ?.trim() ||
                          "Utilizator";

                const profilePhoto =
                    typeof data.photoUrl === 'string' &&
                    data.photoUrl.trim()
                        ? data.photoUrl.trim()
                        : currentUser.photoURL;

                if (nameText) {
                    nameText.removeAttribute('data-i18n');
                    nameText.innerText = profileName;
                }

                if (avatarImg && profilePhoto) {
                    avatarImg.src = profilePhoto;
                }

                if (data.activeStatus) {
                    updateStatusUI(data.activeStatus);
                }
            }
        }).catch(err => console.error("Could not fetch status: ", err));
    }
};

// UI Updater Helper
function updateStatusUI(status) {
    const dot = document.querySelector('#current-status-badge .status-dot');
    const text = document.getElementById('current-status-text');
    
    if (!dot || !text) return;

    dot.className = 'status-dot';
    dot.style.backgroundColor = '';
    dot.style.boxShadow = '';
    dot.style.border = '';
    dot.style.display = 'inline-block';
    dot.innerHTML = ''; 

    let i18nKey = '';
    let fallbackText = '';

    switch(status) {
        case 'online':
            dot.classList.add('online');
            dot.style.backgroundColor = '#34C759';
            dot.style.boxShadow = '0 0 8px rgba(52, 199, 89, 0.4)';
            i18nKey = 'status_online';
            fallbackText = 'Online';
            break;
        case 'dnd':
            dot.classList.add('dnd');
            dot.style.backgroundColor = '#FF3B30';
            dot.style.boxShadow = '0 0 8px rgba(255, 59, 48, 0.4)';
            dot.style.display = 'flex';
            dot.style.alignItems = 'center';
            dot.style.justifyContent = 'center';
            dot.innerHTML = '<i class="fa-solid fa-minus" style="font-size: 6px; color: white;"></i>';
            i18nKey = 'status_dnd';
            fallbackText = 'Do Not Disturb';
            break;
        case 'offline':
            dot.classList.add('offline');
            dot.style.backgroundColor = 'transparent';
            dot.style.border = '2px solid #8E8E93';
            dot.style.boxSizing = 'border-box';
            i18nKey = 'status_offline';
            fallbackText = 'Offline';
            break;
    }
    
    text.setAttribute('data-i18n', i18nKey);
    text.innerText = window.LanguageProvider ? window.LanguageProvider.getText(i18nKey) : fallbackText;

    const options = document.querySelectorAll('.status-option');
    options.forEach(opt => {
        if (opt.getAttribute('data-status') === status) {
            opt.classList.add('active-status');
        } else {
            opt.classList.remove('active-status');
        }
    });
}

window.init_profile();
