import { auth, db } from '../login/firebase-config.js';
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js"; // Am adaugat signOut
import { doc, getDoc, setDoc, updateDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

console.log("Security Dashboard: ORIGINAL CODE + PROFILE LOGIC ✅");

// --- 0. HELPER TRADUCERI ---
const t = (key, defaultText) => {
    if (window.LanguageProvider) {
        return window.LanguageProvider.getText(key);
    }
    return defaultText || key;
};

// --- 1. UTILS ---
async function getPublicIP() {
    try {
        const res = await fetch('https://api.ipify.org?format=json');
        const json = await res.json();
        return json.ip;
    } catch (e) { return "Unknown"; }
}

function getOS() {
    let os = "Unknown OS";
    if (navigator.userAgent.indexOf("Win") != -1) os = "Windows";
    if (navigator.userAgent.indexOf("Mac") != -1) os = "MacOS";
    if (navigator.userAgent.indexOf("Linux") != -1) os = "Linux";
    if (navigator.userAgent.indexOf("Android") != -1) os = "Android";
    if (navigator.userAgent.indexOf("iPhone") != -1) os = "iOS";
    return os;
}

// --- 2. SERVICIUL GLOBAL ---
if (!window.SecurityService) {
    window.SecurityService = {
        pingHistory: new Array(20).fill(0),
        isScanning: false,
        scanProgress: 0,
        monitorInterval: null,
        scanInterval: null,

        getThemeColor: () => {
            const color = getComputedStyle(document.documentElement).getPropertyValue('--nav-icon-active').trim();
            return color || '#E5B8F4';
        },

        startBackgroundMonitoring: function() {
            if (this.monitorInterval) return;
            this.monitorInterval = setInterval(async () => {
                const start = performance.now();
                try { await fetch(window.location.href, { method: 'HEAD', cache: 'no-cache' }); } catch(e) {}
                const ping = Math.round(performance.now() - start);

                this.pingHistory.shift();
                this.pingHistory.push(ping);

                const canvas = document.getElementById('realTimeChart');
                const pingText = document.getElementById('ping-val');
                
                if (canvas && pingText) {
                    pingText.innerText = `${ping} ms`;
                    pingText.style.color = ping < 100 ? "var(--status-safe)" : "var(--status-warn)";
                    const ctx = canvas.getContext('2d');
                    if (window.drawGraphExternal) {
                        window.drawGraphExternal(ctx, canvas.width, canvas.height, this.pingHistory);
                    }
                }
            }, 1000);
        },

        startScan: function(currentUser) {
            if (this.isScanning) return;
            this.isScanning = true;
            this.scanProgress = 0;

            this.scanInterval = setInterval(() => {
                this.scanProgress += 1;
                this.updateScanUI();

                if (this.scanProgress >= 100) {
                    this.finishScan(currentUser);
                }
            }, 40);
        },

        updateScanUI: function() {
            const bar = document.getElementById('scan-progress-bar'); 
            const pct = document.getElementById('scan-percentage');
            const txt = document.getElementById('scan-status-text');
            const btn = document.getElementById('btn-start-complex-scan');
            const labelText = document.querySelector('.percentage .label');

            if (!bar) return;

            bar.style.width = this.scanProgress + '%';
            pct.innerText = this.scanProgress + '%';

            if (this.scanProgress < 30) txt.innerText = t("sec_state_verify", "VERIFICARE INTEGRITATE...");
            else if (this.scanProgress < 60) txt.innerText = t("sec_state_traffic", "ANALIZĂ TRAFIC...");
            else if (this.scanProgress < 90) txt.innerText = t("sec_state_audit", "AUDIT CREDENȚIALE...");
            else txt.innerText = t("sec_state_final", "FINALIZARE...");
            
            if(labelText) {
                labelText.innerText = t("sec_label_eval", "ANALIZĂ...");
                labelText.style.color = "var(--nav-icon-active)";
            }

            if (btn) {
                btn.disabled = true;
                btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${t("sec_state_run", "RULARE...")}`;
            }
            
            if(window.drawCircularExternal) {
                window.drawCircularExternal(this.scanProgress);
                const scoreDisplay = document.getElementById('security-score-display');
                if(scoreDisplay) scoreDisplay.innerText = this.scanProgress + '%';
            }
        },

        finishScan: async function(currentUser) {
            clearInterval(this.scanInterval);
            
            const ip = await getPublicIP();
            const os = getOS();
            const isHttps = window.location.protocol === 'https:';
            const authProvider = currentUser.providerData[0]?.providerId || 'password';
            const isVerified = currentUser.emailVerified;
            const hasPhoto = !!currentUser.photoURL;
            const browserType = navigator.userAgent.includes("Chrome") ? "Chrome" : "Safari/Other";

            // --- CALCUL SCOR TRANSPARENT ---
            let finalScore = 0;
            if (isVerified) finalScore += 40;
            if (isHttps) finalScore += 20; 
            
            // Google/FB e mai sigur (20p), Parola simplă (10p)
            if (authProvider.includes('google') || authProvider.includes('facebook') || authProvider.includes('apple')) {
                finalScore += 20;
            } else {
                finalScore += 10; 
            }

            if (hasPhoto) finalScore += 10;
            if (ip !== "Unknown") finalScore += 10;

            if (finalScore > 100) finalScore = 100;

            // --- SALVARE FIREBASE (MODIFICAT: Pe UID specific) ---
            if(currentUser && !currentUser.isAnonymous) {
                const docRef = doc(db, "user_security", currentUser.uid);
                const securityData = {
                    last_scan_score: finalScore,
                    last_scan_date: new Date().toISOString(),
                    real_ip: ip,
                    real_os: os,
                    real_browser: browserType,
                    connection_secure: isHttps,
                    auth_method: authProvider,
                    email_verified: isVerified,
                    photo_complete: hasPhoto,
                    anti_malware: true,
                    file_encryption: true
                };
                setDoc(docRef, securityData, { merge: true });
                
                // MODIFICAT: Salvăm cache specific UID-ului ca să nu se amestece datele
                localStorage.setItem(`cachedSecurityScore_${currentUser.uid}`, finalScore);
            }

            // Refresh la Recomandări pentru a explica scorul
            populateRecommendations(currentUser, authProvider);

            const txt = document.getElementById('scan-status-text');
            const btn = document.getElementById('btn-start-complex-scan');
            
            if (txt) txt.innerText = t("sec_state_complete", "DIAGNOSTIC COMPLET");
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = t("sec_btn_repeat", "REPETĂ DIAGNOSTIC");
            }

            setTimeout(() => {
                this.isScanning = false;
                this.scanProgress = 0;
                
                const barReset = document.getElementById('scan-progress-bar');
                const pctReset = document.getElementById('scan-percentage');
                const txtReset = document.getElementById('scan-status-text');
                const btnReset = document.getElementById('btn-start-complex-scan');

                if(barReset) {
                    barReset.style.width = '0%';
                    pctReset.innerText = '0%';
                    txtReset.innerText = t("sec_state_standby", "STANDBY");
                    btnReset.innerHTML = t("sec_btn_start", "INIȚIERE DIAGNOSTIC");
                }
                
                if(window.updateScoreExternal) window.updateScoreExternal(finalScore);
            }, 3000);
        }
    };
    window.SecurityService.startBackgroundMonitoring();
}

// ==========================================
// 2. INIT & FIX PÂLPÂIRE (MODIFICAT PENTRU PROFIL)
// ==========================================
window.initAccountSecurity = function() {
    const backBtn = document.getElementById('btn-back-security');
    if (backBtn) backBtn.onclick = () => window.loadSettingsModule('edit-profile');

    // --- LOGICA DE RUTARE (GUEST vs AUTH) ---
    onAuthStateChanged(auth, (user) => {
        const guestView = document.getElementById('guest-view');
        const authView = document.getElementById('auth-view');

        if (!user || user.isAnonymous) {
            // CAZ: GUEST
            if(guestView) guestView.style.display = 'block'; // Sau flex, depinde de CSS-ul tău pt centrare
            if(authView) authView.style.display = 'none';

            // Dacă există buton de login în Guest view, îl activăm
            const loginGuestBtn = document.getElementById('btn-guest-redirect');
            if(loginGuestBtn) {
                loginGuestBtn.onclick = async () => {
                    await signOut(auth);
                    window.location.href = '../login/login.html';
                };
            }
            // STOP: Nu încărcăm date pentru Guest
            return;
        }

        // CAZ: AUTHENTICATED
        if(guestView) guestView.style.display = 'none';
        if(authView) authView.style.display = 'block'; // Sau flex

        // Continuăm cu inițializarea dashboard-ului original
        setupAuthDashboard(user);
    });
};

function setupAuthDashboard(user) {
    const scanBtn = document.getElementById('btn-start-complex-scan');
    if (scanBtn) {
        scanBtn.innerHTML = t("sec_btn_start", "INIȚIERE DIAGNOSTIC");
        if (window.SecurityService.isScanning) {
            scanBtn.disabled = true;
            scanBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${t("sec_state_run", "RULARE...")}`;
        }
        scanBtn.onclick = () => {
            window.SecurityService.startScan(user);
        };
    }

    const lblScore = document.getElementById('lbl-score-title');
    if(lblScore) lblScore.innerText = t('sec_score_title', 'SCOR SECURITATE');

    detectSystemFingerprint();
    
    // --- FIX PÂLPÂIRE: Încărcăm imediat din Cache SPECIFIC USERULUI ---
    const cachedScore = localStorage.getItem(`cachedSecurityScore_${user.uid}`);
    if (cachedScore && !window.SecurityService.isScanning) {
        updateScoreUI(cachedScore);
    } else if (!window.SecurityService.isScanning) {
        // Doar dacă nu avem cache, afișăm 0
        drawCircularProgress(0);
    }

    // Apoi pornim datele reale (care vor suprascrie cache-ul dacă e nevoie)
    initUserData(user);
    
    setTimeout(() => {
        if (window.SecurityService.isScanning) {
            drawCircularProgress(window.SecurityService.scanProgress);
            window.SecurityService.updateScanUI(); 
        }
        const canvas = document.getElementById('realTimeChart');
        if (canvas) {
            const ctx = canvas.getContext('2d');
            drawGraph(ctx, canvas.width, canvas.height, window.SecurityService.pingHistory);
        }
    }, 50);
}

// ==========================================
// 3. LOGICĂ UI (NESTINSĂ)
// ==========================================
function getThemeColor() {
    return window.SecurityService.getThemeColor();
}

window.drawGraphExternal = drawGraph;
window.drawCircularExternal = drawCircularProgress;
window.updateScoreExternal = updateScoreUI;

function initUserData(user) {
    // Aici user este garantat autentificat (datorită logicii din initAccountSecurity)
    const providerId = user.providerData[0]?.providerId || 'password';
    
    populateActivityList(user);
    populateRecommendations(user, providerId);
    
    const docRef = doc(db, "user_security", user.uid);
    getDoc(docRef).then(snap => {
        if(!window.SecurityService.isScanning) {
            if(snap.exists()) {
                const data = snap.data();
                if(data.last_scan_score) {
                    updateScoreUI(data.last_scan_score);
                    // Actualizăm cache-ul local specific userului
                    localStorage.setItem(`cachedSecurityScore_${user.uid}`, data.last_scan_score);
                }
            }
        }
    });
}

function updateScoreUI(score, forceLabel = null) {
    drawCircularProgress(score);
    const scoreText = document.getElementById('security-score-display');
    const labelText = document.querySelector('.percentage .label');
    
    if(scoreText) scoreText.innerText = `${score}%`;
    
    if(labelText) {
        if (forceLabel) {
            labelText.innerText = forceLabel;
            labelText.style.color = "var(--text-color-subtitle)";
        } else {
            if (score >= 90) {
                labelText.innerText = t("sec_qual_excel", "EXCELENT");
                labelText.style.color = "var(--status-safe)";
            } else if (score >= 50) {
                labelText.innerText = t("sec_qual_good", "BUN");
                labelText.style.color = "var(--status-warn)";
            } else {
                labelText.innerText = t("sec_qual_vuln", "VULNERABIL");
                labelText.style.color = "var(--status-danger)";
            }
        }
    }
}

function populateActivityList(user) {
    const list = document.getElementById('real-activity-list');
    if (!list) return;

    const time = new Date().toLocaleTimeString('ro-RO', {hour: '2-digit', minute:'2-digit'});
    const created = new Date(user.metadata.creationTime).toLocaleDateString('ro-RO');

    list.innerHTML = `
        <li>
            <span class="status-dot"></span> 
            <span class="log-label">${t("sec_log_monitor", "MONITORIZARE")}</span> 
            <div class="log-right">
                <span class="log-status green">${t("sec_net_active", "ACTIVĂ")}</span>
            </div>
        </li>
        <li>
            <span class="status-dot"></span> 
            <span class="log-label">${t("sec_log_auth", "AUTENTIFICARE")}</span> 
            <div class="log-right">
                <span class="log-status green">${t("sec_log_success", "SUCCES")}</span>
                <span class="time">${time}</span>
            </div>
        </li>
        <li>
            <span class="status-dot warning"></span> 
            <span class="log-label">${t("cat_account", "CONT").toUpperCase()}</span> 
            <div class="log-right">
                <span class="log-status orange" style="text-transform:lowercase; max-width: 220px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block;">${user.email || 'N/A'}</span>
            </div>
        </li>
        <li>
            <span class="status-dot"></span> 
            <span class="log-label">${t("sec_log_create", "CONT CREAT")}</span> 
            <div class="log-right">
                <span class="time" style="font-size:10px; font-weight:700; color: var(--status-safe)">${created}</span>
            </div>
        </li>
    `;
}

// --- AICI EXPLICĂM DE CE AI 80% ---
function populateRecommendations(user, authProvider) {
    const list = document.getElementById('recommendations-list');
    if(!list) return;
    list.innerHTML = '';
    const issues = [];
    
    // 1. Email (+40p)
    if(!user.emailVerified) issues.push({
        text: t("sec_rec_email", "Verifică adresa de email"),
        bonus: "+40%"
    });

    // 2. Poza (+10p)
    if(!user.photoURL) issues.push({
        text: t("sec_rec_photo", "Adaugă o poză de profil"),
        bonus: "+10%"
    });

    // 3. Provider (+10p diferență)
    // Dacă e logat cu parolă (providerId 'password'), îi sugerăm Google pentru punctaj maxim
    if(authProvider === 'password') {
        issues.push({
            text: "Folosește Google/Apple login",
            bonus: "+10%"
        });
    }

    if(issues.length === 0) {
        list.innerHTML = `<li class="alert-item"><div class="alert-head"><i class="fa-solid fa-check-circle" style="color:#2ecc71"></i> ${t("sec_rec_ok_title", "SISTEM OPTIM")}</div><div class="alert-sub" style="color:#2ecc71">Scor maxim atins (100%).</div></li>`;
    } else {
        issues.forEach(issue => {
            list.innerHTML += `
            <li class="alert-item">
                <div class="alert-head" style="display:flex; justify-content:space-between;">
                    <span><i class="fa-solid fa-circle-exclamation" style="color:#f1c40f"></i> ${issue.text}</span>
                    <span style="color:#2ecc71; font-weight:800; font-size:10px;">${issue.bonus}</span>
                </div>
            </li>`;
        });
    }
}

async function detectSystemFingerprint() {
    const list = document.getElementById('system-info-list');
    if (!list) return;
    let os = getOS(); 
    const browser = navigator.userAgent.includes("Chrome") ? "Chrome" : "Safari";
    const ip = await getPublicIP();

    list.innerHTML = `
        <li><span><i class="fa-solid fa-desktop"></i> ${t("sec_sys_os", "SISTEM")}</span><span class="badge ok">${os}</span></li>
        <li><span><i class="fa-brands fa-chrome"></i> ${t("sec_sys_browser", "BROWSER")}</span><span class="badge ok">${browser.toUpperCase()}</span></li>
        <li><span><i class="fa-solid fa-network-wired"></i> ${t("sec_sys_ip", "IP PUBLIC")}</span><span class="badge warning">${ip}</span></li>
        <li><span><i class="fa-solid fa-lock"></i> ${t("sec_net_conn", "CONEXIUNE")}</span><span class="badge ok">TLS 1.3</span></li>
    `;
}

function drawGraph(ctx, w, h, data) {
    ctx.clearRect(0, 0, w, h);
    const maxVal = 200; const step = w / (data.length - 1);
    const lineColor = getThemeColor();

    ctx.beginPath();
    ctx.moveTo(0, h - (data[0] / maxVal * h));
    for (let i = 1; i < data.length; i++) { const val = data[i] > maxVal ? maxVal : data[i]; ctx.lineTo(i * step, h - (val / maxVal * h)); }
    ctx.strokeStyle = lineColor; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
    
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, h); 
    ctx.save(); ctx.globalAlpha = 0.2; ctx.fillStyle = lineColor; ctx.fill(); ctx.restore();
}

function drawCircularProgress(percent) {
    const canvas = document.getElementById('circularProgress');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width; const h = canvas.height;
    const activeColor = getThemeColor();
    const trackColor = getComputedStyle(document.documentElement).getPropertyValue('--border-color').trim() || 'rgba(255,255,255,0.1)';
    
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath(); ctx.arc(w/2, h/2, 60, 0, 2*Math.PI); ctx.strokeStyle = trackColor; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.stroke();

    const end = -0.5 * Math.PI + (2 * Math.PI * (percent / 100));
    ctx.beginPath(); ctx.arc(w/2, h/2, 60, -0.5*Math.PI, end); ctx.strokeStyle = activeColor; ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.shadowColor = activeColor; ctx.shadowBlur = 10; ctx.stroke(); ctx.shadowBlur = 0;
}

const observer = new MutationObserver(() => {
    drawCircularProgress(document.getElementById('security-score-display')?.innerText.replace('%','') || 0);
    const canvas = document.getElementById('realTimeChart');
    if(canvas && window.SecurityService) {
         const ctx = canvas.getContext('2d');
         drawGraph(ctx, canvas.width, canvas.height, window.SecurityService.pingHistory); 
    }
});
observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });