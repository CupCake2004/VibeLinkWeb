import { auth, db } from '../login/firebase-config.js';
import { doc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getProfileStatusPresentation } from '../profile_presence.runtime.js?v=20260915-profile-dnd-v13';
import { setProfileAvatarSource } from '../profile_avatar.runtime.js?v=20260915-profile-status-v12';

let menuProfileUnsubscribe = null;
let menuAuthUnsubscribe = null;
let menuEventController = null;
let menuRevision = 0;

window.destroy_profile = function() {
    menuRevision += 1;
    menuEventController?.abort();
    menuEventController = null;
    menuProfileUnsubscribe?.();
    menuProfileUnsubscribe = null;
    menuAuthUnsubscribe?.();
    menuAuthUnsubscribe = null;
};

window.init_profile = function() {
    window.destroy_profile();
    const revision = menuRevision;
    const avatarImg = document.getElementById('dropdown-profile-avatar');
    const nameText = document.getElementById('dropdown-profile-name');
    if (!avatarImg) return;
    menuEventController = new AbortController();
    const eventOptions = { signal: menuEventController.signal };
    const isCurrentMenu = () => revision === menuRevision && avatarImg.isConnected;
    let savedStatus = 'online';
    let savingStatus = false;
    const feedback = document.getElementById('profile-status-feedback');
    setProfileAvatarSource(avatarImg, auth.currentUser?.photoURL);
    
    // 1. LOGOUT ACTION
    const logoutBtn = document.getElementById('dropdown-logout-btn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            window.destroy_profile();
            document.querySelectorAll('.header-dropdown-container').forEach(c => c.innerHTML = '');
            const logoutModal = document.getElementById('logout-modal');
            if (logoutModal) logoutModal.style.display = 'flex';
        }, eventOptions);
    }

    // 2. SETTINGS ACTION (AICI ERA PROBLEMA: "profil" în loc de "edit-profile")
    const settingsBtn = document.querySelector('.profile-menu-item[data-action="settings"]');
    if (settingsBtn) {
        settingsBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            window.destroy_profile();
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
        }, eventOptions);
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
        }, eventOptions);

        btnBackMain.addEventListener('click', (e) => {
            e.stopPropagation();
            mainMenu.classList.remove('slide-out-left');
            statusMenu.classList.remove('slide-in-right');
        }, eventOptions);
    }

    // 4. STATUS SELECTION LOGIC
    const statusOptions = document.querySelectorAll('.status-option');
    statusOptions.forEach(option => {
        option.addEventListener('click', async (e) => {
            e.stopPropagation();
            const currentUser = auth.currentUser;
            if (!currentUser || savingStatus || !isCurrentMenu()) return;
            const isCurrentUserMenu = () => isCurrentMenu() && auth.currentUser?.uid === currentUser.uid;
            const newStatus = option.getAttribute('data-status');
            if (!['online', 'dnd', 'offline'].includes(newStatus)) return;
            const previousStatus = savedStatus;
            savingStatus = true;
            statusOptions.forEach(button => { button.disabled = true; });
            if (feedback) feedback.hidden = true;
            
            updateStatusUI(newStatus);
            if (btnBackMain) btnBackMain.click();

            try {
                const userRef = doc(db, "users_profile", currentUser.uid);
                // The Profile dashboard listens to this same document, including
                // local snapshots, so its badge updates without a page refresh.
                await setDoc(userRef, { activeStatus: newStatus }, { merge: true });
                if (isCurrentUserMenu()) savedStatus = newStatus;
            } catch (error) {
                console.error("Error updating active status in Firebase: ", error);
                if (isCurrentUserMenu()) {
                    savedStatus = previousStatus;
                    updateStatusUI(previousStatus);
                    if (feedback) {
                        feedback.textContent = 'Could not save status. Please try again.';
                        feedback.hidden = false;
                    }
                }
            } finally {
                savingStatus = false;
                if (isCurrentMenu()) statusOptions.forEach(button => { button.disabled = !auth.currentUser; });
            }
        }, eventOptions);
    });

    // 5. LOAD CURRENT USER DATA
    menuAuthUnsubscribe = onAuthStateChanged(auth, currentUser => {
        menuProfileUnsubscribe?.();
        menuProfileUnsubscribe = null;
        if (!isCurrentMenu()) return;
        statusOptions.forEach(button => { button.disabled = !currentUser || savingStatus; });
        if (!currentUser) {
            setProfileAvatarSource(avatarImg);
            if (nameText) nameText.textContent = '';
            updateStatusUI('offline');
            return;
        }
        if (nameText) {
            nameText.removeAttribute('data-i18n'); 
            nameText.innerText = currentUser.displayName || "Anonymous";
        }
        setProfileAvatarSource(avatarImg, currentUser.photoURL);

        const userRef = doc(db, "users_profile", currentUser.uid);
        menuProfileUnsubscribe = onSnapshot(userRef, docSnap => {
            if (!isCurrentMenu() || auth.currentUser?.uid !== currentUser.uid) return;
            const data = docSnap.exists() ? docSnap.data() : {};

                const profileName =
                    typeof data.name === 'string' &&
                    data.name.trim()
                        ? data.name.trim()
                        : currentUser.displayName ||
                          currentUser.email
                              ?.split('@')[0]
                              ?.trim() ||
                          "Utilizator";

                if (nameText) {
                    nameText.removeAttribute('data-i18n');
                    nameText.innerText = profileName;
                }

                setProfileAvatarSource(avatarImg, data.photoUrl, data.photoURL, currentUser.photoURL);
                savedStatus = getProfileStatusPresentation(data.activeStatus).status;
                updateStatusUI(savedStatus);
        }, err => {
            console.error("Could not fetch profile menu data: ", err);
            if (isCurrentMenu()) setProfileAvatarSource(avatarImg, currentUser.photoURL);
        });
    });
};

// UI Updater Helper
function updateStatusUI(status) {
    const presentation = getProfileStatusPresentation(status);
    status = presentation.status;
    const dot = document.querySelector('#current-status-badge .status-dot');
    const text = document.getElementById('current-status-text');
    
    if (!dot || !text) return;

    dot.className = 'status-dot';
    dot.style.backgroundColor = '';
    dot.style.boxShadow = '';
    dot.style.border = '';
    dot.style.display = 'inline-block';
    dot.innerHTML = ''; 

    const i18nKey = presentation.key;
    const fallbackText = presentation.label;

    switch(status) {
        case 'online':
            dot.classList.add('online');
            dot.style.backgroundColor = presentation.color;
            dot.style.boxShadow = '0 0 8px rgba(52, 199, 89, 0.4)';
            break;
        case 'dnd':
            dot.classList.add('dnd');
            dot.style.backgroundColor = presentation.color;
            dot.style.boxShadow = '0 0 8px rgba(255, 59, 48, 0.4)';
            dot.style.display = 'flex';
            dot.style.alignItems = 'center';
            dot.style.justifyContent = 'center';
            dot.innerHTML = '<i class="fa-solid fa-minus" style="font-size: 6px; color: white;"></i>';
            break;
        case 'offline':
            dot.classList.add('offline');
            dot.style.backgroundColor = 'transparent';
            dot.style.border = '2px solid #8E8E93';
            dot.style.boxSizing = 'border-box';
            break;
    }
    
    text.setAttribute('data-i18n', i18nKey);
    const translated = window.LanguageProvider?.getText?.(i18nKey);
    text.innerText = translated && translated !== i18nKey ? translated : fallbackText;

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
