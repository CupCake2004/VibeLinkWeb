function initializeTour(tour) {
    const tabs = Array.from(tour.querySelectorAll('.tour-tab'));
    const panels = tabs.map((tab) => document.getElementById(`panel-${tab.dataset.panel}`));

    function select(index, focus = false) {
        tabs.forEach((tab, position) => {
            const active = position === index;
            tab.classList.toggle('is-active', active);
            tab.setAttribute('aria-selected', String(active));
            tab.tabIndex = active ? 0 : -1;
            panels[position].hidden = !active;
        });
        if (focus) tabs[index].focus();
    }

    tour.querySelector('.tour-tabs').setAttribute('role', 'tablist');
    tabs.forEach((tab, index) => {
        const panel = panels[index];
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-controls', panel.id);
        panel.setAttribute('role', 'tabpanel');
        panel.tabIndex = 0;
        tab.addEventListener('click', () => select(index));
        tab.addEventListener('keydown', (event) => {
            const targets = {
                ArrowLeft: (index + tabs.length - 1) % tabs.length,
                ArrowRight: (index + 1) % tabs.length,
                Home: 0,
                End: tabs.length - 1,
            };
            if (!Object.hasOwn(targets, event.key)) return;
            event.preventDefault();
            select(targets[event.key], true);
        });
    });
    select(0);
    tour.classList.add('is-ready');
}

const circle = Math.PI * 2;

function knotPoint(phase) {
    const radius = 0.77 + 0.31 * Math.cos(3 * phase);
    return [radius * Math.cos(2 * phase), radius * Math.sin(2 * phase), 0.38 * Math.sin(3 * phase)];
}

