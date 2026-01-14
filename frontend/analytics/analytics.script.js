// ==========================================
// 1. IMPORTS
// ==========================================
import * as THREE from 'https://esm.sh/three@0.160.0';
import { OrbitControls } from 'https://esm.sh/three@0.160.0/examples/jsm/controls/OrbitControls.js?deps=three@0.160.0';
import Chart from 'https://esm.sh/chart.js@4.4.1/auto';

console.log("🚀 AURA Engine: Ready. Visual Transition: Cube (Standby) -> Nebula (Active).");

// ==========================================
// 2. AURA LOGIC
// ==========================================
const AURA_BRAIN = {
    analyze: function(rawText) {
        // --- 1. DETECTARE STANDBY ---
        // Protecție: Dacă textul e prea scurt, rămânem în modul Cub
        if (!rawText || typeof rawText !== 'string' || rawText.trim().length < 2) {
            return this.getDefaultData();
        }

        const text = rawText.toLowerCase();
        const tokens = text.match(/\b\w+\b/g) || [];

        if (tokens.length === 0) return this.getDefaultData();

        // --- 2. CALCULE REALE ---
        const uniqueWords = new Set(tokens);
        const lexicalDensity = (uniqueWords.size / tokens.length) * 100;

        let entropy = 0;
        uniqueWords.forEach(word => {
            const count = tokens.filter(t => t === word).length;
            const p = count / tokens.length;
            entropy -= p * Math.log2(p);
        });

        let vectors = { positivity: 0, intensity: 0, depth: 0, grounding: 0 };

        tokens.forEach((token, index) => {
            if (token.match(/simt|iub|suflet|dor|inima/)) vectors.depth += 1.5;
            if (token.match(/gand|ratiu|logi|plan|analiz/)) vectors.grounding += 1.2;
            if (token.match(/fric|team|durere|intun|greu/)) {
                vectors.positivity -= 1.5;
                vectors.intensity += 1.0;
            }
            if (token.match(/super|bine|feric|multum|pace/)) vectors.positivity += 1.2;
            if (index === 0) vectors.intensity += 0.2;
        });

        // Calculăm scorurile reale
        // Energy > 5 va declanșa transformarea din Cub în Nebuloasă
        const energyScore = this.clamp((vectors.intensity * 20) + (lexicalDensity / 2), 10, 95); 
        
        let coherenceScore = 100 - (Math.abs(entropy - 3.5) * 20);
        coherenceScore = this.clamp(coherenceScore, 10, 100);

        const depthScore = this.clamp(vectors.depth * 15 + (tokens.length > 50 ? 20 : 0), 10, 100);
        const resonanceScore = this.clamp(50 + (vectors.positivity * 10), 10, 100);
        const stabilityScore = this.clamp(100 - (vectors.intensity * 10) - (Math.abs(entropy - 3) * 10), 10, 90);
        const focusScore = this.clamp(lexicalDensity, 10, 100);

        const moodState = vectors.positivity < -2 ? 'tension' : 'harmony';

        return {
            radar: [energyScore, coherenceScore, depthScore, resonanceScore, stabilityScore, focusScore],
            waveIntensity: coherenceScore,
            depthLevel: depthScore,
            mood: moodState,
            energy: energyScore
        };
    },

    clamp: function(val, min, max) {
        return Math.min(Math.max(val, min), max);
    },

    // --- 3. DATE STANDBY (ZERO STATE) ---
    getDefaultData: function() {
        return {
            radar: [0, 0, 0, 0, 0, 0], // Radar complet zero
            waveIntensity: 1,          // Linie aproape plată
            depthLevel: 1,             // Bare invizibile
            mood: 'neutral',
            energy: 2                  // CRITIC: Energy <= 5 menține CUBUL
        };
    }
};

window.AURA_BRAIN = AURA_BRAIN;

// ==========================================
// 3. INTERFACE & VISUALS
// ==========================================
let chartInstances = { radar: null, wave1: null, wave2: null };

