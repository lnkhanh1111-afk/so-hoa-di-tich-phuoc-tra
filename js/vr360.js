/**
 * Trình Tham Quan Thực Tế Ảo VR360 Xã Phước Trà
 * Hỗ trợ kéo xoay 360° mượt mà, tự xoay, la bàn số, hotspot chuyển cảnh,
 * danh sách ảnh thu nhỏ, thuyết minh giọng đọc tiếng Việt (Web Speech API) & mã QR từng điểm.
 */

window.PhuocTraVR360 = (function () {
  let state = {
    root: null,
    canvas: null,
    ctx: null,
    scenes: [],
    currentIndex: 0,
    yaw: 0,
    pitch: 0,
    fov: 1.0,
    autoRotate: true,
    dragging: false,
    lastX: 0,
    lastY: 0,
    imgCache: new Map(),
    rafId: null,
    audioPlaying: false,
    showThumbs: false,
    showInfo: false,
    drawerOpen: false,
    lang: "vi",
    labels: {}
  };

  function loadImage(src) {
    if (state.imgCache.has(src)) return state.imgCache.get(src);
    const img = new Image();
    img.src = src;
    state.imgCache.set(src, img);
    return img;
  }

  function stopAudio() {
    state.audioPlaying = false;
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    updateAudioUI();
  }

  function toggleAudio() {
    const scene = state.scenes[state.currentIndex];
    if (!scene) return;
    if (state.audioPlaying) {
      stopAudio();
      return;
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(scene.audioText || scene.description);
      utter.lang = state.lang === "en" ? "en-US" : "vi-VN";
      utter.rate = 0.96;
      utter.onend = () => {
        state.audioPlaying = false;
        updateAudioUI();
      };
      utter.onerror = () => {
        state.audioPlaying = false;
        updateAudioUI();
      };
      state.audioPlaying = true;
      window.speechSynthesis.speak(utter);
    } else {
      state.showInfo = true;
      renderPanels();
    }
    updateAudioUI();
  }

  function updateAudioUI() {
    if (!state.root) return;
    const btn = state.root.querySelector("[data-vr-action='audio']");
    if (btn) {
      btn.classList.toggle("active", state.audioPlaying);
      const label = btn.querySelector("span");
      if (label) {
        label.textContent = state.audioPlaying
          ? state.labels.vrAudioPlaying || "Đang đọc..."
          : state.labels.vrAudio || "Âm thanh";
      }
    }
  }

  function setScene(index) {
    if (!state.scenes.length) return;
    stopAudio();
    state.currentIndex = (index + state.scenes.length) % state.scenes.length;
    const sc = state.scenes[state.currentIndex];
    state.yaw = sc.initialYaw || 0;
    state.pitch = 0;
    loadImage(sc.image);
    updateSceneChrome();
  }

  function updateSceneChrome() {
    if (!state.root) return;
    const sc = state.scenes[state.currentIndex];
    if (!sc) return;

    const badge = state.root.querySelector(".vr-scene-badge");
    if (badge) badge.textContent = sc.title;

    const infoTitle = state.root.querySelector(".vr-info-title");
    const infoDesc = state.root.querySelector(".vr-info-desc");
    if (infoTitle) infoTitle.textContent = `${sc.siteLabel} — ${sc.title}`;
    if (infoDesc) infoDesc.textContent = sc.description;

    state.root.querySelectorAll(".vr-drawer-item").forEach((el, idx) => {
      el.classList.toggle("active", idx === state.currentIndex);
    });
    state.root.querySelectorAll(".vr-thumb-card").forEach((el, idx) => {
      el.classList.toggle("active", idx === state.currentIndex);
    });
  }

  function renderPanels() {
    if (!state.root) return;
    const strip = state.root.querySelector(".vr-thumb-strip");
    const info = state.root.querySelector(".vr-info-popover");
    const drawer = state.root.querySelector(".vr-site-drawer");
    const listBtn = state.root.querySelector("[data-vr-action='list']");
    const infoBtn = state.root.querySelector("[data-vr-action='info']");
    const rotateBtn = state.root.querySelector("[data-vr-action='rotate']");

    if (strip) strip.hidden = !state.showThumbs;
    if (info) info.hidden = !state.showInfo;
    if (drawer) drawer.classList.toggle("open", state.drawerOpen);
    if (listBtn) listBtn.classList.toggle("active", state.showThumbs);
    if (infoBtn) infoBtn.classList.toggle("active", state.showInfo);
    if (rotateBtn) rotateBtn.classList.toggle("active", state.autoRotate);
  }

  function drawPanorama() {
    const canvas = state.canvas;
    if (!canvas) return;
    const ctx = state.ctx;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(300, Math.round(rect.width));
    const h = Math.max(280, Math.round(rect.height));

    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }

    const sc = state.scenes[state.currentIndex];
    if (!sc) return;
    const img = loadImage(sc.image);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#16181c";
    ctx.fillRect(0, 0, w, h);

    if (img.complete && img.naturalWidth > 0) {
      // Seamless 360 horizontal cylindrical panorama wrap
      const panoHeight = h * (1.28 * state.fov);
      const panoWidth = Math.max(w * 2.2, panoHeight * (img.naturalWidth / img.naturalHeight) * 1.45);
      const normYaw = (((state.yaw % 360) + 360) % 360) / 360;
      const offsetX = -normYaw * panoWidth;
      const offsetY = (h - panoHeight) / 2 + state.pitch * 4.5;

      // Draw twice + mirrored tile for seamless 360° wraparound
      ctx.drawImage(img, offsetX, offsetY, panoWidth, panoHeight);
      ctx.drawImage(img, offsetX + panoWidth, offsetY, panoWidth, panoHeight);
      if (offsetX > 0) {
        ctx.drawImage(img, offsetX - panoWidth, offsetY, panoWidth, panoHeight);
      }
    } else {
      ctx.fillStyle = "#EFE2BD";
      ctx.font = '600 15px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(state.labels.vrLoading || "Đang tải không gian thực tế ảo 360°...", w / 2, h / 2);
    }

    // Subtle vignette
    const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.72);
    grad.addColorStop(0, "transparent");
    grad.addColorStop(1, "rgba(0,0,0,0.34)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Update compass needle
    const compassNeedle = state.root?.querySelector(".vr-compass-needle");
    if (compassNeedle) {
      compassNeedle.style.transform = `rotate(${Math.round(-state.yaw - (sc.northOffset || 0))}deg)`;
    }

    // Project hotspots onto viewport
    const hotspotsLayer = state.root?.querySelector(".vr-hotspots-layer");
    if (hotspotsLayer && sc.hotspots) {
      const pins = hotspotsLayer.querySelectorAll(".vr-hotspot-pin");
      sc.hotspots.forEach((hs, idx) => {
        const pin = pins[idx];
        if (!pin) return;
        let diff = ((hs.yaw - state.yaw + 540) % 360) - 180;
        if (Math.abs(diff) <= 58) {
          const px = 50 + (diff / 58) * 46;
          const py = 54 - hs.pitch * 1.4 + state.pitch * 0.35;
          pin.style.display = "inline-flex";
          pin.style.left = `${px}%`;
          pin.style.top = `${Math.min(82, Math.max(18, py))}%`;
        } else {
          pin.style.display = "none";
        }
      });
    }
  }

  function renderHotspotsMarkup() {
    const hotspotsLayer = state.root?.querySelector(".vr-hotspots-layer");
    const sc = state.scenes[state.currentIndex];
    if (!hotspotsLayer || !sc) return;

    hotspotsLayer.innerHTML = (sc.hotspots || [])
      .map(
        (hs) => `
        <button type="button" class="vr-hotspot-pin" data-target-scene="${hs.targetSceneId}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
            <circle cx="12" cy="12" r="9"/><polyline points="12 8 16 12 12 16"/><line x1="8" y1="12" x2="16" y2="12"/>
          </svg>
          <span>${hs.label}</span>
        </button>
      `
      )
      .join("");

    hotspotsLayer.querySelectorAll(".vr-hotspot-pin").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetIdx = state.scenes.findIndex((s) => s.id === btn.dataset.targetScene);
        if (targetIdx >= 0) {
          setScene(targetIdx);
          renderHotspotsMarkup();
        }
      });
    });
  }

  function tick() {
    if (state.autoRotate && !state.dragging) {
      state.yaw = (state.yaw + 0.14) % 360;
    }
    drawPanorama();
    state.rafId = requestAnimationFrame(tick);
  }

  function mount(container, scenes, options = {}) {
    unmount();
    if (!container || !scenes?.length) return;
    state.root = container;
    state.scenes = scenes;

    let initialIdx = 0;
    if (options.initialSceneId) {
      const found = scenes.findIndex((s) => s.id === options.initialSceneId);
      if (found >= 0) initialIdx = found;
    }
    state.currentIndex = initialIdx;
    state.autoRotate = true;
    state.showThumbs = false;
    state.showInfo = false;
    state.drawerOpen = false;
    state.fov = 1.0;
    state.lang = options.lang || "vi";
    state.labels = options.labels || {};

    const L = state.labels;
    const embedded = !!options.embedded;
    const current = scenes[initialIdx];
    state.yaw = current.initialYaw || 0;
    state.pitch = 0;

    container.innerHTML = `
      <div class="vr-viewport ${embedded ? "embedded" : ""}">
        <canvas id="vr-canvas"></canvas>
        <div class="vr-hotspots-layer"></div>

        <!-- Top Left Home + Scene Pill -->
        <div class="vr-top-left">
          ${
            embedded
              ? ""
              : `<a href="#/" class="vr-home-btn" title="${L.vrBackHome || "Về Trang chủ"}">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                    <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z"/>
                  </svg>
                </a>`
          }
          <div class="vr-scene-badge">${current.title}</div>
        </div>

        <!-- Top Right VR360 Gold Badge + Language Switcher -->
        <div class="vr-top-right">
          ${
            embedded
              ? `<a href="#/vr360/${current.id}" class="vr-gold-label">${L.vrOpenFull || "Mở Toàn Trang VR360 ↗"}</a>`
              : `<div class="lang-switch-group" style="margin-right:6px;">
                   <button type="button" class="lang-btn ${state.lang === "vi" ? "active" : ""}" data-vr-lang="vi">VI</button>
                   <button type="button" class="lang-btn ${state.lang === "en" ? "active" : ""}" data-vr-lang="en">EN</button>
                 </div>
                 <span class="vr-gold-label">${L.vrLabel || "VR360 PHƯỚC TRÀ"}</span>`
          }
        </div>

        <!-- Left Floating Dark Toolbar -->
        <div class="vr-left-toolbar">
          <button type="button" class="vr-tool-btn" data-vr-action="drawer" title="${L.vrDrawerTitle || "Danh sách"}">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>
            </svg>
          </button>
          <button type="button" class="vr-tool-btn" data-vr-action="fullscreen" title="Fullscreen">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/>
              <line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>
            </svg>
          </button>
          <button type="button" class="vr-tool-btn active" data-vr-action="rotate" title="Auto-rotate 360°">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.2"/>
            </svg>
          </button>
          <button type="button" class="vr-tool-btn" data-vr-action="info" title="Info">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>
            </svg>
          </button>
        </div>

        <!-- Collapsible Maroon Site Switcher Drawer -->
        <aside class="vr-site-drawer">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
            <strong style="font-family:var(--font-display);letter-spacing:0.05em;color:#EFE2BD;">${L.vrDrawerTitle || "CHỌN ĐIỂM THAM QUAN"}</strong>
            <button type="button" class="vr-dock-btn" data-vr-action="drawer">&times;</button>
          </div>
          ${scenes
            .map(
              (sc, i) => `
              <button type="button" class="vr-drawer-item ${i === initialIdx ? "active" : ""}" data-scene-idx="${i}">
                ${i + 1}. ${sc.siteLabel}
                <div style="font-size:0.75rem;font-weight:400;opacity:0.85;">${sc.title}</div>
              </button>
            `
            )
            .join("")}
        </aside>

        <!-- Info Popover -->
        <div class="vr-info-popover" hidden>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong class="vr-info-title" style="color:#EFE2BD;font-size:0.95rem;">${current.siteLabel} — ${current.title}</strong>
            <button type="button" class="vr-dock-btn" data-vr-action="info">&times;</button>
          </div>
          <p class="vr-info-desc" style="margin:0;font-size:0.84rem;line-height:1.55;color:#e5e7eb;">${current.description}</p>
        </div>

        <!-- Thumbnail Strip -->
        <div class="vr-thumb-strip" hidden>
          ${scenes
            .map(
              (sc, i) => `
              <button type="button" class="vr-thumb-card ${i === initialIdx ? "active" : ""}" data-scene-idx="${i}">
                <img src="${sc.image}" alt="${sc.title}" />
                <span>${sc.title}</span>
              </button>
            `
            )
            .join("")}
        </div>

        <!-- Bottom Left Rotating Compass -->
        <div class="vr-compass" title="Compass">
          <div class="vr-compass-needle"></div>
          <span>N</span>
        </div>

        <!-- Bottom Center Pill Dock -->
        <div class="vr-bottom-dock">
          ${
            embedded
              ? ""
              : `<a href="#/" class="vr-dock-btn" title="${L.navHome || "Trang chủ"}">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z"/>
                  </svg>
                  <span>${L.navHome || "Trang chủ"}</span>
                </a>`
          }
          <button type="button" class="vr-dock-btn" data-vr-action="prev" title="${L.vrPrev || "Trước"}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="15 18 9 12 15 6"/>
            </svg>
            <span>${L.vrPrev || "Trước"}</span>
          </button>
          <button type="button" class="vr-dock-btn" data-vr-action="list" title="${L.vrList || "Danh sách"}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/>
              <rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>
            </svg>
            <span>${L.vrList || "Danh sách"}</span>
          </button>
          <button type="button" class="vr-dock-btn" data-vr-action="next" title="${L.vrNext || "Tiếp"}">
            <span>${L.vrNext || "Tiếp"}</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
          </button>
          <button type="button" class="vr-dock-btn" data-vr-action="audio" title="${L.vrAudio || "Âm thanh"}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
            </svg>
            <span>${L.vrAudio || "Âm thanh"}</span>
          </button>
        </div>
      </div>
    `;

    state.canvas = container.querySelector("#vr-canvas");
    state.ctx = state.canvas.getContext("2d");
    loadImage(current.image);
    renderHotspotsMarkup();
    renderPanels();

    const onDown = (e) => {
      const pt = e.touches ? e.touches[0] : e;
      state.dragging = true;
      state.lastX = pt.clientX;
      state.lastY = pt.clientY;
    };

    const onMove = (e) => {
      if (!state.dragging) return;
      const pt = e.touches ? e.touches[0] : e;
      const dx = pt.clientX - state.lastX;
      const dy = pt.clientY - state.lastY;
      state.yaw = (state.yaw - dx * 0.28 + 360) % 360;
      state.pitch = Math.max(-16, Math.min(16, state.pitch + dy * 0.14));
      state.lastX = pt.clientX;
      state.lastY = pt.clientY;
    };

    const onUp = () => {
      state.dragging = false;
    };

    const onWheel = (e) => {
      e.preventDefault();
      state.fov = Math.max(0.85, Math.min(1.35, state.fov - e.deltaY * 0.0007));
    };

    state.canvas.addEventListener("mousedown", onDown);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    state.canvas.addEventListener("touchstart", onDown, { passive: true });
    state.canvas.addEventListener("touchmove", onMove, { passive: true });
    state.canvas.addEventListener("touchend", onUp);
    state.canvas.addEventListener("wheel", onWheel, { passive: false });

    container.querySelectorAll("[data-vr-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.vrAction;
        if (act === "drawer") {
          state.drawerOpen = !state.drawerOpen;
          renderPanels();
        } else if (act === "info") {
          state.showInfo = !state.showInfo;
          renderPanels();
        } else if (act === "list") {
          state.showThumbs = !state.showThumbs;
          renderPanels();
        } else if (act === "rotate") {
          state.autoRotate = !state.autoRotate;
          renderPanels();
        } else if (act === "prev") {
          setScene(state.currentIndex - 1);
          renderHotspotsMarkup();
        } else if (act === "next") {
          setScene(state.currentIndex + 1);
          renderHotspotsMarkup();
        } else if (act === "audio") {
          toggleAudio();
        } else if (act === "fullscreen") {
          const vp = container.querySelector(".vr-viewport");
          if (document.fullscreenElement) document.exitFullscreen();
          else vp?.requestFullscreen?.();
        }
      });
    });

    container.querySelectorAll("[data-scene-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setScene(parseInt(btn.dataset.sceneIdx, 10));
        state.drawerOpen = false;
        renderHotspotsMarkup();
        renderPanels();
      });
    });

    container.querySelectorAll("[data-vr-lang]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (options.onLangChange) options.onLangChange(btn.dataset.vrLang);
      });
    });

    state._cleanup = () => {
      state.canvas?.removeEventListener("mousedown", onDown);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      state.canvas?.removeEventListener("touchstart", onDown);
      state.canvas?.removeEventListener("touchmove", onMove);
      state.canvas?.removeEventListener("touchend", onUp);
      state.canvas?.removeEventListener("wheel", onWheel);
    };

    state.rafId = requestAnimationFrame(tick);
  }

  function unmount() {
    stopAudio();
    if (state.rafId) cancelAnimationFrame(state.rafId);
    state.rafId = null;
    if (state._cleanup) state._cleanup();
    state._cleanup = null;
    state.root = null;
    state.canvas = null;
  }

  return { mount, unmount };
})();
