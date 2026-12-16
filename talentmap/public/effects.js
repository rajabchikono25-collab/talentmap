(() => {
  /* ========================================================================
     1. AUTO-INJECT ENTRANCE GATE HTML & STYLES (IF NOT ALREADY IN HTML/CSS)
     ======================================================================== */

  function ensureEntranceGateHTML() {
    if (document.getElementById("entranceGate")) return;

    document.body.insertAdjacentHTML(
      "afterbegin",
      `
      <div id="entranceGate" class="entrance-gate" role="dialog" aria-modal="true" aria-labelledby="welcomeHeading">
        <canvas id="particleCanvas" class="particle-canvas"></canvas>
        <div id="maroonVeil" class="maroon-veil"></div>

        <div class="welcome-card" id="welcomeCard">
          <div class="welcome-badge">
            <span class="pulse-dot"></span>
            <span>TALENTMAP PORTAL</span>
          </div>
          <h1 id="welcomeHeading">Discover Your Next Tech Hub</h1>
          <p>Explore live engineering &amp; design roles across global cities with real-time commute radar.</p>

          <div class="welcome-actions">
            <button type="button" id="btnContinue" class="btn-gate-continue">Continue</button>
            <button type="button" id="btnLeave" class="btn-gate-leave">Leave</button>
          </div>
        </div>

        <div class="snow-prompt hidden" id="snowPrompt">
          <span class="snow-spark">❄</span>
          <span>Press any glowing flake to enter the site</span>
        </div>

        <div class="departed-message hidden" id="departedMessage">
          <h2>You have left TalentMap</h2>
          <p>Your session was closed safely.</p>
          <button type="button" id="btnReenter" class="btn-gate-reenter">Return to Gate</button>
        </div>
      </div>
      `
    );
  }

  function ensureStyles() {
    const probe = document.getElementById("entranceGate");
    if (probe && getComputedStyle(probe).position === "fixed") return;
    if (document.getElementById("talentmap-effects-style")) return;

    const style = document.createElement("style");
    style.id = "talentmap-effects-style";
    style.textContent = `
      .hidden { display: none !important; }
      body.gate-locked { overflow: hidden; }
      body.gate-locked .app-shell {
        transform: scale(0.985);
        filter: blur(4px);
        pointer-events: none;
      }
      .app-shell {
        transition: transform 0.8s cubic-bezier(0.16, 1, 0.3, 1), filter 0.8s ease;
      }

      /* Entrance Gate, Snow & Maroon Exit */
      .entrance-gate {
        position: fixed;
        inset: 0;
        z-index: 9999;
        display: grid;
        place-items: center;
        background: radial-gradient(circle at 50% 45%, #0f172a 0%, #06070b 100%);
        transition: opacity 0.85s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .entrance-gate.is-entering {
        opacity: 0;
        pointer-events: none;
      }
      .particle-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
      }
      .entrance-gate.snow-active .particle-canvas {
        cursor: pointer;
      }
      .maroon-veil {
        position: absolute;
        inset: 0;
        opacity: 0;
        pointer-events: none;
        background: radial-gradient(circle at 50% 50%, rgba(239, 68, 68, 0.45), rgba(127, 29, 29, 0.78));
        transition: opacity 0.6s ease, background 1.4s ease;
      }
      .entrance-gate.is-leaving .maroon-veil { opacity: 1; }
      .entrance-gate.is-maroon .maroon-veil {
        opacity: 1;
        background: radial-gradient(circle at 50% 50%, #4c0519 0%, #26030c 65%, #120105 100%);
      }
      .welcome-card {
        position: relative;
        z-index: 2;
        max-width: 440px;
        width: calc(100% - 32px);
        padding: 32px 28px;
        text-align: center;
        background: rgba(16, 20, 32, 0.84);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        border: 1px solid rgba(56, 189, 248, 0.32);
        border-radius: 20px;
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65), 0 0 40px rgba(56, 189, 248, 0.12);
        animation: tmCardSlideIn 0.75s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        transition: opacity 0.45s ease, transform 0.45s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .welcome-card.fade-out {
        opacity: 0;
        transform: translateY(-16px) scale(0.96);
        pointer-events: none;
      }
      @keyframes tmCardSlideIn {
        from { opacity: 0; transform: translateY(24px) scale(0.96); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      .welcome-badge {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 5px 12px;
        border-radius: 99px;
        background: rgba(56, 189, 248, 0.12);
        border: 1px solid rgba(56, 189, 248, 0.32);
        font-size: 0.72rem;
        font-weight: 600;
        letter-spacing: 0.08em;
        color: #7dd3fc;
        margin-bottom: 16px;
      }
      .pulse-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #38bdf8;
        box-shadow: 0 0 10px #38bdf8;
      }
      .welcome-card h1 {
        font-size: 1.55rem;
        font-weight: 700;
        letter-spacing: -0.02em;
        margin-bottom: 10px;
        color: #f8fafc;
      }
      .welcome-card p {
        font-size: 0.9rem;
        color: #94a3b8;
        margin-bottom: 24px;
        line-height: 1.5;
      }
      .welcome-actions {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
      }
      .btn-gate-continue,
      .btn-gate-leave,
      .btn-gate-reenter {
        padding: 12px 18px;
        border-radius: 11px;
        font-size: 0.92rem;
        font-weight: 600;
        cursor: pointer;
      }
      .btn-gate-continue {
        background: linear-gradient(135deg, #38bdf8, #6366f1);
        border: none;
        color: #ffffff;
        box-shadow: 0 0 22px rgba(56, 189, 248, 0.35);
      }
      .btn-gate-continue:hover {
        box-shadow: 0 0 32px rgba(56, 189, 248, 0.6);
      }
      .btn-gate-leave {
        background: rgba(239, 68, 68, 0.14);
        border: 1px solid rgba(239, 68, 68, 0.42);
        color: #fca5a5;
      }
      .btn-gate-leave:hover {
        background: rgba(239, 68, 68, 0.25);
        border-color: rgba(239, 68, 68, 0.75);
        color: #ffffff;
        box-shadow: 0 0 24px rgba(239, 68, 68, 0.4);
      }
      .snow-prompt {
        position: fixed;
        top: 28px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 3;
        display: inline-flex;
        align-items: center;
        gap: 10px;
        padding: 10px 18px;
        border-radius: 99px;
        background: rgba(16, 20, 32, 0.88);
        backdrop-filter: blur(12px);
        border: 1px solid rgba(56, 189, 248, 0.4);
        color: #e0f2fe;
        font-size: 0.88rem;
        font-weight: 500;
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
        pointer-events: none;
        animation: tmFloatHint 2.4s ease-in-out infinite;
      }
      .snow-spark {
        color: #38bdf8;
        text-shadow: 0 0 12px #38bdf8;
      }
      @keyframes tmFloatHint {
        0%, 100% { transform: translate(-50%, 0); }
        50% { transform: translate(-50%, -4px); }
      }
      .departed-message {
        position: relative;
        z-index: 3;
        text-align: center;
        padding: 28px;
        animation: tmCardSlideIn 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      }
      .departed-message h2 {
        font-size: 1.45rem;
        color: #ffe4e6;
        margin-bottom: 6px;
      }
      .departed-message p {
        font-size: 0.9rem;
        color: #fda4af;
        margin-bottom: 20px;
      }
      .btn-gate-reenter {
        background: rgba(255, 255, 255, 0.1);
        border: 1px solid rgba(253, 164, 175, 0.4);
        color: #ffe4e6;
      }

      /* Liquid Press Ripples, Shockwave Ring & Input Focus Waves */
      .liquid-surface {
        position: relative;
        overflow: hidden;
        isolation: isolate;
        transition:
          transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1),
          box-shadow 0.28s ease,
          border-color 0.25s ease,
          background 0.25s ease;
      }
      .liquid-surface::after {
        content: "";
        position: absolute;
        inset: 0;
        background: linear-gradient(
          115deg,
          transparent 20%,
          rgba(255, 255, 255, 0.18) 50%,
          transparent 80%
        );
        transform: translateX(-130%) skewX(-18deg);
        transition: transform 0.65s cubic-bezier(0.16, 1, 0.3, 1);
        pointer-events: none;
        z-index: 1;
      }
      .liquid-surface:hover::after {
        transform: translateX(130%) skewX(-18deg);
      }
      .liquid-surface:active {
        transform: scale(0.945, 0.925);
      }
      .liquid-ripple {
        position: absolute;
        border-radius: 50%;
        pointer-events: none;
        transform: translate(-50%, -50%) scale(0);
        background: radial-gradient(
          circle,
          rgba(255, 255, 255, 0.72) 0%,
          rgba(56, 189, 248, 0.52) 42%,
          rgba(99, 102, 241, 0) 75%
        );
        box-shadow: 0 0 18px rgba(56, 189, 248, 0.65);
        animation: tmLiquidWaveExpand 0.72s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        z-index: 2;
      }
      .liquid-ripple.crimson {
        background: radial-gradient(
          circle,
          rgba(254, 202, 202, 0.75) 0%,
          rgba(239, 68, 68, 0.55) 42%,
          rgba(127, 29, 29, 0) 75%
        );
        box-shadow: 0 0 18px rgba(239, 68, 68, 0.65);
      }
      .liquid-ring {
        position: absolute;
        border-radius: 50%;
        pointer-events: none;
        border: 2px solid rgba(125, 211, 252, 0.85);
        transform: translate(-50%, -50%) scale(0.1);
        animation: tmLiquidRingExpand 0.68s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        z-index: 2;
      }
      .liquid-ring.crimson {
        border-color: rgba(252, 165, 165, 0.85);
      }
      @keyframes tmLiquidWaveExpand {
        0% { opacity: 1; transform: translate(-50%, -50%) scale(0.08); }
        60% { opacity: 0.55; }
        100% { opacity: 0; transform: translate(-50%, -50%) scale(2.5); }
      }
      @keyframes tmLiquidRingExpand {
        0% { opacity: 0.95; transform: translate(-50%, -50%) scale(0.12); }
        100% { opacity: 0; transform: translate(-50%, -50%) scale(2.2); }
      }
      .liquid-input-wave {
        border-color: rgba(56, 189, 248, 0.9) !important;
        box-shadow:
          0 0 0 4px rgba(56, 189, 248, 0.2),
          0 0 28px rgba(56, 189, 248, 0.35) !important;
        animation: tmInputFluidPulse 0.55s cubic-bezier(0.22, 1, 0.36, 1);
      }
      @keyframes tmInputFluidPulse {
        0% { transform: scale(0.99); box-shadow: 0 0 0 0 rgba(56, 189, 248, 0.5); }
        50% { transform: scale(1.008); box-shadow: 0 0 0 8px rgba(56, 189, 248, 0.22), 0 0 34px rgba(56, 189, 248, 0.38); }
        100% { transform: scale(1); }
      }
      .sound-toggle-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 34px;
        height: 34px;
        border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.22);
        background: rgba(15, 23, 42, 0.75);
        color: #94a3b8;
        cursor: pointer;
        flex-shrink: 0;
      }
      .sound-toggle-btn:hover {
        color: #f8fafc;
        border-color: rgba(56, 189, 248, 0.45);
      }
      .sound-toggle-btn.is-muted {
        opacity: 0.65;
      }
      .gate-sound-toggle {
        position: fixed;
        top: 22px;
        right: 24px;
        z-index: 4;
      }
    `;
    document.head.appendChild(style);
  }

  ensureEntranceGateHTML();
  ensureStyles();

  /* ========================================================================
     2. PROCEDURAL WEB AUDIO API SOUND ENGINE
     ======================================================================== */

  const SoundEngine = (() => {
    const STORAGE_KEY = "talentmap_sound_muted";
    let ctx = null;
    let isMuted = false;
    try {
      isMuted = localStorage.getItem(STORAGE_KEY) === "true";
    } catch {
      isMuted = false;
    }

    function getContext() {
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) ctx = new AudioCtx();
      }
      if (ctx && ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }

    function playLiquidDrop(isCrimson = false) {
      if (isMuted) return;
      const audio = getContext();
      if (!audio) return;

      const now = audio.currentTime;
      const osc = audio.createOscillator();
      const filter = audio.createBiquadFilter();
      const gain = audio.createGain();

      osc.type = "sine";
      if (isCrimson) {
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(145, now + 0.12);
      } else {
        osc.frequency.setValueAtTime(260, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.095);
      }

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(680, now);
      filter.Q.setValueAtTime(4.5, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.07, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(audio.destination);

      osc.start(now);
      osc.stop(now + 0.14);
    }

    function playInputTap() {
      if (isMuted) return;
      const audio = getContext();
      if (!audio) return;

      const now = audio.currentTime;
      const osc = audio.createOscillator();
      const gain = audio.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(460, now + 0.055);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.032, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

      osc.connect(gain);
      gain.connect(audio.destination);

      osc.start(now);
      osc.stop(now + 0.08);
    }

    function playSnowChime() {
      if (isMuted) return;
      const audio = getContext();
      if (!audio) return;

      const now = audio.currentTime;
      const partials = [
        { freq: 880, delay: 0, peak: 0.06, decay: 0.85 },
        { freq: 1318.5, delay: 0.028, peak: 0.045, decay: 0.95 },
        { freq: 1760, delay: 0.055, peak: 0.03, decay: 1.05 }
      ];

      for (const p of partials) {
        const start = now + p.delay;
        const osc = audio.createOscillator();
        const gain = audio.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(p.freq, start);
        osc.frequency.exponentialRampToValueAtTime(p.freq * 1.006, start + p.decay);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(p.peak, start + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + p.decay);

        osc.connect(gain);
        gain.connect(audio.destination);

        osc.start(start);
        osc.stop(start + p.decay + 0.03);
      }
    }

    function playDepartureHum() {
      if (isMuted) return;
      const audio = getContext();
      if (!audio) return;

      const now = audio.currentTime;
      const osc = audio.createOscillator();
      const filter = audio.createBiquadFilter();
      const gain = audio.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(146.83, now);
      osc.frequency.exponentialRampToValueAtTime(73.42, now + 1.15);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(280, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(audio.destination);

      osc.start(now);
      osc.stop(now + 1.25);
    }

    function toggleMute() {
      isMuted = !isMuted;
      try {
        localStorage.setItem(STORAGE_KEY, String(isMuted));
      } catch {
        // Ignore storage restrictions
      }
      syncToggleButtons();
      if (!isMuted) playLiquidDrop(false);
    }

    function speakerSvg(muted) {
      return muted
        ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
             <path d="M11 5L6 9H2v6h4l5 4V5z"/>
             <line x1="23" y1="9" x2="17" y2="15"/>
             <line x1="17" y1="9" x2="23" y2="15"/>
           </svg>`
        : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
             <path d="M11 5L6 9H2v6h4l5 4V5z"/>
             <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
             <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
           </svg>`;
    }

    function syncToggleButtons() {
      document.querySelectorAll("[data-sound-toggle]").forEach((btn) => {
        btn.classList.toggle("is-muted", isMuted);
        btn.setAttribute("aria-pressed", String(!isMuted));
        btn.title = isMuted ? "Unmute UI sound effects" : "Mute UI sound effects";
        btn.innerHTML = speakerSvg(isMuted);
      });
    }

    function mountToggleButtons() {
      const topbarRight = document.querySelector(".topbar-right");
      if (topbarRight && !topbarRight.querySelector("[data-sound-toggle]")) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sound-toggle-btn liquid-surface";
        btn.setAttribute("data-sound-toggle", "true");
        btn.setAttribute("aria-label", "Toggle sound effects");
        topbarRight.insertBefore(btn, topbarRight.firstChild);
      }

      const gateEl = document.getElementById("entranceGate");
      if (gateEl && !gateEl.querySelector("[data-sound-toggle]")) {
        const gateBtn = document.createElement("button");
        gateBtn.type = "button";
        gateBtn.className = "sound-toggle-btn gate-sound-toggle liquid-surface";
        gateBtn.setAttribute("data-sound-toggle", "true");
        gateBtn.setAttribute("aria-label", "Toggle sound effects");
        gateEl.appendChild(gateBtn);
      }

      syncToggleButtons();
    }

    return {
      unlock: getContext,
      playLiquidDrop,
      playInputTap,
      playSnowChime,
      playDepartureHum,
      toggleMute,
      mountToggleButtons
    };
  })();

  SoundEngine.mountToggleButtons();

  /* ========================================================================
     3. iOS BUBBLE NAVIGATION, LIQUID PRESS & INPUT WAVE CONTROLLER
     ======================================================================== */

  const BUBBLE_TARGETS = [
    "button:not(.hub-pin)",
    ".chip",
    ".nav-link",
    ".brand",
    ".sync-btn",
    ".user-pill",
    ".sound-toggle-btn",
    ".location-clear-btn",
    ".location-option",
    ".transit-badge",
    ".hub-badge",
    ".btn-quick-apply",
    ".bookmark-btn",
    ".icon-btn",
    ".btn-primary-full",
    ".link-btn",
    ".btn-gate-continue",
    ".btn-gate-leave",
    ".btn-gate-reenter",
  ].join(",");

  const RIPPLE_TARGETS = `${BUBBLE_TARGETS},.pipeline-tile`;
  const GLINT_FIELDS = ".search-field,.location-field";

  function attachLiquidSurface(el) {
    if (!el || el.classList.contains("liquid-surface")) return;
    el.classList.add("liquid-surface");
  }

  function attachBubbleSurface(el) {
    if (!el) return;
    attachLiquidSurface(el);
    if (!el.classList.contains("ios-bubble")) {
      el.classList.add("ios-bubble");
    }
  }

  function mountSearchGlintLayers() {
    document.querySelectorAll(GLINT_FIELDS).forEach((field) => {
      if (field.querySelector(".ios-glint-layer")) return;
      const glint = document.createElement("span");
      glint.className = "ios-glint-layer";
      glint.setAttribute("aria-hidden", "true");
      field.insertBefore(glint, field.firstChild);
    });
  }

  function initNavGlassBubble() {
    const navTabs = document.getElementById("navTabs");
    if (!navTabs || navTabs.querySelector("#navGlassBubble")) return;

    const bubble = document.createElement("span");
    bubble.id = "navGlassBubble";
    bubble.className = "nav-glass-bubble";
    bubble.setAttribute("aria-hidden", "true");
    navTabs.insertBefore(bubble, navTabs.firstChild);
    navTabs.classList.add("has-glass-bubble");

    let glideTimer = null;
    let lastPosKey = "";

    function moveBubbleTo(link, animateStretch = true) {
      if (!link || !link.offsetWidth || !link.offsetHeight) {
        if (bubble.classList.contains("is-visible")) {
          bubble.classList.remove("is-visible");
        }
        return;
      }

      const x = link.offsetLeft;
      const y = link.offsetTop;
      const w = link.offsetWidth;
      const h = link.offsetHeight;
      const posKey = `${x}:${y}:${w}:${h}`;

      bubble.style.width = `${w}px`;
      bubble.style.height = `${h}px`;
      bubble.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      if (!bubble.classList.contains("is-visible")) {
        bubble.classList.add("is-visible");
      }

      if (animateStretch && lastPosKey && lastPosKey !== posKey) {
        if (!bubble.classList.contains("is-gliding")) {
          bubble.classList.add("is-gliding");
        }
        clearTimeout(glideTimer);
        glideTimer = setTimeout(() => {
          bubble.classList.remove("is-gliding");
        }, 240);
      }

      lastPosKey = posKey;
    }

    function syncToActive(animateStretch = false) {
      const activeLink =
        navTabs.querySelector(".nav-link.active") ||
        navTabs.querySelector(".nav-link");
      moveBubbleTo(activeLink, animateStretch);
    }

    navTabs.addEventListener("pointerover", (e) => {
      const link = e.target.closest(".nav-link");
      if (link) moveBubbleTo(link, true);
    });

    navTabs.addEventListener("pointerleave", () => {
      syncToActive(true);
    });

    navTabs.addEventListener("focusin", (e) => {
      const link = e.target.closest(".nav-link");
      if (link) moveBubbleTo(link, true);
    });

    navTabs.addEventListener("focusout", (e) => {
      if (!navTabs.contains(e.relatedTarget)) syncToActive(true);
    });

    navTabs.addEventListener("click", (e) => {
      const link = e.target.closest(".nav-link");
      if (link) requestAnimationFrame(() => moveBubbleTo(link, true));
    });

    document.addEventListener("click", (e) => {
      if (e.target && e.target.id === "resetFiltersBtn") {
        requestAnimationFrame(() => syncToActive(true));
      }
    });

    const savedNavCountEl = document.getElementById("savedNavCount");
    if (savedNavCountEl) {
      new MutationObserver(() => {
        requestAnimationFrame(() => {
          if (!navTabs.matches(":hover")) syncToActive(false);
        });
      }).observe(savedNavCountEl, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    }

    window.addEventListener("resize", () => syncToActive(false));
    document.fonts?.ready?.then(() => syncToActive(false));
    requestAnimationFrame(() => syncToActive(false));
  }

  function updateGlintVars(el, clientX, clientY, enableMagnet = true) {
    if (!el || typeof clientX !== "number" || typeof clientY !== "number") return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const relX = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
    const relY = Math.min(Math.max((clientY - rect.top) / rect.height, 0), 1);

    el.style.setProperty("--gx", `${(relX * 100).toFixed(1)}%`);
    el.style.setProperty("--gy", `${(relY * 100).toFixed(1)}%`);

    if (enableMagnet) {
      const dx = (relX - 0.5) * 2;
      const dy = (relY - 0.5) * 2;
      el.style.setProperty("--bx", `${(dx * 3).toFixed(2)}px`);
      el.style.setProperty("--by", `${(dy * 2.2).toFixed(2)}px`);
    }
  }

  function activateBubble(el, clientX, clientY, pop = true) {
    if (!el) return;
    attachBubbleSurface(el);
    if (typeof clientX === "number" && typeof clientY === "number") {
      updateGlintVars(el, clientX, clientY, true);
    } else {
      el.style.setProperty("--gx", "50%");
      el.style.setProperty("--gy", "24%");
    }
    if (!el.classList.contains("is-bubbled")) {
      el.classList.add("is-bubbled");
    }

    if (pop) {
      el.classList.remove("is-bubble-pop");
      void el.offsetWidth;
      el.classList.add("is-bubble-pop");
    }
  }

  function deactivateBubble(el) {
    if (!el) return;
    if (el.classList.contains("is-bubbled")) {
      el.classList.remove("is-bubbled");
    }
    if (el.classList.contains("is-bubble-pop")) {
      el.classList.remove("is-bubble-pop");
    }
    el.style.removeProperty("--bx");
    el.style.removeProperty("--by");
  }

  function resolveBubbleTarget(node) {
    if (!node || !node.closest) return null;
    const direct = node.closest(BUBBLE_TARGETS);
    if (direct) return direct;
    const hubPin = node.closest(".hub-pin");
    return hubPin ? hubPin.querySelector(".hub-badge") : null;
  }

  mountSearchGlintLayers();
  initNavGlassBubble();
  document.querySelectorAll(BUBBLE_TARGETS).forEach(attachBubbleSurface);
  document.querySelectorAll(".pipeline-tile").forEach(attachLiquidSurface);

  function observeChildAdditions(containerId, selector) {
    const container = document.getElementById(containerId);
    if (!container) return;

    new MutationObserver(() => {
      container.querySelectorAll(selector).forEach(attachBubbleSurface);
    }).observe(container, { childList: true });
  }

  observeChildAdditions("locationDropdown", ".location-option");
  observeChildAdditions("hubPinsLayer", ".hub-badge");
  observeChildAdditions(
    "jobList",
    ".btn-quick-apply, .bookmark-btn, button:not(.hub-pin)",
  );

  const locInputEl = document.getElementById("locationInput");
  const locDropdownEl = document.getElementById("locationDropdown");
  if (locInputEl && locDropdownEl) {
    locInputEl.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      requestAnimationFrame(() => {
        locDropdownEl.querySelectorAll(".location-option").forEach((opt) => {
          if (opt.classList.contains("is-highlighted")) {
            activateBubble(opt, undefined, undefined, true);
          } else if (!opt.matches(":hover")) {
            deactivateBubble(opt);
          }
        });
      });
    });
  }

  function spawnLiquidRipple(surface, clientX, clientY, isCrimson = false) {
    attachLiquidSurface(surface);

    const rect = surface.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 1.15;
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    const ripple = document.createElement("span");
    ripple.className = isCrimson ? "liquid-ripple crimson" : "liquid-ripple";
    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;

    const ring = document.createElement("span");
    ring.className = isCrimson ? "liquid-ring crimson" : "liquid-ring";
    ring.style.width = `${size * 0.85}px`;
    ring.style.height = `${size * 0.85}px`;
    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;

    surface.appendChild(ripple);
    surface.appendChild(ring);

    ripple.addEventListener("animationend", () => ripple.remove(), { once: true });
    ring.addEventListener("animationend", () => ring.remove(), { once: true });
  }

  let activeHoverBubble = null;
  let activeGlintField = null;
  let moveRafId = null;
  let pendingMoveEvent = null;
  const touchReleaseTimers = new WeakMap();

  function scheduleTouchRelease(el, delayMs = 650) {
    if (!el) return;
    clearTimeout(touchReleaseTimers.get(el));
    const timer = setTimeout(() => {
      deactivateBubble(el);
    }, delayMs);
    touchReleaseTimers.set(el, timer);
  }

  document.addEventListener("animationend", (e) => {
    if (e.animationName === "iosBubbleBloom" && e.target?.classList) {
      e.target.classList.remove("is-bubble-pop");
    }
  });

  document.addEventListener("pointerover", (e) => {
    const nextBubble = resolveBubbleTarget(e.target);
    if (nextBubble !== activeHoverBubble) {
      if (activeHoverBubble) deactivateBubble(activeHoverBubble);
      activeHoverBubble = nextBubble;
      if (activeHoverBubble && e.pointerType !== "touch") {
        activateBubble(activeHoverBubble, e.clientX, e.clientY, true);
      }
    }

    const nextField = e.target.closest?.(GLINT_FIELDS) || null;
    if (nextField !== activeGlintField) {
      if (activeGlintField) activeGlintField.classList.remove("is-bubbled");
      activeGlintField = nextField;
      if (activeGlintField && e.pointerType !== "touch") {
        activeGlintField.classList.add("is-bubbled");
        updateGlintVars(activeGlintField, e.clientX, e.clientY, false);
      }
    }
  });

  document.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    pendingMoveEvent = e;
    if (moveRafId) return;

    moveRafId = requestAnimationFrame(() => {
      moveRafId = null;
      const ev = pendingMoveEvent;
      if (!ev) return;
      if (activeHoverBubble) {
        updateGlintVars(activeHoverBubble, ev.clientX, ev.clientY, true);
      }
      if (activeGlintField) {
        updateGlintVars(activeGlintField, ev.clientX, ev.clientY, false);
      }
    });
  });

  document.addEventListener("pointerout", (e) => {
    const related = e.relatedTarget;
    if (activeHoverBubble) {
      const nextBubble = resolveBubbleTarget(related);
      if (nextBubble !== activeHoverBubble) {
        deactivateBubble(activeHoverBubble);
        activeHoverBubble = null;
      }
    }

    if (activeGlintField && (!related || !activeGlintField.contains(related))) {
      activeGlintField.classList.remove("is-bubbled");
      activeGlintField = null;
    }
  });

  document.addEventListener("focusin", (e) => {
    const bubbleTarget = resolveBubbleTarget(e.target);
    if (bubbleTarget) activateBubble(bubbleTarget, undefined, undefined, true);

    const field = e.target.closest?.(GLINT_FIELDS);
    if (field) {
      field.classList.add("is-bubbled");
      field.style.setProperty("--gx", "50%");
      field.style.setProperty("--gy", "26%");
    }
  });

  document.addEventListener("focusout", (e) => {
    const bubbleTarget = resolveBubbleTarget(e.target);
    if (bubbleTarget && !bubbleTarget.matches(":hover")) {
      deactivateBubble(bubbleTarget);
    }

    const field = e.target.closest?.(GLINT_FIELDS);
    if (field && !field.contains(e.relatedTarget) && !field.matches(":hover")) {
      field.classList.remove("is-bubbled");
    }

    const searchBar = e.target.closest?.(".search-bar");
    if (searchBar) searchBar.classList.remove("liquid-input-wave");

    const formInput = e.target.closest?.("input");
    if (formInput) formInput.classList.remove("liquid-input-wave");
  });

  document.addEventListener("pointerdown", (e) => {
    SoundEngine.unlock();

    const soundBtn = e.target.closest("[data-sound-toggle]");
    if (soundBtn) {
      if (e.pointerType === "touch") {
        activateBubble(soundBtn, e.clientX, e.clientY, true);
        scheduleTouchRelease(soundBtn);
      }
      spawnLiquidRipple(soundBtn, e.clientX, e.clientY, false);
      SoundEngine.toggleMute();
      return;
    }

    const hubPin = e.target.closest(".hub-pin");
    if (hubPin) {
      const badge = hubPin.querySelector(".hub-badge") || hubPin;
      if (e.pointerType === "touch") {
        activateBubble(badge, e.clientX, e.clientY, true);
        scheduleTouchRelease(badge);
      }
      spawnLiquidRipple(badge, e.clientX, e.clientY, false);
      SoundEngine.playLiquidDrop(false);
      return;
    }

    const target = e.target.closest(RIPPLE_TARGETS);
    if (target) {
      const isDanger =
        target.id === "btnLeave" ||
        target.id === "logoutBtn" ||
        target.classList.contains("danger");

      if (e.pointerType === "touch" && target.matches(BUBBLE_TARGETS)) {
        activateBubble(target, e.clientX, e.clientY, true);
        scheduleTouchRelease(target);
      }
      spawnLiquidRipple(target, e.clientX, e.clientY, isDanger);
      if (target.id !== "btnLeave") {
        SoundEngine.playLiquidDrop(isDanger);
      }
      return;
    }

    const searchField = e.target.closest(GLINT_FIELDS);
    if (searchField && e.pointerType === "touch") {
      searchField.classList.add("is-bubbled");
      updateGlintVars(searchField, e.clientX, e.clientY, false);
      clearTimeout(touchReleaseTimers.get(searchField));
      touchReleaseTimers.set(
        searchField,
        setTimeout(() => {
          if (!searchField.matches(":focus-within")) {
            searchField.classList.remove("is-bubbled");
          }
        }, 700),
      );
    }

    const searchBar = e.target.closest(".search-bar");
    if (searchBar) {
      searchBar.classList.remove("liquid-input-wave");
      void searchBar.offsetWidth;
      searchBar.classList.add("liquid-input-wave");
      SoundEngine.playInputTap();
      return;
    }

    const formInput = e.target.closest("input");
    if (formInput) {
      formInput.classList.remove("liquid-input-wave");
      void formInput.offsetWidth;
      formInput.classList.add("liquid-input-wave");
      SoundEngine.playInputTap();
    }
  });

  /* ========================================================================
     4. ENTRANCE GATE, GLOWING SNOW & RED-TO-MAROON PARTICLE ENGINE
     ======================================================================== */

  const gate = document.getElementById("entranceGate");
  const canvas = document.getElementById("particleCanvas");
  const welcomeCard = document.getElementById("welcomeCard");
  const snowPrompt = document.getElementById("snowPrompt");
  const departedMessage = document.getElementById("departedMessage");

  const btnContinue = document.getElementById("btnContinue");
  const btnLeave = document.getElementById("btnLeave");
  const btnReenter = document.getElementById("btnReenter");

  if (!gate || !canvas) return;

  const ctx = canvas.getContext("2d");
  document.body.classList.add("gate-locked");

  let width = 0;
  let height = 0;
  let animFrameId = null;
  let mode = "idle"; // "idle" | "snow" | "burst" | "leave"
  let particles = [];
  let selectedFlake = null;
  let burstProgress = 0;

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function createParticle(type, spawnTop = false) {
    if (type === "snow") {
      return {
        x: Math.random() * width,
        y: spawnTop ? -20 - Math.random() * 80 : Math.random() * height,
        radius: 4 + Math.random() * 5,
        speedY: 1.4 + Math.random() * 2.4,
        driftPhase: Math.random() * Math.PI * 2,
        driftSpeed: 0.015 + Math.random() * 0.02,
        alpha: 0.7 + Math.random() * 0.3
      };
    }

    if (type === "leave") {
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        radius: 3.5 + Math.random() * 6,
        speedX: (Math.random() - 0.5) * 2.2,
        speedY: -0.8 - Math.random() * 2.2,
        alpha: 0.75 + Math.random() * 0.25,
        maroonMix: 0
      };
    }

    return {
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 1.8 + Math.random() * 2.2,
      speedY: 0.35 + Math.random() * 0.55,
      driftPhase: Math.random() * Math.PI * 2,
      driftSpeed: 0.01,
      alpha: 0.3 + Math.random() * 0.35
    };
  }

  function seedParticles(count, type) {
    particles = Array.from({ length: count }, () => createParticle(type, false));
  }

  function renderLoop() {
    ctx.clearRect(0, 0, width, height);

    if (mode === "idle" || mode === "snow") {
      for (const p of particles) {
        p.driftPhase += p.driftSpeed;
        p.y += p.speedY;
        p.x += Math.sin(p.driftPhase) * 0.85;

        if (p.y > height + 20) {
          Object.assign(p, createParticle(mode === "snow" ? "snow" : "idle", true));
        }

        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(224, 242, 254, ${p.alpha})`;
        ctx.shadowBlur = mode === "snow" ? 22 : 10;
        ctx.shadowColor = "#38BDF8";
        ctx.fill();
        ctx.restore();
      }
    } else if (mode === "burst" && selectedFlake) {
      burstProgress += 0.045;
      const glowRadius = selectedFlake.radius + burstProgress * 180;
      const fadeAlpha = Math.max(0, 1 - burstProgress * 0.85);

      ctx.save();
      ctx.beginPath();
      ctx.arc(selectedFlake.x, selectedFlake.y, glowRadius, 0, Math.PI * 2);
      const grad = ctx.createRadialGradient(
        selectedFlake.x,
        selectedFlake.y,
        2,
        selectedFlake.x,
        selectedFlake.y,
        glowRadius
      );
      grad.addColorStop(0, `rgba(255, 255, 255, ${fadeAlpha})`);
      grad.addColorStop(0.4, `rgba(56, 189, 248, ${fadeAlpha * 0.85})`);
      grad.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();

      if (burstProgress >= 1.15) {
        completeSiteEntrance();
        return;
      }
    } else if (mode === "leave") {
      for (const p of particles) {
        p.x += p.speedX;
        p.y += p.speedY;
        p.maroonMix = Math.min(1, p.maroonMix + 0.012);

        const r = Math.round(239 - p.maroonMix * 129);
        const g = Math.round(68 - p.maroonMix * 55);
        const b = Math.round(68 - p.maroonMix * 31);

        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${p.alpha})`;
        ctx.shadowBlur = 24;
        ctx.shadowColor = `rgb(${r}, ${g}, ${b})`;
        ctx.fill();
        ctx.restore();
      }
    }

    animFrameId = requestAnimationFrame(renderLoop);
  }

  function completeSiteEntrance() {
    cancelAnimationFrame(animFrameId);
    snowPrompt.classList.add("hidden");
    gate.classList.add("is-entering");
    document.body.classList.remove("gate-locked");

    setTimeout(() => {
      gate.remove();
    }, 850);
  }

  btnContinue.addEventListener("click", () => {
    setTimeout(() => {
      welcomeCard.classList.add("fade-out");
      gate.classList.add("snow-active");
      mode = "snow";
      seedParticles(90, "snow");

      setTimeout(() => {
        welcomeCard.classList.add("hidden");
        snowPrompt.classList.remove("hidden");
      }, 350);
    }, 180);
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (mode !== "snow") return;

    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    let nearest = null;
    let minDist = 54;

    for (const p of particles) {
      const dist = Math.hypot(p.x - clickX, p.y - clickY);
      if (dist <= minDist) {
        minDist = dist;
        nearest = p;
      }
    }

    if (nearest) {
      selectedFlake = nearest;
      burstProgress = 0;
      mode = "burst";
      SoundEngine.playSnowChime();
    }
  });

  btnLeave.addEventListener("click", () => {
    SoundEngine.playDepartureHum();

    setTimeout(() => {
      welcomeCard.classList.add("fade-out");
      mode = "leave";
      seedParticles(75, "leave");
      gate.classList.add("is-leaving");

      setTimeout(() => {
        gate.classList.add("is-maroon");
      }, 550);

      setTimeout(() => {
        welcomeCard.classList.add("hidden");
        departedMessage.classList.remove("hidden");
        try {
          window.close();
        } catch {
          // Browser fallback shows departedMessage
        }
      }, 1700);
    }, 180);
  });

  btnReenter.addEventListener("click", () => {
    gate.classList.remove("is-leaving", "is-maroon", "snow-active");
    departedMessage.classList.add("hidden");
    welcomeCard.classList.remove("hidden", "fade-out");
    mode = "idle";
    seedParticles(35, "idle");
  });

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  seedParticles(35, "idle");
  renderLoop();
})();
