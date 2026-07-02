window.initLoginVisual = function() {
    const spawner = document.getElementById('image-spawner');
    if (!spawner) return;

    const totalImages = 50; 
    const images = Array.from({ length: totalImages }, (_, i) => `../assets/img_${i + 1}.jpg`);

    function randomInt(min, max) {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    function spawnImage(isInitial = false) {
        if (!document.getElementById('image-spawner')) return;

        const img = document.createElement('img');
        img.src = images[randomInt(0, images.length - 1)];
        img.className = 'spawned-image';

        const size = randomInt(140, 280); 
        img.style.width = `${size}px`;
        img.style.height = `${size * 1.3}px`; 
        
        spawner.appendChild(img);

        const edge = randomInt(0, 3);
        let startX, startY, endX, endY;

        if (isInitial) {
            startX = randomInt(0, 80);
            startY = randomInt(0, 80);
            endX = startX + randomInt(-20, 20);
            endY = startY + randomInt(-30, -10);
        } else {
            if (edge === 0) {
                startX = randomInt(-10, 100); startY = -20;
                endX = randomInt(-10, 100); endY = 120;
            } else if (edge === 1) {
                startX = 120; startY = randomInt(-10, 100);
                endX = -20; endY = randomInt(-10, 100);
            } else if (edge === 2) {
                startX = randomInt(-10, 100); startY = 120;
                endX = randomInt(-10, 100); endY = -20;
            } else {
                startX = -20; startY = randomInt(-10, 100);
                endX = 120; endY = randomInt(-10, 100);
            }
        }

        const rotStart = randomInt(-25, 25);
        const rotEnd = randomInt(-25, 25);
        const duration = randomInt(18000, 28000); 

        const fadeInOffset = isInitial ? 0.03 : 0.15;

        const animation = img.animate([
            { transform: `translate(${startX}vw, ${startY}vh) rotate(${rotStart}deg)`, opacity: 0 },
            { opacity: 0.35, offset: fadeInOffset }, 
            { opacity: 0.35, offset: 0.8 }, 
            { transform: `translate(${endX}vw, ${endY}vh) rotate(${rotEnd}deg)`, opacity: 0 }
        ], {
            duration: duration,
            easing: 'linear',
            fill: 'forwards'
        });

        animation.onfinish = () => {
            if (img.parentNode) {
                img.remove();
            }
        };
    }

    for (let i = 0; i < 6; i++) {
        spawnImage(true);
    }

    setInterval(() => spawnImage(false), 2800);
};