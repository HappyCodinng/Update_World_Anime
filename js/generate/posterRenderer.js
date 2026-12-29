/* Canvas poster renderer for the Generate Birthday workflow.
 *
 * Supports two config shapes:
 *   1. Layer-based (version 1): { version, canvas, layers[] }
 *   2. Legacy flat: { dimensions, portraitPosition, textColor, typography,
 *      decorations, background, brandLogo }  -> adapted to layer-based.
 *
 * The SAME renderer is used for on-screen preview and PNG export so results are
 * consistent. Preview uses a scaled 2D context; export renders at full resolution
 * (with an optional device scale factor) and encodes via canvas.toBlob.
 *
 * Fonts must be loaded before rendering (call `await ensureFonts()`), and images
 * must be loaded before export (preload happens inside render()). Failed images
 * are skipped gracefully (placeholder box) instead of aborting.
 */

import { API_BASE } from "../utils/auth.js";

export const DEFAULT_CANVAS = { width: 1080, height: 1350 };

const ANCHOR = { START: 0, CENTER: 1, END: 2 };

/* ------------------------------------------------------------------ */
/* Config adaptation (legacy flat -> layer-based)                      */
/* ------------------------------------------------------------------ */

function anchorFromText(align) {
  if (align === "left") return ANCHOR.START;
  if (align === "right") return ANCHOR.END;
  return ANCHOR.CENTER;
}

function colorForTextColor(textColor) {
  switch (textColor) {
    case "Gold":
      return { name: "#FFF6DB", date: "#F2D98A", sub: "#F7E3A6" };
    case "White":
      return { name: "#FFFFFF", date: "#E3EFE8", sub: "#DCEAE2" };
    default:
      return { name: "#F3FAF6", date: "#A9DDB4", sub: "#D7E6DD" };
  }
}

function fontFamilyFromTypography(typography) {
  if (/poppins/i.test(typography || "")) {
    return /semibold|600/i.test(typography) ? { family: "Poppins", weight: 600 } : { family: "Poppins", weight: 700 };
  }
  return { family: "Inter", weight: 700 };
}

export function adaptLegacyConfig(cfg, base = DEFAULT_CANVAS) {
  const c = cfg || {};
  const W = base.width;
  const H = base.height;
  const colors = colorForTextColor(c.textColor);
  const font = fontFamilyFromTypography(c.typography);

  const isLeft = c.portraitPosition === "Left";
  const photoCx = isLeft ? Math.round(W * 0.30) : Math.round(W * 0.5);
  const textAnchorX = isLeft ? Math.round(W * 0.62) : Math.round(W * 0.5);
  const textAlign = isLeft ? "left" : "center";

  const isSolid = c.background === "Dark Solid";
  const decor = c.decorations || "Soft Glow";
  const decorType = /none|minimal/i.test(decor) ? "none" : "glow";

  const brandRight = !/left/i.test(c.brandLogo || "");

  const layers = [];
  if (decorType === "glow") {
    layers.push({
      id: "decor",
      type: "decoration",
      shape: "glow",
      x: photoCx,
      y: Math.round(H * 0.30),
      w: Math.round(W * 0.78),
      h: Math.round(W * 0.78),
      color: "#4caf50",
      opacity: 0.22,
      anchor: "center"
    });
  }
  layers.push({
    id: "photo",
    type: "photo",
    source: "auto",
    x: photoCx,
    y: Math.round(H * 0.30),
    w: 380,
    h: 380,
    shape: "circle",
    fit: "cover",
    border: { width: 8, color: "#7ED286" },
    anchor: "center"
  });
  layers.push({
    id: "name",
    type: "text",
    text: "{{name}}",
    x: textAnchorX,
    y: Math.round(H * 0.63),
    w: Math.round(W * 0.82),
    align: textAlign,
    anchor: textAlign === "left" ? "left" : "center",
    font: { family: font.family, weight: font.weight, size: 72 },
    color: colors.name,
    lineHeight: 84,
    maxLines: 2
  });
  layers.push({
    id: "sub",
    type: "text",
    text: "{{anime_name}}",
    x: textAnchorX,
    y: Math.round(H * 0.74),
    w: Math.round(W * 0.82),
    align: textAlign,
    anchor: textAlign === "left" ? "left" : "center",
    font: { family: "Inter", weight: 400, size: 34 },
    color: colors.sub,
    lineHeight: 40,
    maxLines: 1
  });
  layers.push({
    id: "date",
    type: "text",
    text: "{{birthday}}",
    x: textAnchorX,
    y: Math.round(H * 0.79),
    w: Math.round(W * 0.82),
    align: textAlign,
    anchor: textAlign === "left" ? "left" : "center",
    font: { family: "Inter", weight: 600, size: 30 },
    color: colors.date,
    lineHeight: 36,
    maxLines: 1
  });
  layers.push({
    id: "brand",
    type: "image",
    source: "brand_logo_url",
    x: brandRight ? Math.round(W * 0.86) : Math.round(W * 0.14),
    y: Math.round(H * 0.92),
    w: 96,
    h: 96,
    opacity: 1,
    anchor: "center",
    optional: true
  });

  return {
    version: cfg.design ? 2 : 1,
    design: cfg.design || null,
    canvas: {
      width: W,
      height: H,
      background: isSolid
        ? { type: "solid", color: "#13271c" }
        : {
            type: "gradient",
            gradient: { from: "#1a3d2a", mid: "#102219", to: "#0b1712", angle: 90 }
          }
    },
    layers
  };
}

