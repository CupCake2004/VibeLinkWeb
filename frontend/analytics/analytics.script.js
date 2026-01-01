// IMPORT THREE.JS
import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';

console.log("🚀 AURA: Performance Mode Loaded.");

// ==========================================
// 1. LOGICĂ DEBLOCARE
// ==========================================
window.unlockDashboard = function() {
    const locked = document.getElementById('analysis-locked');
    const unlocked = document.getElementById('analysis-unlocked');

    if(locked) locked.style.display = 'none';
    if(unlocked) {
        unlocked.style.display = 'block';
        console.log("🔓 Dashboard Unlocked.");
        
        setTimeout(() => {
            initOptimizedNebula(); 
            initCharts();         
        }, 100);
    }
};

// ==========================================
// 2. MOTOR NEBULOASĂ (OPTIMIZAT)
// ==========================================
function initOptimizedNebula() {
    const container = document.getElementById('nebula-container');
    if (!container) return;
    while(container.firstChild) container.removeChild(container.firstChild);

    // OPTIMIZARE 1: Antialias OFF pe ecrane slabe (opțional), dar îl lăsăm ON că arată bine.
    // PixelRatio limitat la 1.5 pentru a nu topi telefoanele cu ecrane 4K.
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    renderer.setSize(container.offsetWidth, container.offsetHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); 
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(75, container.offsetWidth / container.offsetHeight, 0.1, 1000);
    camera.position.z = 100;

    // --- A. CONFIGURAȚIE ---
    // Reducem numărul de particule la 350 (arată la fel de bine, dar consumă jumătate din resurse)
    const particleCount = 350; 
    
    // --- B. GENERARE GEOMETRIE (O SINGURĂ DATĂ) ---
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const sizes = new Float32Array(particleCount);
    const randoms = new Float32Array(particleCount); // Pentru variație în shader

    const colorA = new THREE.Color(0x40C4FF); // Albastru
    const colorB = new THREE.Color(0xFFD700); // Auriu
    const colorC = new THREE.Color(0x7C4DFF); // Mov

    for (let i = 0; i < particleCount; i++) {
        // Poziționare (Galaxie aplatizată)
        positions[i*3] = (Math.random() - 0.5) * 250;     // X
        positions[i*3+1] = (Math.random() - 0.5) * 120;   // Y
        positions[i*3+2] = (Math.random() - 0.5) * 80;    // Z

        // Culori
        const mix = Math.random();
        let c = (mix < 0.33) ? colorA : (mix < 0.66) ? colorC : colorB;
        colors[i*3] = c.r; colors[i*3+1] = c.g; colors[i*3+2] = c.b;

        sizes[i] = Math.random();
        randoms[i] = Math.random();
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 1));

    // --- C. SHADER (EFICIENT - Tot calculul e aici, nu pe CPU) ---
    const material = new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uPixelRatio: { value: renderer.getPixelRatio() }
        },
        vertexShader: `
            uniform float uTime;
            uniform float uPixelRatio;
            attribute float size;
            attribute float aRandom;
            varying vec3 vColor;
            
            void main() {
                vColor = color;
                vec3 pos = position;
                
                // --- MIȘCARE "VAL" PE GPU (Fără cost CPU) ---
                // Folosim funcții sin/cos pentru a mișca punctele fluid
                float time = uTime * 0.2; // Viteză mică
                
                // Mișcare complexă bazată pe poziție și timp
                pos.x += sin(time + pos.y * 0.05) * 5.0;
                pos.y += cos(time * 0.8 + pos.x * 0.05) * 5.0;
                pos.z += sin(time * 0.5 + pos.y * 0.1) * 5.0;

                vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
                gl_Position = projectionMatrix * mvPosition;
                
                // Mărime dinamică
                gl_PointSize = (20.0 * size + 5.0) * uPixelRatio * (100.0 / -mvPosition.z);
                
                // Pulsație strălucire
                gl_PointSize *= (0.8 + 0.4 * sin(uTime * 2.0 + aRandom * 10.0));
            }
        `,
        fragmentShader: `
            varying vec3 vColor;
            void main() {
                // Glow circular perfect
                float dist = length(gl_PointCoord - vec2(0.5));
                if (dist > 0.5) discard;
                
                // Gradient radial
                float strength = 1.0 - (dist * 2.0);
                strength = pow(strength, 2.0);

                gl_FragColor = vec4(vColor, strength * 0.8);
            }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
    });

    const particlesMesh = new THREE.Points(geometry, material);
    scene.add(particlesMesh);

    // --- D. LINII OPTIMIZATE (CALCULATE O DATĂ, NU PE FIECARE FRAME) ---
    // Aici era problema de performanță. Acum le generăm static.
    
    const lineGeo = new THREE.BufferGeometry();
    const linePos = [];
    const lineCols = [];

    // Căutăm conexiuni doar la inițializare (Load Time)
    for (let i = 0; i < particleCount; i++) {
        for (let j = i + 1; j < particleCount; j++) {
            const dx = positions[i*3] - positions[j*3];
            const dy = positions[i*3+1] - positions[j*3+1];
            const dz = positions[i*3+2] - positions[j*3+2];
            const dist = Math.sqrt(dx*dx + dy*dy + dz*dz);

            // Conectăm doar dacă sunt aproape (Static)
            if (dist < 35) {
                linePos.push(positions[i*3], positions[i*3+1], positions[i*3+2]);
                linePos.push(positions[j*3], positions[j*3+1], positions[j*3+2]);

                // Culoare mai ștearsă pentru linii
                const alpha = 0.15; 
                lineCols.push(colors[i*3]*alpha, colors[i*3+1]*alpha, colors[i*3+2]*alpha);
                lineCols.push(colors[j*3]*alpha, colors[j*3+1]*alpha, colors[j*3+2]*alpha);
            }
        }
    }

    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
    lineGeo.setAttribute('color', new THREE.Float32BufferAttribute(lineCols, 3));

    // Material simplu pentru linii (foarte rapid)
    const lineMat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending
    });

    const linesMesh = new THREE.LineSegments(lineGeo, lineMat);
    // Împerechem liniile cu punctele ca să se miște împreună
    // NOTĂ: Liniile nu vor mai dansa individual (scump), ci se vor roti cu tot grupul (ieftin)
    scene.add(linesMesh);


    // --- E. LOOP ANIMAȚIE (FOARTE UȘOR PENTRU CPU) ---
    const clock = new THREE.Clock();

    function animate() {
        requestAnimationFrame(animate);
        const time = clock.getElapsedTime();

        // 1. Trimitem timpul la GPU pentru puncte
        material.uniforms.uTime.value = time;

        // 2. Rotim tot ansamblul încet (Calcul de matrice simplu, super ieftin)
        const rotationSpeed = 0.05;
        particlesMesh.rotation.y = time * rotationSpeed;
        
        // Truc vizual: Rotim și liniile, dar puțin decalat ca să pară dinamic
        linesMesh.rotation.y = time * rotationSpeed;
        
        // Mișcare fină de "respirație" a camerei
        camera.position.z = 100 + Math.sin(time * 0.5) * 5;

        renderer.render(scene, camera);
    }
    animate();

    // Resize
    window.addEventListener('resize', () => {
        camera.aspect = container.offsetWidth / container.offsetHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(container.offsetWidth, container.offsetHeight);
    });
}

// ==========================================
// 3. GRAFICE (CHART.JS)
// ==========================================
function initCharts() {
    if (typeof Chart === 'undefined') return;

    Chart.defaults.font.family = "'Rajdhani', sans-serif";
    Chart.defaults.color = 'rgba(255,255,255,0.5)';
    Chart.defaults.borderColor = 'rgba(255,255,255,0.05)';

    const ctxRadar = document.getElementById('radarChart');
    if(ctxRadar) {
        new Chart(ctxRadar, {
            type: 'radar',
            data: {
                labels: ['Velocity', 'Coherence', 'Depth', 'Resonance', 'Stability', 'Focus'],
                datasets: [{
                    label: 'Current', data: [85, 70, 90, 75, 60, 80],
                    backgroundColor: 'rgba(255, 215, 0, 0.15)', borderColor: '#FFD700', borderWidth: 2, pointBackgroundColor: '#FFF', pointRadius: 2
                }, {
                    label: 'Avg', data: [50, 50, 50, 50, 50, 50],
                    borderColor: 'rgba(64, 196, 255, 0.3)', borderWidth: 1, borderDash: [4, 4], pointRadius: 0
                }]
            },
            options: { responsive: true, maintainAspectRatio: false, scales: { r: { ticks: {display: false}, grid: {color: 'rgba(255,255,255,0.05)'}, pointLabels: {color: '#40C4FF', font: {size: 10}} } }, plugins: { legend: {display: false} } }
        });
    }

    const ctxWave1 = document.getElementById('waveChart1');
    if(ctxWave1) {
        const ctx = ctxWave1.getContext('2d');
        const grad = ctx.createLinearGradient(0,0,0,200);
        grad.addColorStop(0, 'rgba(64, 196, 255, 0.4)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
        new Chart(ctxWave1, {
            type: 'line',
            data: { labels: [...Array(25).keys()], datasets: [{ data: [10,25,20,35,30,50,45,60,55,40,35,45,30,25,20,15,20,25,15,10,12,15,10,5,8], borderColor: '#40C4FF', backgroundColor: grad, fill: true, tension: 0.5, pointRadius: 0, borderWidth: 2 }] },
            options: { responsive: true, maintainAspectRatio: false, scales: { x:{display:false}, y:{display:false} }, plugins: { legend: {display: false} }, animation: { duration: 0 } }
        });
    }

    const ctxWave2 = document.getElementById('waveChart2');
    if(ctxWave2) {
        new Chart(ctxWave2, {
            type: 'bar',
            data: { labels: [...Array(40).keys()], datasets: [{ data: Array.from({length:40}, () => Math.random()*60+10), backgroundColor: '#7C4DFF', borderRadius: 2 }] },
            options: { responsive: true, maintainAspectRatio: false, scales: { x:{display:false}, y:{display:false} }, plugins: { legend: {display: false} }, animation: { duration: 0 } }
        });
    }
}