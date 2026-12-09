/**
 * Sơ đồ Không Gian 3D cho 2 Khu Di Tích Xã Phước Trà:
 *   1. Quần thể Căn cứ Khu ủy Khu V (15,69 ha)
 *   2. Khu di tích Khởi nghĩa Làng Ông Tía (Thôn Trà Nhan - Chân núi Vin - Sông Trà Nô)
 */

window.PhuocTraCampus3D = (function () {
  let state = {
    canvas: null,
    ctx: null,
    nodes: [],
    hasPond: true,
    waterLabel: "Suối Sông Trà",
    yaw: -0.62,
    pitch: 0.62,
    zoom: 1.05,
    autoOrbit: false,
    dragging: false,
    lastX: 0,
    lastY: 0,
    selectedId: null,
    hoveredId: null,
    hitBoxes: [],
    rafId: null,
    onSelect: null
  };

  function project(x, y, z, cx, cy) {
    const cosY = Math.cos(state.yaw);
    const sinY = Math.sin(state.yaw);
    const rx = x * cosY - y * sinY;
    const ry = x * sinY + y * cosY;

    const screenX = cx + rx * state.zoom;
    const screenY = cy + (ry * state.pitch - z) * state.zoom;
    const depth = ry;
    return { x: screenX, y: screenY, depth };
  }

  function shadeHex(hex, factor) {
    const clean = hex.replace("#", "");
    const num = parseInt(clean, 16);
    const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 255) * factor)));
    const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 255) * factor)));
    const b = Math.min(255, Math.max(0, Math.round((num & 255) * factor)));
    return `rgb(${r},${g},${b})`;
  }

  function drawPoly(ctx, pts, fill, stroke, lineWidth = 1) {
    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBuilding(ctx, node, cx, cy, isSelected, isHovered) {
    const hw = node.w / 2;
    const hd = node.d / 2;
    const h = node.h;

    const baseCorners = [
      { x: node.x - hw, y: node.y - hd, z: 0 },
      { x: node.x + hw, y: node.y - hd, z: 0 },
      { x: node.x + hw, y: node.y + hd, z: 0 },
      { x: node.x - hw, y: node.y + hd, z: 0 }
    ];
    const topCorners = baseCorners.map((p) => ({ ...p, z: h }));
    const ridgeLeft = { x: node.x - hw * 0.72, y: node.y, z: h + 18 };
    const ridgeRight = { x: node.x + hw * 0.72, y: node.y, z: h + 18 };

    const b = baseCorners.map((p) => project(p.x, p.y, p.z, cx, cy));
    const t = topCorners.map((p) => project(p.x, p.y, p.z, cx, cy));
    const rL = project(ridgeLeft.x, ridgeLeft.y, ridgeLeft.z, cx, cy);
    const rR = project(ridgeRight.x, ridgeRight.y, ridgeRight.z, cx, cy);

    const s = baseCorners.map((p) => project(p.x + 12, p.y + 10, 0, cx, cy));
    drawPoly(ctx, s, "rgba(25, 42, 28, 0.16)", null);

    const faces = [
      { pts: [b[0], b[1], t[1], t[0]], depth: (b[0].depth + b[1].depth) / 2, shade: 0.88 },
      { pts: [b[1], b[2], t[2], t[1]], depth: (b[1].depth + b[2].depth) / 2, shade: 0.76 },
      { pts: [b[2], b[3], t[3], t[2]], depth: (b[2].depth + b[3].depth) / 2, shade: 0.96 },
      { pts: [b[3], b[0], t[0], t[3]], depth: (b[3].depth + b[0].depth) / 2, shade: 0.82 }
    ].sort((a, c) => a.depth - c.depth);

    const wallStroke = isSelected ? "#D9B668" : "rgba(45, 30, 22, 0.35)";
    faces.forEach((f) => {
      drawPoly(ctx, f.pts, shadeHex(node.color, f.shade), wallStroke, isSelected ? 2 : 1);
    });

    const roofFaces = [
      { pts: [t[0], t[1], rR, rL], depth: (t[0].depth + t[1].depth + rL.depth) / 3, shade: 1.05 },
      { pts: [t[2], t[3], rL, rR], depth: (t[2].depth + t[3].depth + rL.depth) / 3, shade: 0.85 },
      { pts: [t[3], t[0], rL], depth: (t[3].depth + t[0].depth) / 2, shade: 0.92 },
      { pts: [t[1], t[2], rR], depth: (t[1].depth + t[2].depth) / 2, shade: 0.78 }
    ].sort((a, c) => a.depth - c.depth);

    roofFaces.forEach((rf) => {
      drawPoly(ctx, rf.pts, shadeHex(node.roofColor, rf.shade), wallStroke, isSelected ? 2 : 1);
    });

    const labelPos = project(node.x, node.y, h + 34, cx, cy);
    const padX = 9;
    ctx.font = `600 ${Math.round(11 * Math.min(1.15, state.zoom))}px "Be Vietnam Pro", sans-serif`;
    const textW = ctx.measureText(node.title).width;
    const pillW = textW + padX * 2;
    const pillH = 22;

    ctx.save();
    ctx.fillStyle = isSelected ? "#6B1416" : isHovered ? "#4D0B0D" : "rgba(255, 255, 255, 0.94)";
    ctx.strokeStyle = isSelected ? "#EFE2BD" : "rgba(107, 20, 22, 0.35)";
    ctx.lineWidth = isSelected ? 1.8 : 1;
    roundRect(ctx, labelPos.x - pillW / 2, labelPos.y - pillH / 2, pillW, pillH, 11);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isSelected || isHovered ? "#FFFFFF" : "#6B1416";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(node.title, labelPos.x, labelPos.y + 0.5);
    ctx.restore();

    const xs = [...b, ...t, labelPos].map((p) => p.x);
    const ys = [...b, ...t, labelPos].map((p) => p.y);
    state.hitBoxes.push({
      id: node.id,
      minX: Math.min(...xs) - 10,
      maxX: Math.max(...xs) + 10,
      minY: Math.min(...ys) - 12,
      maxY: Math.max(...ys) + 8
    });
  }

  function drawTree(ctx, tx, ty, scale, cx, cy) {
    const base = project(tx, ty, 0, cx, cy);
    const top = project(tx, ty, 24 * scale, cx, cy);
    ctx.strokeStyle = "#5D4037";
    ctx.lineWidth = Math.max(2, 3 * scale * state.zoom);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(top.x, top.y);
    ctx.stroke();

    const r = 13 * scale * state.zoom;
    ctx.fillStyle = "#3E7B48";
    ctx.beginPath();
    ctx.arc(top.x, top.y - r * 0.25, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#569A5F";
    ctx.beginPath();
    ctx.arc(top.x - r * 0.25, top.y - r * 0.55, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }

  function render() {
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

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h * 0.54;

    const groundCorners = [
      project(-250, -190, 0, cx, cy),
      project(250, -190, 0, cx, cy),
      project(250, 190, 0, cx, cy),
      project(-250, 190, 0, cx, cy)
    ];
    const groundBottom = [
      project(-250, -190, -14, cx, cy),
      project(250, -190, -14, cx, cy),
      project(250, 190, -14, cx, cy),
      project(-250, 190, -14, cx, cy)
    ];

    drawPoly(ctx, [groundCorners[1], groundCorners[2], groundBottom[2], groundBottom[1]], "#8D7B68", null);
    drawPoly(ctx, [groundCorners[2], groundCorners[3], groundBottom[3], groundBottom[2]], "#A6937D", null);
    drawPoly(ctx, groundCorners, "#CBE2BE", "#98BA88", 1.5);

    // Stream (Sông Trà / Sông Trà Nô)
    const streamPts = [
      project(-245, 142, 0.5, cx, cy),
      project(-90, 165, 0.5, cx, cy),
      project(90, 138, 0.5, cx, cy),
      project(245, 164, 0.5, cx, cy),
      project(245, 186, 0.5, cx, cy),
      project(90, 160, 0.5, cx, cy),
      project(-90, 186, 0.5, cx, cy),
      project(-245, 166, 0.5, cx, cy)
    ];
    drawPoly(ctx, streamPts, "#8CCBE8", "#5FAFD6", 1);

    const waterLabelPos = project(0, 162, 2, cx, cy);
    ctx.fillStyle = "#195A7A";
    ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(state.waterLabel, waterLabelPos.x, waterLabelPos.y);

    if (state.hasPond) {
      const pondPts = [
        project(10, 48, 0.5, cx, cy),
        project(65, 48, 0.5, cx, cy),
        project(65, 88, 0.5, cx, cy),
        project(10, 88, 0.5, cx, cy)
      ];
      drawPoly(ctx, pondPts, "#93D2EE", "#589FC1", 1.2);
    }

    // Walking path connecting nodes
    if (state.nodes.length >= 2) {
      const trail = state.nodes.map((n) => project(n.x, n.y, 1, cx, cy));
      ctx.strokeStyle = "#DFD3BD";
      ctx.lineWidth = 8 * state.zoom;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      trail.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    }

    state.hitBoxes = [];
    const trees = [
      [-210, -145, 1.1], [-190, -40, 0.9], [-210, 45, 1.0], [-45, -150, 1.2],
      [35, -145, 1.05], [205, -145, 1.15], [205, -20, 1.0], [185, 75, 0.95],
      [-25, 120, 0.85], [125, 95, 1.05], [-95, -20, 0.9]
    ].map(([x, y, sc]) => ({
      kind: "tree",
      x,
      y,
      sc,
      depth: project(x, y, 0, cx, cy).depth
    }));

    const buildings = state.nodes.map((node) => ({
      kind: "building",
      node,
      depth: project(node.x, node.y, 0, cx, cy).depth
    }));

    [...trees, ...buildings]
      .sort((a, b) => a.depth - b.depth)
      .forEach((item) => {
        if (item.kind === "tree") {
          drawTree(ctx, item.x, item.y, item.sc, cx, cy);
        } else {
          drawBuilding(
            ctx,
            item.node,
            cx,
            cy,
            item.node.id === state.selectedId,
            item.node.id === state.hoveredId
          );
        }
      });

    ctx.restore();
  }

  function tick() {
    if (state.autoOrbit && !state.dragging) {
      state.yaw += 0.004;
      render();
    }
    state.rafId = requestAnimationFrame(tick);
  }

  function pickAt(clientX, clientY) {
    const rect = state.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    for (let i = state.hitBoxes.length - 1; i >= 0; i--) {
      const box = state.hitBoxes[i];
      if (x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY) {
        return box.id;
      }
    }
    return null;
  }

  function setModel(modelObj) {
    if (!modelObj) return;
    state.nodes = modelObj.nodes || [];
    state.hasPond = modelObj.hasPond !== false;
    state.waterLabel = modelObj.waterLabel || "Dòng suối";
    state.selectedId = state.nodes[0]?.id || null;
    state.hoveredId = null;
    render();
    const initial = state.nodes.find((n) => n.id === state.selectedId);
    if (initial && state.onSelect) state.onSelect(initial);
  }

  function mount(canvasEl, modelObj, onSelect) {
    unmount();
    if (!canvasEl) return;
    state.canvas = canvasEl;
    state.ctx = canvasEl.getContext("2d");
    state.onSelect = onSelect;
    setModel(modelObj);

    let moved = false;

    const onDown = (e) => {
      const pt = e.touches ? e.touches[0] : e;
      state.dragging = true;
      moved = false;
      state.lastX = pt.clientX;
      state.lastY = pt.clientY;
    };

    const onMove = (e) => {
      const pt = e.touches ? e.touches[0] : e;
      if (state.dragging) {
        const dx = pt.clientX - state.lastX;
        const dy = pt.clientY - state.lastY;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
        state.yaw += dx * 0.008;
        state.pitch = Math.min(0.9, Math.max(0.35, state.pitch + dy * 0.004));
        state.lastX = pt.clientX;
        state.lastY = pt.clientY;
        render();
      } else if (!e.touches) {
        const hit = pickAt(pt.clientX, pt.clientY);
        if (hit !== state.hoveredId) {
          state.hoveredId = hit;
          state.canvas.style.cursor = hit ? "pointer" : "grab";
          render();
        }
      }
    };

    const onUp = (e) => {
      if (state.dragging && !moved && !e.touches) {
        const hit = pickAt(e.clientX, e.clientY);
        if (hit) {
          state.selectedId = hit;
          render();
          if (state.onSelect) {
            const node = state.nodes.find((n) => n.id === hit);
            if (node) state.onSelect(node);
          }
        }
      }
      state.dragging = false;
    };

    const onWheel = (e) => {
      e.preventDefault();
      state.zoom = Math.min(1.6, Math.max(0.68, state.zoom - e.deltaY * 0.001));
      render();
    };

    canvasEl.addEventListener("mousedown", onDown);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    canvasEl.addEventListener("touchstart", onDown, { passive: true });
    canvasEl.addEventListener("touchmove", onMove, { passive: true });
    canvasEl.addEventListener("touchend", onUp);
    canvasEl.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", render);

    state._cleanup = () => {
      canvasEl.removeEventListener("mousedown", onDown);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      canvasEl.removeEventListener("touchstart", onDown);
      canvasEl.removeEventListener("touchmove", onMove);
      canvasEl.removeEventListener("touchend", onUp);
      canvasEl.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", render);
    };

    state.rafId = requestAnimationFrame(tick);
  }

  function unmount() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    state.rafId = null;
    if (state._cleanup) state._cleanup();
    state._cleanup = null;
    state.canvas = null;
  }

  function resetView() {
    state.yaw = -0.62;
    state.pitch = 0.62;
    state.zoom = 1.05;
    render();
  }

  function toggleAutoOrbit() {
    state.autoOrbit = !state.autoOrbit;
    return state.autoOrbit;
  }

  function zoomBy(delta) {
    state.zoom = Math.min(1.6, Math.max(0.68, state.zoom + delta));
    render();
  }

  return { mount, unmount, setModel, resetView, toggleAutoOrbit, zoomBy };
})();
