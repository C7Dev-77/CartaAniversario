// ---------------- ELEMENTOS DEL DOM ----------------
const screenLock = document.getElementById("screen-lock");
const screenCelebration = document.getElementById("screen-celebration");
const screenLetter = document.getElementById("screen-letter");

const fingerprintBtn = document.getElementById("fingerprint-btn");
const progressCircle = document.getElementById("progress-circle");
const scanStatus = document.getElementById("scan-status");

const daysEl = document.getElementById("days");
const hoursEl = document.getElementById("hours");
const minutesEl = document.getElementById("minutes");
const envelopeBtn = document.getElementById("envelope-btn");

const musicBtn = document.getElementById("music-btn");
const musicIcon = document.getElementById("music-icon");
const bgAudio = document.getElementById("bg-audio");
const polaroidPhoto = document.getElementById("polaroid-photo");

const canvas = document.getElementById("effects-canvas");
const ctx = canvas.getContext("2d");

// ---------------- FALLBACK DE FOTO ----------------
const fallbackSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fce4ec"/>
      <stop offset="100%" stop-color="#f4a2b8"/>
    </linearGradient>
  </defs>
  <rect width="400" height="400" fill="url(#g)"/>
  <text x="200" y="185" text-anchor="middle" font-size="84" fill="#722f37">❤</text>
  <text x="200" y="245" text-anchor="middle" font-family="Georgia, serif" font-size="24" fill="#4a1525">Cristian &amp; Nikol</text>
  <text x="200" y="278" text-anchor="middle" font-family="Georgia, serif" font-size="16" fill="#722f37">(Agrega assets/foto.jpg)</text>
