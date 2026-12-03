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

        // Asset filenames retain their source IDs: https://www.pexels.com/photo/{id}/
        const pexelsPhotoIds = [
            12886711, 5542906, 8841091, 6567219, 3811108, 6767004, 13335040,
            7389054, 6539905, 10484496, 7243762, 8121667, 36652538, 35698629,
            6147393, 15932088, 19711909, 16635604, 30774059, 10071284, 8910460,
            5506091, 4989348, 8021127, 4639047, 36714241, 3491680, 18319034,
            15571480, 3874005, 8936890, 34386005, 11968934,
        ];
        const images = [
            "./connection-conversation.webp", // Vitaly Gariev, Unsplash (rioA77g2-XU)
            "./connection-outdoor.webp", // Minn Koko, Unsplash (JTGp3ddbenM)
            "./connection-together.webp", // Kenny, Unsplash (gDYM1mBf54Q)
            ...pexelsPhotoIds.map((id) => `./photos/pexels-${id}.webp`),
        ];
        let remainingImages = [];
        let previousImage;

        function nextImage() {
            if (!remainingImages.length) remainingImages = images.slice();

            let index = randomInt(0, remainingImages.length - 1);
            if (remainingImages[index] === previousImage) {
                index = (index + 1) % remainingImages.length;
            }

            const [image] = remainingImages.splice(index, 1);
            previousImage = image;
            return image;
        }

        const prefersReducedMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)",
        ).matches;

        function spawnImage(isInitial = false) {
            if (!spawner.isConnected) {
                destroyLoginVisual();
                return;
            }

            // The animation runs inside the left panel, which is hidden on mobile.
            const { clientWidth, clientHeight } = spawner;
            if (!clientWidth || !clientHeight) return;

            const position = (x, y, rotation) =>
                `translate(${clientWidth * x / 100}px, ${clientHeight * y / 100}px) rotate(${rotation}deg)`;

            const image = document.createElement("img");

            image.src = nextImage();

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
                image.style.transform = position(startX, startY, rotationStart);

                image.style.opacity = "0.25";

                return;
            }

            const animation = image.animate(
                [
                    {
                        transform: position(startX, startY, rotationStart),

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
                        transform: position(endX, endY, rotationEnd),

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
