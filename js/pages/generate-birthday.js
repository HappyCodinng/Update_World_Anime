/* Generate Birthday workflow (Character & Seiyuu).
 *
 * All data comes from the backend REST API (see ../generate/api.js).
 * The existing page design/structure is preserved; this script only:
 *   - injects a search box, an anime selector (Character only) and a <canvas>
 *     preview element (the original static preview markup is kept but hidden),
 *   - loads sources & templates from the API,
 *   - renders the poster with the shared Canvas renderer (preview + export).
 *
 * No data is written back to the database; templates are never mutated.
 */

import { renderAdminSidebar } from "../components/sidebar-admin.js";
import { renderAdminTopbar } from "../components/topbar-admin.js";
import { initShell } from "../app.js";
import { requireAdminAuth } from "../utils/auth.js";
import {
  getCharacters,
  getSeiyuu,
  getCaptionTemplates,
  getPosterTemplates
} from "../generate/api.js";
import { renderCaption, buildPlaceholderData } from "../generate/placeholders.js";
import {
  renderToCanvas,
  exportPosterBlob,
  downloadBlob,
  ensureFonts
} from "../generate/posterRenderer.js";

const state = {
  tab: "character",
  sources: [], // filtered list for current tab
  allSources: [], // full fetched list before date filter
  captionTemplates: [],
  posterTemplates: [],
  source: null, // selected record
  anime: null, // selected anime (character only)
  selectedSeiyuuId: null, // selected seiyuu id for Character Birthday only
  captionTpl: null,
  posterTpl: null,
  search: "",
  filterMonth: null,
  filterDay: null,
  animeNameLang: "en",
  loading: false
};

const $ = (id) => document.getElementById(id);
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

function esc(s = "") {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function assetPath(p = "") {
  p = String(p || "");
  if (p.startsWith("../assets/")) return "../../" + p.slice("../".length);
  if (p.startsWith("./assets/")) return "../../" + p.slice("./".length);
  return p;
}

function setFeedback(msg, type = "") {
  const el = $("generate-feedback");
  if (!el) return;
  el.textContent = msg;
  el.className = `form-feedback ${type}`.trim();
}
function setStatus(text) {
  const el = $("preview-status-text");
  if (el) el.textContent = text;
}

const MONTHS_ID = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];

// Character birthdays are day + month only (DD MMMM, no year).
function formatCharacterBirthday(src) {
  if (!src) return "";
  const d = src.birthday_day;
  const m = src.birthday_month;
  if (m && d) return `${String(d).padStart(2, "0")} ${MONTHS_ID[m - 1]}`;
  if (m) return MONTHS_ID[m - 1];
  if (d) return String(d).padStart(2, "0");
  return "";
}

function formatBirthday(src) {
  if (!src) return "";
  const d = src.birthday_day;
  const m = src.birthday_month;
  if (m && d) return `${MONTHS[m - 1]} ${d}`;
  if (m) return MONTHS[m - 1];
  if (d) return String(d);
  return "";
}

/* ------------------------------------------------------------------ */
/* DOM injection (additive; existing markup preserved)                 */
/* ------------------------------------------------------------------ */