function cross([ax, ay, az], [bx, by, bz]) {
    return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

function unit(vector) {
    const length = Math.hypot(...vector);
    return vector.map((coordinate) => coordinate / length);
}

function buildKnot() {
    const sections = 132;
    const sides = 18;
    const vertices = [];
    const faces = [];

    for (let section = 0; section < sections; section += 1) {
        const phase = circle * section / sections;
        const center = knotPoint(phase);
        const ahead = knotPoint(phase + 0.001);
        const tangent = unit(ahead.map((value, axis) => value - center[axis]));
        const radial = [Math.cos(2 * phase), Math.sin(2 * phase), 0];
        const binormal = unit(cross(tangent, radial));
        const normal = cross(binormal, tangent);

        for (let side = 0; side < sides; side += 1) {
            const angle = circle * side / sides;
            const radius = (0.143 + 0.017 * Math.sin(3 * phase + 1)) * (1 + 0.14 * Math.cos(angle * 2 + phase));
            vertices.push(center.map((value, axis) => value + radius * (normal[axis] * Math.cos(angle) + binormal[axis] * Math.sin(angle))));
            const nextSection = (section + 1) % sections;
            const nextSide = (side + 1) % sides;
            faces.push({
                indices: [section * sides + side, nextSection * sides + side, nextSection * sides + nextSide, section * sides + nextSide],
                hue: 252 + 45 * Math.sin(phase * 2 + 0.55),
            });
        }
    }

    return { vertices, faces };
}

function initializeOrbit(canvas) {
    const context = canvas.getContext('2d');
    if (!context) return;

    const stage = canvas.parentElement;
    const toggle = document.getElementById('motion-control');
    const motionLabel = document.getElementById('motion-label');
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const knot = buildKnot();
    const particles = Array.from({ length: 95 }, (_, index) => ({
        angle: index * 2.39996323,
        distance: 0.61 + (index * 47 % 97) / 108,
        height: 0.54 + (index * 29 % 89) / 140,
        size: index % 17 === 0 ? 1.5 : 0.65,
    }));
    let paused = motionPreference.matches;
    let visible = true;
    let width = 0;
    let height = 0;
    let frame = 0;
    let previousTime = 0;
    let elapsed = 0;
    let pointerX = 0;
    let pointerY = 0;
    let yawOffset = 0;
    let pitchOffset = 0;

    function draw() {
        if (!width || !height) return;
        const xCenter = width * 0.5;
        const yCenter = height * 0.48;
        const scale = Math.min(width, height) * 0.34;
        const yaw = 0.56 + 0.28 * Math.sin(elapsed * 0.26) + yawOffset;
        const pitch = -0.37 + 0.14 * Math.sin(elapsed * 0.21) + pitchOffset;
        const roll = -0.27 + elapsed * 0.14;
        const cosYaw = Math.cos(yaw);
        const sinYaw = Math.sin(yaw);
        const cosPitch = Math.cos(pitch);
        const sinPitch = Math.sin(pitch);
        const cosRoll = Math.cos(roll);
        const sinRoll = Math.sin(roll);

        context.clearRect(0, 0, width, height);
        context.save();
        context.translate(xCenter, yCenter);
        context.rotate(-0.3);
        context.lineWidth = 0.75;
        context.strokeStyle = '#b396f639';
        context.beginPath();
        context.ellipse(0, 0, scale * 1.43, scale * 0.71, 0, 0, circle);
        context.stroke();
        context.strokeStyle = '#76b4ff22';
        context.setLineDash([2, 6]);
        context.beginPath();
        context.ellipse(0, 0, scale * 1.55, scale * 0.83, 0, 0, circle);
        context.stroke();
        context.restore();

        for (const particle of particles) {
            const angle = particle.angle + elapsed * 0.035;
            const x = xCenter + Math.cos(angle) * scale * particle.distance;
            const y = yCenter + Math.sin(angle) * scale * particle.distance * particle.height;
            context.fillStyle = particle.size > 1 ? '#e5ccffa6' : '#c0aaff51';
            context.beginPath();
            context.arc(x, y, particle.size, 0, circle);
            context.fill();
        }

        const projected = knot.vertices.map(([x, y, z]) => {
            const rolledX = x * cosRoll - y * sinRoll;
            const rolledY = x * sinRoll + y * cosRoll;
            const rotatedX = rolledX * cosYaw + z * sinYaw;
            const yawDepth = z * cosYaw - rolledX * sinYaw;
            const rotatedY = rolledY * cosPitch - yawDepth * sinPitch;
            const depth = rolledY * sinPitch + yawDepth * cosPitch;
            const perspective = scale * 3.8 / (3.8 - depth);
            return { x: xCenter + rotatedX * perspective, y: yCenter + rotatedY * perspective, depth, position: [rotatedX, rotatedY, depth] };
        });

        const surfaces = [];
        for (const face of knot.faces) {
            const [a, b, c, d] = face.indices.map((index) => projected[index]);
            const normal = cross(
                d.position.map((value, axis) => value - a.position[axis]),
                b.position.map((value, axis) => value - a.position[axis]),
            );
            if (normal[2] <= 0) continue;
            const [nx, ny, nz] = unit(normal);
            const diffuse = Math.max(0, -nx * 0.43 - ny * 0.62 + nz * 0.64);
            const specular = Math.pow(Math.max(0, -nx * 0.2 - ny * 0.34 + nz * 0.91), 15);
            const rim = Math.pow(1 - nz, 3);
            surfaces.push({ a, b, c, d, depth: (a.depth + b.depth + c.depth + d.depth) / 4,
                color: `hsl(${face.hue + 29 * (1 - diffuse)} 76% ${25 + 41 * diffuse + 20 * specular + 12 * rim}%)` });
        }

        surfaces.sort((left, right) => left.depth - right.depth);
        context.lineWidth = 0.55;
        context.lineJoin = 'round';
        for (const { a, b, c, d, color } of surfaces) {
            context.beginPath();
            context.moveTo(a.x, a.y);
            context.lineTo(b.x, b.y);
            context.lineTo(c.x, c.y);
            context.lineTo(d.x, d.y);
            context.closePath();
            context.fillStyle = color;
            context.strokeStyle = color;
            context.fill();
            context.stroke();
        }
    }

    function tick(time) {
        frame = requestAnimationFrame(tick);
        if (previousTime && time - previousTime < 28) return;
        elapsed += previousTime ? Math.min(time - previousTime, 70) / 1000 : 0;
        previousTime = time;
        yawOffset += (pointerX - yawOffset) * 0.12;
        pitchOffset += (pointerY - pitchOffset) * 0.12;
        draw();
    }

    function updateAnimation() {
        const play = !paused && visible && !document.hidden;
        if (play && !frame) frame = requestAnimationFrame(tick);
        if (!play && frame) {
            cancelAnimationFrame(frame);
            frame = 0;
            previousTime = 0;
        }
        toggle.setAttribute('aria-pressed', String(paused));
        motionLabel.textContent = paused ? 'Pornește animația' : 'Pauză';
    }

    new ResizeObserver(([entry]) => {
        ({ width, height } = entry.contentRect);
        const pixelRatio = Math.min(1.75, window.devicePixelRatio || 1);
        canvas.width = Math.max(1, Math.round(width * pixelRatio));
        canvas.height = Math.max(1, Math.round(height * pixelRatio));
        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        draw();
        stage.classList.add('is-rendered');
    }).observe(stage);

    new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        updateAnimation();
    }).observe(stage);

    stage.addEventListener('pointermove', (event) => {
        if (paused || event.pointerType === 'touch') return;
        const bounds = stage.getBoundingClientRect();
        pointerX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 1.15;
        pointerY = ((event.clientY - bounds.top) / bounds.height - 0.5) * 0.8;
    });
    stage.addEventListener('pointerleave', () => { pointerX = 0; pointerY = 0; });
    toggle.addEventListener('click', () => { paused = !paused; updateAnimation(); });
    motionPreference.addEventListener('change', (event) => { paused = event.matches; updateAnimation(); });
    document.addEventListener('visibilitychange', updateAnimation);
    toggle.hidden = false;
    updateAnimation();
}

initializeTour(document.getElementById('product-tour'));
initializeOrbit(document.getElementById('orbit'));