window.unlockDashboard = function(userHistoryText) {
    console.log("🔓 Unlocking Dashboard Triggered...");
    
    // Analizăm textul primit
    const analysisData = AURA_BRAIN.analyze(userHistoryText || "");
    console.log("🧠 Analysis Computed (Energy):", analysisData.energy);
    
    const locked = document.getElementById('analysis-locked');
    const unlocked = document.getElementById('analysis-unlocked');

    // MODIFICARE: Forțăm ascunderea lock-ului și afișarea dashboard-ului
    if(locked) locked.style.display = 'none';
    if(unlocked) {
        unlocked.style.display = 'block';
        setTimeout(() => {
            // Trimitem datele pentru a decide forma (Cub vs Nebuloasă)
            initPremiumNebula(analysisData); 
            initCharts(analysisData);        
        }, 100);
    }
};

// --- MOTOR NEBULOASĂ (GEOMETRIE ADAPTIVĂ) ---
function initPremiumNebula(data) {
    const container = document.getElementById('nebula-container');
    if (!container) return;
    
    const oldCanvas = container.querySelector('canvas');
    if (oldCanvas) oldCanvas.remove();

    // Verificăm dacă suntem în ZERO STATE (Standby)
    // Dacă energy <= 5 (nu avem text), afișăm Cubul.
    const isStandby = data.energy <= 5; 

    // Etichete (Le adăugăm doar dacă nu există)
    if (container.querySelectorAll('.floating-label').length === 0) {
        const labelsHTML = `
            <div class="floating-label l-1">Subconscious Tension</div>
            <div class="floating-label l-center">Shared Epiphany Point</div>
            <div class="floating-label l-2">Spiritual Alignment</div>
            <div class="floating-label l-3">Cognitive Dissonance</div>
        `;
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = labelsHTML;
        while (tempDiv.firstChild) container.appendChild(tempDiv.firstChild);
    }
    
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    renderer.setSize(container.offsetWidth, container.offsetHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); 
    container.insertBefore(renderer.domElement, container.firstChild);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(75, container.offsetWidth / container.offsetHeight, 0.1, 1000);
    
    // Zoom dinamic: Cubul se vede de mai aproape, Nebuloasa mai de departe
    camera.position.set(40, 50, isStandby ? 100 : 140); 

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.autoRotate = false; 

    // --- SETUP CULORI ---
    let colorCore, colorMid, colorOuter;
    
    if (isStandby) {
        // CULORI STANDBY: Alb-Gri tehnologic
        colorCore = new THREE.Color(0xFFFFFF);
        colorMid = new THREE.Color(0xCFD8DC);  
        colorOuter = new THREE.Color(0x90A4AE); 
    } else if (data.mood === 'tension') {
        colorCore = new THREE.Color(0xFFFFFF); 
        colorMid = new THREE.Color(0xFF5252);  
        colorOuter = new THREE.Color(0x880E4F); 
    } else {
        colorCore = new THREE.Color(0xFFFFFF); 
        colorMid = new THREE.Color(0x40C4FF);  
        colorOuter = new THREE.Color(0x7C4DFF); 
    }

    // --- GENERARE PARTICULE ---
    const particleCount = 1500; 
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const sizes = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3;
        
        if (isStandby) {
            // ============================================
            // MOD CUB (ZERO STATE) - Pătrat perfect
            // ============================================
            const cubeSize = 50; 
            positions[i3]     = (Math.random() - 0.5) * cubeSize; 
            positions[i3 + 1] = (Math.random() - 0.5) * cubeSize; 
            positions[i3 + 2] = (Math.random() - 0.5) * cubeSize; 
            
            colors[i3] = colorMid.r; 
            colors[i3+1] = colorMid.g; 
            colors[i3+2] = colorMid.b;
            
            sizes[i] = 0.8; 

        } else {
            // ============================================
            // MOD NEBULOASĂ (ACTIVE STATE) - Organic
            // ============================================
            const galaxyRadius = 150;
            const radiusRatio = Math.pow(Math.random(), 1/1.5); 
            const currentRadius = radiusRatio * galaxyRadius;
            let theta = Math.random() * Math.PI * 2; 
            const phi = Math.acos((Math.random() * 2) - 1) * 0.8 + 0.3; 
            theta += radiusRatio * 6.0;

            const chaosFactor = data.mood === 'tension' ? 45 : 25;

            positions[i3] = currentRadius * Math.sin(phi) * Math.cos(theta) + (Math.random()-0.5) * chaosFactor;
            positions[i3+1] = currentRadius * Math.cos(phi) * 0.8 + (Math.random()-0.5) * chaosFactor;
            positions[i3+2] = currentRadius * Math.sin(phi) * Math.sin(theta) + (Math.random()-0.5) * chaosFactor;

            const mixedColor = colorMid.clone();
            if (radiusRatio < 0.2) mixedColor.lerp(colorCore, 1 - radiusRatio * 5);
            else mixedColor.lerp(colorOuter, radiusRatio);

            colors[i3] = mixedColor.r; colors[i3+1] = mixedColor.g; colors[i3+2] = mixedColor.b;
            sizes[i] = Math.random() * (1.5 - radiusRatio) + 0.8;
        }
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    const material = new THREE.ShaderMaterial({
        uniforms: { uPixelRatio: { value: renderer.getPixelRatio() } },
        vertexShader: `
            uniform float uPixelRatio; attribute float size; varying vec3 vColor;
            void main() {
                vColor = color;
                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                gl_Position = projectionMatrix * mvPosition;
                gl_PointSize = (12.0 * size + 3.0) * uPixelRatio * (100.0 / -mvPosition.z);
            }
        `,
        fragmentShader: `
            varying vec3 vColor;
            void main() {
                float dist = length(gl_PointCoord - vec2(0.5));
                if (dist > 0.5) discard;
                float strength = 1.0 - (dist * 2.0);
                strength = pow(strength, 1.5); 
                gl_FragColor = vec4(vColor, strength * 0.8);
            }
        `,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    scene.add(new THREE.Points(geometry, material));

    // --- LINII CONECTIVE ---
    const lineGeo = new THREE.BufferGeometry();
    const linePos = []; const lineCols = [];
    
    // În modul CUB, distanța e mai mică pentru o rețea densă
    const connectionDistance = isStandby ? 25 : (data.focusScore > 60 ? 45 : 35);

    for (let i = 0; i < particleCount; i+=2) { 
        for (let j = i + 1; j < particleCount; j+=3) {
            const dx = positions[i*3] - positions[j*3];
            const dy = positions[i*3+1] - positions[j*3+1];
            const dz = positions[i*3+2] - positions[j*3+2];
            
            if (Math.sqrt(dx*dx + dy*dy + dz*dz) < connectionDistance) {
                linePos.push(positions[i*3], positions[i*3+1], positions[i*3+2]);
                linePos.push(positions[j*3], positions[j*3+1], positions[j*3+2]);
                
                const alpha = isStandby ? 0.05 : 0.1;
                lineCols.push(colors[i*3]*alpha, colors[i*3+1]*alpha, colors[i*3+2]*alpha);
                lineCols.push(colors[j*3]*alpha, colors[j*3+1]*alpha, colors[j*3+2]*alpha);
            }
        }
    }
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
    lineGeo.setAttribute('color', new THREE.Float32BufferAttribute(lineCols, 3));
    scene.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending })));

    // LOOP
    function animate() {
        requestAnimationFrame(animate);
        controls.update(); 
        renderer.render(scene, camera);
        
        // Ascundem etichetele în modul Standby (Cub)
        if (isStandby) {
             container.querySelectorAll('.floating-label').forEach(el => el.style.opacity = 0);
        } else {
             // Logică poziționare etichete doar în Active Mode (Nebuloasă)
             // ... aici poți lăsa codul de poziționare dacă e nevoie, 
             // dar momentan e mai curat fără ele în standby.
        }
    }
    animate(); 

    window.addEventListener('resize', () => {
        camera.aspect = container.offsetWidth / container.offsetHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(container.offsetWidth, container.offsetHeight);
        material.uniforms.uPixelRatio.value = renderer.getPixelRatio();
    });
}