function injectControls() {
  // Search box inside the source panel block (before the source select group)
  const sourceBlock = document.querySelector("#source-label")?.closest(".panel-block");
  if (sourceBlock && !document.getElementById("source-search")) {
    const searchGroup = document.createElement("div");
    searchGroup.className = "form-group";
    searchGroup.id = "source-search-group";
    searchGroup.innerHTML = `
      <label class="form-label" for="source-search">Search</label>
      <input class="form-input" id="source-search" type="search" placeholder="Cari nama..." autocomplete="off" />`;
    const firstGroup = sourceBlock.querySelector(".form-group");
    sourceBlock.insertBefore(searchGroup, firstGroup);

    const dateGroup = document.createElement("div");
    dateGroup.className = "form-group";
    dateGroup.id = "birthday-filter-group";
    dateGroup.innerHTML = `
      <label class="form-label" for="birthday-filter">Filter Tanggal Ulang Tahun</label>
      <div style="display:flex; gap:8px; align-items:center;">
        <input class="form-input" id="birthday-filter" type="date" />
        <button class="btn btn-ghost" type="button" id="birthday-filter-clear" aria-label="Hapus filter tanggal">Reset</button>
      </div>
      <p class="form-hint">Pilih tanggal untuk menampilkan yang berulang tahun pada tanggal tersebut (bulan & hari).</p>`;
    sourceBlock.insertBefore(dateGroup, firstGroup);

    // Anime selector (Character only) after the source select group
    const animeGroup = document.createElement("div");
    animeGroup.className = "form-group";
    animeGroup.id = "anime-group";
    animeGroup.hidden = true;
    animeGroup.style.display = "none";
    animeGroup.innerHTML = `
      <label class="form-label" for="anime-select">Anime</label>
      <select class="form-select" id="anime-select"></select>`;
    if (firstGroup && firstGroup.parentNode) {
      firstGroup.parentNode.insertBefore(animeGroup, firstGroup.nextSibling);
    }

    const seiyuuGroup = document.createElement("div");
    seiyuuGroup.className = "form-group";
    seiyuuGroup.id = "seiyuu-group";
    seiyuuGroup.hidden = true;
    seiyuuGroup.style.display = "none";
    seiyuuGroup.innerHTML = `
      <label class="form-label" for="seiyuu-select">Seiyuu</label>
      <select class="form-select" id="seiyuu-select"></select>`;
    if (animeGroup.parentNode) {
      animeGroup.parentNode.insertBefore(seiyuuGroup, animeGroup.nextSibling);
    }

    const langGroup = document.createElement("div");
    langGroup.className = "form-group";
    langGroup.id = "anime-name-lang-group";
    langGroup.innerHTML = `
      <span class="form-label">Nama Anime di Konten</span>
      <div style="display:flex; gap:16px; align-items:center; flex-wrap:wrap; min-height:40px;">
        <label style="display:inline-flex; gap:8px; align-items:center; font-size:14px; color:#E3EFE8; cursor:pointer;">
          <input type="radio" name="anime-name-lang" value="en" checked> Nama Inggris (EN)
        </label>
        <label style="display:inline-flex; gap:8px; align-items:center; font-size:14px; color:#E3EFE8; cursor:pointer;">
          <input type="radio" name="anime-name-lang" value="original"> Nama Anime (Asli)
        </label>
      </div>`;
    const anchor = document.getElementById("anime-group");
    if (anchor && anchor.parentNode) {
      anchor.parentNode.insertBefore(langGroup, anchor.nextSibling);
    }
  }

  // Canvas preview (kept additive; hide the original static poster markup)
  const previewLeft = document.querySelector(".preview-left");
  if (previewLeft && !document.getElementById("gen-canvas")) {
    const wrap = document.createElement("div");
    wrap.className = "mini-poster";
    wrap.id = "gen-canvas-wrap";
    const canvas = document.createElement("canvas");
    canvas.id = "gen-canvas";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    wrap.appendChild(canvas);
    previewLeft.insertBefore(wrap, previewLeft.firstChild);
    const oldPoster = $("gen-poster");
    if (oldPoster) oldPoster.style.display = "none";
  }
}

/* ------------------------------------------------------------------ */
/* Data loading                                                        */
/* ------------------------------------------------------------------ */

async function loadSources() {
  setFeedback("Memuat data...", "");
  try {
    if (state.tab === "character") {
      const res = await getCharacters({ search: state.search, limit: 200 });
      state.allSources = (res.data || []).map((c) => ({
        ...c,
        birthday_label: formatCharacterBirthday(c),
        photo_url: assetPath(c.photo_url)
      }));
    } else {
      const res = await getSeiyuu({ search: state.search, limit: 200, withCharacters: true });
      state.allSources = (res.data || []).map((s) => ({
        ...s,
        birthday_label: formatBirthday(s),
        photo_url: assetPath(s.photo_url)
      }));
    }
    applySourceFilter();
    const total = (state.allSources || []).length;
    const shown = state.sources.length;
    setFeedback(state.filterMonth && state.filterDay
      ? `${shown} dari ${total} data cocok dengan tanggal lahir terpilih.`
      : `${shown} data ditemukan.`, "");
  } catch (e) {
    state.allSources = [];
    state.sources = [];
    populateSources();
    setFeedback(`Gagal memuat data dari API: ${e.message}`, "is-error");
    console.error("[generate] loadSources error:", e);
  }
}

