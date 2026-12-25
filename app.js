(() => {
  "use strict";

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // =========================================
  // ANLIK BİLDİRİM AYARLARI
  // Çağla tike (✓) bastığında sana gün + numara + hazır WhatsApp linki düşer.
  // provider seçenekleri: "formsubmit" | "formspree" | "telegram" | "discord" | "none"
  // "formsubmit" en kolay yol: hesap açmana gerek yok, sadece e-posta adresin yeterli.
  // =========================================
  const NOTIFY = {
    provider: "none", // <-- "formsubmit", "formspree", "telegram" veya "discord" yap
    formsubmitEmail: "BURAYA_EPOSTA_ADRESIN",
    formspreeUrl: "https://formspree.io/f/BURAYA_FORM_ID",
    telegramBotToken: "BURAYA_BOT_TOKEN",
    telegramChatId: "BURAYA_CHAT_ID",
    discordWebhookUrl: "https://discord.com/api/webhooks/BURAYA_WEBHOOK"
  };

  const DEFAULT_NAME = "Çağla";
  const DEFAULT_QUESTION = `${DEFAULT_NAME}, baş başa bi FaceTime?`;
  const DEFAULT_NOTE = `Bana en uygun günü seç ${DEFAULT_NAME}, numaranı bırak, o gün seni arayayım :)`;

  const DAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];

  const NO_PHRASES = [
    "HAYIR",
    "Emin misin?",
    "Bir daha düşün…",
    "Ciddi misin?",
    "Kalbimi kırıyorsun 🥺",
    "Bence yanlış buton!",
    "Kaçarım bak!",
    "Hâlâ mı hayır?",
    "Son şansın…"
  ];

  function buildSubReactions(name) {
    return [
      `Bir sorum var ${name}, ama cevabını tahmin ediyorum gibi…`,
      `Hoppala ${name}, o buton biraz utangaç çıktı.`,
      "Hayır demek için bayağı kararlısın ama…",
      "Sol taraftaki parlayan buton çok daha güzel duruyor.",
      "Küçük kalp biraz üzülmeye başladı.",
      "Tıklamak serbest ama sadece doğru olana!",
      `Bu kadar uğraşacağına evet desen ${name}?`,
      "Emin ol bunu ikimiz de çok seveceğiz.",
      "Artık geriye sadece tek bir seçenek kaldı :)"
    ];
  }

  const MAX_DODGES = NO_PHRASES.length; // disappears on the final attempt

  function readConfigFromURL() {
    const params = new URLSearchParams(window.location.search);
    const to = (params.get("to") || "").trim().slice(0, 32) || DEFAULT_NAME;
    const from = (params.get("from") || "").trim().slice(0, 32);
    const qParam = (params.get("q") || "").trim().slice(0, 80);
    const nParam = (params.get("n") || "").trim().slice(0, 240);
    return {
      to,
      from,
      question: qParam || `${to}, baş başa bi FaceTime?`,
      note: nParam || `Bana en uygun günü seç ${to}, numaranı bırak, o gün seni arayayım :)`
    };
  }

  let config = readConfigFromURL();
  let subReactions = buildSubReactions(config.to);

  // DOM References
  const body = document.body;
  const introView = document.getElementById("intro-view");
  const proposalView = document.getElementById("proposal-view");
  const finaleView = document.getElementById("finale-view");

  const introGreeting = document.getElementById("intro-greeting");
  const envelopeBtn = document.getElementById("envelope-btn");
  const proposalTitle = document.getElementById("proposal-title");
  const proposalSub = document.getElementById("proposal-sub");
  const mascot = document.getElementById("mascot");
  const pupilL = document.getElementById("pupil-l");
  const pupilR = document.getElementById("pupil-r");

  const actionsRow = document.getElementById("actions-row");
  const yesBtn = document.getElementById("yes-btn");
  const noSlot = document.getElementById("no-slot");
  const noBtn = document.getElementById("no-btn");
  const noLabel = document.getElementById("no-label");

  const finaleNote = document.getElementById("finale-note");
  const planForm = document.getElementById("plan-form");
  const daysGrid = document.getElementById("days-grid");
  const phoneWrap = document.getElementById("phone-wrap");
  const phonePrompt = document.getElementById("phone-prompt");
  const phoneInput = document.getElementById("phone-input");
  const confirmBtn = document.getElementById("confirm-btn");
  const phoneError = document.getElementById("phone-error");

  const dateTicket = document.getElementById("date-ticket");
  const ticketPlan = document.getElementById("ticket-plan");
  const ticketMessage = document.getElementById("ticket-message");
  const ticketMeta = document.getElementById("ticket-meta");
  const ticketFallback = document.getElementById("ticket-fallback");
  const waShareBtn = document.getElementById("wa-share-btn");
  const copyReplyBtn = document.getElementById("copy-reply-btn");
  const editPlanBtn = document.getElementById("edit-plan-btn");
  const replayBtn = document.getElementById("replay-btn");

  const customizeBtn = document.getElementById("customize-btn");
  const customModal = document.getElementById("custom-modal");
  const closeModalBtn = document.getElementById("close-modal-btn");
  const customForm = document.getElementById("custom-form");
  const inputTo = document.getElementById("input-to");
  const inputFrom = document.getElementById("input-from");
  const inputQuestion = document.getElementById("input-question");
  const inputNote = document.getElementById("input-note");
  const copyLinkBtn = document.getElementById("copy-link-btn");
  const toastEl = document.getElementById("toast");

  // State
  let currentStage = "intro"; // intro | proposal | finale
  let dodgeCount = 0;
  let noGone = false;
  let lastDodgeAt = 0;
  let typewriterTimer = null;
  let fireworksTimer = null;
  let toastTimer = null;
  let selectedDay = "";
  let confirmedText = "";
  let pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2, active: false };

  // Build day chips
  const dayChips = DAYS.map((dayName) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "day-chip";
    btn.dataset.day = dayName;
    btn.textContent = dayName;
    daysGrid.appendChild(btn);
    return btn;
  });

  // =========================================
  // Canvas Atmospheric & Celebration Engine (Optimized 60fps)
  // =========================================
  const canvas = document.getElementById("scene-canvas");
  const ctx2d = canvas.getContext("2d", { alpha: true });
  const HEART_COLORS = ["#ffd1e1", "#ff6b98", "#ffe0a3", "#ff9bbd", "#ffffff"];
  const heartSprites = new Map();

  function buildHeartSprites() {
    HEART_COLORS.forEach((col) => {
      const off = document.createElement("canvas");
      off.width = 36;
      off.height = 36;
      const octx = off.getContext("2d");
      octx.translate(18, 12);
      octx.fillStyle = col;
      octx.beginPath();
      const s = 10;
      octx.moveTo(0, s * 0.3);
      octx.bezierCurveTo(0, -s * 0.2, -s * 0.8, -s * 0.2, -s * 0.8, s * 0.3);
      octx.bezierCurveTo(-s * 0.8, s * 0.78, 0, s * 1.1, 0, s * 1.32);
      octx.bezierCurveTo(0, s * 1.1, s * 0.8, s * 0.78, s * 0.8, s * 0.3);
      octx.bezierCurveTo(s * 0.8, -s * 0.2, 0, -s * 0.2, 0, s * 0.3);
      octx.closePath();
      octx.fill();
      heartSprites.set(col, off);
    });
  }
  buildHeartSprites();

  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let stars = [];
  let petals = [];
  let particles = [];
  let rafId = null;

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    vw = window.innerWidth;
    vh = window.innerHeight;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    canvas.style.width = `${vw}px`;
    canvas.style.height = `${vh}px`;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);

    const starCount = Math.min(Math.max(Math.floor((vw * vh) / 24000), 30), 62);
    stars = Array.from({ length: starCount }, () => ({
      x: Math.random() * vw,
      y: Math.random() * vh,
      r: Math.random() * 1.6 + 0.9,
      baseAlpha: Math.random() * 0.5 + 0.24,
      phase: Math.random() * Math.PI * 2,
      speed: Math.random() * 0.016 + 0.008,
      depth: Math.random() * 0.7 + 0.25
    }));

    const petalCount = prefersReducedMotion ? 6 : Math.min(Math.max(Math.floor(vw / 95), 9), 16);
    petals = Array.from({ length: petalCount }, () => createPetal(true));
  }

  function createPetal(randomY = false) {
    const hue = Math.random() > 0.22 ? 338 + Math.random() * 24 : 38 + Math.random() * 12;
    return {
      x: Math.random() * vw,
      y: randomY ? Math.random() * vh : -24 - Math.random() * 60,
      size: Math.random() * 5.5 + 4.5,
      vx: (Math.random() - 0.5) * 0.4,
      vy: Math.random() * 0.65 + 0.35,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.022,
      swayPhase: Math.random() * Math.PI * 2,
      alpha: Math.random() * 0.32 + 0.16,
      color: `hsla(${hue}, 82%, 78%, `
    };
  }

  function burstParticles(x, y, count = 22, options = {}) {
    const palette = options.palette || HEART_COLORS;
    const speedMin = options.speedMin ?? 1.8;
    const speedMax = options.speedMax ?? 6.4;
    const gravity = options.gravity ?? 0.095;
    const allowHearts = options.hearts !== false;

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      const isHeart = allowHearts && Math.random() < 0.38;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (options.lift ?? 1.5),
        gravity,
        drag: 0.98,
        life: 1,
        decay: 0.011 + Math.random() * 0.012,
        size: isHeart ? Math.random() * 10 + 12 : Math.random() * 4 + 2.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.12,
        color: palette[Math.floor(Math.random() * palette.length)],
        shape: isHeart ? "heart" : "circle"
      });
    }
  }

  function launchFirework() {
    const x = vw * (0.14 + Math.random() * 0.72);
    const y = vh * (0.14 + Math.random() * 0.42);
    burstParticles(x, y, prefersReducedMotion ? 14 : 26, {
      speedMin: 2.0,
      speedMax: 6.2,
      gravity: 0.068,
      lift: 0.4,
      hearts: true
    });
  }

  let tick = 0;
  function renderLoop() {
    if (document.hidden) {
      rafId = null;
      return;
    }
    tick += 1;
    ctx2d.clearRect(0, 0, vw, vh);

    const offsetX = pointer.active ? (pointer.x / vw - 0.5) * -14 : 0;
    const offsetY = pointer.active ? (pointer.y / vh - 0.5) * -10 : 0;

    // Lightweight starfield (fast fillRect)
    ctx2d.fillStyle = "#ffe8f0";
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      ctx2d.globalAlpha = s.baseAlpha * (0.62 + 0.38 * Math.sin(tick * s.speed + s.phase));
      ctx2d.fillRect(s.x + offsetX * s.depth, s.y + offsetY * s.depth, s.r, s.r);
    }

    // Soft drifting petals
    for (let i = 0; i < petals.length; i++) {
      const p = petals[i];
      if (!prefersReducedMotion) {
        p.swayPhase += 0.015;
        p.x += p.vx + Math.sin(p.swayPhase) * 0.32;
        p.y += p.vy * (currentStage === "finale" ? 1.45 : 1);
        p.rot += p.vrot;
      }
      if (p.y > vh + 24 || p.x < -24 || p.x > vw + 24) {
        petals[i] = createPetal(false);
        continue;
      }
      ctx2d.globalAlpha = p.alpha;
      ctx2d.fillStyle = `${p.color}1)`;
      ctx2d.save();
      ctx2d.translate(p.x, p.y);
      ctx2d.rotate(p.rot);
      ctx2d.beginPath();
      ctx2d.ellipse(0, 0, p.size, p.size * 0.5, 0, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.restore();
    }

    // Fast sprite-based burst particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.vx *= pt.drag;
      pt.vy = pt.vy * pt.drag + pt.gravity;
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.life -= pt.decay;

      if (pt.life <= 0) {
        particles.splice(i, 1);
        continue;
      }

      ctx2d.globalAlpha = pt.life;
      if (pt.shape === "heart") {
        const sprite = heartSprites.get(pt.color);
        if (sprite) {
          const half = pt.size * 0.5;
          ctx2d.drawImage(sprite, pt.x - half, pt.y - half, pt.size, pt.size);
          continue;
        }
      }
      ctx2d.fillStyle = pt.color;
      ctx2d.fillRect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size);
    }

    ctx2d.globalAlpha = 1;
    rafId = requestAnimationFrame(renderLoop);
  }

  function startRenderLoop() {
    if (rafId === null && !document.hidden) {
      rafId = requestAnimationFrame(renderLoop);
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) startRenderLoop();
  });

  // =========================================
  // UI Helpers & Personalization
  // =========================================
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
  }

  function applyConfigToDOM() {
    const name = config.to || DEFAULT_NAME;
    subReactions = buildSubReactions(name);

    document.title = `${name}, Sana Bir Sorum Var…`;
    introGreeting.textContent = `${name}, sana küçük bir şey hazırladım`;

    const defaultForName = `${name}, baş başa bi FaceTime?`;
    if (config.question.toLocaleLowerCase("tr") === defaultForName.toLocaleLowerCase("tr")) {
      proposalTitle.textContent = "";
      proposalTitle.append(`${name}, baş başa bi `);
      const em = document.createElement("span");
      em.className = "accent-italic";
      em.textContent = "FaceTime?";
      proposalTitle.append(em);
    } else {
      proposalTitle.textContent = config.question;
    }

    proposalSub.textContent = subReactions[Math.min(dodgeCount, subReactions.length - 1)];

    inputTo.value = config.to;
    inputFrom.value = config.from;
    inputQuestion.value = config.question;
    inputNote.value = config.note;

    if (currentStage === "finale") {
      typewriterReveal(config.note);
    }
  }

  function setStage(next) {
    currentStage = next;
    introView.classList.toggle("active", next === "intro");
    introView.setAttribute("aria-hidden", String(next !== "intro"));

    proposalView.classList.toggle("active", next === "proposal");
    proposalView.setAttribute("aria-hidden", String(next !== "proposal"));

    finaleView.classList.toggle("active", next === "finale");
    finaleView.setAttribute("aria-hidden", String(next !== "finale"));

    body.classList.toggle("celebrating", next === "finale");

    if (next !== "proposal") {
      if (noBtn.classList.contains("escaped")) {
        noBtn.style.visibility = "hidden";
        noBtn.style.pointerEvents = "none";
      }
    } else if (!noGone) {
      noBtn.style.visibility = "";
      noBtn.style.pointerEvents = "";
    }
  }

  function typewriterReveal(text) {
    clearInterval(typewriterTimer);
    if (prefersReducedMotion) {
      finaleNote.textContent = text;
      return;
    }
    finaleNote.textContent = "";
    let idx = 0;
    typewriterTimer = setInterval(() => {
      idx += 1;
      finaleNote.textContent = text.slice(0, idx);
      if (idx >= text.length) {
        clearInterval(typewriterTimer);
      }
    }, 24);
  }

  // =========================================
  // Expressive Mascot Eye Tracking & Moods
  // =========================================
  function updateMascotEyes(clientX, clientY) {
    if (currentStage !== "proposal") return;
    const rect = mascot.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const maxOffset = 4.2;
    const ox = (dx / dist) * Math.min(maxOffset, dist / 40);
    const oy = (dy / dist) * Math.min(maxOffset, dist / 40);
    const transform = `translate(${ox.toFixed(2)}px, ${oy.toFixed(2)}px)`;
    pupilL.setAttribute("transform", transform);
    pupilR.setAttribute("transform", transform);
  }

  function setMascotMood(mood) {
    mascot.dataset.mood = mood;
  }

  // =========================================
  // Smart Collision-Free Runaway Button
  // =========================================
  function rectsOverlap(a, b, margin = 18) {
    return !(
      a.right + margin < b.left ||
      a.left - margin > b.right ||
      a.bottom + margin < b.top ||
      a.top - margin > b.bottom
    );
  }

  function moveNoButton(sourceX, sourceY) {
    if (noGone || currentStage !== "proposal") return;
    const now = performance.now();
    if (now - lastDodgeAt < 180) return;
    lastDodgeAt = now;

    const oldRect = noBtn.getBoundingClientRect();
    if (!noBtn.classList.contains("escaped")) {
      noSlot.style.width = `${Math.ceil(oldRect.width)}px`;
      noSlot.style.height = `${Math.ceil(oldRect.height)}px`;
      document.body.appendChild(noBtn);
      noBtn.style.left = `${oldRect.left}px`;
      noBtn.style.top = `${oldRect.top}px`;
      noBtn.classList.add("escaped");
      void noBtn.offsetWidth;
    }

    burstParticles(oldRect.left + oldRect.width / 2, oldRect.top + oldRect.height / 2, 12, {
      speedMin: 1.1,
      speedMax: 3.6,
      gravity: 0.04,
      lift: 0.4,
      hearts: false,
      palette: ["#ffb8ce", "#ffe0a3", "#ffffff"]
    });

    dodgeCount += 1;

    // Final attempt: HAYIR disappears completely and EVET glides to center!
    if (dodgeCount >= MAX_DODGES) {
      noGone = true;
      noBtn.classList.add("vanishing");
      noBtn.tabIndex = -1;
      proposalSub.textContent = subReactions[subReactions.length - 1];
      setMascotMood("excited");

      // Collapse slot & center EVET smoothly
      noSlot.classList.add("collapsing");
      actionsRow.classList.add("only-yes");
      yesBtn.style.setProperty("--yes-scale", "1.14");

      setTimeout(() => {
        noBtn.hidden = true;
        noSlot.hidden = true;
      }, 420);
      return;
    }

    noLabel.textContent = NO_PHRASES[dodgeCount];
    proposalSub.textContent = subReactions[dodgeCount];

    const yesScale = Math.min(1 + dodgeCount * 0.045, 1.3);
    yesBtn.style.setProperty("--yes-scale", yesScale.toFixed(3));
    setMascotMood(dodgeCount <= 3 ? "shocked" : "sad");

    const btnRect = noBtn.getBoundingClientRect();
    const pad = 18;
    const minX = pad;
    const maxX = Math.max(pad, vw - btnRect.width - pad);
    const minY = Math.max(pad, 68);
    const maxY = Math.max(minY, vh - btnRect.height - pad);
    const yesRect = yesBtn.getBoundingClientRect();

    let bestX = minX;
    let bestY = minY;
    let bestScore = -Infinity;

    for (let attempt = 0; attempt < 24; attempt++) {
      const candX = minX + Math.random() * (maxX - minX);
      const candY = minY + Math.random() * (maxY - minY);
      const candRect = {
        left: candX,
        top: candY,
        right: candX + btnRect.width,
        bottom: candY + btnRect.height
      };

      if (rectsOverlap(candRect, yesRect, 24)) continue;

      const distFromPointer =
        typeof sourceX === "number" && typeof sourceY === "number"
          ? Math.hypot(candX + btnRect.width / 2 - sourceX, candY + btnRect.height / 2 - sourceY)
          : Math.random() * 400;

      const distFromOld = Math.hypot(candX - oldRect.left, candY - oldRect.top);
      const score = distFromPointer + Math.min(distFromOld, 260) * 0.45;
      if (score > bestScore) {
        bestScore = score;
        bestX = candX;
        bestY = candY;
      }
    }

    const tilt = (Math.random() - 0.5) * 14;
    const noScale = Math.max(1 - dodgeCount * 0.025, 0.84);
    noBtn.style.left = `${bestX.toFixed(1)}px`;
    noBtn.style.top = `${bestY.toFixed(1)}px`;
    noBtn.style.transform = `rotate(${tilt.toFixed(1)}deg) scale(${noScale.toFixed(2)})`;
  }

  // =========================================
  // Turkish Phone Normalization & Formatting
  // =========================================
  function normalizePhoneTR(raw) {
    const digits = raw.replace(/\D/g, "");
    let local10 = "";
    if (digits.length === 10 && digits.startsWith("5")) {
      local10 = digits;
    } else if (digits.length === 11 && digits.startsWith("05")) {
      local10 = digits.slice(1);
    } else if (digits.length === 12 && digits.startsWith("905")) {
      local10 = digits.slice(2);
    } else if (digits.length === 14 && digits.startsWith("00905")) {
      local10 = digits.slice(4);
    }
    if (!local10) return null;
    const display = `0${local10.slice(0, 3)} ${local10.slice(3, 6)} ${local10.slice(6, 8)} ${local10.slice(8, 10)}`;
    const e164 = `+90${local10}`;
    const wa = `90${local10}`;
    return { display, e164, wa };
  }

  // =========================================
  // Event Handlers
  // =========================================
  function openEnvelope() {
    if (envelopeBtn.classList.contains("opening")) return;
    envelopeBtn.classList.add("opening");

    const rect = envelopeBtn.getBoundingClientRect();
    burstParticles(rect.left + rect.width / 2, rect.top + rect.height / 2, 34, {
      speedMin: 2,
      speedMax: 6.2,
      lift: 2.2,
      hearts: true
    });

    setTimeout(() => {
      setStage("proposal");
      envelopeBtn.classList.remove("opening");
    }, 680);
  }

  function triggerCelebration(originEl) {
    if (currentStage === "finale") return;

    const rect = originEl.getBoundingClientRect();
    burstParticles(rect.left + rect.width / 2, rect.top + rect.height / 2, 58, {
      speedMin: 2.4,
      speedMax: 9.2,
      gravity: 0.08,
      lift: 2.6,
      hearts: true
    });

    setStage("finale");
    typewriterReveal(config.note);

    launchFirework();
    setTimeout(launchFirework, 420);
    setTimeout(launchFirework, 900);
    clearInterval(fireworksTimer);
    fireworksTimer = setInterval(() => {
      if (currentStage === "finale") launchFirework();
    }, 1850);
  }

  function resetExperience() {
    clearInterval(fireworksTimer);
    clearInterval(typewriterTimer);
    dodgeCount = 0;
    noGone = false;
    selectedDay = "";
    confirmedText = "";

    noBtn.hidden = false;
    noBtn.tabIndex = 0;
    noBtn.classList.remove("escaped", "vanishing");
    noBtn.style.left = "";
    noBtn.style.top = "";
    noBtn.style.transform = "";
    noBtn.style.visibility = "";
    noBtn.style.pointerEvents = "";

    noSlot.hidden = false;
    noSlot.classList.remove("collapsing");
    noSlot.style.width = "";
    noSlot.style.height = "";
    if (noBtn.parentElement !== noSlot) {
      noSlot.appendChild(noBtn);
    }

    actionsRow.classList.remove("only-yes");
    noLabel.textContent = NO_PHRASES[0];
    yesBtn.style.setProperty("--yes-scale", "1");

    proposalSub.textContent = subReactions[0];
    setMascotMood("hopeful");

    dayChips.forEach((c) => c.classList.remove("selected"));
    planForm.hidden = false;
    phoneWrap.hidden = true;
    phoneInput.value = "";
    phoneError.hidden = true;
    dateTicket.hidden = true;
    ticketFallback.hidden = true;

    setStage("intro");
  }

  function buildShareURL(cfg) {
    const url = new URL(window.location.href);
    url.search = "";
    if (cfg.to && cfg.to !== DEFAULT_NAME) url.searchParams.set("to", cfg.to);
    if (cfg.from) url.searchParams.set("from", cfg.from);
    if (cfg.question && cfg.question !== `${cfg.to}, baş başa bi FaceTime?` && cfg.question !== DEFAULT_QUESTION) {
      url.searchParams.set("q", cfg.question);
    }
    if (cfg.note && cfg.note !== `Bana en uygun günü seç ${cfg.to}, numaranı bırak, o gün seni arayayım :)` && cfg.note !== DEFAULT_NOTE) {
      url.searchParams.set("n", cfg.note);
    }
    return url.toString();
  }

  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        showToast(successMsg);
      } catch {
        showToast("Kopyalanamadı, lütfen manuel kopyala.");
      }
      ta.remove();
    }
  }

  // Bind Listeners
  envelopeBtn.addEventListener("click", openEnvelope);

  yesBtn.addEventListener("mouseenter", () => setMascotMood("excited"));
  yesBtn.addEventListener("mouseleave", () => {
    setMascotMood(noGone ? "excited" : dodgeCount === 0 ? "hopeful" : dodgeCount <= 3 ? "shocked" : "sad");
  });
  yesBtn.addEventListener("click", () => triggerCelebration(yesBtn));

  noBtn.addEventListener("mouseenter", (e) => {
    if (!noGone) moveNoButton(e.clientX, e.clientY);
  });
  noBtn.addEventListener("touchstart", (e) => {
    if (!noGone) {
      e.preventDefault();
      const t = e.touches[0];
      moveNoButton(t?.clientX, t?.clientY);
    }
  }, { passive: false });
  noBtn.addEventListener("click", (e) => {
    if (!noGone) moveNoButton(e.clientX, e.clientY);
  });

  let eyeRafPending = false;
  window.addEventListener("pointermove", (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = true;

    if (!eyeRafPending) {
      eyeRafPending = true;
      requestAnimationFrame(() => {
        eyeRafPending = false;
        updateMascotEyes(pointer.x, pointer.y);
      });
    }

    if (currentStage === "proposal" && !noGone && e.pointerType === "mouse") {
      const r = noBtn.getBoundingClientRect();
      const nearX = Math.max(r.left, Math.min(e.clientX, r.right));
      const nearY = Math.max(r.top, Math.min(e.clientY, r.bottom));
      const dist = Math.hypot(e.clientX - nearX, e.clientY - nearY);
      if (dist < 22) {
        moveNoButton(e.clientX, e.clientY);
      }
    }
  }, { passive: true });

  window.addEventListener("resize", () => {
    resizeCanvas();
    if (noBtn.classList.contains("escaped") && !noGone && currentStage === "proposal") {
      const r = noBtn.getBoundingClientRect();
      const clampedX = Math.min(Math.max(r.left, 16), Math.max(16, vw - r.width - 16));
      const clampedY = Math.min(Math.max(r.top, 68), Math.max(68, vh - r.height - 16));
      noBtn.style.left = `${clampedX}px`;
      noBtn.style.top = `${clampedY}px`;
    }
  });

  // Day Selection -> reveals phone number field
  dayChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      dayChips.forEach((c) => c.classList.remove("selected"));
      chip.classList.add("selected");
      selectedDay = chip.dataset.day || chip.textContent.trim();

      phonePrompt.textContent = `${selectedDay} günü için numaranı yaz, ordan haberleşelim :)`;
      phoneWrap.hidden = false;
      phoneError.hidden = true;
      phoneInput.focus({ preventScroll: true });

      const rect = chip.getBoundingClientRect();
      burstParticles(rect.left + rect.width / 2, rect.top + rect.height / 2, 14, {
        speedMin: 1.4,
        speedMax: 4.2,
        gravity: 0.06,
        lift: 1.4,
        hearts: true
      });
    });
  });

  // Phone input clears error while typing
  phoneInput.addEventListener("input", () => {
    if (!phoneError.hidden) phoneError.hidden = true;
  });

  // =========================================
  // Instant Owner Notification (Telegram / Discord / Formspree)
  // Sends day + phone + one-tap wa.me link straight to YOU
  // =========================================
  async function sendOwnerNotification(payload) {
    const { name, day, phone, waReplyLink, replyForHer, when } = payload;
    const text = [
      `💗 Yeni FaceTime Planı!`,
      `İsim: ${name}`,
      `Gün: ${day}`,
      `Telefon: ${phone}`,
      `Tarih: ${when}`,
      ``,
      `Tek tıkla WhatsApp’tan gönder:`,
      waReplyLink,
      ``,
      `Hazır mesaj: "${replyForHer}"`
    ].join("\n");

    if (NOTIFY.provider === "none") {
      return { status: "unconfigured" };
    }

    if (NOTIFY.provider === "formsubmit") {
      if (!NOTIFY.formsubmitEmail || NOTIFY.formsubmitEmail.includes("BURAYA")) {
        return { status: "unconfigured" };
      }
      const res = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(NOTIFY.formsubmitEmail)}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({
          _subject: `FaceTime Planı: ${name} - ${day}`,
          _captcha: "false",
          isim: name,
          gun: day,
          telefon: phone,
          tarih: when,
          hazir_mesaj: replyForHer,
          whatsapp_linki: waReplyLink
        })
      });
      if (!res.ok) throw new Error(`FormSubmit HTTP ${res.status}`);
      return { status: "sent" };
    }

    if (NOTIFY.provider === "telegram") {
      if (!NOTIFY.telegramBotToken || NOTIFY.telegramBotToken.includes("BURAYA") || !NOTIFY.telegramChatId || NOTIFY.telegramChatId.includes("BURAYA")) {
        return { status: "unconfigured" };
      }
      const res = await fetch(`https://api.telegram.org/bot${NOTIFY.telegramBotToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: NOTIFY.telegramChatId,
          text,
          disable_web_page_preview: true
        })
      });
      if (!res.ok) throw new Error(`Telegram HTTP ${res.status}`);
      return { status: "sent" };
    }

    if (NOTIFY.provider === "discord") {
      if (!NOTIFY.discordWebhookUrl || NOTIFY.discordWebhookUrl.includes("BURAYA")) {
        return { status: "unconfigured" };
      }
      const res = await fetch(NOTIFY.discordWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text })
      });
      if (!res.ok) throw new Error(`Discord HTTP ${res.status}`);
      return { status: "sent" };
    }

    if (NOTIFY.provider === "formspree") {
      if (!NOTIFY.formspreeUrl || NOTIFY.formspreeUrl.includes("BURAYA")) {
        return { status: "unconfigured" };
      }
      const res = await fetch(NOTIFY.formspreeUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({
          _subject: `FaceTime Planı: ${name} - ${day}`,
          isim: name,
          gun: day,
          telefon: phone,
          tarih: when,
          hazir_mesaj: replyForHer,
          whatsapp_linki: waReplyLink
        })
      });
      if (!res.ok) throw new Error(`Formspree HTTP ${res.status}`);
      return { status: "sent" };
    }

    return { status: "unconfigured" };
  }

  // Submit Day + Phone -> notifies YOU instantly + shows warm confirmation ticket
  planForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!selectedDay) {
      phoneError.textContent = "Önce haftanın bir gününü seç.";
      phoneError.hidden = false;
      return;
    }

    const parsed = normalizePhoneTR(phoneInput.value);
    if (!parsed) {
      phoneError.textContent = "Geçerli bir cep telefonu numarası gir (örn. 05XX XXX XX XX).";
      phoneError.hidden = false;
      phoneInput.focus();
      return;
    }

    const replyForHer = `${selectedDay} günü görüşmek için sabırsızlanıyorum :)`;
    const waReplyLink = `https://wa.me/${parsed.wa}?text=${encodeURIComponent(replyForHer)}`;
    const when = new Intl.DateTimeFormat("tr-TR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date());

    confirmBtn.disabled = true;
    confirmBtn.classList.add("loading");
    phoneError.hidden = true;

    let notifyStatus = "unconfigured";
    try {
      const result = await sendOwnerNotification({
        name: config.to,
        day: selectedDay,
        phone: parsed.display,
        waReplyLink,
        replyForHer,
        when
      });
      notifyStatus = result.status;
    } catch {
      notifyStatus = "failed";
    } finally {
      confirmBtn.disabled = false;
      confirmBtn.classList.remove("loading");
    }

    confirmedText = `${config.to} • ${selectedDay} • ${parsed.display}\n${waReplyLink}`;
    ticketPlan.textContent = `${selectedDay} • FaceTime`;
    ticketMessage.textContent = `Not aldım ${config.to}, ${selectedDay} günü görüşmek için sabırsızlanıyorum :)`;
    ticketMeta.textContent = `${parsed.display} • ${when}`;
    waShareBtn.href = waReplyLink;

    // Show fallback copy/WhatsApp buttons only if notification couldn't be sent
    ticketFallback.hidden = notifyStatus === "sent" || notifyStatus === "unconfigured";

    planForm.hidden = true;
    dateTicket.hidden = false;

    const r = dateTicket.getBoundingClientRect();
    burstParticles(r.left + r.width / 2, r.top + r.height / 2, 34, {
      speedMin: 2.0,
      speedMax: 7.0,
      gravity: 0.07,
      lift: 2.0,
      hearts: true
    });
    launchFirework();

    if (notifyStatus === "sent") {
      showToast("Haber verildi 💗");
    } else if (notifyStatus === "failed") {
      showToast("Bağlantı sorunu oldu, aşağıdan da yazabilirsin.");
    } else {
      showToast("Plan kaydedildi (bildirim henüz ayarlanmadı)");
    }
  });

  editPlanBtn.addEventListener("click", () => {
    dateTicket.hidden = true;
    planForm.hidden = false;
    phoneWrap.hidden = !selectedDay;
    if (selectedDay) phoneInput.focus();
  });

  copyReplyBtn.addEventListener("click", () => {
    if (!confirmedText) return;
    copyText(confirmedText, "Mesaj kopyalandı 💗");
  });

  replayBtn.addEventListener("click", resetExperience);

  // Customization modal
  customizeBtn.addEventListener("click", () => {
    customModal.hidden = false;
    inputTo.focus();
  });

  function closeModal() {
    customModal.hidden = true;
  }

  closeModalBtn.addEventListener("click", closeModal);
  customModal.addEventListener("click", (e) => {
    if (e.target === customModal) closeModal();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !customModal.hidden) closeModal();
  });

  customForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const to = inputTo.value.trim().slice(0, 32) || DEFAULT_NAME;
    config = {
      to,
      from: inputFrom.value.trim().slice(0, 32),
      question: inputQuestion.value.trim().slice(0, 80) || `${to}, baş başa bi FaceTime?`,
      note: inputNote.value.trim().slice(0, 240) || `Bana en uygun günü seç ${to}, numaranı bırak, o gün seni arayayım :)`
    };
    const newUrl = buildShareURL(config);
    try {
      window.history.replaceState({}, "", newUrl);
    } catch {
      // ignore if file:// restricts replaceState
    }
    applyConfigToDOM();
    closeModal();
    showToast("Önizleme güncellendi");
  });

  copyLinkBtn.addEventListener("click", () => {
    const to = inputTo.value.trim().slice(0, 32) || DEFAULT_NAME;
    const draft = {
      to,
      from: inputFrom.value.trim().slice(0, 32),
      question: inputQuestion.value.trim().slice(0, 80) || `${to}, baş başa bi FaceTime?`,
      note: inputNote.value.trim().slice(0, 240) || `Bana en uygun günü seç ${to}, numaranı bırak, o gün seni arayayım :)`
    };
    copyText(buildShareURL(draft), "Özel link kopyalandı ✨");
  });

  // Initialize
  applyConfigToDOM();
  resizeCanvas();
  startRenderLoop();
})();