function createGlowTexture(mood) {
    const canvas = document.createElement('canvas');
    canvas.width = 32; canvas.height = 32;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(16,16,0, 16,16,16);
    let glowColor = mood === 'tension' ? '255, 82, 82' : '64,196,255'; 

    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.4, `rgba(${glowColor},0.5)`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0,0,32,32);
    return new THREE.CanvasTexture(canvas);
}

// --- GRAFICE CHART.JS ---
function initCharts(analysis) {
    console.log("📊 Initializing Charts...", analysis);

    Chart.defaults.font.family = "'Rajdhani', sans-serif";
    Chart.defaults.color = 'rgba(255,255,255,0.7)';
    Chart.defaults.borderColor = 'rgba(255,255,255,0.1)';

    const isStandby = analysis.energy <= 5; 

    // 1. Radar Chart
    const ctxRadar = document.getElementById('radarChart');
    if(ctxRadar) {
        if (chartInstances.radar) chartInstances.radar.destroy();
        
        chartInstances.radar = new Chart(ctxRadar, {
            type: 'radar',
            data: {
                labels: ['Energy', 'Coherence', 'Depth', 'Resonance', 'Stability', 'Focus'],
                datasets: [{
                    label: 'State',
                    data: analysis.radar, 
                    backgroundColor: 'rgba(255, 255, 255, 0.1)', 
                    borderColor: isStandby ? '#90A4AE' : (analysis.mood === 'tension' ? '#FF4081' : '#FFD700'),
                    borderWidth: 1,
                    pointRadius: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    r: { min: 0, max: 100, ticks: { display: false } }
                },
                plugins: { legend: { display: false } }
            }
        });
    }

    // 2. Wave Chart
    const ctxWave1 = document.getElementById('waveChart1');
    if(ctxWave1) {
        if (chartInstances.wave1) chartInstances.wave1.destroy();
        
        const wavePoints = Array.from({length: 20}, (_, i) => {
             if (isStandby) return 2 + Math.random(); 
             
             const smooth = Math.sin(i / 2) * (analysis.waveIntensity / 4);
             const chaos = (Math.random() - 0.5) * (100 - analysis.waveIntensity) * 0.1;
             return Math.max(0, 10 + smooth + chaos);
        });

        chartInstances.wave1 = new Chart(ctxWave1, {
            type: 'line',
            data: {
                labels: Array.from({length: 20}, (_, i) => i), 
                datasets: [{ 
                    data: wavePoints, 
                    borderColor: isStandby ? '#90A4AE' : '#40C4FF', 
                    borderWidth: 2,
                    pointRadius: 0,
                    fill: true,
                    backgroundColor: 'rgba(255,255,255,0.05)'
                }]
            },
            options: { 
                responsive: true, maintainAspectRatio: false,
                scales: { x:{display:false}, y:{display:false, min: 0, max: 100} }, 
                plugins: { legend: {display: false} }, 
                animation: { duration: 1000 } 
            }
        });
    }

    // 3. Bar Chart
    const ctxWave2 = document.getElementById('waveChart2');
    if(ctxWave2) {
        if (chartInstances.wave2) chartInstances.wave2.destroy();
        
        const barData = Array.from({length: 30}, () => {
            if (isStandby) {
                return 4 + (Math.random() * 2); 
            } else {
                return Math.random() * analysis.depthLevel;
            }
        });

        chartInstances.wave2 = new Chart(ctxWave2, {
            type: 'bar',
            data: {
                labels: Array.from({length: 30}, (_, i) => i),
                datasets: [{ 
                    data: barData, 
                    backgroundColor: isStandby ? '#546E7A' : '#7C4DFF', 
                    borderRadius: 1 
                }]
            },
            options: { 
                responsive: true, maintainAspectRatio: false,
                scales: { x:{display:false}, y:{display:false, min: 0, max: 100} }, 
                plugins: { legend: {display: false} } 
            }
        });
    }
}

// ==========================================
// 4. AUTO-UNLOCK (TESTING MODE)
// ==========================================
// Această funcție ocolește interfața de blocaj la încărcare
setTimeout(() => {
    // Apelăm funcția de unlock cu string gol pentru a forța modul STANDBY (CUB)
    // și pentru a ascunde ecranul de "Locked".
    window.unlockDashboard(""); 
}, 500);