function applySourceFilter() {
  const m = Number(state.filterMonth);
  const d = Number(state.filterDay);
  const hasDate = Number.isInteger(m) && m >= 1 && m <= 12 && Number.isInteger(d) && d >= 1 && d <= 31;
  state.sources = hasDate
    ? (state.allSources || []).filter((s) => Number(s.birthday_month) === m && Number(s.birthday_day) === d)
    : [...(state.allSources || [])];
  populateSources();
}

async function loadTemplates() {
  try {
    const [caps, posters] = await Promise.all([
      getCaptionTemplates({ category: state.tab, isActive: 1, limit: 200 }),
      getPosterTemplates({ category: state.tab, isActive: 1, limit: 200 })
    ]);
    state.captionTemplates = caps.data || [];
    state.posterTemplates = posters.data || [];
    populateTemplateSelects();
  } catch (e) {
    state.captionTemplates = [];
    state.posterTemplates = [];
    populateTemplateSelects();
    setFeedback(`Gagal memuat template: ${e.message}`, "is-error");
    console.error("[generate] loadTemplates error:", e);
  }
}

/* ------------------------------------------------------------------ */
/* Populate selects                                                    */
/* ------------------------------------------------------------------ */

function populateSources() {
  const sel = $("source-select");
  if (!sel) return;
  if (!state.sources.length) {
    const hasDateFilter = state.filterMonth && state.filterDay;
    sel.innerHTML = hasDateFilter
      ? '<option value="">(tidak ada yang ulang tahun pada tanggal ini)</option>'
      : '<option value="">(tidak ada data)</option>';
    state.source = null;
    state.selectedSeiyuuId = null;
    updateAnimeSelect();
    updateSeiyuuSelect();
    syncAnimeNameLangControl();
    return;
  }
  sel.innerHTML = state.sources
    .map((s) => {
      const label = state.tab === "seiyuu"
        ? `${s.name}${s.birthday_label ? " (" + s.birthday_label + ")" : ""}`
        : `${s.name}${s.anime && s.anime.length ? " — " + (s.anime[0].title || "") : ""}`;
      return `<option value="${esc(s.id)}">${esc(label)}</option>`;
    })
    .join("");

  // keep previous selection if still present
  const prev = state.source && state.sources.find((x) => String(x.id) === String(state.source.id));
  const chosen = prev || state.sources[0];
  sel.value = String(chosen.id);
  selectSource(String(chosen.id));
}

function populateTemplateSelects() {
  const capSel = $("caption-select");
  const posSel = $("poster-select");

  // Caption templates
  if (!state.captionTemplates.length) {
    capSel.innerHTML = '<option value="">No caption template</option>';
    state.captionTpl = null;
  } else {
    capSel.innerHTML = state.captionTemplates
      .map((t) => `<option value="${esc(t.id)}">${esc(t.name)}${t.is_default ? " (Default)" : ""}</option>`)
      .join("");
    const def = state.captionTemplates.find((t) => t.is_default === 1) || state.captionTemplates[0];
    capSel.value = String(def.id);
    state.captionTpl = def;
  }

  // Poster templates
  if (!state.posterTemplates.length) {
    posSel.innerHTML = '<option value="">No poster template</option>';
    state.posterTpl = null;
  } else {
    posSel.innerHTML = state.posterTemplates
      .map((t) => `<option value="${esc(t.id)}">${esc(t.name)}${t.is_default ? " (Default)" : ""}</option>`)
      .join("");
    const def = state.posterTemplates.find((t) => t.is_default === 1) || state.posterTemplates[0];
    posSel.value = String(def.id);
    state.posterTpl = def;
  }
}

