// Ambient particle field — small dust that drifts slowly and swarms toward the cursor.
// Rendered on a single fixed canvas behind the content (pointer-events: none).

(() => {
  const canvas = document.getElementById("particles");
  const ctx = canvas?.getContext("2d");

  if (!canvas || !ctx) {
    console.warn("Particle canvas not available, skipping particle background");
    return;
  }

  const PIXELS_PER_PARTICLE = 9000;
  const MIN_PARTICLES = 40;
  const MAX_PARTICLES = 170;
  const MAX_DEVICE_PIXEL_RATIO = 2;

  const ATTRACT_RADIUS = 220;
  const ATTRACT_FORCE = 0.9;
  const PERSONAL_SPACE = 28; // partikel menjauh sedikit saat terlalu dekat, supaya tidak menumpuk di satu titik
  const HOME_SPRING = 0.008;
  const DAMPING = 0.88;
  const DRIFT_SPEED = 0.12;
  const POINTER_EASE = 0.18;
  const RESIZE_DEBOUNCE_MS = 150;

  // Jejak: partikel kecil yang dipancarkan dari kursor saat bergerak
  const TRAIL_MAX = 90;
  const TRAIL_SPACING_PX = 9; // satu partikel per ~9px gerakan kursor
  const TRAIL_MAX_PER_MOVE = 4;
  const TRAIL_LIFE_FRAMES = 55;
  const TRAIL_SCATTER = 0.6;
  const TRAIL_FRICTION = 0.95;

  const BASE_RGB = [237, 237, 234];
  const ACCENT_RGB = [207, 224, 138];
  const BASE_ALPHA = 0.22;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let width = 0;
  let height = 0;
  let particles = [];
  let trail = [];
  let frameId = null;
  let lastEmit = null;

  // Posisi kursor mentah, dan versi yang di-smooth agar gerakan swarm terasa berbobot
  const pointer = { x: 0, y: 0, isActive: false };
  const smoothPointer = { x: 0, y: 0 };

  const random = (min, max) => min + Math.random() * (max - min);

  function createParticle() {
    const x = random(0, width);
    const y = random(0, height);
    const angle = random(0, Math.PI * 2);

    return {
      x,
      y,
      homeX: x,
      homeY: y,
      vx: 0,
      vy: 0,
      driftX: Math.cos(angle) * random(0.3, 1) * DRIFT_SPEED,
      driftY: Math.sin(angle) * random(0.3, 1) * DRIFT_SPEED,
      radius: random(0.6, 1.8),
      glow: 0,
    };
  }

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_DEVICE_PIXEL_RATIO);
    width = window.innerWidth;
    height = window.innerHeight;

    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const count = Math.min(MAX_PARTICLES, Math.max(MIN_PARTICLES, Math.round((width * height) / PIXELS_PER_PARTICLE)));
    particles = Array.from({ length: count }, createParticle);
  }

  // Titik rumah berkelana pelan dan membungkus di tepi layar
  function driftHome(p) {
    p.homeX = (p.homeX + p.driftX + width) % width;
    p.homeY = (p.homeY + p.driftY + height) % height;
  }

  function applyPointerForce(p) {
    if (!pointer.isActive) {
      p.glow *= 0.94;
      return;
    }

    const dx = smoothPointer.x - p.x;
    const dy = smoothPointer.y - p.y;
    const distance = Math.hypot(dx, dy) || 1;

    if (distance > ATTRACT_RADIUS) {
      p.glow *= 0.94;
      return;
    }

    const strength = 1 - distance / ATTRACT_RADIUS;
    const direction = distance < PERSONAL_SPACE ? -1 : 1;

    p.vx += (dx / distance) * strength * ATTRACT_FORCE * direction;
    p.vy += (dy / distance) * strength * ATTRACT_FORCE * direction;
    p.glow = Math.max(p.glow * 0.94, strength);
  }

  function step(p) {
    driftHome(p);
    applyPointerForce(p);

    // Pegas ke titik rumah — jarak dihitung lewat jalur terpendek agar wrap tidak menarik partikel melintasi layar
    let homeDx = p.homeX - p.x;
    let homeDy = p.homeY - p.y;
    if (Math.abs(homeDx) > width / 2) homeDx -= Math.sign(homeDx) * width;
    if (Math.abs(homeDy) > height / 2) homeDy -= Math.sign(homeDy) * height;

    p.vx = (p.vx + homeDx * HOME_SPRING) * DAMPING;
    p.vy = (p.vy + homeDy * HOME_SPRING) * DAMPING;
    p.x = (p.x + p.vx + width) % width;
    p.y = (p.y + p.vy + height) % height;
  }

  function createTrailParticle(x, y) {
    const angle = random(0, Math.PI * 2);
    const speed = random(0.1, TRAIL_SCATTER);

    return {
      x: x + random(-3, 3),
      y: y + random(-3, 3),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.15, // sedikit naik, seperti debu yang terangkat
      radius: random(0.8, 2.2),
      life: TRAIL_LIFE_FRAMES,
    };
  }

  // Jumlah partikel sebanding dengan jarak tempuh kursor — diam berarti tidak ada jejak baru
  function emitTrail(x, y) {
    if (!lastEmit) {
      lastEmit = { x, y };
      return;
    }

    const travelled = Math.hypot(x - lastEmit.x, y - lastEmit.y);
    const count = Math.min(TRAIL_MAX_PER_MOVE, Math.floor(travelled / TRAIL_SPACING_PX));
    if (count === 0) return;

    const spawned = Array.from({ length: count }, (_, i) => {
      const t = (i + 1) / count;
      return createTrailParticle(lastEmit.x + (x - lastEmit.x) * t, lastEmit.y + (y - lastEmit.y) * t);
    });

    trail = [...trail, ...spawned].slice(-TRAIL_MAX);
    lastEmit = { x, y };
  }

  function updateTrail() {
    trail = trail
      .map((t) => ({
        ...t,
        x: t.x + t.vx,
        y: t.y + t.vy,
        vx: t.vx * TRAIL_FRICTION,
        vy: t.vy * TRAIL_FRICTION,
        life: t.life - 1,
      }))
      .filter((t) => t.life > 0);
  }

  function drawTrail() {
    const [r, g, b] = ACCENT_RGB;

    trail.forEach((t) => {
      const progress = t.life / TRAIL_LIFE_FRAMES;
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${progress * 0.85})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.radius * progress, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function mixChannel(index, amount) {
    return Math.round(BASE_RGB[index] + (ACCENT_RGB[index] - BASE_RGB[index]) * amount);
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);

    particles.forEach((p) => {
      const alpha = BASE_ALPHA + p.glow * (1 - BASE_ALPHA);
      ctx.fillStyle = `rgba(${mixChannel(0, p.glow)}, ${mixChannel(1, p.glow)}, ${mixChannel(2, p.glow)}, ${alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * (1 + p.glow * 0.6), 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function tick() {
    smoothPointer.x += (pointer.x - smoothPointer.x) * POINTER_EASE;
    smoothPointer.y += (pointer.y - smoothPointer.y) * POINTER_EASE;

    particles.forEach(step);
    updateTrail();
    draw();
    drawTrail();
    frameId = requestAnimationFrame(tick);
  }

  function start() {
    if (frameId !== null || reducedMotion.matches) return;
    frameId = requestAnimationFrame(tick);
  }

  function stop() {
    if (frameId === null) return;
    cancelAnimationFrame(frameId);
    frameId = null;
  }

  // Hanya mouse/pen — sentuhan dipakai untuk scroll, bukan menggiring partikel
  window.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType === "touch") return;
      if (!pointer.isActive) {
        smoothPointer.x = event.clientX;
        smoothPointer.y = event.clientY;
      }
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.isActive = true;
      if (frameId !== null) emitTrail(event.clientX, event.clientY);
    },
    { passive: true },
  );

  document.documentElement.addEventListener("pointerleave", () => {
    pointer.isActive = false;
    lastEmit = null;
  });

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resize();
      if (reducedMotion.matches) draw();
    }, RESIZE_DEBOUNCE_MS);
  });

  // Hemat baterai: berhenti saat tab tidak terlihat
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else start();
  });

  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) {
      stop();
      draw();
    } else {
      start();
    }
  });

  resize();
  draw();
  start();
})();