</svg>`.trim();

polaroidPhoto.addEventListener("error", () => {
  polaroidPhoto.src = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(fallbackSvg);
});

// ---------------- MÚSICA (MP3 + WEB AUDIO FALLBACK) ----------------
let musicStarted = false;
let isMuted = false;
let useWebAudio = false;
let audioCtx = null;
let melodyTimer = null;

// Notas suaves en Hz (progresión romántica C - Am - F - G)
const melodyNotes = [
  261.63, 329.63, 392.00, 523.25, // C
  220.00, 261.63, 329.63, 440.00, // Am
  174.61, 220.00, 261.63, 349.23, // F
  196.00, 246.94, 293.66, 392.00  // G
];
let noteIndex = 0;

function playSoftNote(freq) {
  if (!audioCtx || isMuted) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.055, now + 0.12);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

  osc.connect(gain);
  gain.connect(audioCtx.destination);

  osc.start(now);
  osc.stop(now + 1.2);
}

function startWebAudioMelody() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  if (melodyTimer) return;

  playSoftNote(melodyNotes[noteIndex % melodyNotes.length]);
  noteIndex++;

  melodyTimer = setInterval(() => {
    if (!isMuted) {
      playSoftNote(melodyNotes[noteIndex % melodyNotes.length]);
      noteIndex++;
    }
  }, 650);
}

function startMusicOnFirstTouch() {
  if (musicStarted) return;

  bgAudio.volume = 0.6;
  const playPromise = bgAudio.play();

  if (playPromise !== undefined) {
    playPromise
      .then(() => {
        musicStarted = true;
        useWebAudio = false;
      })
      .catch((err) => {
        // Si el navegador móvil bloqueó el autoplay en touchstart, reintentar en el siguiente toque/click
        if (err && err.name === "NotAllowedError") {
          return;
        }
        // Solo usar Web Audio si el archivo MP3 no existe o falló al cargar
        musicStarted = true;
        useWebAudio = true;
        startWebAudioMelody();
      });
  } else {
    musicStarted = true;
    useWebAudio = true;
    startWebAudioMelody();
  }
}

// Asegurar reproducción en Android Chrome (touchend/click son gestos válidos para audio)
document.addEventListener("touchend", startMusicOnFirstTouch, { passive: true });
document.addEventListener("click", startMusicOnFirstTouch, { passive: true });

bgAudio.addEventListener("error", () => {
  useWebAudio = true;
  if (musicStarted && !isMuted) {
    startWebAudioMelody();
  }
});

musicBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  if (!musicStarted) {
    startMusicOnFirstTouch();
    return;
  }

  isMuted = !isMuted;
  musicIcon.textContent = isMuted ? "🔇" : "🔊";

  if (useWebAudio) {
    if (audioCtx) {
      if (isMuted) {
        audioCtx.suspend();
      } else {
        audioCtx.resume();
      }
    }
  } else {
    bgAudio.muted = isMuted;
  }
});

// ---------------- PANTALLA 1: HUELLA DIGITAL ----------------
const RING_CIRCUMFERENCE = 2 * Math.PI * 72; // 452.39
const HOLD_DURATION_MS = 2400;

let isHolding = false;
let holdStartTime = 0;
let rafId = null;
let unlocked = false;

function resetScanner() {
  if (unlocked) return;
  isHolding = false;
  cancelAnimationFrame(rafId);
  fingerprintBtn.classList.remove("scanning");
  progressCircle.style.strokeDashoffset = RING_CIRCUMFERENCE;
  scanStatus.textContent = "Mantén presionado...";
}

function updateScanProgress(timestamp) {
  if (!isHolding || unlocked) return;

  const elapsed = timestamp - holdStartTime;
  const progress = Math.min(elapsed / HOLD_DURATION_MS, 1);

  progressCircle.style.strokeDashoffset = RING_CIRCUMFERENCE * (1 - progress);

  if (progress < 0.45) {
    scanStatus.textContent = "Escaneando...";
  } else if (progress < 0.92) {
    scanStatus.textContent = "Eres tú...";
  } else {
    scanStatus.textContent = "Bienvenida, amor";
  }

  if (progress >= 1) {
    unlocked = true;
    isHolding = false;
    fingerprintBtn.classList.remove("scanning");
    setTimeout(() => {
      switchScreen(screenLock, screenCelebration);
      startPetals();
    }, 650);
    return;
  }

  rafId = requestAnimationFrame(updateScanProgress);
}

function startHold(e) {
  e.preventDefault();
  startMusicOnFirstTouch();
  if (unlocked || isHolding) return;

  isHolding = true;
  holdStartTime = performance.now();
  fingerprintBtn.classList.add("scanning");
  rafId = requestAnimationFrame(updateScanProgress);
}

function endHold(e) {
  e.preventDefault();
  if (!unlocked) {
    resetScanner();
  }
}

fingerprintBtn.addEventListener("touchstart", startHold, { passive: false });
fingerprintBtn.addEventListener("touchend", endHold);
fingerprintBtn.addEventListener("touchcancel", endHold);
fingerprintBtn.addEventListener("mousedown", startHold);
window.addEventListener("mouseup", endHold);

// ---------------- CAMBIO DE PANTALLAS ----------------
function switchScreen(from, to) {
  from.classList.remove("active");
  to.classList.add("active");
}

// ---------------- PANTALLA 2: CONTADOR ----------------
const startDate = new Date(2025, 11, 27, 0, 0, 0); // 27 de diciembre de 2025

function updateCounter() {
  const now = new Date();
  let diffMs = now - startDate;
  if (diffMs < 0) diffMs = 0;

  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  daysEl.textContent = String(days);
  hoursEl.textContent = String(hours).padStart(2, "0");
  minutesEl.textContent = String(minutes).padStart(2, "0");
}

updateCounter();
setInterval(updateCounter, 15000);

// ---------------- SOBRE Y CONFETI ----------------
let envelopeOpened = false;

envelopeBtn.addEventListener("click", () => {
  startMusicOnFirstTouch();
  if (envelopeOpened) return;
  envelopeOpened = true;

  envelopeBtn.classList.add("open");
  launchConfetti();

  setTimeout(() => {
    switchScreen(screenCelebration, screenLetter);
  }, 950);
});

// ---------------- PÉTALOS Y CONFETI (CANVAS) ----------------
let petals = [];
let confetti = [];
let effectsRunning = false;

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function createPetal() {
  return {
    x: Math.random() * canvas.width,
    y: -20,
    size: 7 + Math.random() * 8,
    speedY: 0.9 + Math.random() * 1.4,
    speedX: -0.6 + Math.random() * 1.2,
    angle: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.04,
    color: Math.random() > 0.4 ? "rgba(244, 162, 184, 0.78)" : "rgba(232, 122, 144, 0.68)"
  };
}

function startPetals() {
  if (petals.length === 0) {
    for (let i = 0; i < 24; i++) {
      const p = createPetal();
      p.y = Math.random() * canvas.height;
      petals.push(p);
    }
  }
  if (!effectsRunning) {
    effectsRunning = true;
    requestAnimationFrame(renderEffects);
  }
}

function launchConfetti() {
  const colors = ["#f4a2b8", "#e87a90", "#722f37", "#ffd1dc", "#fff8f2", "#d4af37"];
  const originX = canvas.width / 2;
  const originY = canvas.height * 0.62;

  for (let i = 0; i < 95; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 3 + Math.random() * 7;
    confetti.push({
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 3.5,
      size: 5 + Math.random() * 6,
      color: colors[Math.floor(Math.random() * colors.length)],
      rotation: Math.random() * 360,
      rotSpeed: (Math.random() - 0.5) * 10,
      life: 1
    });
  }

  if (!effectsRunning) {
    effectsRunning = true;
    requestAnimationFrame(renderEffects);
  }
}

function renderEffects() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Dibujar pétalos
  for (let i = 0; i < petals.length; i++) {
    const p = petals[i];
    p.y += p.speedY;
    p.x += p.speedX + Math.sin(p.angle) * 0.4;
    p.angle += p.spin;

    if (p.y > canvas.height + 20) {
      petals[i] = createPetal();
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.size, p.size * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Dibujar confeti
  for (let i = confetti.length - 1; i >= 0; i--) {
    const c = confetti[i];
    c.x += c.vx;
    c.y += c.vy;
    c.vy += 0.16; // gravedad
    c.rotation += c.rotSpeed;
    c.life -= 0.008;

    if (c.life <= 0 || c.y > canvas.height + 30) {
      confetti.splice(i, 1);
      continue;
    }

    ctx.save();
    ctx.globalAlpha = Math.max(c.life, 0);
    ctx.translate(c.x, c.y);
    ctx.rotate((c.rotation * Math.PI) / 180);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.65);
    ctx.restore();
  }

  requestAnimationFrame(renderEffects);
}