function syncAnimeNameLangControl() {
  const radios = Array.from(document.querySelectorAll('input[name="anime-name-lang"]'));
  const enRadio = radios.find((r) => r.value === "en");
  const origRadio = radios.find((r) => r.value === "original");
  if (!enRadio || !origRadio) return;

  let hasEn = false;
  if (state.tab === "character") {
    const a = state.anime || null;
    hasEn = !!(a && String(a.title_en || "").trim());
  } else {
    const chars = Array.isArray(state.source?.characters) ? state.source.characters : [];
    hasEn = chars.some((c) => {
      const nested = Array.isArray(c.anime) && c.anime[0] ? c.anime[0] : null;
      return !!String(c.anime_title_en || (nested && nested.title_en) || "").trim();
    });
  }

  enRadio.disabled = !hasEn;
  const enLabel = enRadio.closest("label");
  if (enLabel) {
    enLabel.style.opacity = hasEn ? "" : "0.5";
    enLabel.style.cursor = hasEn ? "pointer" : "not-allowed";
    enLabel.title = hasEn ? "" : "Nama Inggris tidak tersedia untuk data ini";
  }

  if (!hasEn) {
    state.animeNameLang = "original";
    origRadio.checked = true;
    enRadio.checked = false;
  } else {
    if (state.animeNameLang !== "original") state.animeNameLang = "en";
    enRadio.checked = state.animeNameLang === "en";
    origRadio.checked = state.animeNameLang === "original";
  }
}

function getSourceSeiyuuList(source) {
  if (!source) return [];
  const raw = source.seiyuu;
  const list = Array.isArray(raw) ? raw : (raw && typeof raw === "object" ? [raw] : []);
  return list.filter((x) => x && (x.name || x.id != null || x.id !== undefined));
}

function setGroupVisible(group, visible) {
  if (!group) return;
  group.hidden = !visible;
  group.style.display = visible ? "" : "none";
}

function getActiveTab() {
  const active = document.querySelector("#generate-tabs [data-tab].is-active");
  const t = active ? active.getAttribute("data-tab") : state.tab;
  return t === "seiyuu" ? "seiyuu" : "character";
}

function updateSeiyuuSelect() {
  const group = $("seiyuu-group");
  const sel = $("seiyuu-select");
  if (!group || !sel) return;

  const activeTab = getActiveTab();
  if (activeTab !== "character" || !state.source) {
    setGroupVisible(group, false);
    state.selectedSeiyuuId = null;
    sel.innerHTML = "";
    return;
  }

  const list = getSourceSeiyuuList(state.source);
  setGroupVisible(group, true);

  if (list.length === 0) {
    sel.innerHTML = '<option value="">-</option>';
    state.selectedSeiyuuId = null;
    sel.value = "";
    return;
  }

  const prev = state.selectedSeiyuuId != null ? String(state.selectedSeiyuuId) : "";
  sel.innerHTML = list
    .map((sv, idx) => {
      const val = sv.id != null ? String(sv.id) : `__idx_${idx}`;
      const name = sv && sv.name ? String(sv.name) : "-";
      return `<option value="${esc(val)}">${esc(name)}</option>`;
    })
    .join("");

  const chosen = list.find((sv, idx) => {
    const val = sv.id != null ? String(sv.id) : `__idx_${idx}`;
    return val === prev;
  }) || list[0];
  const chosenVal = chosen.id != null ? String(chosen.id) : `__idx_${list.indexOf(chosen)}`;
  sel.value = chosenVal;
  state.selectedSeiyuuId = chosenVal;
}

function selectSource(id) {
  state.source = state.sources.find((x) => String(x.id) === String(id)) || null;
  updateAnimeSelect();
  updateSeiyuuSelect();
  syncAnimeNameLangControl();
}

function updateAnimeSelect() {
  const group = $("anime-group");
  const sel = $("anime-select");
  if (!group || !sel) return;

  const activeTab = getActiveTab();
  if (activeTab !== "character" || !state.source) {
    setGroupVisible(group, false);
    state.anime = null;
    sel.innerHTML = "";
    return;
  }

  const animeList = Array.isArray(state.source.anime) ? state.source.anime : [];
  if (animeList.length === 0) {
    // No anime -> hide, placeholder becomes empty
    setGroupVisible(group, false);
    state.anime = null;
    sel.innerHTML = "";
    return;
  }
  const lang = state.animeNameLang === "original" ? "original" : "en";
  const labelFor = (a) => {
    const en = a.title_en || "";
    const orig = a.title || "";
    return (lang === "original" ? (orig || en) : (en || orig)) || ("Anime " + a.id);
  };

  if (animeList.length === 1) {
    // Single anime -> auto-select, hide selector (per agreed rule)
    setGroupVisible(group, false);
    state.anime = animeList[0];
    sel.innerHTML = `<option value="${esc(animeList[0].id)}">${esc(labelFor(animeList[0]))}</option>`;
    sel.value = String(animeList[0].id);
    return;
  }
  // Multiple anime -> show selector, default first (never random)
  setGroupVisible(group, true);
  const prevId = state.anime ? String(state.anime.id) : "";
  sel.innerHTML = animeList
    .map((a) => `<option value="${esc(a.id)}">${esc(labelFor(a))}</option>`)
    .join("");
  const chosen = animeList.find((a) => String(a.id) === prevId) || animeList[0];
  sel.value = String(chosen.id);
  state.anime = chosen;
}

