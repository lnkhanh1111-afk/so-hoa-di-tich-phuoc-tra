/**
 * Ứng dụng Cổng Thông Tin Số Hóa 2 Di Tích Lịch Sử Xã Phước Trà - TP. Đà Nẵng
 *   1. Khu di tích Căn cứ Khu ủy Khu V (Cấp Quốc gia)
 *   2. Khu di tích Khởi nghĩa Làng Ông Tía (Cấp Tỉnh)
 */

(function () {
  const STORAGE_KEY = "phuoc_tra_heritage_data_v2";
  let leafletMapInstance = null;
  let currentAudioUtterance = null;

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
    syncHeaderFooter();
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

  function syncHeaderFooter() {
    const info = APP_DATA.siteInfo;
    const hTitle = document.getElementById("header-brand-title");
    if (hTitle) hTitle.textContent = info.brandTitle;

    const fAddr = document.getElementById("footer-address");
    const fOff = document.getElementById("footer-office");
    const fPhone = document.getElementById("footer-phone");
    const fEmail = document.getElementById("footer-email");
    if (fAddr) fAddr.textContent = `Địa chỉ: ${info.address}`;
    if (fOff) fOff.textContent = `Văn phòng: ${info.office}`;
    if (fPhone) fPhone.textContent = `Điện thoại: ${info.phone}`;
    if (fEmail) fEmail.textContent = `Email: ${info.email}`;
  }

  function stopNarration() {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    currentAudioUtterance = null;
  }

  function toggleNarration(text, btn) {
    if (!("speechSynthesis" in window)) {
      alert("Trình duyệt hiện tại chưa hỗ trợ đọc thuyết minh tự động.");
      return;
    }
    if (currentAudioUtterance) {
      stopNarration();
      if (btn) btn.innerHTML = `🔊 Nghe thuyết minh`;
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "vi-VN";
    utter.rate = 0.96;
    utter.onend = () => {
      currentAudioUtterance = null;
      if (btn) btn.innerHTML = `🔊 Nghe thuyết minh`;
    };
    currentAudioUtterance = utter;
    if (btn) btn.innerHTML = `⏹ Dừng thuyết minh`;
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

  function mountMap(containerEl) {
    if (!containerEl) return;
    const { lat, lng } = APP_DATA.siteInfo.coordinates || { lat: 15.4745, lng: 107.9625 };

    if (typeof window.L !== "undefined") {
      try {
        leafletMapInstance = window.L.map(containerEl).setView([lat, lng], 12);
        window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap | UBND xã Phước Trà"
        }).addTo(leafletMapInstance);

        const latlngs = [];
        APP_DATA.locations.forEach((loc) => {
          const c = loc.coords || { lat, lng };
          latlngs.push([c.lat, c.lng]);
          const marker = window.L.marker([c.lat, c.lng]).addTo(leafletMapInstance);
          marker.bindPopup(
            `<strong>${escapeHtml(loc.name)}</strong><br/><small>${escapeHtml(loc.category)}</small><br/><a href="#/dia-diem/${loc.slug}" style="color:#6B1416;font-weight:700;">Xem chi tiết »</a>`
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
          <h4 style="margin:0 0 8px;color:#6B1416;">Bản đồ 2 Di tích Lịch sử Xã Phước Trà</h4>
          <p style="margin:0 0 12px;font-size:0.9rem;color:#344054;">Căn cứ Khu ủy Khu V &amp; Khu di tích Khởi nghĩa Làng Ông Tía (cách nhau ~7,5 km)</p>
          <a class="btn-heritage btn-heritage-primary" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${lat},${lng}">Mở chỉ đường Google Maps ↗</a>
        </div>
      </div>
    `;
  }

  /* ========================================================================
     RENDERERS CHO CẤU TRÚC 2 DI TÍCH TRÊN ĐỊA BÀN XÃ PHƯỚC TRÀ
     ======================================================================== */

  function renderHome(root) {
    setActiveNav("home");
    const info = APP_DATA.siteInfo;
    const locations = APP_DATA.locations;
    const festivals = APP_DATA.festivals;

    const vrHighlightCards = [
      {
        siteLabel: "1. CĂN CỨ KHU ỦY KHU V",
        title: "Di tích Cấp Quốc gia • 4 góc cảnh VR360",
        image: "assets/images/panorama-can-cu.jpg",
        sceneId: "cong-chao-can-cu"
      },
      {
        siteLabel: "2. DI TÍCH LÀNG ÔNG TÍA",
        title: "Di tích Cấp Tỉnh • 2 góc cảnh VR360",
        image: "assets/images/lang-ong-tia.jpg",
        sceneId: "lang-ong-tia-bia-360"
      }
    ];

    root.innerHTML = `
      <!-- 1. Hero Section với làn sương mờ & thẻ kính mờ -->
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
              <a href="#/dia-diem/can-cu-khu-uy-khu-5" class="btn-heritage btn-heritage-primary">
                1. Căn cứ Khu ủy Khu V
              </a>
              <a href="#/dia-diem/lang-ong-tia" class="btn-heritage btn-heritage-outline">
                2. Di tích Làng Ông Tía
              </a>
              <a href="#/vr360" class="btn-heritage btn-heritage-outline">
                🌐 Tour VR360
              </a>
            </div>
          </div>
        </div>
      </section>

      <!-- 2. Thẻ Trích dẫn Lịch sử + Mã QR + Sơ đồ 3D (Chuyển đổi 2 khu di tích) -->
      <section class="section-block">
        <div class="container">
          <div class="quote-qr-card">
            <div>
              <p class="quote-qr-text">${escapeHtml(info.quoteText)}</p>
              <div class="quote-qr-meta">
                Quản lý bởi: ${escapeHtml(info.managingUnit)} • ${escapeHtml(info.area)}
              </div>
            </div>
            <div class="qr-badge-box">
              <div id="home-qr-mount" class="qr-code-mount"></div>
              <span class="qr-caption">Quét mã QR cổng di tích xã</span>
              <button type="button" class="mini-ctrl-btn" id="btn-download-home-qr">Tải ảnh QR</button>
            </div>
          </div>

          <!-- Sơ đồ 3D cho 2 di tích -->
          <div class="campus-3d-shell">
            <div class="campus-3d-toolbar">
              <div>
                <h3 class="campus-3d-title" id="campus-3d-active-title">Mô hình Không gian 3D Di tích Phước Trà</h3>
                <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
                  <button type="button" class="mini-ctrl-btn active" data-model-key="can-cu-khu-uy-khu-v">1. Căn cứ Khu ủy Khu V</button>
                  <button type="button" class="mini-ctrl-btn" data-model-key="lang-ong-tia">2. Di tích Làng Ông Tía</button>
                </div>
              </div>
              <div class="campus-3d-controls">
                <button type="button" class="mini-ctrl-btn" id="btn-3d-orbit">Tự xoay</button>
                <button type="button" class="mini-ctrl-btn" id="btn-3d-zoom-in">Phóng to +</button>
                <button type="button" class="mini-ctrl-btn" id="btn-3d-zoom-out">Thu nhỏ -</button>
                <button type="button" class="mini-ctrl-btn" id="btn-3d-reset">Góc chuẩn</button>
              </div>
            </div>
            <div class="campus-3d-stage">
              <canvas id="campus-3d-canvas"></canvas>
              <div class="campus-3d-hint">Kéo để xoay 3D • Cuộn để thu phóng • Nhấn vào từng hạng mục</div>
              <div id="campus-3d-tooltip" class="campus-3d-tooltip" hidden></div>
            </div>
          </div>
        </div>
      </section>

      <!-- 3. Du lịch Thực tế ảo (2 thẻ đối xứng theo 2 di tích) -->
      <section class="section-block bg-maroon-weave">
        <div class="container">
          <div class="section-header-center">
            <h2 class="ornate-badge ornate-badge--gold">Du lịch thực tế ảo</h2>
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
              Mở toàn bộ Tour Thực tế ảo (${APP_DATA.vrScenes.length} góc cảnh) →
            </a>
          </div>
        </div>
      </section>

      <!-- 4. Địa điểm: 2 Di tích Lịch sử trên địa bàn xã Phước Trà -->
      <section class="section-block">
        <div class="container">
          <div class="section-header-center">
            <h2 class="ornate-badge ornate-badge--maroon">Địa điểm di tích</h2>
          </div>
          <div class="locations-grid">
            ${locations.map((loc) => renderLocationCard(loc)).join("")}
          </div>
        </div>
      </section>

      <!-- 5. Lễ hội & Kỷ niệm Truyền thống gắn với 2 Di tích -->
      <section class="section-block" style="padding-top:14px;">
        <div class="container">
          <div class="section-header-center">
            <h2 class="ornate-badge ornate-badge--maroon">Lễ hội &amp; Kỷ niệm</h2>
          </div>
          <div class="festival-feature-list">
            ${festivals.map((f) => renderFestivalFeatureCard(f)).join("")}
          </div>
        </div>
      </section>

      <!-- 6. Bản đồ Tuyến kết nối 2 Di tích -->
      <section class="section-block" style="padding-top:14px;">
        <div class="container">
          <div class="section-header-center">
            <h2 class="ornate-badge ornate-badge--maroon">Bản đồ 2 di tích</h2>
          </div>
          <div class="map-frame-card">
            <div id="leaflet-map"></div>
            <div class="map-bar-footer">
              <span><strong>Tuyến kết nối di sản:</strong> Căn cứ Khu ủy Khu V ↔ Di tích Làng Ông Tía (thôn Trà Nhan, cách ~7,5 km)</span>
              <a
                class="btn-heritage btn-heritage-primary"
                style="padding:7px 14px;font-size:0.84rem;"
                target="_blank"
                rel="noopener"
                href="https://www.google.com/maps/search/?api=1&query=${info.coordinates.lat},${info.coordinates.lng}"
              >
                Chỉ đường Google Maps ↗
              </a>
            </div>
          </div>
        </div>
      </section>
    `;

    const qrMount = document.getElementById("home-qr-mount");
    const homeQrUrl = buildShareUrl("#/");
    window.PhuocTraQR.renderToElement(qrMount, homeQrUrl, { size: 128 });
    document.getElementById("btn-download-home-qr")?.addEventListener("click", () => {
      window.PhuocTraQR.downloadPng(homeQrUrl, "qr-di-tich-xa-phuoc-tra.png");
    });

    const tooltip = document.getElementById("campus-3d-tooltip");
    const modelMap = APP_DATA.campus3DModels || {};
    const firstKey = "can-cu-khu-uy-khu-v";
    const activeTitleEl = document.getElementById("campus-3d-active-title");

    const bindTooltip = (node) => {
      if (!tooltip || !node) return;
      tooltip.hidden = false;
      tooltip.innerHTML = `
        <h4>${escapeHtml(node.title)}</h4>
        <p>${escapeHtml(node.summary)}</p>
        <div class="campus-3d-tooltip-actions">
          <a href="#/dia-diem/${escapeHtml(node.locationId)}" class="mini-ctrl-btn active">Chi tiết di tích</a>
          <a href="#/vr360/${escapeHtml(node.sceneId)}" class="mini-ctrl-btn">Vào VR360</a>
        </div>
      `;
    };

    if (activeTitleEl && modelMap[firstKey]) {
      activeTitleEl.textContent = modelMap[firstKey].title;
    }
    window.PhuocTraCampus3D.mount(document.getElementById("campus-3d-canvas"), modelMap[firstKey], bindTooltip);

    root.querySelectorAll("[data-model-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        root.querySelectorAll("[data-model-key]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const key = btn.dataset.modelKey;
        const m = modelMap[key];
        if (m) {
          if (activeTitleEl) activeTitleEl.textContent = m.title;
          window.PhuocTraCampus3D.setModel(m);
        }
      });
    });

    document.getElementById("btn-3d-orbit")?.addEventListener("click", (e) => {
      const on = window.PhuocTraCampus3D.toggleAutoOrbit();
      e.currentTarget.classList.toggle("active", on);
    });
    document.getElementById("btn-3d-zoom-in")?.addEventListener("click", () => window.PhuocTraCampus3D.zoomBy(0.14));
    document.getElementById("btn-3d-zoom-out")?.addEventListener("click", () => window.PhuocTraCampus3D.zoomBy(-0.14));
    document.getElementById("btn-3d-reset")?.addEventListener("click", () => window.PhuocTraCampus3D.resetView());

    mountMap(document.getElementById("leaflet-map"));
  }

  function renderLocationCard(loc) {
    const subCount = (loc.subItems || []).length;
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
          <div style="font-size:0.82rem;color:#6B1416;margin-bottom:12px;font-weight:600;">
            📍 ${escapeHtml(loc.address)}
          </div>
          <div class="location-card-footer">
            <span class="tag-pill">${escapeHtml(loc.period || "Di tích")}${subCount ? ` • ${subCount} hạng mục` : ""}</span>
            <a href="#/dia-diem/${escapeHtml(loc.slug)}" class="read-more-link">Tìm hiểu thêm »</a>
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
            <span><strong>Diễn ra:</strong> ${escapeHtml(f.dateText)}</span>
          </div>
          <div style="margin-top:12px;">
            <a href="#/le-hoi/${escapeHtml(f.slug)}" class="read-more-link">Xem dòng thời gian &amp; nghi thức »</a>
          </div>
        </div>
      </article>
    `;
  }

  function renderIntro(root) {
    setActiveNav("intro");
    const info = APP_DATA.siteInfo;
    const allImages = [
      { src: "assets/images/hero-can-cu-khu-5.jpg", caption: "Khu di tích Căn cứ Khu ủy Khu V (Cấp Quốc gia)" },
      { src: "assets/images/nha-vo-chi-cong.jpg", caption: "Nhà làm việc & Hầm chữ A đ/c Võ Chí Công" },
      { src: "assets/images/lang-ong-tia.jpg", caption: "Khu di tích Khởi nghĩa Làng Ông Tía (Cấp Tỉnh)" },
      { src: "assets/images/lang-ong-tia-valley.jpg", caption: "Thung lũng sông Trà Nô dưới chân núi Vin – Làng Ông Tía" }
    ];

    root.innerHTML = `
      <section class="section-block">
        <div class="container">
          <div class="breadcrumb-bar">
            <a href="#/">Trang chủ</a> <span>/</span> <span>Giới thiệu</span>
          </div>

          <div class="detail-hero-card">
            <img class="detail-hero-img" src="${escapeHtml(info.heroImage)}" alt="${escapeHtml(info.shortName)}" />
            <div class="detail-hero-overlay">
              <div>
                <h2 class="subpage-heading" style="margin-bottom:8px;">${escapeHtml(info.shortName)}</h2>
                <p style="margin:0;color:var(--text-muted);">${escapeHtml(info.classification)}</p>
              </div>
              <a href="#/vr360" class="btn-heritage btn-heritage-primary">Tham quan VR360 →</a>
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
            <h2 class="subpage-heading">Hình ảnh tiêu biểu 2 Khu di tích</h2>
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

    root.innerHTML = `
      <section class="section-block">
        <div class="container">
          <div class="breadcrumb-bar">
            <a href="#/">Trang chủ</a> <span>/</span> <span>Địa điểm di tích</span>
          </div>
          <div class="section-header-center">
            <h2 class="ornate-badge ornate-badge--maroon">2 Di tích trên địa bàn xã Phước Trà</h2>
          </div>

          <div id="loc-list-grid" class="locations-grid">
            ${APP_DATA.locations.map((loc) => renderLocationCard(loc)).join("")}
          </div>
        </div>
      </section>
    `;
  }

  function renderLocationDetail(root, slug) {
    setActiveNav("locations");
    const loc = APP_DATA.locations.find((l) => l.slug === slug) || APP_DATA.locations[0];
    if (!loc) return renderLocationsList(root);

    const shareUrl = buildShareUrl(`#/dia-diem/${loc.slug}`);
    const otherRelic = APP_DATA.locations.find((l) => l.slug !== loc.slug);

    root.innerHTML = `
      <section class="section-block">
        <div class="container">
          <div class="breadcrumb-bar">
            <a href="#/">Trang chủ</a> <span>/</span>
            <a href="#/dia-diem">Địa điểm</a> <span>/</span>
            <span>${escapeHtml(loc.shortName || loc.name)}</span>
          </div>

          <div class="detail-hero-card">
            <img class="detail-hero-img" src="${escapeHtml(loc.thumbnail)}" alt="${escapeHtml(loc.name)}" />
            <div class="detail-hero-overlay">
              <div style="flex:1;min-width:240px;">
                <span class="tag-pill" style="margin-bottom:8px;display:inline-block;">${escapeHtml(loc.category)}</span>
                <h2 class="subpage-heading" style="margin-bottom:10px;">${escapeHtml(loc.name)}</h2>
                <div style="display:flex;flex-wrap:wrap;gap:10px;">
                  <button type="button" id="btn-loc-audio" class="btn-heritage btn-heritage-primary">🔊 Nghe thuyết minh</button>
                  <a href="#/vr360/${escapeHtml(loc.vrSceneId || "")}" class="btn-heritage btn-heritage-outline">🌐 Mở VR360</a>
                  ${
                    otherRelic
                      ? `<a href="#/dia-diem/${escapeHtml(otherRelic.slug)}" class="btn-heritage btn-heritage-outline">Chuyển sang ${escapeHtml(otherRelic.shortName)} →</a>`
                      : ""
                  }
                </div>
              </div>
              <div class="qr-badge-box" style="margin:0;">
                <div id="detail-qr-mount" class="qr-code-mount"></div>
                <span class="qr-caption">Mã QR di tích</span>
              </div>
            </div>
          </div>

          <div class="detail-meta-grid">
            <div class="detail-meta-box"><small>Xếp hạng di tích</small><strong>${escapeHtml(loc.rank)}</strong></div>
            <div class="detail-meta-box"><small>Mốc thời gian lịch sử</small><strong>${escapeHtml(loc.period)}</strong></div>
            <div class="detail-meta-box"><small>Địa điểm</small><strong>${escapeHtml(loc.address)}</strong></div>
            <div class="detail-meta-box"><small>Quy mô / Định vị</small><strong>${escapeHtml(loc.area)}</strong></div>
          </div>

          <article class="editorial-card">
            <h2 class="subpage-heading">Giới thiệu chi tiết</h2>
            ${(loc.fullDesc || [loc.shortDesc])
              .map((p) => `<p style="margin:0 0 14px;text-align:justify;">${escapeHtml(p)}</p>`)
              .join("")}
            ${
              loc.highlights?.length
                ? `<div style="background:#faf1ce;border:1px solid #e2cc8c;border-radius:10px;padding:16px 20px;margin-top:16px;">
                    <strong style="color:#6B1416;display:block;margin-bottom:8px;">Điểm nhấn giá trị lịch sử:</strong>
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
                  <h2 class="subpage-heading">Các hạng mục &amp; dấu tích tiêu biểu</h2>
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
            <h2 class="subpage-heading">Danh mục ảnh (${(loc.gallery || []).length} ảnh)</h2>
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
            <h2 class="subpage-heading">Tham quan Thực tế ảo VR360 tại di tích</h2>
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

    window.PhuocTraVR360.mount(document.getElementById("embedded-vr-mount"), APP_DATA.vrScenes, {
      embedded: true,
      initialSceneId: loc.vrSceneId
    });
  }

  function renderFestivalsList(root) {
    setActiveNav("festivals");
    root.innerHTML = `
      <section class="section-block">
        <div class="container">
          <div class="breadcrumb-bar">
            <a href="#/">Trang chủ</a> <span>/</span> <span>Lễ hội &amp; Kỷ niệm</span>
          </div>
          <div class="section-header-center">
            <h2 class="ornate-badge ornate-badge--maroon">Lễ hội &amp; Kỷ niệm Truyền thống</h2>
          </div>
          <div class="festival-feature-list">
            ${APP_DATA.festivals.map((f) => renderFestivalFeatureCard(f)).join("")}
          </div>
        </div>
      </section>
    `;
  }

  function renderFestivalDetail(root, slug) {
    setActiveNav("festivals");
    const fest = APP_DATA.festivals.find((f) => f.slug === slug) || APP_DATA.festivals[0];
    if (!fest) return renderFestivalsList(root);

    root.innerHTML = `
      <section class="section-block">
        <div class="container">
          <div class="breadcrumb-bar">
            <a href="#/">Trang chủ</a> <span>/</span>
            <a href="#/le-hoi">Lễ hội</a> <span>/</span>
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
            <div class="detail-meta-box"><small>Thời kỳ / Sự kiện</small><strong>${escapeHtml(fest.era)}</strong></div>
            <div class="detail-meta-box"><small>Xếp hạng di tích</small><strong>${escapeHtml(fest.ranking)}</strong></div>
            <div class="detail-meta-box"><small>Thời gian tổ chức</small><strong>${escapeHtml(fest.dateText)}</strong></div>
          </div>

          <article class="editorial-card">
            <h2 class="subpage-heading">Ý nghĩa lịch sử &amp; văn hóa</h2>
            <p style="margin:0;text-align:justify;">${escapeHtml(fest.historyNote)}</p>
          </article>

          <article class="editorial-card">
            <h2 class="subpage-heading">Nhân vật &amp; Tập thể lịch sử</h2>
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
            <h2 class="subpage-heading">Dòng Thời Gian Kỷ Niệm &amp; Hoạt Động</h2>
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
            <h2 class="subpage-heading">Chi tiết nghi thức &amp; hoạt động</h2>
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
    root.innerHTML = `<div id="vr-full-mount"></div>`;
    window.PhuocTraVR360.mount(document.getElementById("vr-full-mount"), APP_DATA.vrScenes, {
      embedded: false,
      initialSceneId: sceneId || APP_DATA.vrScenes[0]?.id
    });
  }

  function bindLightbox(container) {
    container.querySelectorAll("[data-lightbox-src]").forEach((el) => {
      el.addEventListener("click", () => {
        openLightbox(el.dataset.lightboxSrc, el.dataset.lightboxCap);
      });
    });
  }

  /* ========================================================================
     CÔNG CỤ CÁN BỘ CNTT UBND XÃ PHƯỚC TRÀ (IN MÃ QR & CẬP NHẬT DỮ LIỆU)
     ======================================================================== */

  function openAdminModal(initialTab = "qr-plaques") {
    const modal = document.getElementById("admin-modal");
    if (!modal) return;
    modal.hidden = false;
    renderAdminTab(initialTab);
  }

  function renderAdminTab(tabName) {
    document.querySelectorAll(".admin-tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.adminTab === tabName);
    });
    const host = document.getElementById("admin-tab-content");
    if (!host) return;

    if (tabName === "qr-plaques") {
      const savedBase = localStorage.getItem("phuoc_tra_custom_domain") || APP_DATA.siteInfo.portalUrl;
      const targets = [
        { title: "Cổng Di tích Xã Phước Trà (Trang chủ)", hash: "#/", file: "qr-trang-chu-phuoc-tra.png" },
        { title: "Tour Thực tế ảo VR360 Toàn xã", hash: "#/vr360", file: "qr-tour-vr360-phuoc-tra.png" },
        ...APP_DATA.locations.map((l) => ({
          title: l.name,
          hash: `#/dia-diem/${l.slug}`,
          file: `qr-${l.slug}.png`
        }))
      ];

      host.innerHTML = `
        <div class="no-print" style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;margin-bottom:18px;background:#faf8f2;padding:14px;border-radius:10px;border:1px solid #e2cc8c;">
          <div class="form-field" style="flex:1;min-width:240px;">
            <label for="qr-domain-input">Tên miền triển khai website của UBND xã (để gắn vào mã QR):</label>
            <input id="qr-domain-input" type="url" value="${escapeHtml(savedBase)}" placeholder="Ví dụ: https://ditich.phuoctra.danang.gov.vn" />
          </div>
          <button type="button" id="btn-refresh-qrs" class="btn-heritage btn-heritage-outline" style="padding:10px 14px;">Cập nhật QR</button>
          <button type="button" id="btn-print-qrs" class="btn-heritage btn-heritage-primary" style="padding:10px 16px;">🖨 In Bộ Bảng QR (A4)</button>
        </div>
        <div id="qr-plaque-grid" class="qr-plaque-grid">
          ${targets
            .map(
              (t, idx) => `
            <div class="qr-plaque-card">
              <div style="font-size:0.72rem;font-weight:700;color:#6B1416;letter-spacing:0.05em;">UBND XÃ PHƯỚC TRÀ • TP. ĐÀ NẴNG</div>
              <h4>${escapeHtml(t.title)}</h4>
              <div id="plaque-qr-${idx}" class="qr-code-mount"></div>
              <small style="font-size:0.72rem;color:#475467;word-break:break-all;" id="plaque-url-${idx}"></small>
              <button type="button" class="mini-ctrl-btn no-print" data-dl-idx="${idx}">Tải PNG chất lượng cao</button>
            </div>
          `
            )
            .join("")}
        </div>
      `;

      const paintAll = () => {
        const domainVal = document.getElementById("qr-domain-input")?.value || "";
        localStorage.setItem("phuoc_tra_custom_domain", domainVal);
        targets.forEach((t, idx) => {
          const url = buildShareUrl(t.hash, domainVal);
          const mount = document.getElementById(`plaque-qr-${idx}`);
          const urlEl = document.getElementById(`plaque-url-${idx}`);
          if (urlEl) urlEl.textContent = url;
          window.PhuocTraQR.renderToElement(mount, url, { size: 150 });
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
            <button type="submit" class="btn-heritage btn-heritage-primary">Lưu thông tin</button>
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
        renderRoute();
        alert("Đã lưu thông tin đơn vị quản lý!");
      });
    } else if (tabName === "add-relic") {
      host.innerHTML = `
        <div style="display:grid;gap:20px;">
          <form id="form-add-relic" class="form-grid" style="background:#faf8f2;padding:16px;border-radius:12px;border:1px solid #e2cc8c;">
            <h4 style="margin:0;color:#6B1416;">Bổ sung Di tích mới (nếu địa phương xếp hạng thêm)</h4>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <div class="form-field">
                <label>Tên di tích</label>
                <input name="name" placeholder="Nhập tên di tích..." required />
              </div>
              <div class="form-field">
                <label>Phân loại xếp hạng</label>
                <select name="category">
                  <option value="Di tích cấp Quốc gia">Di tích cấp Quốc gia</option>
                  <option value="Di tích cấp Tỉnh">Di tích cấp Tỉnh</option>
                  <option value="Di tích Lịch sử">Di tích Lịch sử</option>
                </select>
              </div>
            </div>
            <div class="form-field">
              <label>Tóm tắt ngắn</label>
              <textarea name="shortDesc" rows="2" placeholder="Mô tả tóm tắt giá trị lịch sử..." required></textarea>
            </div>
            <div class="form-field">
              <label>Đường dẫn ảnh</label>
              <input name="thumbnail" value="assets/images/nha-trung-bay.jpg" />
            </div>
            <button type="submit" class="btn-heritage btn-heritage-primary" style="justify-self:start;">+ Thêm di tích</button>
          </form>

          <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:14px;border:1px solid #d0d5dd;border-radius:12px;">
            <div>
              <strong style="color:#6B1416;">Xuất tệp dữ liệu <code>data/relics.js</code> để đưa lên máy chủ UBND</strong>
              <p style="margin:4px 0 0;font-size:0.84rem;color:#475467;">Sau khi chỉnh sửa hoặc bổ sung ảnh thực tế, bấm Xuất tệp và chép đè vào thư mục <code>data/relics.js</code>.</p>
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" id="btn-export-relics-js" class="btn-heritage btn-heritage-primary">⬇ Xuất data/relics.js</button>
              <button type="button" id="btn-reset-default-data" class="btn-heritage btn-heritage-outline">Khôi phục mặc định</button>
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
        renderRoute();
        alert(`Đã thêm di tích "${name}"!`);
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
        syncHeaderFooter();
        renderRoute();
        renderAdminTab("add-relic");
      });
    }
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
    } else {
      renderHome(root);
    }

    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function init() {
    syncHeaderFooter();

    document.getElementById("lightbox-close")?.addEventListener("click", () => {
      document.getElementById("lightbox-modal").hidden = true;
    });
    document.getElementById("lightbox-modal")?.addEventListener("click", (e) => {
      if (e.target.id === "lightbox-modal") e.currentTarget.hidden = true;
    });

    document.getElementById("btn-open-admin")?.addEventListener("click", () => openAdminModal("qr-plaques"));
    document.getElementById("admin-close")?.addEventListener("click", () => {
      document.getElementById("admin-modal").hidden = true;
    });
    document.getElementById("admin-modal")?.addEventListener("click", (e) => {
      if (e.target.id === "admin-modal") e.currentTarget.hidden = true;
    });

    document.querySelectorAll(".admin-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => renderAdminTab(btn.dataset.adminTab));
    });

    document.querySelectorAll("[data-open-modal]").forEach((link) => {
      link.addEventListener("click", (e) => {
        e.preventDefault();
        const kind = link.dataset.openModal;
        openAdminModal(kind === "qr-guide" ? "qr-plaques" : "edit-site");
      });
    });

    window.addEventListener("hashchange", renderRoute);
    renderRoute();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
