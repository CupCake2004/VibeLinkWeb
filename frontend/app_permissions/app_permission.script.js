console.log("✅ App Permissions - Feedback Version Loaded");

window.initAppPermissions = function(containerId) {
    console.log(`🚀 Init Permissions UI`);
    // Verificăm starea la încărcare
    refreshAllStatuses();
};

async function refreshAllStatuses() {
    await updateStatusUI('camera', 'card-camera', 'status-camera');
    await updateStatusUI('microphone', 'card-mic', 'status-mic');
    await updateStatusUI('geolocation', 'card-geo', 'status-geo');
    await updateNotificationStatus();
}

// Funcție care doar citește starea (fără să deschidă popup)
async function updateStatusUI(apiName, cardId, statusId) {
    const card = document.getElementById(cardId);
    const status = document.getElementById(statusId);
    if (!card || !status) return;

    try {
        const result = await navigator.permissions.query({ name: apiName });
        applyVisuals(card, status, result.state);
        
        // Dacă utilizatorul schimbă setarea din browser, actualizăm live
        result.onchange = function() {
            applyVisuals(card, status, this.state);
        };
    } catch (error) {
        // Unele browsere nu suportă interogarea directă
        status.innerText = "Inactiv";
        card.classList.remove('granted', 'denied');
    }
}

async function updateNotificationStatus() {
    const card = document.getElementById('card-notif');
    const status = document.getElementById('status-notif');
    if (!card || !status) return;

    let state = Notification.permission; // 'granted', 'denied', 'default'
    applyVisuals(card, status, state === 'default' ? 'prompt' : state);
}

// Funcția care schimbă culorile
function applyVisuals(card, statusEl, state) {
    // Resetăm clasele
    card.classList.remove('granted', 'denied');
    statusEl.classList.remove('active', 'blocked');

    if (state === 'granted') {
        card.classList.add('granted'); // Se face verde
        statusEl.innerHTML = '<span style="color:#00e676">● ACTIVAT</span>';
        statusEl.classList.add('active');
    } else if (state === 'denied') {
        card.classList.add('denied'); // Se face roșu
        statusEl.innerHTML = '<span style="color:#ff1744">● BLOCAT</span>';
        statusEl.classList.add('blocked');
    } else {
        // Starea 'prompt' (când nu ai apăsat încă nimic)
        statusEl.innerHTML = '<span style="color:#fff">● INACTIV</span>';
    }
}

// ==========================================
// FUNCȚIA DE PE BUTONUL ALBASTRU (ACTION)
// ==========================================
window.requestPermission = function(type) {
    console.log(`📡 Solicitare activare: ${type}`);

    if (type === 'geolocation') {
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                alert("Locație activată cu succes!");
                refreshAllStatuses();
            },
            (err) => {
                handleError(err, 'Locația');
                refreshAllStatuses();
            }
        );
    } 
    else if (type === 'notifications') {
        Notification.requestPermission().then(permission => {
            if (permission === 'granted') {
                window.dispatchEvent(
                    new CustomEvent(
                        'vibelink:notification-permission-granted'
                    )
                );
            }

            if(permission === 'granted') alert("Notificările sunt active!");
            refreshAllStatuses();
        });
    }
    else if (type === 'camera' || type === 'microphone') {
        const constraints = type === 'camera' ? { video: true } : { audio: true };
        
        // AICI SE DESCHIDE POPUP-UL DE SISTEM
        navigator.mediaDevices.getUserMedia(constraints)
            .then(stream => {
                // Succes! Oprim stream-ul (nu vrem să te vedem, doar să activăm permisiunea)
                stream.getTracks().forEach(t => t.stop());
                
                // Actualizăm UI-ul
                refreshAllStatuses();
            })
            .catch((err) => {
                // Dacă intră aici, înseamnă că ai dat BLOCK sau e deja blocat
                handleError(err, type === 'camera' ? 'Camera' : 'Microfonul');
                refreshAllStatuses();
            });
    }
};

function handleError(error, name) {
    console.error(error);
    // Verificăm dacă eroarea este de tip "PermissionDenied"
    if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        alert(`⚠️ ACCES BLOCAT!\n\nBrowserul tău a blocat accesul la ${name}.\n\nTe rugăm să apeși pe lacătul 🔒 din bara de adrese și să schimbi setarea pe "Allow".`);
    } else {
        alert(`Eroare la activare ${name}: ${error.message}`);
    }
}