/* ------------------------------------------------------------------ */
/* Generate / render                                                   */
/* ------------------------------------------------------------------ */

function getSelectedSeiyuu() {
  if (state.tab !== "character" || !state.source) return null;
  const list = getSourceSeiyuuList(state.source);
  if (!list.length) return null;
  const selId = state.selectedSeiyuuId != null && state.selectedSeiyuuId !== ""
    ? String(state.selectedSeiyuuId)
    : "";
  if (!selId) return list[0] || null;
  const found = list.find((sv, idx) => {
    const val = sv.id != null ? String(sv.id) : `__idx_${idx}`;
    return val === selId;
  });
  return found || list[0] || null;
}

function currentData() {
  const notableRoles =
    state.tab === "seiyuu" && Array.isArray(state.source?.characters)
      ? state.source.characters.map((c) => c.name)
      : [];
  const ctx = {
    anime: state.anime,
    notableRoles,
    animeNameLang: state.animeNameLang
  };
  if (state.tab === "character") {
    ctx.selectedSeiyuu = getSelectedSeiyuu();
  }
  return buildPlaceholderData(state.tab, state.source, ctx);
}

async function generate() {
  const captionArea = $("gen-caption");
  const canvas = $("gen-canvas");

  if (!state.source) {
    setFeedback("Pilih sumber data terlebih dahulu.", "is-error");
    setStatus("No data");
    return;
  }

  const data = currentData();

  // Caption
  if (state.captionTpl) {
    captionArea.value = renderCaption(state.captionTpl.body, data);
  } else {
    captionArea.value = "";
  }

  // Poster
  if (!state.posterTpl) {
    setStatus("No poster template");
    setFeedback(
      "Template poster aktif belum tersedia untuk kategori ini. Buat dulu di Poster Templates.",
      "is-error"
    );
    // clear canvas to a neutral state
    if (canvas) {
      const ctx = canvas.getContext("2d");
      canvas.width = 1080;
      canvas.height = 1350;
      ctx.fillStyle = "#0b1712";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    return;
  }

  try {
    await ensureFonts();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    await renderToCanvas(canvas, state.posterTpl.config, {
      data,
      photoUrl: state.source.photo_url || "",
      brandLogoUrl: assetPath(state.posterTpl.brand_logo_url || ""),
      backgroundUrl: assetPath(state.posterTpl.background_url || ""),
      dpr
    });
    setStatus("Ready to export");
    setFeedback("Konten berhasil digenerate.", "is-success");
  } catch (e) {
    setStatus("Render error");
    setFeedback(`Gagal merender poster: ${e.message}`, "is-error");
    console.error("[generate] render error:", e);
  }
}

/* ------------------------------------------------------------------ */
/* Export & copy                                                       */
/* ------------------------------------------------------------------ */

async function downloadPoster() {
  if (!state.posterTpl) {
    setFeedback("Belum ada template poster untuk diekspor.", "is-error");
    return;
  }
  if (!state.source) {
    setFeedback("Pilih sumber data terlebih dahulu.", "is-error");
    return;
  }
  setStatus("Exporting...");
  setFeedback("Menyiapkan ekspor PNG...", "");
  try {
    await ensureFonts();
    const data = currentData();
    const blob = await exportPosterBlob(state.posterTpl.config, {
      data,
      photoUrl: state.source.photo_url || "",
      brandLogoUrl: assetPath(state.posterTpl.brand_logo_url || ""),
      backgroundUrl: assetPath(state.posterTpl.background_url || ""),
      exportScale: 1
    });
    // File name = the source name (character / seiyuu) as requested.
    const rawName = String(state.source.name || "").trim();
    const safeName = rawName
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    downloadBlob(blob, `${safeName || "poster"}.png`);
    setStatus("Ready to export");
    setFeedback("Poster PNG berhasil diunduh.", "is-success");
  } catch (e) {
    setStatus("Export failed");
    setFeedback(`Ekspor PNG gagal: ${e.message}`, "is-error");
    console.error("[generate] export error:", e);
  }
}

async function copyCaption() {
  const text = ($("gen-caption").value || "").trim();
  if (!text) {
    setFeedback("Belum ada caption untuk dicopy.", "is-error");
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    setFeedback("Caption berhasil dicopy ke clipboard.", "is-success");
  } catch (_) {
    const ta = $("gen-caption");
    ta.select();
    try {
      document.execCommand("copy");
      setFeedback("Caption berhasil dicopy (fallback).", "is-success");
    } catch (e) {
      setFeedback("Gagal menyalin caption.", "is-error");
    }
  }
}

async function sendToGroup() {
  const btn = document.getElementById("btn-send-group");
  const url = (btn && btn.getAttribute("data-group-url")) || "https://chat.whatsapp.com/CFRoAiMnc1tC1srgsSWZun";
  const text = ($("gen-caption").value || "").trim();

  // Best effort: share poster + caption via Web Share API (lets user pick WhatsApp/group).
  if (state.posterTpl && state.source && navigator.share) {
    try {
      setStatus("Menyiapkan share...");
      setFeedback("Menyiapkan poster untuk dibagikan...", "");
      await ensureFonts();
      const data = currentData();
      const blob = await exportPosterBlob(state.posterTpl.config, {
        data,
        photoUrl: state.source.photo_url || "",
        brandLogoUrl: assetPath(state.posterTpl.brand_logo_url || ""),
        backgroundUrl: assetPath(state.posterTpl.background_url || ""),
        exportScale: 1
      });
      const rawName = String(state.source.name || "poster").trim();
      const safeName = rawName.replace(/[<>:"/\\|?*\x00-\x1F]/g, "").replace(/\s+/g, " ").trim() || "poster";
      const file = new File([blob], `${safeName}.png`, { type: "image/png" });
      const shareData = { files: [file], text: text || "" };
      if (!navigator.canShare || navigator.canShare(shareData)) {
        await navigator.share(shareData);
        setStatus("Ready to export");
        setFeedback("Poster dan caption siap dibagikan.", "is-success");
        return;
      }
      // files not shareable: fall through to fallback
    } catch (e) {
      // User cancelled share sheet -> do nothing; other errors -> fallback below.
      if (e && e.name === "AbortError") {
        setStatus("Ready to export");
        setFeedback("Berbagi dibatalkan.", "");
        return;
      }
      console.warn("[generate] Web Share failed, fallback:", e);
    }
  }

  // Fallback: copy caption + download poster + open group link (manual attach).
  if (text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const ta = $("gen-caption");
      ta.focus();
      ta.select();
      try { document.execCommand("copy"); } catch (e) {}
    }
  }
  try {
    if (state.posterTpl && state.source) {
      const data = currentData();
      const blob = await exportPosterBlob(state.posterTpl.config, {
        data,
        photoUrl: state.source.photo_url || "",
        brandLogoUrl: assetPath(state.posterTpl.brand_logo_url || ""),
        backgroundUrl: assetPath(state.posterTpl.background_url || ""),
        exportScale: 1
      });
      const rawName = String(state.source.name || "poster").trim();
      const safeName = rawName.replace(/[<>:"/\\|?*\x00-\x1F]/g, "").replace(/\s+/g, " ").trim() || "poster";
      downloadBlob(blob, `${safeName}.png`);
    }
  } catch (e) {
    console.warn("[generate] fallback poster download failed:", e);
  }

  setStatus("Ready to export");
  setFeedback("Caption disalin dan poster diunduh. Grup WhatsApp dibuka — lampirkan poster lalu paste caption.", "is-success");
  window.open(url, "_blank", "noopener,noreferrer");
}

/* ------------------------------------------------------------------ */
/* Wiring                                                              */
/* ------------------------------------------------------------------ */

let searchTimer = null;
function debounceSearch() {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.search = ($("source-search").value || "").trim();
    loadSources();
  }, 300);
}

async function onBirthdayFilterChange() {
  const input = $("birthday-filter");
  const val = input ? String(input.value || "").trim() : "";
  if (val) {
    // value is YYYY-MM-DD (year is ignored; only month/day matter for birthdays)
    const parts = val.split("-");
    state.filterMonth = Number(parts[1]) || null;
    state.filterDay = Number(parts[2]) || null;
  } else {
    state.filterMonth = null;
    state.filterDay = null;
  }
  applySourceFilter();
  const total = (state.allSources || []).length;
  const shown = state.sources.length;
  setFeedback(state.filterMonth && state.filterDay
    ? `${shown} dari ${total} data cocok dengan tanggal lahir terpilih.`
    : `${shown} data ditemukan.`, "");
  await generate();
}

async function switchTab(tab) {
  if (state.tab === tab) return;
  state.tab = tab;
  state.source = null;
  state.anime = null;
  state.selectedSeiyuuId = null;
  state.search = "";
  state.filterMonth = null;
  state.filterDay = null;
  const s = $("source-search");
  if (s) s.value = "";
  const df = $("birthday-filter");
  if (df) df.value = "";
  updateSourceLabels();
  updateAnimeSelect();
  updateSeiyuuSelect();
  await Promise.all([loadSources(), loadTemplates()]);
  await generate();
}

function updateSourceLabels() {
  if (state.tab === "seiyuu") {
    $("source-label").textContent = "Select Seiyuu from Database";
    $("source-select-label").textContent = "Seiyuu";
  } else {
    $("source-label").textContent = "Select Character from Database";
    $("source-select-label").textContent = "Character";
  }
}

function wire() {
  document.querySelectorAll("#generate-tabs [data-tab]").forEach((btn) =>
    btn.addEventListener("click", () => {
      document.querySelectorAll("#generate-tabs [data-tab]").forEach((b) =>
        b.classList.toggle("is-active", b === btn)
      );
      switchTab(btn.getAttribute("data-tab"));
    })
  );

  $("source-select").addEventListener("change", async (e) => {
    selectSource(e.target.value);
    await generate();
  });
  $("anime-select").addEventListener("change", async (e) => {
    const list = state.source?.anime || [];
    state.anime = list.find((a) => String(a.id) === String(e.target.value)) || list[0] || null;
    syncAnimeNameLangControl();
    await generate();
  });
  const seiyuuSel = $("seiyuu-select");
  if (seiyuuSel) seiyuuSel.addEventListener("change", async (e) => {
    state.selectedSeiyuuId = e.target.value || null;
    await generate();
  });
  $("caption-select").addEventListener("change", async (e) => {
    state.captionTpl = state.captionTemplates.find((t) => String(t.id) === String(e.target.value)) || null;
    await generate();
  });
  $("poster-select").addEventListener("change", async (e) => {
    state.posterTpl = state.posterTemplates.find((t) => String(t.id) === String(e.target.value)) || null;
    await generate();
  });

  const search = $("source-search");
  if (search) search.addEventListener("input", debounceSearch);

  const bf = $("birthday-filter");
  if (bf) bf.addEventListener("change", onBirthdayFilterChange);
  const bfClear = $("birthday-filter-clear");
  if (bfClear) bfClear.addEventListener("click", () => {
    const input = $("birthday-filter");
    if (input) input.value = "";
    onBirthdayFilterChange();
  });

  document.querySelectorAll('input[name="anime-name-lang"]').forEach((r) => {
    r.addEventListener("change", async (e) => {
      if (!e.target.checked) return;
      state.animeNameLang = e.target.value === "original" ? "original" : "en";
      updateAnimeSelect();
      await generate();
    });
  });

  $("btn-generate").addEventListener("click", generate);
  $("btn-download-poster").addEventListener("click", downloadPoster);
  $("btn-copy-caption").addEventListener("click", copyCaption);
  const sendBtn = $("btn-send-group");
  if (sendBtn) sendBtn.addEventListener("click", sendToGroup);
}

async function init() {
  const session = await requireAdminAuth();
  if (!session) return;
  renderAdminSidebar("admin-generate");
  renderAdminTopbar({ showSearch: false });
  initShell();
  injectControls();
  updateSourceLabels();
  wire();
  await Promise.all([loadSources(), loadTemplates()]);
  await generate();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