/** Normalize any stored config into the layer-based shape. */
export function normalizeConfig(rawConfig, base = DEFAULT_CANVAS) {
  const cfg = rawConfig || {};
  if (Array.isArray(cfg.layers) && cfg.canvas) {
    // Already layer-based; fill defaults.
    return {
      version: cfg.design ? 2 : (cfg.version || 1),
      design: cfg.design || null,
      canvas: {
        width: cfg.canvas.width || base.width,
        height: cfg.canvas.height || base.height,
        background: cfg.canvas.background || { type: "gradient", gradient: { from: "#1a3d2a", to: "#0b1712", angle: 90 } }
      },
      layers: cfg.layers
    };
  }
  return adaptLegacyConfig(cfg, base);
}

/* ------------------------------------------------------------------ */
/* Placeholder-aware text resolution                                   */
/* ------------------------------------------------------------------ */

function resolveTemplateText(text, data) {
  if (text === null || text === undefined) return "";
  // Reuse the same canonical + legacy replacement as captions (in-memory only).
  let out = String(text).replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, k) => {
    const v = data[k];
    return v === null || v === undefined ? "" : String(v);
  });
  const legacy = {
    "{character_name}": "name",
    "{anime_title}": "anime_name",
    "{birthday_date}": "birthday",
    "{seiyuu_name}": "seiyuu_name",
    "{notable_roles}": "notable_roles"
  };
  for (const [tok, key] of Object.entries(legacy)) {
    if (out.includes(tok)) out = out.split(tok).join(data[key] == null ? "" : String(data[key]));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Asset loading                                                       */
/* ------------------------------------------------------------------ */

const imageCache = new Map();

const CDN_IMAGE_HOST = "cdn.updateworldanime.my.id";

function proxiedImageSrc(src) {
  try {
    const url = new URL(src, window.location.href);
    if (url.hostname === CDN_IMAGE_HOST) {
      return `${API_BASE}/api/images/proxy?url=${encodeURIComponent(url.toString())}`;
    }
  } catch (_) {}
  return src;
}

export function loadImage(src) {
  if (!src) return Promise.resolve(null);
  if (imageCache.has(src)) return imageCache.get(src);
  const effectiveSrc = proxiedImageSrc(src);
  const p = new Promise((resolve) => {
    const img = new Image();
    // Cross-origin images: request CORS so the canvas is not tainted on export.
    // Project CDN images are routed through the backend image proxy, whose
    // CORS headers match this origin, so local and production exports both work.
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null); // graceful failure -> skip image
    img.src = effectiveSrc;
  });
  imageCache.set(src, p);
  return p;
}

/* ------------------------------------------------------------------ */
/* Font loading                                                        */
/* ------------------------------------------------------------------ */

let fontsPromise = null;
export function ensureFonts() {
  if (fontsPromise) return fontsPromise;
  fontsPromise = (async () => {
    if (typeof document === "undefined" || !document.fonts || !document.fonts.load) return;
    const specs = [
      "700 72px Poppins",
      "600 72px Poppins",
      "700 34px Inter",
      "400 34px Inter",
      "600 30px Inter"
    ];
    try {
      await Promise.all(specs.map((s) => document.fonts.load(s).catch(() => {})));
      if (document.fonts.ready) await document.fonts.ready;
    } catch (_) {}
  })();
  return fontsPromise;
}

