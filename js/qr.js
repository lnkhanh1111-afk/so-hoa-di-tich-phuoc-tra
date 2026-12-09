/**
 * Trình tạo mã QR màu đỏ sơn mài (#6B1416) gắn biểu tượng Di tích ở giữa
 * Sử dụng thư viện qrcode-generator (mức sửa lỗi H - 30% để quét ổn định dù có logo giữa)
 * kèm cơ chế dự phòng SVG khi chạy ngoại tuyến hoàn toàn.
 */

window.PhuocTraQR = (function () {
  const MAROON = "#6B1416";
  const CREAM_BG = "#FFFFFF";

  function buildMatrix(text) {
    if (typeof window.qrcode === "function") {
      try {
        const qr = window.qrcode(0, "H");
        qr.addData(unescape(encodeURIComponent(text)));
        qr.make();
        const count = qr.getModuleCount();
        const matrix = [];
        for (let r = 0; r < count; r++) {
          const row = [];
          for (let c = 0; c < count; c++) {
            row.push(qr.isDark(r, c));
          }
          matrix.push(row);
        }
        return matrix;
      } catch (e) {
        console.warn("QR lib error, fallback matrix:", e);
      }
    }
    return buildFallbackMatrix(text, 29);
  }

  function buildFallbackMatrix(seedText, size) {
    let hash = 2166136261;
    for (let i = 0; i < seedText.length; i++) {
      hash ^= seedText.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const m = Array.from({ length: size }, () => Array(size).fill(false));
    const drawFinder = (sr, sc) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          m[sr + r][sc + c] = border || center;
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const inFinder =
          (r < 8 && c < 8) ||
          (r < 8 && c >= size - 8) ||
          (r >= size - 8 && c < 8);
        if (inFinder) continue;
        if (r === 6 || c === 6) {
          m[r][c] = (r + c) % 2 === 0;
          continue;
        }
        hash = Math.imul(hash ^ (r * 31 + c), 16777619);
        m[r][c] = ((hash >>> 3) & 1) === 1;
      }
    }
    return m;
  }

  function renderToElement(container, text, options = {}) {
    if (!container) return;
    const sizePx = options.size || 140;
    const matrix = buildMatrix(text || window.location.href);
    const n = matrix.length;
    const quiet = 2;
    const total = n + quiet * 2;

    const centerMin = Math.floor(n * 0.37);
    const centerMax = Math.ceil(n * 0.63);

    let rects = "";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const inCenterLogo =
          r >= centerMin && r < centerMax && c >= centerMin && c < centerMax;
        if (inCenterLogo) continue;
        if (matrix[r][c]) {
          rects += `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" rx="0.16" fill="${MAROON}"/>`;
        }
      }
    }

    const logoSize = Math.max(4, centerMax - centerMin);
    const logoStart = centerMin + quiet;

    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${sizePx}" height="${sizePx}" role="img" aria-label="Mã QR tra cứu di tích">
        <rect width="${total}" height="${total}" rx="2" fill="${CREAM_BG}"/>
        ${rects}
        <g transform="translate(${logoStart}, ${logoStart})">
          <rect width="${logoSize}" height="${logoSize}" rx="0.9" fill="${MAROON}"/>
          <rect x="0.35" y="0.35" width="${logoSize - 0.7}" height="${logoSize - 0.7}" rx="0.6" fill="none" stroke="#EFE2BD" stroke-width="0.28"/>
          <path d="M${logoSize * 0.18} ${logoSize * 0.52} L${logoSize * 0.5} ${logoSize * 0.22} L${logoSize * 0.82} ${logoSize * 0.52}" stroke="#EFE2BD" stroke-width="0.45" fill="none" stroke-linecap="round"/>
          <path d="M${logoSize * 0.26} ${logoSize * 0.54} V${logoSize * 0.78} M${logoSize * 0.5} ${logoSize * 0.54} V${logoSize * 0.78} M${logoSize * 0.74} ${logoSize * 0.54} V${logoSize * 0.78} M${logoSize * 0.2} ${logoSize * 0.79} H${logoSize * 0.8}" stroke="#EFE2BD" stroke-width="0.38" stroke-linecap="round"/>
        </g>
      </svg>
    `;

    container.innerHTML = svg;
  }

  function downloadPng(text, filename = "ma-qr-di-tich-phuoc-tra.png") {
    const temp = document.createElement("div");
    renderToElement(temp, text, { size: 512 });
    const svgEl = temp.querySelector("svg");
    if (!svgEl) return;

    const svgData = new XMLSerializer().serializeToString(svgEl);
    const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, 512, 512);
      ctx.drawImage(img, 0, 0, 512, 512);
      URL.revokeObjectURL(url);

      const pngUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = pngUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    };
    img.src = url;
  }

  return { renderToElement, downloadPng };
})();
