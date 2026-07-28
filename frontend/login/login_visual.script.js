(function () {
    let spawnInterval = null;
    const activeAnimations = new Set();

    function randomInt(min, max) {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    function removeAnimation(animation) {
        if (!animation) {
            return;
        }

        activeAnimations.delete(animation);
    }

    function destroyLoginVisual() {
        if (spawnInterval) {
            window.clearInterval(spawnInterval);
            spawnInterval = null;
        }

        activeAnimations.forEach((animation) => {
            animation.cancel();
        });

        activeAnimations.clear();

        document
            .querySelectorAll("#image-spawner .spawned-image")
            .forEach((image) => image.remove());
    }

    function initLoginVisual() {
        destroyLoginVisual();

        const spawner = document.getElementById("image-spawner");

        if (!spawner) {
            return;
        }

        const totalImages = 50;

        const images = Array.from(
            { length: totalImages },
            (_, index) => `../assets/img_${index + 1}.jpg`,
        );

        const prefersReducedMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)",
        ).matches;

        function spawnImage(isInitial = false) {
            if (!spawner.isConnected) {
                destroyLoginVisual();
                return;
            }

            const image = document.createElement("img");

            image.src =
                images[randomInt(0, images.length - 1)];

            image.className = "spawned-image";
            image.alt = "";
            image.decoding = "async";
            image.draggable = false;

            const size = randomInt(140, 280);

            image.style.width = `${size}px`;
            image.style.height = `${size * 1.3}px`;

            spawner.appendChild(image);

            const edge = randomInt(0, 3);

            let startX;
            let startY;
            let endX;
            let endY;

            if (isInitial) {
                startX = randomInt(0, 80);
                startY = randomInt(0, 80);
                endX = startX + randomInt(-20, 20);
                endY = startY + randomInt(-30, -10);
            } else if (edge === 0) {
                startX = randomInt(-10, 100);
                startY = -20;
                endX = randomInt(-10, 100);
                endY = 120;
            } else if (edge === 1) {
                startX = 120;
                startY = randomInt(-10, 100);
                endX = -20;
                endY = randomInt(-10, 100);
            } else if (edge === 2) {
                startX = randomInt(-10, 100);
                startY = 120;
                endX = randomInt(-10, 100);
                endY = -20;
            } else {
                startX = -20;
                startY = randomInt(-10, 100);
                endX = 120;
                endY = randomInt(-10, 100);
            }

            const rotationStart = randomInt(-25, 25);
            const rotationEnd = randomInt(-25, 25);

            const duration = prefersReducedMotion
                ? 1
                : randomInt(18000, 28000);

            const fadeInOffset = isInitial
                ? 0.03
                : 0.15;

            if (prefersReducedMotion) {
                image.style.transform =
                    `translate(${startX}vw, ${startY}vh) rotate(${rotationStart}deg)`;

                image.style.opacity = "0.25";

                return;
            }

            const animation = image.animate(
                [
                    {
                        transform:
                            `translate(${startX}vw, ${startY}vh) rotate(${rotationStart}deg)`,

                        opacity: 0,
                    },
                    {
                        opacity: 0.35,
                        offset: fadeInOffset,
                    },
                    {
                        opacity: 0.35,
                        offset: 0.8,
                    },
                    {
                        transform:
                            `translate(${endX}vw, ${endY}vh) rotate(${rotationEnd}deg)`,

                        opacity: 0,
                    },
                ],
                {
                    duration,
                    easing: "linear",
                    fill: "forwards",
                },
            );

            activeAnimations.add(animation);

            animation.onfinish = () => {
                removeAnimation(animation);
                image.remove();
            };

            animation.oncancel = () => {
                removeAnimation(animation);
                image.remove();
            };
        }

        const initialImageCount =
            prefersReducedMotion ? 4 : 6;

        for (
            let index = 0;
            index < initialImageCount;
            index += 1
        ) {
            spawnImage(true);
        }

        if (!prefersReducedMotion) {
            spawnInterval = window.setInterval(() => {
                spawnImage(false);
            }, 2800);
        }
    }

    window.initLoginVisual = initLoginVisual;
    window.destroyLoginVisual = destroyLoginVisual;
})();