/* ------------------------------------------------------------------ */
/* Drawing helpers                                                     */
/* ------------------------------------------------------------------ */

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawBackground(ctx, canvas, bg) {
  const W = canvas.width;
  const H = canvas.height;
  const b = bg || {};
  if (b.type === "solid") {
    ctx.fillStyle = b.color || "#13271c";
    ctx.fillRect(0, 0, W, H);
    return;
  }
  if (b.type === "image") {
    // image filled asynchronously by caller; draw fallback gradient first
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#1a3d2a");
    g.addColorStop(1, "#0b1712");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    return;
  }
  // gradient (default)
  const grad = b.gradient || {};
  const angle = typeof grad.angle === "number" ? grad.angle : 90;
  const rad = (angle * Math.PI) / 180;
  const x2 = Math.cos(rad) * W;
  const y2 = Math.sin(rad) * H;
  const g = ctx.createLinearGradient(0, 0, x2, y2);
  g.addColorStop(0, grad.from || "#1a3d2a");
  if (grad.mid) g.addColorStop(0.55, grad.mid);
  g.addColorStop(1, grad.to || "#0b1712");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawCoverImage(ctx, img, x, y, w, h) {
  // draw image covering the target rect (center-crop)
  const iw = img.width || img.naturalWidth;
  const ih = img.height || img.naturalHeight;
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

/* ------------------------------------------------------------------ */
/* Editable design config (version 2)                                  */
/* ------------------------------------------------------------------ */

const TIKTOK_GLYPH_PATH = "M14 3v10.2a3.7 3.7 0 1 1-3-3.6V6.4a6.9 6.9 0 1 0 6.8V8a8.3 8.3 0 0 0 3.8 1.2V6a5.1 5.1 0 0 1-3.8-3H14Z";

function designNum(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function drawCoverImageTop(ctx, img, x, y, w, h) {
  // Cover-crop anchored to the top so heads near the top of the source
  // photo are not cut off by the frame.
  const iw = img.width || img.naturalWidth;
  const ih = img.height || img.naturalHeight;
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dx = x + (w - dw) / 2;
  ctx.drawImage(img, dx, y, dw, ih * scale);
}

function drawContainImage(ctx, img, x, y, w, h) {
  const iw = img.width || img.naturalWidth;
  const ih = img.height || img.naturalHeight;
  if (!iw || !ih || !w || !h) return;
  const scale = Math.min(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function drawDesignText(ctx, cfg, text) {
  if (!cfg || cfg.visible === false || !text) return;
  let size = designNum(cfg.fontSize, 40);
  if (cfg.maxFontSize) size = Math.min(size, designNum(cfg.maxFontSize, size));
  const fontFor = (s) => `${cfg.fontWeight || 600} ${s}px ${cfg.fontFamily || "Poppins"}, Arial, sans-serif`;
  ctx.save();
  ctx.font = fontFor(size);
  try { ctx.letterSpacing = `${designNum(cfg.letterSpacing, 0)}px`; } catch (_) {}
  // Auto-fit: shrink the text proportionally when it would exceed the
  // allowed width, so enlarging a size setting (or a long name) can never
  // push the text outside its area and break the layout.
  const maxW = designNum(cfg.maxWidth, 0);
  if (maxW > 0) {
    const w = ctx.measureText(String(text)).width;
    if (w > maxW) {
      size = Math.max(10, (size * maxW) / w);
      ctx.font = fontFor(size);
    }
  }
  ctx.fillStyle = cfg.color || "#FFFFFF";
  ctx.textBaseline = "top";
  ctx.textAlign = cfg.align === "left" ? "left" : cfg.align === "right" ? "right" : "center";
  ctx.fillText(String(text), designNum(cfg.x, 540), designNum(cfg.y, 0));
  ctx.restore();
}

/* Seiyuu notable-roles layout (reference: "template birthday Seiyuu 01").
 * Big seiyuu photo + name pill on the left; role cards (photo + character
 * pill + anime pill) fill the remaining area. When fewer roles than the
 * 16 reference slots are available, the grid rebalances (fewer columns,
 * larger cards, centered) instead of leaving empty slots. */
function drawPillText(ctx, x, y, w, h, text, opts = {}) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, h / 2);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, opts.from || "rgba(150,160,155,0.62)");
  grad.addColorStop(1, opts.to || "rgba(70,85,82,0.72)");
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = opts.border || "rgba(8,14,16,0.9)";
  ctx.stroke();
  let size = opts.fontSize || Math.round(h * 0.5);
  ctx.font = `700 ${size}px Poppins, Arial, sans-serif`;
  const maxW = w - 18;
  const tw = ctx.measureText(String(text)).width;
  if (tw > maxW) {
    size = Math.max(9, Math.floor((size * maxW) / tw));
    ctx.font = `700 ${size}px Poppins, Arial, sans-serif`;
  }
  ctx.fillStyle = opts.color || "#FFFFFF";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(text), x + w / 2, y + h / 2 + size * 0.04);
  ctx.restore();
}

function drawRoundedPhoto(ctx, img, x, y, w, h, radius, opts = {}) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();
  if (img) {
    if (opts.fit === "contain") drawContainImage(ctx, img, x, y, w, h);
    else drawCoverImageTop(ctx, img, x, y, w, h);
  }
  else {
    ctx.fillStyle = "#20392b";
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(8,14,16,0.55)";
  ctx.stroke();
  ctx.restore();
}

async function drawSeiyuuLayout(ctx, d, data, photoImg, panel) {
  const { mx, my, mw, mh } = panel;
  let roles = (Array.isArray(data.roles) ? data.roles : [])
    .filter((r) => r && (r.name || r.photo_url))
    .slice(0, 16);
  if (!roles.length && data.notable_roles) {
    roles = String(data.notable_roles).split(",").map((s) => s.trim()).filter(Boolean)
      .map((name) => ({ name, anime_name: "", photo_url: "" }));
  }
  const roleImgs = await Promise.all(roles.map((r) => loadImage(r.photo_url || "")));

  const hbY = designNum(d.happyBirthdayText?.y, 252);
  const hbSize = designNum(d.happyBirthdayText?.fontSize, 64);
  const bodyTop = hbY + hbSize + 28;
  const bodyBottom = my + mh - 40;
  const innerX = mx + 40;
  const innerW = mw - 80;
  const gap = 16;
  const pillHMain = 54;

  const nameStyle = d.nameText || {};
  const nameOffX = designNum(nameStyle.x, 540) - 540;
  const nameOffY = designNum(nameStyle.y, 1092) - 1092;
  const drawMain = (x, y, w, h) => {
    drawRoundedPhoto(ctx, photoImg, x, y, w, h, 14, { fit: d.photo?.fit });
    const pillY = y + h + 14 + nameOffY;
    drawPillText(ctx, x + nameOffX, pillY, w, pillHMain, data.name || "", {
      fontSize: Math.min(designNum(nameStyle.fontSize, 44), 44),
      color: nameStyle.color || "#FFFFFF",
      from: "rgba(70,125,135,0.88)",
      to: "rgba(35,75,90,0.88)"
    });
    return pillY + pillHMain;
  };

  const layoutGrid = (count, zoneX, zoneY, zoneW, zoneH, maxCols) => {
    if (count <= 0) return [];
    let best = null;
    for (let cols = 1; cols <= maxCols; cols++) {
      const rows = Math.ceil(count / cols);
      let cellW = (zoneW - (cols - 1) * gap) / cols;
      let pillH = Math.min(40, Math.max(26, cellW * 0.19));
      let photoH = cellW * 0.95;
      let cellTotal = photoH + 6 + pillH + 6 + pillH;
      let totalH = rows * cellTotal + (rows - 1) * gap;
      if (totalH > zoneH) {
        const s = zoneH / totalH;
        cellW *= s;
        photoH *= s;
        pillH = Math.min(40, Math.max(24, pillH * s));
        cellTotal = photoH + 6 + pillH + 6 + pillH;
        totalH = rows * cellTotal + (rows - 1) * gap;
      }
      const totalW = cols * cellW + (cols - 1) * gap;
      const fill = (totalW * totalH) / (zoneW * zoneH);
      if (!best || fill > best.fill) best = { cols, rows, cellW, photoH, pillH, cellTotal, totalH, fill };
    }
    const startY = zoneY + (zoneH - best.totalH) / 2;
    const cells = [];
    for (let i = 0; i < count; i++) {
      const r = Math.floor(i / best.cols);
      const c = i % best.cols;
      const inRow = r === best.rows - 1 ? count - r * best.cols : best.cols;
      const rowW = inRow * best.cellW + (inRow - 1) * gap;
      cells.push({
        x: zoneX + (zoneW - rowW) / 2 + c * (best.cellW + gap),
        y: startY + r * (best.cellTotal + gap),
        w: best.cellW,
        photoH: best.photoH,
        pillH: best.pillH
      });
    }
    return cells;
  };

  const drawCard = (img, cell, role) => {
    drawRoundedPhoto(ctx, img, cell.x, cell.y, cell.w, cell.photoH, 10);
    const py1 = cell.y + cell.photoH + 6;
    drawPillText(ctx, cell.x, py1, cell.w, cell.pillH, role.name || "");
    drawPillText(ctx, cell.x, py1 + cell.pillH + 6, cell.w, cell.pillH, role.anime_name || "");
  };

  const n = roles.length;
  // The main seiyuu photo always keeps a 1:1 (square) ratio, matching the
  // reference, regardless of how many notable roles there are.
  if (n === 0) {
    const size = 520;
    const blockH = size + 14 + pillHMain;
    const y = bodyTop + Math.max(0, (bodyBottom - bodyTop - blockH) / 2);
    drawMain((1080 - size) / 2, y, size, size);
    return;
  }

  if (n <= 6) {
    const mainSize = 400;
    const blockH = mainSize + 14 + pillHMain;
    const blockY = bodyTop + Math.max(0, (bodyBottom - bodyTop - blockH) / 2);
    drawMain(innerX, blockY, mainSize, mainSize);
    const zoneX = innerX + mainSize + 24;
    const cells = layoutGrid(n, zoneX, blockY, innerX + innerW - zoneX, blockH, 3);
    cells.forEach((cell, i) => drawCard(roleImgs[i], cell, roles[i]));
    return;
  }

  const mainW = 384;
  const mainBottom = drawMain(innerX, bodyTop, mainW, mainW);
  const zoneX = innerX + mainW + 24;
  const topCells = layoutGrid(6, zoneX, bodyTop, innerX + innerW - zoneX, mainBottom - bodyTop, 3);
  topCells.forEach((cell, i) => drawCard(roleImgs[i], cell, roles[i]));
  const rest = roles.slice(6);
  const botY = mainBottom + 28;
  const botCells = layoutGrid(rest.length, innerX, botY, innerW, bodyBottom - botY, 5);
  botCells.forEach((cell, i) => drawCard(roleImgs[6 + i], cell, rest[i]));
}

async function renderDesignPoster(ctx, cfgRaw, opts, cfg) {
  const d = cfgRaw.design || {};
  const W = cfg.canvas.width;
  const H = cfg.canvas.height;
  const data = opts.data || {};
  const bg = d.background || {};
  const main = bg.main || {};
  const sec = d.section2 || {};

  const [bgImg, photoImg, uwaImg, tiktokImg] = await Promise.all([
    loadImage(opts.backgroundUrl || bg.image || ""),
    loadImage(opts.photoUrl || ""),
    loadImage(opts.brandLogoUrl || d.logoUwa?.image || ""),
    loadImage(d.logoTiktok?.image || "")
  ]);

  // Layer 1: blurred full-canvas background from the same image.
  drawBackground(ctx, { width: W, height: H }, cfg.canvas.background);
  if (bgImg) {
    ctx.save();
    try {
      ctx.filter = `blur(${designNum(bg.blur, 18)}px) brightness(${designNum(bg.brightness, 0.72)}) saturate(1.15)`;
    } catch (_) {}
    drawCoverImage(ctx, bgImg, -32, -32, W + 64, H + 64);
    ctx.restore();
    ctx.fillStyle = `rgba(6, 18, 12, ${designNum(bg.overlay, 0.35)})`;
    ctx.fillRect(0, 0, W, H);
  }

  // Layer 2: main background panel with outline.
  const mx = designNum(main.x, 62), my = designNum(main.y, 40);
  const mw = designNum(main.w, W - 124), mh = designNum(main.h, 1270);
  const mr = designNum(main.radius, 6);
  if (bgImg) {
    ctx.save();
    roundRectPath(ctx, mx, my, mw, mh, mr);
    ctx.clip();
    drawCoverImage(ctx, bgImg, mx, my, mw, mh);
    ctx.restore();
  }
  const ow = designNum(main.outlineWidth, 3);
  if (ow > 0) {
    ctx.save();
    roundRectPath(ctx, mx, my, mw, mh, mr);
    ctx.lineWidth = ow;
    ctx.strokeStyle = main.outlineColor || "#FFFFFF";
    ctx.stroke();
    ctx.restore();
  }

  const isSeiyuuLayout = d.layout === "seiyuu-roles";

  // Section 2 background + divider (inside the main panel bounds).
  const secY = designNum(sec.y, 1068);
  const secBottom = my + mh;
  if (!isSeiyuuLayout && secBottom > secY) {
    ctx.save();
    roundRectPath(ctx, mx, my, mw, mh, mr);
    ctx.clip();
    ctx.globalAlpha = designNum(sec.opacity, 0.94);
    // gradientDistance: % of the section height the gradient spans (100 = full height, like before).
    const gradDist = Math.min(1, Math.max(0.05, designNum(sec.gradientDistance, 100) / 100));
    const secGrad = ctx.createLinearGradient(0, secY, 0, secY + (secBottom - secY) * gradDist);
    secGrad.addColorStop(0, sec.bgFrom || "#2E6E96");
    secGrad.addColorStop(1, sec.bgTo || "#A99B83");
    ctx.fillStyle = secGrad;
    ctx.fillRect(mx, secY, mw, secBottom - secY);
    const divW = designNum(sec.dividerWidth, 3);
    if (divW > 0) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = sec.dividerColor || "#EAF6EE";
      ctx.fillRect(mx, secY - divW / 2, mw, divW);
    }
    ctx.restore();
  }

  // Logos.
  const uwa = d.logoUwa || {};
  if (uwa.visible !== false && uwaImg) {
    drawContainImage(ctx, uwaImg, designNum(uwa.x, 134), designNum(uwa.y, 36), designNum(uwa.w, 132), designNum(uwa.h, 132));
  }
  const tt = d.logoTiktok || {};
  if (tt.visible !== false) {
    const tx = designNum(tt.x, 820), ty = designNum(tt.y, 36), tw = designNum(tt.w, 120), th = designNum(tt.h, 120);
    if (tiktokImg) {
      drawContainImage(ctx, tiktokImg, tx, ty, tw, th);
    } else {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.scale(tw / 24, th / 24);
      ctx.fillStyle = tt.color || "#FFFFFF";
      ctx.fill(new Path2D(TIKTOK_GLYPH_PATH));
      ctx.restore();
    }
  }

  // Brand captions under the corner logos (as in the reference layout).
  const bt = d.brandText || {};
  if (bt.visible !== false && bt.text) {
    const btFont = { fontFamily: bt.fontFamily || "Inter", fontSize: designNum(bt.fontSize, 26), fontWeight: bt.fontWeight || 600, color: bt.color || "#FFFFFF", letterSpacing: designNum(bt.letterSpacing, 0), maxWidth: 300 };
    // Each caption is centered horizontally under its logo.
    const uwaCx = designNum(uwa.x, 134) + designNum(uwa.w, 132) / 2;
    const ttCx = designNum(tt.x, 820) + designNum(tt.w, 120) / 2;
    drawDesignText(ctx, { ...btFont, x: uwaCx, y: designNum(uwa.y, 36) + designNum(uwa.h, 132) + 10, align: "center" }, bt.text);
    drawDesignText(ctx, { ...btFont, x: ttCx, y: designNum(tt.y, 36) + designNum(tt.h, 120) + 10, align: "center" }, bt.text);
  }

  // Header texts.
  drawDesignText(ctx, { ...d.dateText, maxWidth: mw - 120 }, data.birthday || "");
  drawDesignText(ctx, { ...d.happyBirthdayText, maxWidth: mw - 120 }, d.happyBirthdayText?.text || "HAPPY BIRTHDAY!!");

  // Seiyuu notable-roles layout replaces the single-photo + info layout.
  if (isSeiyuuLayout) {
    await drawSeiyuuLayout(ctx, d, data, photoImg, { mx, my, mw, mh });
    return;
  }

  // Photo (source image stays whole with contain, or cover per config).
  const ph = d.photo || {};
  if (photoImg) {
    const px = designNum(ph.x, 240), py = designNum(ph.y, 364);
    const pw = designNum(ph.w, 600), phh = designNum(ph.h, 606);
    const pr = designNum(ph.radius, 24);
    ctx.save();
    roundRectPath(ctx, px, py, pw, phh, pr);
    ctx.clip();
    if (ph.fit === "contain") drawContainImage(ctx, photoImg, px, py, pw, phh);
    else drawCoverImageTop(ctx, photoImg, px, py, pw, phh);
    ctx.restore();
    const bw = designNum(ph.borderWidth, 3);
    if (bw > 0) {
      ctx.save();
      roundRectPath(ctx, px, py, pw, phh, pr);
      ctx.lineWidth = bw;
      ctx.strokeStyle = ph.borderColor || "#FFFFFF";
      ctx.stroke();
      ctx.restore();
    }
    // Decorative offset frame with dot accents (as in the reference layout).
    const frameOffset = designNum(ph.frameOffset, 18);
    if (frameOffset > 0) {
      const fx = px - frameOffset, fy = py - frameOffset;
      const fw = pw + frameOffset * 2, fh = phh + frameOffset * 2;
      const fr = pr + frameOffset;
      ctx.save();
      roundRectPath(ctx, fx, fy, fw, fh, fr);
      ctx.lineWidth = 2;
      ctx.strokeStyle = ph.borderColor || "#FFFFFF";
      ctx.stroke();
      ctx.fillStyle = ph.borderColor || "#FFFFFF";
      const dotR = 9;
      const dots = [
        [fx + fr, fy], [fx + fw - fr, fy], [fx + fw - fr, fy + fh], [fx + fr, fy + fh],
        [fx + fw / 2, fy], [fx + fw / 2, fy + fh], [fx, fy + fh / 2], [fx + fw, fy + fh / 2]
      ];
      for (const [dx, dy] of dots) {
        ctx.beginPath();
        ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Information section texts.
  drawDesignText(ctx, { ...d.nameText, maxWidth: mw - 96, maxFontSize: 96 }, data.name || "");
  const cvLabel = d.cvText?.label || "CV";
  const cvValue = (data.seiyuu_name && data.seiyuu_name !== data.name)
    ? `${cvLabel}: ${data.seiyuu_name}`
    : (data.notable_roles ? `${cvLabel}: ${data.notable_roles}` : "");
  drawDesignText(ctx, { ...d.cvText, maxWidth: mw - 96, maxFontSize: 60 }, cvValue);
  const animeLabel = d.animeText?.label;
  const animeValue = data.anime_name || "";
  const animeText = animeValue ? (animeLabel ? `${animeLabel} ${animeValue}` : animeValue) : "";
  drawDesignText(ctx, { ...d.animeText, maxWidth: mw - 96, maxFontSize: 50 }, animeText);
}

function resolveAnchor(layer) {
  const a = layer.anchor;
  if (a === "left" || a === "top") return { ax: 0, ay: 0 };
  if (a === "right" || a === "bottom") return { ax: 1, ay: 1 };
  if (a === "center" || a === undefined || a === null) {
    // text layers default to their align for x; others center
    if (layer.type === "text") {
      return { ax: 0.5, ay: 0.5 };
    }
    return { ax: 0.5, ay: 0.5 };
  }
  return { ax: 0.5, ay: 0.5 };
}

function boxTopLeft(layer) {
  const w = layer.w || 0;
  const h = layer.h || 0;
  const { ax, ay } = resolveAnchor(layer);
  return { left: (layer.x || 0) - ax * w, top: (layer.y || 0) - ay * h, w, h };
}

function drawDecoration(ctx, layer) {
  const { left, top, w, h } = boxTopLeft(layer);
  const shape = layer.shape || "glow";
  ctx.save();
  ctx.globalAlpha = typeof layer.opacity === "number" ? layer.opacity : 1;
  if (shape === "glow") {
    const cx = left + w / 2;
    const cy = top + h / 2;
    const r = Math.max(w, h) / 2;
    const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    g.addColorStop(0, layer.color || "#4caf50");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === "rect") {
    ctx.fillStyle = layer.color || "#4caf50";
    ctx.fillRect(left, top, w, h);
  } else if (shape === "circles") {
    ctx.fillStyle = layer.color || "#4caf50";
    ctx.beginPath();
    ctx.arc(left + w / 2, top + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPhoto(ctx, layer, img) {
  const { left, top, w, h } = boxTopLeft(layer);
  const shape = layer.shape || "circle";
  const border = layer.border || null;
  ctx.save();
  ctx.globalAlpha = typeof layer.opacity === "number" ? layer.opacity : 1;

  const drawShapePath = (x, y, ww, hh) => {
    if (shape === "circle") {
      ctx.beginPath();
      ctx.arc(x + ww / 2, y + hh / 2, Math.min(ww, hh) / 2, 0, Math.PI * 2);
    } else if (shape === "rounded") {
      roundRectPath(ctx, x, y, ww, hh, Math.min(ww, hh) * 0.12);
    } else {
      ctx.beginPath();
      ctx.rect(x, y, ww, hh);
    }
  };

  // clip + image (or placeholder)
  ctx.save();
  drawShapePath(left, top, w, h);
  ctx.closePath();
  ctx.clip();
  if (img) {
    drawCoverImage(ctx, img, left, top, w, h);
  } else {
    ctx.fillStyle = "#20392b";
    ctx.fillRect(left, top, w, h);
  }
  ctx.restore();

  // border ring
  if (border && border.width) {
    ctx.lineWidth = border.width;
    ctx.strokeStyle = border.color || "#7ED286";
    drawShapePath(left, top, w, h);
    ctx.stroke();
  }
  ctx.restore();
}

function drawImageLayer(ctx, layer, img) {
  const { left, top, w, h } = boxTopLeft(layer);
  ctx.save();
  ctx.globalAlpha = typeof layer.opacity === "number" ? layer.opacity : 1;
  if (img) {
    // preserve aspect ratio, contain within box
    const iw = img.width || img.naturalWidth;
    const ih = img.height || img.naturalHeight;
    if (iw && ih) {
      const scale = Math.min(w / iw, h / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(img, left + (w - dw) / 2, top + (h - dh) / 2, dw, dh);
    }
  }
  // if no image and not optional -> nothing (skip)
  ctx.restore();
}

function wrapLines(ctx, text, maxWidth, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (maxLines && lines.length === maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (line && (!maxLines || lines.length < maxLines)) lines.push(line);
  return lines.slice(0, maxLines || lines.length);
}

function drawText(ctx, layer, data) {
  const text = resolveTemplateText(layer.text, data);
  if (!text) return;
  const w = layer.w || DEFAULT_CANVAS.width;
  const align = layer.align || "center";
  const f = layer.font || {};
  const size = f.size || 32;
  const weight = f.weight || 400;
  const family = f.family || "Inter";
  const lineHeight = layer.lineHeight || Math.round(size * 1.2);
  const maxLines = layer.maxLines || 0;

  // x anchor point depends on align when anchor not explicitly set
  let anchorX = layer.x || 0;
  if (layer.anchor === undefined || layer.anchor === null) {
    anchorX = layer.x || 0;
  }
  // Determine the drawing box based on align within width `w`.
  let boxLeft;
  if (align === "left") boxLeft = anchorX;
  else if (align === "right") boxLeft = anchorX - w;
  else boxLeft = anchorX - w / 2;

  ctx.save();
  ctx.globalAlpha = typeof layer.opacity === "number" ? layer.opacity : 1;
  ctx.font = `${weight} ${size}px ${family}, Arial, sans-serif`;
  ctx.fillStyle = layer.color || "#FFFFFF";
  ctx.textBaseline = "top";
  ctx.textAlign = align === "left" ? "left" : align === "right" ? "right" : "center";

  const lines = wrapLines(ctx, text, w, maxLines);
  const startY = (layer.y || 0) - ((lines.length - 1) * lineHeight) / 2;

  let tx;
  if (align === "left") tx = boxLeft;
  else if (align === "right") tx = boxLeft + w;
  else tx = boxLeft + w / 2;

  lines.forEach((ln, i) => {
    ctx.fillText(ln, tx, startY + i * lineHeight);
  });
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Public: render                                                      */
/* ------------------------------------------------------------------ */

/**
 * Render a poster config onto a canvas 2D context.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} cfgRaw  config (layer-based or legacy flat)
 * @param {object} opts { data, photoUrl, backgroundUrl, brandLogoUrl, canvas }
 * @returns {Promise<void>}
 */
export async function renderPoster(ctx, cfgRaw, opts = {}) {
  const base = opts.canvas || DEFAULT_CANVAS;
  const cfg = normalizeConfig(cfgRaw, base);
  if (cfgRaw && cfgRaw.design) {
    await renderDesignPoster(ctx, cfgRaw, opts, cfg);
    return;
  }
  const W = cfg.canvas.width;
  const H = cfg.canvas.height;
  const data = opts.data || {};

  // 1. background
  drawBackground(ctx, { width: W, height: H }, cfg.canvas.background);

  // optional background image
  const bg = cfg.canvas.background || {};
  if (bg.type === "image" && bg.image_url) {
    const img = await loadImage(bg.image_url);
    if (img) drawCoverImage(ctx, img, 0, 0, W, H);
  }

  // 2. preload all needed images (photo/brand) in parallel
  const imageJobs = cfg.layers.map(async (layer) => {
    if (layer.type === "photo") {
      const src = layer.source && layer.source !== "auto" ? layer.source : opts.photoUrl;
      return [layer, await loadImage(src)];
    }
    if (layer.type === "image") {
      let src = layer.source;
      if (src === "brand_logo_url" || !src) src = opts.brandLogoUrl;
      return [layer, await loadImage(src)];
    }
    return [layer, null];
  });
  const resolved = await Promise.all(imageJobs);
  const imgMap = new Map(resolved);

  // 3. draw layers in array order
  for (const layer of cfg.layers) {
    if (!layer || layer.hidden) continue;
    if (layer.type === "decoration") drawDecoration(ctx, layer);
    else if (layer.type === "photo") drawPhoto(ctx, layer, imgMap.get(layer) || null);
    else if (layer.type === "image") drawImageLayer(ctx, layer, imgMap.get(layer) || null);
    else if (layer.type === "text") drawText(ctx, layer, data);
  }
}

/** Convenience: render into a provided <canvas> element sized at logical dims. */
export async function renderToCanvas(canvasEl, cfgRaw, opts = {}) {
  const cfg = normalizeConfig(cfgRaw, opts.canvas || DEFAULT_CANVAS);
  const W = cfg.canvas.width;
  const H = cfg.canvas.height;
  const dpr = opts.dpr || 1;

  canvasEl.width = Math.round(W * dpr);
  canvasEl.height = Math.round(H * dpr);
  // ensure CSS size handled by caller (style width/height)
  const ctx = canvasEl.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  await renderPoster(ctx, cfg, { ...opts, canvas: { width: W, height: H } });
  return canvasEl;
}

/* ------------------------------------------------------------------ */
/* Public: export PNG via toBlob (NOT toDataURL)                       */
/* ------------------------------------------------------------------ */

/**
 * Render at full resolution and export a PNG Blob.
 * Throws a descriptive error if the canvas is tainted (CORS) or toBlob fails,
 * so callers never claim success when export actually failed.
 */
export async function exportPosterBlob(cfgRaw, opts = {}) {
  const cfg = normalizeConfig(cfgRaw, opts.canvas || DEFAULT_CANVAS);
  const W = cfg.canvas.width;
  const H = cfg.canvas.height;
  const scale = opts.exportScale || 1; // keep 1x (already 1080x1350) to limit mobile memory

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  await renderPoster(ctx, cfg, { ...opts, canvas: { width: W, height: H } });

  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Ekspor PNG gagal: canvas.toBlob mengembalikan null."));
            return;
          }
          resolve(blob);
        },
        "image/png",
        1.0
      );
    } catch (e) {
      // Typically SecurityError from a tainted canvas (cross-origin image w/o CORS)
      reject(
        new Error(
          "Ekspor PNG gagal (kemungkinan gambar lintas-origin tanpa CORS membuat canvas 'tainted'). " +
            "Detail: " +
            (e && e.message ? e.message : String(e))
        )
      );
    }
  });
}

/** Download a blob as a file. */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // revoke soon after to free memory
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
