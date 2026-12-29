/* Caption placeholder engine.
 *
 * Canonical syntax (double-brace):
 *   {{name}} {{name_jp}} {{birthday}} {{anime_name}} {{seiyuu_name}}
 *   {{notable_roles}} {{gender}}
 *
 * Legacy syntax (single-brace) is still supported through an alias map so that
 * older templates keep working:
 *   {character_name} -> {{name}}
 *   {anime_title}    -> {{anime_name}}
 *   {birthday_date}  -> {{birthday}}
 *   {seiyuu_name}    -> {{seiyuu_name}}
 *   {notable_roles}  -> {{notable_roles}}
 *
 * Rules:
 *  - null / undefined / empty -> replaced with "" (never "undefined"/"null").
 *  - The stored template string is NEVER mutated; replacement happens in memory.
 *  - Whitespace / blank lines are tidied "reasonably" WITHOUT deleting content.
 */

// Legacy single-brace token -> canonical key
const LEGACY_ALIASES = {
  "{character_name}": "name",
  "{anime_title}": "anime_name",
  "{birthday_date}": "birthday",
  "{seiyuu_name}": "seiyuu_name",
  "{notable_roles}": "notable_roles",
  "{name}": "name",
  "{name_jp}": "name_jp",
  "{birthday}": "birthday",
  "{anime_name}": "anime_name",
  "{gender}": "gender"
};

const NEW_TOKEN_RE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

function asString(v) {
  if (v === null || v === undefined) return "";
  return String(v);
}

/**
 * Replace canonical {{token}} placeholders with values from `data`.
 * Unknown tokens are replaced with "" (safer than leaving literal braces).
 */
function replaceDoubleBrace(template, data) {
  return template.replace(NEW_TOKEN_RE, (_m, key) => asString(data[key]));
}

/**
 * Replace legacy single-brace tokens via alias map.
 * Only known aliases are touched; unknown single-brace text is left intact.
 */
function replaceLegacy(template, data) {
  let out = template;
  for (const [token, key] of Object.entries(LEGACY_ALIASES)) {
    if (out.includes(token)) {
      out = out.split(token).join(asString(data[key]));
    }
  }
  return out;
}

/**
 * Tidy whitespace: collapse >2 blank lines, trim trailing spaces per line,
 * trim overall. Does NOT remove meaningful text.
 */
export function tidyCaption(text) {
  if (!text) return "";
  const lines = String(text).split(/\r?\n/).map((l) => l.replace(/[ \t]+$/g, ""));
  // collapse 3+ consecutive blank lines into a single blank line
  const out = [];
  let blankRun = 0;
  for (const line of lines) {
    if (line.trim() === "") {
      blankRun++;
      if (blankRun <= 1) out.push("");
    } else {
      blankRun = 0;
      out.push(line);
    }
  }
  return out.join("\n").trim();
}

/**
 * Render a caption body for the given data.
 * @param {string} body  raw template body (from API)
 * @param {object} data  placeholder values keyed by canonical name
 * @returns {string} rendered caption
 */
export function renderCaption(body, data) {
  if (!body) return "";
  const map = {};
  for (const k of Object.keys(data || {})) map[k] = data[k];
  let out = replaceDoubleBrace(String(body), map);
  out = replaceLegacy(out, map);
  return tidyCaption(out);
}

/**
 * Build the placeholder data map from a Character or Seiyuu record + context.
 * @param {'character'|'seiyuu'} tab
 * @param {object} source  record from the API
 * @param {object} ctx     { anime: selected anime object|null, notableRoles: string[] }
 */
export function buildPlaceholderData(tab, source, ctx = {}) {
  const s = source || {};
  const lang = ctx.animeNameLang === "original" ? "original" : "en";
  const pickAnimeTitle = (anime) => {
    if (!anime) return "";
    const en = anime.title_en || "";
    const orig = anime.title || "";
    return lang === "original" ? (orig || en) : (en || orig);
  };
  const data = {
    name: s.name || "",
    name_jp: s.name_jp || "",
    birthday: s.birthday_label || "",
    anime_name: "",
    seiyuu_name: "",
    notable_roles: "",
    gender: s.gender || ""
  };

  if (tab === "character") {
    // anime name: selected anime only (never random). May be empty.
    data.anime_name = pickAnimeTitle(ctx.anime || null);
    // seiyuu name: prefer explicit selection (Generate Birthday dropdown),
    // fallback to all connected seiyuu for backward compat.
    if (ctx && Object.prototype.hasOwnProperty.call(ctx, "selectedSeiyuu")) {
      const sv = ctx.selectedSeiyuu;
      data.seiyuu_name = sv && sv.name ? String(sv.name) : "";
    } else {
      // character's seiyuu name(s): support many-to-many (array), legacy object, or empty.
      const seiyuuList = Array.isArray(s.seiyuu) ? s.seiyuu : (s.seiyuu ? [s.seiyuu] : []);
      data.seiyuu_name = seiyuuList
        .map((x) => (x && x.name ? String(x.name) : ""))
        .filter(Boolean)
        .join(", ");
    }
  } else {
    // seiyuu: notable roles derived from characters (up to 2)
    const roles = Array.isArray(ctx.notableRoles) ? ctx.notableRoles : [];
    data.notable_roles = roles.filter(Boolean).slice(0, 2).join(", ");
    // For a seiyuu poster/caption, {{seiyuu_name}} == own name
    data.seiyuu_name = s.name || "";
    // Structured roles for the seiyuu-roles poster layout (photo + names).
    const chars = Array.isArray(s.characters) ? s.characters : [];
    data.roles = chars.map((c) => {
      const nestedAnime = Array.isArray(c.anime) && c.anime[0] ? c.anime[0] : null;
      const en = c.anime_title_en || (nestedAnime && nestedAnime.title_en) || "";
      const orig = c.anime_title || (nestedAnime && nestedAnime.title) || "";
      return {
        name: c.name || "",
        anime_name: lang === "original" ? (orig || en) : (en || orig),
        photo_url: c.photo_url || ""
      };
    });
  }

  return data;
}

export const PLACEHOLDER_TOKENS = [
  "{{name}}",
  "{{name_jp}}",
  "{{birthday}}",
  "{{anime_name}}",
  "{{seiyuu_name}}",
  "{{notable_roles}}",
  "{{gender}}"
];
