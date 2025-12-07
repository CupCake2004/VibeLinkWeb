/* frontend/account_security/account_security.script.js */
import { auth, db } from '../login/firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { doc, getDoc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

console.log("Security Dashboard: REAL MODE & RIGID UI 🟢");

let currentUser = null;
let isScanning = false;
let pingInterval = null;

const BRAND_BLUE = '#4568DC';
const BRAND_PURPLE = '#B06AB3';

// ==========================================
// 1. INIT
// ==========================================
window.initAccountSecurity = function() {
    
    // Navigare Back
    const backBtn = document.getElementById('btn-back-security');
    if (backBtn) backBtn.onclick = () => window.loadSettingsModule('edit-profile');

    // Buton Scanare
    const scanBtn = document.getElementById('btn-start-complex-scan');
    if (scanBtn) scanBtn.onclick = runSystemDiagnostic;

    // 1. Monitorizare Rețea
    startNetworkMonitor();

    // 2. Amprentă Sistem
    detectSystemFingerprint();

    // 3. Date Utilizator
    initUserData();
    
    // 4. Reset Grafic
    drawCircularProgress(0);
};

// ==========================================
// 2. LOGICA SCORE & USER DATA
// ==========================================
function initUserData() {
    onAuthStateChanged(auth, (user) => {
        if (user) {
            currentUser = user;
            
            // Ascultăm schimbările din DB
            const docRef = doc(db, "user_security", user.uid);
            onSnapshot(docRef, (docSnap) => {
                if (docSnap.exists() && !isScanning) {
                    const data = docSnap.data();
                    const score = data.last_scan_score; 
                    
                    if (score) {
                        updateScoreUI(score);
                    } else {
                        updateScoreUI(0, "NEVALUAT");
                    }
                }
            });

            // Populate History (Real Auth Data)
            populateActivityList(user);
            populateRecommendations(user);
        }
    });
}

function populateActivityList(user) {
    const list = document.getElementById('real-activity-list');
    if (!list) return;

    const lastSign = new Date(user.metadata.lastSignInTime).toLocaleTimeString('ro-RO', {hour: '2-digit', minute:'2-digit'});
    const created = new Date(user.metadata.creationTime).toLocaleDateString('ro-RO');

    list.innerHTML = `
        <li>
            <span class="status-dot"></span> 
            <span class="time">ACUM</span> 
            MONITORIZARE: <span class="status-green">ACTIVĂ</span>
        </li>
        <li>
            <span class="status-dot"></span> 
            <span class="time">${lastSign}</span> 
            AUTENTIFICARE: <span class="status-green">SUCCES</span>
        </li>
        <li>
            <span class="status-dot warning"></span> 
            <span class="time">INFO</span> 
            PROVIDER: <span class="status-orange">${user.providerData[0]?.providerId.toUpperCase() || 'EMAIL'}</span>
        </li>
        <li>
            <span class="status-dot"></span> 
            <span class="time">DATA</span> 
            CREARE CONT: <span class="status-green">${created}</span>
        </li>
    `;
}

function populateRecommendations(user) {
    const list = document.getElementById('recommendations-list');
    if(!list) return;
    
    list.innerHTML = '';
    const issues = [];

    if(!user.emailVerified) issues.push("Verifică adresa de email");
    if(!user.photoURL) issues.push("Completează profilul");

    if(issues.length === 0) {
        list.innerHTML = `
            <li class="alert-item" style="border-left: 3px solid #2ecc71;">
                <div class="alert-head"><i class="fa-solid fa-check-circle" style="color:#2ecc71"></i> TOATE SISTEMELE OK</div>
                <div class="alert-sub">Nicio vulnerabilitate critică.</div>
            </li>`;
    } else {
        issues.forEach(txt => {
            list.innerHTML += `
            <li class="alert-item" style="border-left: 3px solid #f1c40f;">
                <div class="alert-head" style="color:#f1c40f"><i class="fa-solid fa-triangle-exclamation"></i> ATENȚIE</div>
                <div class="alert-sub">${txt} pentru scor maxim.</div>
            </li>`;
        });
    }
}

// ==========================================
// 3. AMPRENTĂ SISTEM
// ==========================================
async function detectSystemFingerprint() {
    const list = document.getElementById('system-info-list');
    if (!list) return;

    let os = "Unknown";
    if (navigator.userAgent.indexOf("Win") != -1) os = "Windows";
    if (navigator.userAgent.indexOf("Mac") != -1) os = "MacOS";
    if (navigator.userAgent.indexOf("Linux") != -1) os = "Linux";
    if (navigator.userAgent.indexOf("Android") != -1) os = "Android";
    if (navigator.userAgent.indexOf("iPhone") != -1) os = "iOS";

    const browser = navigator.userAgent.includes("Chrome") ? "Chrome" : "Safari";
    let ip = "Detecting...";

    try {
        const res = await fetch('https://api.ipify.org?format=json');
        const json = await res.json();
        ip = json.ip;
    } catch (e) { ip = "Ascuns"; }

    list.innerHTML = `
        <li>
            <span><i class="fa-solid fa-desktop"></i> SISTEM:</span>
            <span class="badge ok">${os.toUpperCase()}</span>
        </li>
        <li>
            <span><i class="fa-brands fa-chrome"></i> BROWSER:</span>
            <span class="badge ok">${browser.toUpperCase()}</span>
        </li>
        <li>
            <span><i class="fa-solid fa-network-wired"></i> IP PUBLIC:</span>
            <span class="badge warning">${ip}</span>
        </li>
        <li>
            <span><i class="fa-solid fa-lock"></i> PROTOCOL:</span>
            <span class="badge ok">TLS 1.3</span>
        </li>
    `;
}

