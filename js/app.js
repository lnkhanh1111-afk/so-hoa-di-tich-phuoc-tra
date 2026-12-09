/**
 * Ứng dụng Cổng Thông Tin Số Hóa 2 Di Tích Lịch Sử Xã Phước Trà - TP. Đà Nẵng
 * Hỗ trợ song ngữ Tiếng Việt (mặc định) & Tiếng Anh, và Trang Quản trị riêng (#/admin)
 * cho công tác in bảng mã QR và cập nhật dữ liệu.
 */

(function () {
  const STORAGE_KEY = "phuoc_tra_heritage_data_v3";
  const LANG_KEY = "phuoc_tra_lang";
  let leafletMapInstance = null;
  let currentAudioUtterance = null;
  let currentLang = localStorage.getItem(LANG_KEY) === "en" ? "en" : "vi";

  function t(key) {
    const dict = (window.PHUOC_TRA_I18N && window.PHUOC_TRA_I18N.ui) || {};
    return (dict[currentLang] && dict[currentLang][key]) || (dict.vi && dict.vi[key]) || key;
  }

  function cloneDefaultData() {
    return JSON.parse(JSON.stringify(window.PHUOC_TRA_DEFAULT_DATA));
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return cloneDefaultData();
      const parsed = JSON.parse(raw);
      const def = cloneDefaultData();
      return {
        ...def,
        ...parsed,
        siteInfo: { ...def.siteInfo, ...(parsed.siteInfo || {}) },
        locations: Array.isArray(parsed.locations) && parsed.locations.length ? parsed.locations : def.locations,
        festivals: Array.isArray(parsed.festivals) && parsed.festivals.length ? parsed.festivals : def.festivals,
        vrScenes: Array.isArray(parsed.vrScenes) && parsed.vrScenes.length ? parsed.vrScenes : def.vrScenes,
        campus3DModels: parsed.campus3DModels || def.campus3DModels
      };
    } catch (e) {
      return cloneDefaultData();
    }
  }

  let APP_DATA = loadData();

  function saveData(nextData) {
    APP_DATA = nextData;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(APP_DATA));
    syncChromeI18n();
  }

  function getLocalizedData() {
    if (currentLang !== "en" || !window.PHUOC_TRA_I18N?.enData) {
      return APP_DATA;
    }
    const en = window.PHUOC_TRA_I18N.enData;
    const base = JSON.parse(JSON.stringify(APP_DATA));

    base.siteInfo = { ...base.siteInfo, ...(en.siteInfo || {}) };

    base.locations = base.locations.map((loc) => {
      const tr = en.locations && en.locations[loc.id];
      return tr ? { ...loc, ...tr } : loc;
    });

    base.festivals = base.festivals.map((fest) => {
      const tr = en.festivals && en.festivals[fest.id];
      return tr ? { ...fest, ...tr } : fest;
    });

    base.vrScenes = base.vrScenes.map((sc) => {
      const tr = en.vrScenes && en.vrScenes[sc.id];
      if (!tr) return sc;
      const hotspots = (sc.hotspots || []).map((hs, idx) => ({
        ...hs,
        label: (tr.hotspots && tr.hotspots[idx]) || hs.label
      }));
      return { ...sc, siteLabel: tr.siteLabel, title: tr.title, description: tr.description, audioText: tr.audioText, hotspots };
    });

    Object.keys(base.campus3DModels || {}).forEach((mKey) => {
      const trModel = en.campus3DModels && en.campus3DModels[mKey];
      if (!trModel) return;
      base.campus3DModels[mKey].waterLabel = trModel.waterLabel || base.campus3DModels[mKey].waterLabel;
      base.campus3DModels[mKey].nodes = base.campus3DModels[mKey].nodes.map((n) => {
        const trN = trModel.nodes && trModel.nodes[n.id];
        return trN ? { ...n, ...trN } : n;
      });
    });

    return base;
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function buildShareUrl(hashPath, customOrigin) {
    const base = (customOrigin || "").trim().replace(/\/+$/, "");
    if (base) return `${base}/${hashPath}`;
    if (window.location.protocol === "file:") {
      return `${APP_DATA.siteInfo.portalUrl || "https://phuoctra.danang.gov.vn"}/ditich/${hashPath}`;
    }
    return `${window.location.origin}${window.location.pathname}${hashPath}`;
  }

  function syncChromeI18n() {
    document.documentElement.lang = currentLang;
    document.title = t("pageTitle");

    const data = getLocalizedData();
    const info = data.siteInfo;

    const hTitle = document.getElementById("header-brand-title");
    if (hTitle) hTitle.textContent = info.brandTitle;

    const fTitle = document.getElementById("footer-brand-title");
    if (fTitle) fTitle.textContent = info.brandTitle;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const k = el.getAttribute("data-i18n");
      if (k) el.textContent = t(k);
    });

    document.querySelectorAll(".lang-btn[data-lang]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.lang === currentLang);
    });

    const fAddr = document.getElementById("footer-address");
    const fOff = document.getElementById("footer-office");
    const fPhone = document.getElementById("footer-phone");
    const fEmail = document.getElementById("footer-email");
    if (fAddr) fAddr.textContent = `${t("footerAddrLabel")}: ${info.address}`;
    if (fOff) fOff.textContent = `${t("footerOfficeLabel")}: ${info.office}`;
    if (fPhone) fPhone.textContent = `${t("footerPhoneLabel")}: ${info.phone}`;
    if (fEmail) fEmail.textContent = `${t("footerEmailLabel")}: ${info.email}`;
  }

  function setLanguage(lang) {
    currentLang = lang === "en" ? "en" : "vi";
    localStorage.setItem(LANG_KEY, currentLang);
    syncChromeI18n();
    renderRoute();
  }

  function stopNarration() {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    currentAudioUtterance = null;
  }

  function toggleNarration(text, btn) {
    if (!("speechSynthesis" in window)) {
      alert(currentLang === "en" ? "Speech synthesis is not supported in this browser." : "Trình duyệt hiện tại chưa hỗ trợ đọc thuyết minh tự động.");
      return;
    }
    if (currentAudioUtterance) {
      stopNarration();
      if (btn) btn.innerHTML = t("btnListenAudio");
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = currentLang === "en" ? "en-US" : "vi-VN";
    utter.rate = 0.96;
    utter.onend = () => {
      currentAudioUtterance = null;
      if (btn) btn.innerHTML = t("btnListenAudio");
    };
    currentAudioUtterance = utter;
    if (btn) btn.innerHTML = t("btnStopAudio");
    window.speechSynthesis.speak(utter);
  }

  function cleanupActiveWidgets() {
    stopNarration();
    window.PhuocTraCampus3D.unmount();
    window.PhuocTraVR360.unmount();
    if (leafletMapInstance) {
      leafletMapInstance.remove();
      leafletMapInstance = null;
    }
    document.body.classList.remove("vr-fullscreen-mode");
  }

  function setActiveNav(routeKey) {
    document.querySelectorAll(".nav-link, .mobile-tab").forEach((el) => {
      el.classList.toggle("active", el.dataset.route === routeKey);
    });
  }

  function openLightbox(src, caption) {
    const modal = document.getElementById("lightbox-modal");
    const img = document.getElementById("lightbox-img");
    const cap = document.getElementById("lightbox-caption");
    if (!modal || !img) return;
    img.src = src;
    img.alt = caption || "";
    if (cap) cap.textContent = caption || "";
    modal.hidden = false;
  }

  function mountMap(containerEl, data) {
    if (!containerEl) return;
    const { lat, lng } = data.siteInfo.coordinates || { lat: 15.4745, lng: 107.9625 };

    if (typeof window.L !== "undefined") {
      try {
        leafletMapInstance = window.L.map(containerEl).setView([lat, lng], 12);
        window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap | UBND xã Phước Trà"
        }).addTo(leafletMapInstance);

        const latlngs = [];
        data.locations.forEach((loc) => {
          const c = loc.coords || { lat, lng };
          latlngs.push([c.lat, c.lng]);
          const marker = window.L.marker([c.lat, c.lng]).addTo(leafletMapInstance);
          marker.bindPopup(
            `<strong>${escapeHtml(loc.name)}</strong><br/><small>${escapeHtml(loc.category)}</small><br/><a href="#/dia-diem/${loc.slug}" style="color:#6B1416;font-weight:700;">${escapeHtml(t("viewDetailsArrow"))}</a>`
          );
        });

        if (latlngs.length >= 2) {
          window.L.polyline(latlngs, {
            color: "#6B1416",
            weight: 3,
            dashArray: "7, 7",
            opacity: 0.85
          }).addTo(leafletMapInstance);
          leafletMapInstance.fitBounds(latlngs, { padding: [46, 46] });
        }
        return;
      } catch (e) {
        console.warn("Leaflet fallback triggered:", e);
      }
    }

    containerEl.innerHTML = `
      <div style="width:100%;height:100%;display:grid;place-items:center;background:linear-gradient(135deg,#e4efe0,#d7e8d4);padding:24px;text-align:center;">
        <div>
          <h4 style="margin:0 0 8px;color:#6B1416;">${escapeHtml(t("badgeMap"))}</h4>
          <p style="margin:0 0 12px;font-size:0.9rem;color:#344054;">${escapeHtml(t("heritageRouteDesc"))}</p>
          <a class="btn-heritage btn-heritage-primary" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${lat},${lng}">${escapeHtml(t("openGoogleMaps"))}</a>
        </div>
      </div>
    `;
  }

  /* ========================================================================
     PUBLIC VIEWS
     ======================================================================== */

  function renderHome(root) {
    setActiveNav("home");
    const data = getLocalizedData();
    const info = data.siteInfo;
    const locations = data.locations;
    const festivals = data.festivals;

    const vrHighlightCards = [
      {
        siteLabel: `1. ${locations[0]?.shortName || "Căn cứ Khu ủy Khu V"}`,
        title: `${locations[0]?.category || ""} • 4 ${t("vrScenesCount")}`,
        image: "assets/images/panorama-can-cu.jpg",
        sceneId: "cong-chao-can-cu"
      },
      {
        siteLabel: `2. ${locations[1]?.shortName || "Di tích Làng Ông Tía"}`,
        title: `${locations[1]?.category || ""} • 2 ${t("vrScenesCount")}`,
        image: "assets/images/lang-ong-tia.jpg",
        sceneId: "lang-ong-tia-bia-360"
      }
    ];

    root.innerHTML = `
      <!-- 1. Hero Section -->
      <section class="hero-section">
        <img class="hero-bg-img" src="${escapeHtml(info.heroImage)}" alt="${escapeHtml(info.shortName)}" />
        <div class="hero-mist-overlay"></div>
        <div class="container hero-card-wrap">
          <div class="hero-frosted-card">
            <div class="hero-kicker">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15 9 22 9 16.5 14 18.5 21 12 17 5.5 21 7.5 14 2 9 9 9"/></svg>
              <span>${escapeHtml(info.classification)}</span>
            </div>
            <h2 class="hero-card-title">${escapeHtml(info.shortName)}</h2>
            <p class="hero-card-desc">${escapeHtml(info.heroSummary)}</p>
            <div class="hero-actions">
              <a href="#/dia-diem" class="btn-heritage btn-heritage-primary">${escapeHtml(t("heroBtnPlaces"))}</a>
              <a href="#/vr360" class="btn-heritage btn-heritage-outline">🌐 ${escapeHtml(t("heroBtnVR"))}</a>
            </div>
          </div>
        </div>
      </section>

      <!-- 2. Quote + Visitor Scan QR + 3D Campus -->
      <section class="section-block">
        <div class="container">
          <div class="quote-qr-card">
            <div>
              <p class="quote-qr-text">${escapeHtml(info.quoteText)}</p>
              <div class="quote-qr-meta">
                ${escapeHtml(t("managedBy"))}: ${escapeHtml(info.managingUnit)} • ${escapeHtml(info.area)}
              </div>
            </div>
            <div class="qr-badge-box">
              <div id="home-qr-mount" class="qr-code-mount"></div>
              <span class="qr-caption">${escapeHtml(t("scanQrHome"))}</span>
            </div>
          </div>

          <div class="campus-3d-shell">
            <div class="campus-3d-toolbar">
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
                <h3 class="campus-3d-title">${escapeHtml(t("model3dTitle"))}</h3>
                <div style="display:flex;flex-wrap:wrap;gap:6px;">
                  <button type="button" class="mini-ctrl-btn active" data-model-key="can-cu-khu-uy-khu-v">${escapeHtml(t("model3dBtn1"))}</button>
                  <button type="button" class="mini-ctrl-btn" data-model-key="lang-ong-tia">${escapeHtml(t("model3dBtn2"))}</button>
                </div>
              </div>
              <div class="campus-3d-controls">
                <button type="button" class="mini-ctrl-btn" id="btn-3d-orbit">${escapeHtml(t("ctrlRotate"))}</button>
                <button type="button" class="mini-ctrl-btn" id="btn-3d-zoom-in">+</button>
                <button type="button" class="mini-ctrl-btn" id="btn-3d-zoom-out">-</button>
                <button type="button" class="mini-ctrl-btn" id="btn-3d-reset">${escapeHtml(t("ctrlReset"))}</button>
              </div>
            </div>
            <div class="campus-3d-stage">
              <canvas id="campus-3d-canvas"></canvas>
              <div class="campus-3d-hint">${escapeHtml(t("hint3d"))}</div>
              <div id="campus-3d-tooltip" class="campus-3d-tooltip" hidden></div>
            </div>
          </div>
        </div>
      </section>

      <!-- 3. VR360 Showcase -->
      <section class="section-block bg-maroon-weave">
        <div class="container">
          <div class="section-header-center">
            <h2 class="ornate-badge ornate-badge--gold">${escapeHtml(t("badgeVR"))}</h2>
          </div>
          <div class="vr-showcase-grid">
            ${vrHighlightCards
              .map(
                (sc) => `
              <a href="#/vr360/${sc.sceneId}" class="vr-photo-card">
                <img src="${escapeHtml(sc.image)}" alt="${escapeHtml(sc.siteLabel)}" />
                <span class="vr-pill-tag">360° VR</span>
                <div class="vr-photo-card-overlay">
                  <h3 class="vr-card-title">${escapeHtml(sc.siteLabel)}</h3>
                  <p class="vr-card-sub">${escapeHtml(sc.title)}</p>
                </div>
              </a>
            `
              )
              .join("")}
          </div>
          <div style="text-align:center;margin-top:26px;">
            <a href="#/vr360" class="btn-heritage" style="background:#EFE2BD;color:#6B1416;">
              ${escapeHtml(t("vrOpenAll"))} (${data.vrScenes.length} ${escapeHtml(t("vrScenesCount"))}) →
            </a>
          </div>
        </div>
      </section>

      <!-- 4. 2 Relic Sites -->
      <section class="section-block">
        <div class="container">
          <div class="section-header-center">
            <h2 class="ornate-badge ornate-badge--maroon">${escapeHtml(t("badgeLocations"))}</h2>
          </div>
          <div class="locations-grid">
            ${locations.map((loc) => renderLocationCard(loc)).join("")}
          </div>
        </div>
      </section>

      <!-- 5. Festivals & Commemorations -->
      <section class="section-block" style="padding-top:14px;">
        <div class="container">
          <div class="section-header-center">
            <h2 class="ornate-badge ornate-badge--maroon">${escapeHtml(t("badgeFestivals"))}</h2>
          </div>
          <div class="festival-feature-list">
            ${festivals.map((f) => renderFestivalFeatureCard(f)).join("")}
          </div>
        </div>
      </section>

      <!-- 6. 2-Site Map -->
      <section class="section-block" style="padding-top:14px;">
        <div class="container">
          <div class="section-header-center">
            <h2 class="ornate-badge ornate-badge--maroon">${escapeHtml(t("badgeMap"))}</h2>
          </div>
          <div class="map-frame-card">
            <div id="leaflet-map"></div>
            <div class="map-bar-footer">
              <span><strong>${escapeHtml(t("heritageRoute"))}:</strong> ${escapeHtml(t("heritageRouteDesc"))}</span>
              <a
                class="btn-heritage btn-heritage-primary"
                style="padding:7px 14px;font-size:0.84rem;"
                target="_blank"
                rel="noopener"
                href="https://www.google.com/maps/search/?api=1&query=${info.coordinates.lat},${info.coordinates.lng}"
              >
                ${escapeHtml(t("openGoogleMaps"))}
              </a>
            </div>
          </div>
        </div>
      </section>
    `;

    const homeQrUrl = buildShareUrl("#/");
    window.PhuocTraQR.renderToElement(document.getElementById("home-qr-mount"), homeQrUrl, { size: 122 });

    const tooltip = document.getElementById("campus-3d-tooltip");
    const modelMap = data.campus3DModels || {};
    const firstKey = "can-cu-khu-uy-khu-v";

    const bindTooltip = (node) => {
      if (!tooltip || !node) return;
      tooltip.hidden = false;
      tooltip.innerHTML = `
        <h4>${escapeHtml(node.title)}</h4>
        <p>${escapeHtml(node.summary)}</p>
        <div class="campus-3d-tooltip-actions">
          <a href="#/dia-diem/${escapeHtml(node.locationId)}" class="mini-ctrl-btn active">${escapeHtml(t("btnDetails"))}</a>
          <a href="#/vr360/${escapeHtml(node.sceneId)}" class="mini-ctrl-btn">VR360</a>
        </div>
      `;
    };

    window.PhuocTraCampus3D.mount(document.getElementById("campus-3d-canvas"), modelMap[firstKey], bindTooltip);

    root.querySelectorAll("[data-model-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        root.querySelectorAll("[data-model-key]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const m = modelMap[btn.dataset.modelKey];
        if (m) window.PhuocTraCampus3D.setModel(m);
      });
    });

    document.getElementById("btn-3d-orbit")?.addEventListener("click", (e) => {
      const on = window.PhuocTraCampus3D.toggleAutoOrbit();
      e.currentTarget.classList.toggle("active", on);
    });
    document.getElementById("btn-3d-zoom-in")?.addEventListener("click", () => window.PhuocTraCampus3D.zoomBy(0.14));
    document.getElementById("btn-3d-zoom-out")?.addEventListener("click", () => window.PhuocTraCampus3D.zoomBy(-0.14));
    document.getElementById("btn-3d-reset")?.addEventListener("click", () => window.PhuocTraCampus3D.resetView());

    mountMap(document.getElementById("leaflet-map"), data);
  }

  function renderLocationCard(loc) {
    return `
      <article class="location-card">
        <a href="#/dia-diem/${escapeHtml(loc.slug)}" class="location-card-media">
          <img src="${escapeHtml(loc.thumbnail)}" alt="${escapeHtml(loc.name)}" />
          <span class="location-cat-badge">${escapeHtml(loc.category)}</span>
        </a>
        <div class="location-card-body">
          <h3 class="location-card-title">
            <a href="#/dia-diem/${escapeHtml(loc.slug)}">${escapeHtml(loc.name)}</a>
          </h3>
          <p class="location-card-desc">${escapeHtml(loc.shortDesc)}</p>
          <div class="location-card-footer">
            <span class="tag-pill">${escapeHtml(loc.period || "Di tích")}</span>
            <a href="#/dia-diem/${escapeHtml(loc.slug)}" class="read-more-link">${escapeHtml(t("viewDetailsArrow"))}</a>
          </div>
        </div>
      </article>
    `;
  }

  function renderFestivalFeatureCard(f) {
    return `
      <article class="festival-feature-card">
        <a href="#/le-hoi/${escapeHtml(f.slug)}" class="festival-feature-media">
          <img src="${escapeHtml(f.banner)}" alt="${escapeHtml(f.name)}" />
        </a>
        <div class="festival-feature-body">
          <h3 class="festival-feature-title">
            <a href="#/le-hoi/${escapeHtml(f.slug)}">${escapeHtml(f.name)}</a>
          </h3>
          <p style="margin:0 0 8px;font-size:0.94rem;color:#3d352a;">${escapeHtml(f.summary)}</p>
          <div class="festival-gold-divider"></div>
          <div class="festival-meta-row">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
            </svg>
            <span>${escapeHtml(f.location)}</span>
          </div>
          <div class="festival-meta-row">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/>
              <line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
            </svg>
            <span><strong>${escapeHtml(t("happensAt"))}:</strong> ${escapeHtml(f.dateText)}</span>
          </div>
          <div style="margin-top:12px;">
            <a href="#/le-hoi/${escapeHtml(f.slug)}" class="read-more-link">${escapeHtml(t("viewTimelineArrow"))}</a>
          </div>
        </div>
      </article>
    `;
  }

  function renderIntro(root) {
    setActiveNav("intro");
    const data = getLocalizedData();
    const info = data.siteInfo;
    const allImages = [
      { src: "assets/images/hero-can-cu-khu-5.jpg", caption: data.locations[0]?.name || "Căn cứ Khu ủy Khu V" },
      { src: "assets/images/nha-vo-chi-cong.jpg", caption: data.locations[0]?.subItems?.[0]?.title || "" },
      { src: "assets/images/lang-ong-tia.jpg", caption: data.locations[1]?.name || "Làng Ông Tía" },
      { src: "assets/images/lang-ong-tia-valley.jpg", caption: data.locations[1]?.subItems?.[1]?.title || "" }
    ];

    root.innerHTML = `
      <section class="section-block">
        <div class="container">
          <div class="breadcrumb-bar">
            <a href="#/">${escapeHtml(t("navHome"))}</a> <span>/</span> <span>${escapeHtml(t("navIntro"))}</span>
          </div>

          <div class="detail-hero-card">
            <img class="detail-hero-img" src="${escapeHtml(info.heroImage)}" alt="${escapeHtml(info.shortName)}" />
            <div class="detail-hero-overlay">
              <div>
                <h2 class="subpage-heading" style="margin-bottom:8px;">${escapeHtml(info.shortName)}</h2>
                <p style="margin:0;color:var(--text-muted);">${escapeHtml(info.area)}</p>
              </div>
              <a href="#/vr360" class="btn-heritage btn-heritage-primary">${escapeHtml(t("heroBtnVR"))} →</a>
            </div>
          </div>

          ${info.introSections
            .map(
              (sec) => `
            <article class="editorial-card">
              <h2 class="subpage-heading">${escapeHtml(sec.title)}</h2>
              ${sec.paragraphs.map((p) => `<p style="margin:0 0 12px;text-align:justify;">${escapeHtml(p)}</p>`).join("")}
            </article>
          `
            )
            .join("")}

          <article class="editorial-card">
            <h2 class="subpage-heading">${escapeHtml(t("introHeadingGallery"))}</h2>
            <div class="gallery-grid">
              ${allImages
                .map(
                  (img) => `
                <div class="gallery-thumb" data-lightbox-src="${escapeHtml(img.src)}" data-lightbox-cap="${escapeHtml(img.caption)}">
                  <img src="${escapeHtml(img.src)}" alt="${escapeHtml(img.caption)}" />
                </div>
              `
                )
                .join("")}
            </div>
          </article>
        </div>
      </section>
    `;

    bindLightbox(root);
  }

  function renderLocationsList(root) {
    setActiveNav("locations");
    const data = getLocalizedData();
    root.innerHTML = `
      <section class="section-block">
        <div class="container">
          <div class="breadcrumb-bar">
            <a href="#/">${escapeHtml(t("navHome"))}</a> <span>/</span> <span>${escapeHtml(t("navLocations"))}</span>
          </div>
          <div class="section-header-center">
            <h2 class="ornate-badge ornate-badge--maroon">${escapeHtml(t("locationsPageBadge"))}</h2>
          </div>

          <div id="loc-list-grid" class="locations-grid">
            ${data.locations.map((loc) => renderLocationCard(loc)).join("")}
          </div>
        </div>
      </section>
    `;
  }

  function renderLocationDetail(root, slug) {
    setActiveNav("locations");
    const data = getLocalizedData();
    const loc = data.locations.find((l) => l.slug === slug) || data.locations[0];
    if (!loc) return renderLocationsList(root);

    const shareUrl = buildShareUrl(`#/dia-diem/${loc.slug}`);
    const otherRelic = data.locations.find((l) => l.slug !== loc.slug);

    root.innerHTML = `
      <section class="section-block">
        <div class="container">
          <div class="breadcrumb-bar">
            <a href="#/">${escapeHtml(t("navHome"))}</a> <span>/</span>
            <a href="#/dia-diem">${escapeHtml(t("navLocations"))}</a> <span>/</span>
            <span>${escapeHtml(loc.shortName || loc.name)}</span>
          </div>

          <div class="detail-hero-card">
            <img class="detail-hero-img" src="${escapeHtml(loc.thumbnail)}" alt="${escapeHtml(loc.name)}" />
            <div class="detail-hero-overlay">
              <div style="flex:1;min-width:240px;">
                <span class="tag-pill" style="margin-bottom:8px;display:inline-block;">${escapeHtml(loc.category)}</span>
                <h2 class="subpage-heading" style="margin-bottom:10px;">${escapeHtml(loc.name)}</h2>
                <div style="display:flex;flex-wrap:wrap;gap:10px;">
                  <button type="button" id="btn-loc-audio" class="btn-heritage btn-heritage-primary">${escapeHtml(t("btnListenAudio"))}</button>
                  <a href="#/vr360/${escapeHtml(loc.vrSceneId || "")}" class="btn-heritage btn-heritage-outline">${escapeHtml(t("btnOpenVR"))}</a>
                  ${
                    otherRelic
                      ? `<a href="#/dia-diem/${escapeHtml(otherRelic.slug)}" class="btn-heritage btn-heritage-outline">${escapeHtml(t("btnSwitchTo"))} ${escapeHtml(otherRelic.shortName)} →</a>`
                      : ""
                  }
                </div>
              </div>
              <div class="qr-badge-box" style="margin:0;">
                <div id="detail-qr-mount" class="qr-code-mount"></div>
                <span class="qr-caption">${escapeHtml(t("qrRelicCaption"))}</span>
              </div>
            </div>
          </div>

          <div class="detail-meta-grid">
            <div class="detail-meta-box"><small>${escapeHtml(t("metaRank"))}</small><strong>${escapeHtml(loc.rank)}</strong></div>
            <div class="detail-meta-box"><small>${escapeHtml(t("metaPeriod"))}</small><strong>${escapeHtml(loc.period)}</strong></div>
            <div class="detail-meta-box"><small>${escapeHtml(t("metaAddress"))}</small><strong>${escapeHtml(loc.address)}</strong></div>
            <div class="detail-meta-box"><small>${escapeHtml(t("metaArea"))}</small><strong>${escapeHtml(loc.area)}</strong></div>
          </div>

          <article class="editorial-card">
            <h2 class="subpage-heading">${escapeHtml(t("detailIntroHeading"))}</h2>
            ${(loc.fullDesc || [loc.shortDesc])
              .map((p) => `<p style="margin:0 0 14px;text-align:justify;">${escapeHtml(p)}</p>`)
              .join("")}
            ${
              loc.highlights?.length
                ? `<div style="background:#faf1ce;border:1px solid #e2cc8c;border-radius:10px;padding:16px 20px;margin-top:16px;">
                    <strong style="color:#6B1416;display:block;margin-bottom:8px;">${escapeHtml(t("detailHighlightsTitle"))}</strong>
                    <ul style="margin:0;padding-left:20px;">
                      ${loc.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join("")}
                    </ul>
                  </div>`
                : ""
            }
          </article>

          ${
            loc.subItems?.length
              ? `<article class="editorial-card">
                  <h2 class="subpage-heading">${escapeHtml(t("detailSubItemsHeading"))}</h2>
                  <div class="detail-meta-grid" style="margin-bottom:0;">
                    ${loc.subItems
                      .map(
                        (sub) => `
                      <div class="detail-meta-box">
                        <strong style="display:block;margin-bottom:6px;font-size:1rem;">${escapeHtml(sub.title)}</strong>
                        <p style="margin:0;font-size:0.88rem;color:#343a40;">${escapeHtml(sub.desc)}</p>
                      </div>
                    `
                      )
                      .join("")}
                  </div>
                </article>`
              : ""
          }

          <article class="editorial-card">
            <h2 class="subpage-heading">${escapeHtml(t("detailGalleryHeading"))} (${(loc.gallery || []).length} ${escapeHtml(t("detailPhotosUnit"))})</h2>
            <div class="gallery-grid">
              ${(loc.gallery || [])
                .map(
                  (g) => `
                <div class="gallery-thumb" data-lightbox-src="${escapeHtml(g.src)}" data-lightbox-cap="${escapeHtml(g.caption)}">
                  <img src="${escapeHtml(g.src)}" alt="${escapeHtml(g.caption)}" />
                </div>
              `
                )
                .join("")}
            </div>
          </article>

          <article class="editorial-card">
            <h2 class="subpage-heading">${escapeHtml(t("detailVRHeading"))}</h2>
            <div id="embedded-vr-mount"></div>
          </article>
        </div>
      </section>
    `;

    window.PhuocTraQR.renderToElement(document.getElementById("detail-qr-mount"), shareUrl, { size: 112 });
    document.getElementById("btn-loc-audio")?.addEventListener("click", (e) => {
      toggleNarration(loc.audioText || loc.shortDesc, e.currentTarget);
    });
    bindLightbox(root);

    window.PhuocTraVR360.mount(document.getElementById("embedded-vr-mount"), data.vrScenes, {
      embedded: true,
      initialSceneId: loc.vrSceneId,
      lang: currentLang,
      labels: (window.PHUOC_TRA_I18N && window.PHUOC_TRA_I18N.ui[currentLang]) || {}
    });
  }

  function renderFestivalsList(root) {
    setActiveNav("festivals");
    const data = getLocalizedData();
    root.innerHTML = `
      <section class="section-block">
        <div class="container">
          <div class="breadcrumb-bar">
            <a href="#/">${escapeHtml(t("navHome"))}</a> <span>/</span> <span>${escapeHtml(t("navFestivals"))}</span>
          </div>
          <div class="section-header-center">
            <h2 class="ornate-badge ornate-badge--maroon">${escapeHtml(t("badgeFestivals"))}</h2>
          </div>
          <div class="festival-feature-list">
            ${data.festivals.map((f) => renderFestivalFeatureCard(f)).join("")}
          </div>
        </div>
      </section>
    `;
  }

  function renderFestivalDetail(root, slug) {
    setActiveNav("festivals");
    const data = getLocalizedData();
    const fest = data.festivals.find((f) => f.slug === slug) || data.festivals[0];
    if (!fest) return renderFestivalsList(root);

    root.innerHTML = `
      <section class="section-block">
        <div class="container">
          <div class="breadcrumb-bar">
            <a href="#/">${escapeHtml(t("navHome"))}</a> <span>/</span>
            <a href="#/le-hoi">${escapeHtml(t("navFestivals"))}</a> <span>/</span>
            <span>${escapeHtml(fest.name)}</span>
          </div>

          <div class="detail-hero-card">
            <img class="detail-hero-img" src="${escapeHtml(fest.banner)}" alt="${escapeHtml(fest.name)}" />
            <div class="detail-hero-overlay">
              <div>
                <h2 class="subpage-heading" style="margin-bottom:8px;">${escapeHtml(fest.name)}</h2>
                <p style="margin:0;color:var(--text-muted);">${escapeHtml(fest.summary)}</p>
              </div>
            </div>
          </div>

          <div class="detail-meta-grid">
            <div class="detail-meta-box"><small>${escapeHtml(t("festEra"))}</small><strong>${escapeHtml(fest.era)}</strong></div>
            <div class="detail-meta-box"><small>${escapeHtml(t("festRank"))}</small><strong>${escapeHtml(fest.ranking)}</strong></div>
            <div class="detail-meta-box"><small>${escapeHtml(t("festDate"))}</small><strong>${escapeHtml(fest.dateText)}</strong></div>
          </div>

          <article class="editorial-card">
            <h2 class="subpage-heading">${escapeHtml(t("festMeaning"))}</h2>
            <p style="margin:0;text-align:justify;">${escapeHtml(fest.historyNote)}</p>
          </article>

          <article class="editorial-card">
            <h2 class="subpage-heading">${escapeHtml(t("festFigures"))}</h2>
            <div style="display:grid;gap:14px;">
              ${(fest.figures || [])
                .map(
                  (fig) => `
                <div style="background:#faf1ce;border:1px solid #e2cc8c;border-radius:12px;padding:16px 20px;">
                  <strong style="color:#6B1416;font-size:1.05rem;">${escapeHtml(fig.name)}</strong>
                  <div style="font-size:0.84rem;font-weight:600;color:#6c5328;margin:3px 0 8px;">${escapeHtml(fig.role)}</div>
                  <p style="margin:0;font-size:0.93rem;">${escapeHtml(fig.bio)}</p>
                </div>
              `
                )
                .join("")}
            </div>
          </article>

          <article class="editorial-card">
            <h2 class="subpage-heading">${escapeHtml(t("festTimeline"))}</h2>
            <div class="timeline-list">
              ${(fest.timeline || [])
                .map(
                  (day) => `
                <div class="timeline-item">
                  <h3 style="margin:0 0 10px;color:#6B1416;font-family:var(--font-display);">${escapeHtml(day.day)}</h3>
                  ${(day.sessions || [])
                    .map(
                      (ses) => `
                    <div style="margin-bottom:8px;">
                      <strong style="color:#4D0B0D;">${escapeHtml(ses.period)}:</strong>
                      <ul style="margin:4px 0 0;padding-left:20px;">
                        ${ses.items.map((it) => `<li>${escapeHtml(it)}</li>`).join("")}
                      </ul>
                    </div>
                  `
                    )
                    .join("")}
                </div>
              `
                )
                .join("")}
            </div>
          </article>

          <article class="editorial-card">
            <h2 class="subpage-heading">${escapeHtml(t("festRituals"))}</h2>
            <div class="detail-meta-grid" style="margin-bottom:0;">
              ${(fest.rituals || [])
                .map(
                  (r) => `
                <div class="detail-meta-box">
                  <small>${escapeHtml(r.title)}</small>
                  <p style="margin:6px 0 0;font-size:0.9rem;color:#343a40;">${escapeHtml(r.text)}</p>
                </div>
              `
                )
                .join("")}
            </div>
          </article>
        </div>
      </section>
    `;
  }

  function renderVR360Page(root, sceneId) {
    setActiveNav("vr360");
    document.body.classList.add("vr-fullscreen-mode");
    const data = getLocalizedData();
    root.innerHTML = `<div id="vr-full-mount"></div>`;
    window.PhuocTraVR360.mount(document.getElementById("vr-full-mount"), data.vrScenes, {
      embedded: false,
      initialSceneId: sceneId || data.vrScenes[0]?.id,
      lang: currentLang,
      labels: (window.PHUOC_TRA_I18N && window.PHUOC_TRA_I18N.ui[currentLang]) || {},
      onLangChange: setLanguage
    });
  }

  /* ========================================================================
     TRANG QUẢN TRỊ RIÊNG (#/admin & admin.html) - CHỖ IN MÃ QR & QUẢN LÝ
     ======================================================================== */

  function renderAdminPage(root) {
    setActiveNav("admin");
    root.innerHTML = `
      <section class="section-block">
        <div class="container">
          <div class="breadcrumb-bar no-print">
            <a href="#/">${escapeHtml(t("navHome"))}</a> <span>/</span> <span>Admin</span>
          </div>

          <div class="admin-page-shell">
            <div class="admin-page-head bg-maroon-weave">
              <div>
                <h2>${escapeHtml(t("adminPageTitle"))}</h2>
                <p>${escapeHtml(t("adminPageSubtitle"))}</p>
              </div>
              <a href="#/" class="btn-heritage" style="background:#EFE2BD;color:#6B1416;padding:8px 15px;">
                ${escapeHtml(t("adminBackPublic"))}
              </a>
            </div>

            <div class="admin-tabs">
              <button type="button" class="admin-tab-btn active" data-admin-tab="qr-plaques">${escapeHtml(t("adminTabQR"))}</button>
              <button type="button" class="admin-tab-btn" data-admin-tab="edit-site">${escapeHtml(t("adminTabSite"))}</button>
              <button type="button" class="admin-tab-btn" data-admin-tab="add-relic">${escapeHtml(t("adminTabData"))}</button>
            </div>

            <div id="admin-tab-content" class="admin-tab-content"></div>
          </div>
        </div>
      </section>
    `;

    root.querySelectorAll(".admin-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => renderAdminTab(btn.dataset.adminTab));
    });

    renderAdminTab("qr-plaques");
  }

  function renderAdminTab(tabName) {
    document.querySelectorAll(".admin-tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.adminTab === tabName);
    });
    const host = document.getElementById("admin-tab-content");
    if (!host) return;

    const data = getLocalizedData();

    if (tabName === "qr-plaques") {
      const savedBase =
        localStorage.getItem("phuoc_tra_custom_domain") ||
        (window.location.protocol !== "file:" ? window.location.origin : APP_DATA.siteInfo.portalUrl);

      const targets = [
        { title: data.siteInfo.shortName, hash: "#/", file: "qr-trang-chu-phuoc-tra.png" },
        { title: `${t("navVR360")} Tour`, hash: "#/vr360", file: "qr-tour-vr360-phuoc-tra.png" },
        ...data.locations.map((l) => ({
          title: l.name,
          hash: `#/dia-diem/${l.slug}`,
          file: `qr-${l.slug}.png`
        }))
      ];

      host.innerHTML = `
        <div class="no-print" style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;margin-bottom:20px;background:#faf8f2;padding:16px;border-radius:10px;border:1px solid #e2cc8c;">
          <div class="form-field" style="flex:1;min-width:250px;">
            <label for="qr-domain-input">${escapeHtml(t("adminDomainLabel"))}</label>
            <input id="qr-domain-input" type="url" value="${escapeHtml(savedBase)}" placeholder="https://so-hoa-di-tich-phuoc-tra.onrender.com" />
          </div>
          <button type="button" id="btn-refresh-qrs" class="btn-heritage btn-heritage-outline" style="padding:10px 14px;">${escapeHtml(t("adminUpdateQR"))}</button>
          <button type="button" id="btn-print-qrs" class="btn-heritage btn-heritage-primary" style="padding:10px 16px;">${escapeHtml(t("adminPrintA4"))}</button>
        </div>

        <div id="qr-plaque-grid" class="qr-plaque-grid">
          ${targets
            .map(
              (tgt, idx) => `
            <div class="qr-plaque-card">
              <div style="font-size:0.72rem;font-weight:700;color:#6B1416;letter-spacing:0.05em;">UBND XÃ PHƯỚC TRÀ • TP. ĐÀ NẴNG</div>
              <h4>${escapeHtml(tgt.title)}</h4>
              <div id="plaque-qr-${idx}" class="qr-code-mount"></div>
              <small style="font-size:0.72rem;color:#475467;word-break:break-all;" id="plaque-url-${idx}"></small>
              <button type="button" class="mini-ctrl-btn no-print" data-dl-idx="${idx}">${escapeHtml(t("adminDownloadPNG"))}</button>
            </div>
          `
            )
            .join("")}
        </div>
      `;

      const paintAll = () => {
        const domainVal = document.getElementById("qr-domain-input")?.value || "";
        localStorage.setItem("phuoc_tra_custom_domain", domainVal);
        targets.forEach((tgt, idx) => {
          const url = buildShareUrl(tgt.hash, domainVal);
          const mount = document.getElementById(`plaque-qr-${idx}`);
          const urlEl = document.getElementById(`plaque-url-${idx}`);
          if (urlEl) urlEl.textContent = url;
          window.PhuocTraQR.renderToElement(mount, url, { size: 156 });
        });
      };

      paintAll();
      document.getElementById("btn-refresh-qrs")?.addEventListener("click", paintAll);
      document.getElementById("btn-print-qrs")?.addEventListener("click", () => window.print());
      host.querySelectorAll("[data-dl-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = parseInt(btn.dataset.dlIdx, 10);
          const domainVal = document.getElementById("qr-domain-input")?.value || "";
          window.PhuocTraQR.downloadPng(buildShareUrl(targets[idx].hash, domainVal), targets[idx].file);
        });
      });
    } else if (tabName === "edit-site") {
      const info = APP_DATA.siteInfo;
      host.innerHTML = `
        <form id="form-edit-site" class="form-grid">
          <div class="form-field">
            <label>Tiêu đề đầu trang (Banner)</label>
            <input name="brandTitle" value="${escapeHtml(info.brandTitle)}" required />
          </div>
          <div class="form-field">
            <label>Địa chỉ trung tâm xã</label>
            <input name="address" value="${escapeHtml(info.address)}" required />
          </div>
          <div class="form-field">
            <label>Văn phòng quản lý (UBND xã)</label>
            <input name="office" value="${escapeHtml(info.office)}" required />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
            <div class="form-field">
              <label>Số điện thoại liên hệ</label>
              <input name="phone" value="${escapeHtml(info.phone)}" />
            </div>
            <div class="form-field">
              <label>Email công vụ</label>
              <input name="email" value="${escapeHtml(info.email)}" />
            </div>
          </div>
          <div style="display:flex;gap:10px;justify-content:flex-end;">
            <button type="submit" class="btn-heritage btn-heritage-primary">${escapeHtml(t("adminSaveInfo"))}</button>
          </div>
        </form>
      `;

      document.getElementById("form-edit-site")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const next = loadData();
        next.siteInfo.brandTitle = fd.get("brandTitle");
        next.siteInfo.address = fd.get("address");
        next.siteInfo.office = fd.get("office");
        next.siteInfo.phone = fd.get("phone");
        next.siteInfo.email = fd.get("email");
        saveData(next);
        alert(t("adminSavedAlert"));
      });
    } else if (tabName === "add-relic") {
      host.innerHTML = `
        <div style="display:grid;gap:20px;">
          <form id="form-add-relic" class="form-grid" style="background:#faf8f2;padding:16px;border-radius:12px;border:1px solid #e2cc8c;">
            <h4 style="margin:0;color:#6B1416;">${escapeHtml(t("adminAddHeading"))}</h4>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <div class="form-field">
                <label>${escapeHtml(t("adminAddName"))}</label>
                <input name="name" required />
              </div>
              <div class="form-field">
                <label>${escapeHtml(t("adminAddRank"))}</label>
                <select name="category">
                  <option value="Di tích cấp Quốc gia">Di tích cấp Quốc gia</option>
                  <option value="Di tích cấp Tỉnh">Di tích cấp Tỉnh</option>
                  <option value="Di tích Lịch sử">Di tích Lịch sử</option>
                </select>
              </div>
            </div>
            <div class="form-field">
              <label>${escapeHtml(t("adminAddDesc"))}</label>
              <textarea name="shortDesc" rows="2" required></textarea>
            </div>
            <div class="form-field">
              <label>${escapeHtml(t("adminAddImg"))}</label>
              <input name="thumbnail" value="assets/images/nha-trung-bay.jpg" />
            </div>
            <button type="submit" class="btn-heritage btn-heritage-primary" style="justify-self:start;">${escapeHtml(t("adminAddBtn"))}</button>
          </form>

          <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:14px;border:1px solid #d0d5dd;border-radius:12px;">
            <div>
              <strong style="color:#6B1416;">${escapeHtml(t("adminExportTitle"))}</strong>
              <p style="margin:4px 0 0;font-size:0.84rem;color:#475467;">${escapeHtml(t("adminExportHint"))}</p>
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" id="btn-export-relics-js" class="btn-heritage btn-heritage-primary">${escapeHtml(t("adminExportBtn"))}</button>
              <button type="button" id="btn-reset-default-data" class="btn-heritage btn-heritage-outline">${escapeHtml(t("adminResetBtn"))}</button>
            </div>
          </div>
        </div>
      `;

      document.getElementById("form-add-relic")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const name = String(fd.get("name")).trim();
        const slug = name
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/đ/g, "d")
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
        const next = loadData();
        next.locations.push({
          id: slug,
          slug,
          name,
          shortName: name,
          category: String(fd.get("category")),
          rank: String(fd.get("category")),
          period: "Lịch sử - Văn hóa",
          address: next.siteInfo.address,
          area: "Xã Phước Trà, TP. Đà Nẵng",
          thumbnail: String(fd.get("thumbnail")) || "assets/images/hero-can-cu-khu-5.jpg",
          vrSceneId: "cong-chao-can-cu",
          shortDesc: String(fd.get("shortDesc")),
          fullDesc: [String(fd.get("shortDesc"))],
          highlights: ["Được số hóa và gắn mã QR tại điểm"],
          audioText: String(fd.get("shortDesc")),
          gallery: [{ src: String(fd.get("thumbnail")) || "assets/images/hero-can-cu-khu-5.jpg", caption: name }],
          coords: next.siteInfo.coordinates
        });
        saveData(next);
        renderAdminTab("add-relic");
        alert(`Đã thêm "${name}"!`);
      });

      document.getElementById("btn-export-relics-js")?.addEventListener("click", () => {
        const content = `window.PHUOC_TRA_DEFAULT_DATA = ${JSON.stringify(APP_DATA, null, 2)};\n`;
        const blob = new Blob([content], { type: "application/javascript;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "relics.js";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      });

      document.getElementById("btn-reset-default-data")?.addEventListener("click", () => {
        if (!confirm("Khôi phục toàn bộ dữ liệu chuẩn 2 di tích của xã Phước Trà?")) return;
        localStorage.removeItem(STORAGE_KEY);
        APP_DATA = cloneDefaultData();
        syncChromeI18n();
        renderAdminTab("add-relic");
      });
    }
  }

  function bindLightbox(container) {
    container.querySelectorAll("[data-lightbox-src]").forEach((el) => {
      el.addEventListener("click", () => {
        openLightbox(el.dataset.lightboxSrc, el.dataset.lightboxCap);
      });
    });
  }

  function renderRoute() {
    cleanupActiveWidgets();
    const root = document.getElementById("app-root");
    if (!root) return;

    const rawHash = window.location.hash || "#/";
    const path = rawHash.replace(/^#/, "");
    const parts = path.split("/").filter(Boolean);

    if (parts.length === 0) {
      renderHome(root);
    } else if (parts[0] === "gioi-thieu") {
      renderIntro(root);
    } else if (parts[0] === "dia-diem" && parts[1]) {
      renderLocationDetail(root, parts[1]);
    } else if (parts[0] === "dia-diem") {
      renderLocationsList(root);
    } else if (parts[0] === "le-hoi" && parts[1]) {
      renderFestivalDetail(root, parts[1]);
    } else if (parts[0] === "le-hoi") {
      renderFestivalsList(root);
    } else if (parts[0] === "vr360") {
      renderVR360Page(root, parts[1]);
    } else if (parts[0] === "admin") {
      renderAdminPage(root);
    } else {
      renderHome(root);
    }

    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function init() {
    syncChromeI18n();

    document.querySelectorAll(".lang-btn[data-lang]").forEach((btn) => {
      btn.addEventListener("click", () => setLanguage(btn.dataset.lang));
    });

    document.getElementById("lightbox-close")?.addEventListener("click", () => {
      document.getElementById("lightbox-modal").hidden = true;
    });
    document.getElementById("lightbox-modal")?.addEventListener("click", (e) => {
      if (e.target.id === "lightbox-modal") e.currentTarget.hidden = true;
    });

    window.addEventListener("hashchange", renderRoute);

    const topBtn = document.getElementById("btn-back-to-top");
    if (topBtn) {
      window.addEventListener("scroll", () => {
        topBtn.classList.toggle("visible", window.scrollY > 360);
      });
      topBtn.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    renderRoute();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