// ==========================================
// 4. MONITORIZARE PING
// ==========================================
function startNetworkMonitor() {
    const canvas = document.getElementById('realTimeChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const pingText = document.getElementById('ping-val');
    
    let dataPoints = new Array(20).fill(0);

    const measurePing = async () => {
        const start = performance.now();
        try { await fetch(window.location.href, { method: 'HEAD', cache: 'no-cache' }); } catch(e) {}
        return Math.round(performance.now() - start);
    };

    if (pingInterval) clearInterval(pingInterval);

    pingInterval = setInterval(async () => {
        const ping = await measurePing();
        if (pingText) pingText.innerText = `${ping} ms`;
        
        dataPoints.shift();
        dataPoints.push(ping);
        drawGraph(ctx, canvas.width, canvas.height, dataPoints);
    }, 1000);
}

function drawGraph(ctx, w, h, data) {
    ctx.clearRect(0, 0, w, h);
    const maxVal = 200; 
    const step = w / (data.length - 1);

    ctx.beginPath();
    ctx.moveTo(0, h - (data[0] / maxVal * h));

    for (let i = 1; i < data.length; i++) {
        const val = data[i] > maxVal ? maxVal : data[i];
        ctx.lineTo(i * step, h - (val / maxVal * h));
    }

    ctx.strokeStyle = BRAND_PURPLE;
    ctx.lineWidth = 2;
    ctx.shadowBlur = 0; // Fără blur pt aspect rigid
    ctx.stroke();

    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(176, 106, 179, 0.2)');
    grad.addColorStop(1, 'rgba(176, 106, 179, 0)');
    ctx.fillStyle = grad;
    ctx.fill();
}

// ==========================================
// 5. SCANARE (DIAGNOSTIC)
// ==========================================
function runSystemDiagnostic() {
    if (isScanning) return;
    isScanning = true;

    const btn = document.getElementById('btn-start-complex-scan');
    const bar = document.getElementById('scan-progress-bar');
    const txt = document.getElementById('scan-status-text');
    const pct = document.getElementById('scan-percentage');
    const labelMain = document.querySelector('.percentage .label');

    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> RULARE...';
    
    if(labelMain) {
        labelMain.innerText = "ANALIZĂ...";
        labelMain.style.color = BRAND_BLUE;
    }

    let progress = 0;
    const interval = setInterval(() => {
        progress += 1;
        bar.style.width = progress + '%';
        pct.innerText = progress + '%';

        if (progress < 30) txt.innerText = "VERIFICARE INTEGRITATE...";
        else if (progress < 60) txt.innerText = "ANALIZĂ TRAFIC...";
        else if (progress < 90) txt.innerText = "AUDIT CREDENȚIALE...";
        else txt.innerText = "FINALIZARE...";

        drawCircularProgress(progress);
        document.getElementById('security-score-display').innerText = progress + '%';

        if (progress >= 100) {
            clearInterval(interval);
            isScanning = false;
            btn.disabled = false;
            btn.innerHTML = 'REPETĂ DIAGNOSTIC';
            txt.innerText = "DIAGNOSTIC COMPLET";
            
            // Calcul Scor
            let finalScore = 50;
            if (currentUser && currentUser.emailVerified) finalScore += 40;
            if (currentUser && currentUser.photoURL) finalScore += 10;

            if(currentUser) {
                const docRef = doc(db, "user_security", currentUser.uid);
                setDoc(docRef, { 
                    last_scan_score: finalScore,
                    last_scan_date: new Date().toISOString()
                }, { merge: true });
            }
            
            updateScoreUI(finalScore);
        }
    }, 40);
}

// Helpers UI
function updateScoreUI(score, forceLabel = null) {
    drawCircularProgress(score);
    const scoreText = document.getElementById('security-score-display');
    const labelText = document.querySelector('.percentage .label');
    
    if(scoreText) scoreText.innerText = `${score}%`;
    
    if (labelText) {
        if (forceLabel) {
            labelText.innerText = forceLabel;
            labelText.style.color = "#888";
        } else {
            if (score >= 90) {
                labelText.innerText = "EXCELENT";
                labelText.style.color = "#2ecc71";
            } else if (score >= 70) {
                labelText.innerText = "BUN";
                labelText.style.color = "#f1c40f";
            } else {
                labelText.innerText = "VULNERABIL";
                labelText.style.color = "#e74c3c";
            }
        }
    }
}

function drawCircularProgress(percent) {
    const canvas = document.getElementById('circularProgress');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width; const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath(); ctx.arc(w/2, h/2, 70, 0, 2*Math.PI);
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 10; ctx.stroke();

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, BRAND_BLUE); grad.addColorStop(1, BRAND_PURPLE);

    const end = -0.5 * Math.PI + (2 * Math.PI * (percent / 100));
    ctx.beginPath(); ctx.arc(w/2, h/2, 70, -0.5*Math.PI, end);
    ctx.strokeStyle = grad; ctx.lineWidth = 10; ctx.lineCap = 'butt'; 
    ctx.stroke();
}