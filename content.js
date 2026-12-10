(() => {
"use strict";
const STYLE_ID = "discord-custom-theme-style";
const INPUT_SELECTOR = 'input, textarea, [contenteditable="true"]';
const INPUT_CLASS = "discord-profile-green";
const SOLID_CLASS = "discord-theme-solid";
const KEYS = ["discordThemeEnabled", "discordThemeName", "customTheme", "discordThemeSolid"];
const PRESETS = new Set(["blue", "purple", "emerald", "sunset", "rose", "gold", "ocean", "midnight"]);
const cssPromiseMap = new Map();
let settings = null;
let revision = 0;
let applyTimer = null;
let appliedKey = null;
let inputTimer = null;
let inputPoll = null;
let tracking = false;
const INPUT_EVENTS = ["input", "change", "focusin", "focusout", "reset"];

function loadCssText(filePath) {
  if (!cssPromiseMap.has(filePath)) {
    const promise = fetch(chrome.runtime.getURL(filePath)).then(async response => {
      if (!response.ok) throw new Error(`Failed to load ${filePath}: ${response.status}`);
      return response.text();
    }).catch(error => {
      cssPromiseMap.delete(filePath); // Allow retry after a transient failure.
      throw error;
    });
    cssPromiseMap.set(filePath, promise);
  }
  return cssPromiseMap.get(filePath);
}

function hasActiveInput() {
  const active = document.activeElement;
  if (active?.matches(INPUT_SELECTOR)) return true;
  for (const el of document.querySelectorAll(INPUT_SELECTOR)) {
    const value = el.isContentEditable ? el.textContent : el.value;
    if (typeof value === "string" && value.trim().length > 0) return true;
  }
  return false;
}

function updateProfileBorderState() {
  if (!tracking || document.hidden) return;
  const root = document.documentElement;
  const active = hasActiveInput();
  if (root.classList.contains(INPUT_CLASS) !== active) root.classList.toggle(INPUT_CLASS, active);
}

// Coalesce focus/typing bursts, including focusout (activeElement settles first).
function scheduleInputCheck() {
  if (!tracking || document.hidden || inputTimer !== null) return;
  inputTimer = setTimeout(() => {
    inputTimer = null;
    updateProfileBorderState();
  }, 100);
}

function clearInputTimers() {
  if (inputTimer !== null) clearTimeout(inputTimer);
  if (inputPoll !== null) clearInterval(inputPoll);
  inputTimer = inputPoll = null;
}

function onVisibilityChange() {
  clearInputTimers();
  if (tracking && !document.hidden) {
    updateProfileBorderState();
    // Discord can mount/remove an editor or set its value without input events.
    // One visible-tab reconciliation per second replaces all subtree observation.
    inputPoll = setInterval(scheduleInputCheck, 1000);
  }
}

function setInputTracking(enabled) {
  if (enabled === tracking) return;
  tracking = enabled;
  if (enabled) {
    for (const event of INPUT_EVENTS) document.addEventListener(event, scheduleInputCheck, true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    onVisibilityChange();
  } else {
    for (const event of INPUT_EVENTS) document.removeEventListener(event, scheduleInputCheck, true);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    clearInputTimers();
    document.documentElement.classList.remove(INPUT_CLASS);
  }
}

function numberOr(value, fallback, min, max) {
  if (value == null || value === "" || typeof value === "boolean") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? clamp(n, min, max) : fallback;
}
function validHex(value, fallback) {
  return typeof value === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : fallback;
}
function normalizeCustom(raw) {
  const theme = raw && typeof raw === "object" ? raw : {};
  return {
    gradientAngle: numberOr(theme.gradientAngle, 175, 0, 360),
    color1: validHex(theme.color1, "#1b2f5b"),
    color2: validHex(theme.color2, "#244a86"),
    color3: validHex(theme.color3, "#356b94"),
    color1Opacity: numberOr(theme.color1Opacity, 100, 0, 100),
    color2Opacity: numberOr(theme.color2Opacity, 100, 0, 100),
    color3Opacity: numberOr(theme.color3Opacity, 100, 0, 100)
  };
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function hexToRgb(hex) {
  let h = typeof hex === "string" ? hex.replace(/^#/, "").trim() : "";

  if (h.length === 3) {
    h = h.split("").map(ch => ch + ch).join("");
  }

  if (!/^[0-9a-f]{6}$/i.test(h)) {
    return { r: 27, g: 47, b: 91 };
  }

  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16)
  };
}

function rgbaFromHex(hex, opacityPercent) {
  const { r, g, b } = hexToRgb(hex);
  const a = clamp(opacityPercent / 100, 0, 1);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function mixRgb(a, b, ratio) {
  const t = clamp(ratio, 0, 1);
  return {
    r: Math.round(a.r * (1 - t) + b.r * t),
    g: Math.round(a.g * (1 - t) + b.g * t),
    b: Math.round(a.b * (1 - t) + b.b * t)
  };
}

function rgbToHex({ r, g, b }) {
  const toHex = (n) => clamp(n, 0, 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function deriveSpoilerColors(c1Hex, c2Hex, c3Hex) {
  const c1 = hexToRgb(c1Hex);
  const c2 = hexToRgb(c2Hex);
  const c3 = hexToRgb(c3Hex);

  // Weighted toward color2 because the gradient spends most of its visible area near it.
  const base = {
    r: Math.round(c1.r * 0.2 + c2.r * 0.6 + c3.r * 0.2),
    g: Math.round(c1.g * 0.2 + c2.g * 0.6 + c3.g * 0.2),
    b: Math.round(c1.b * 0.2 + c2.b * 0.6 + c3.b * 0.2)
  };

  const white = { r: 255, g: 255, b: 255 };
  const black = { r: 0, g: 0, b: 0 };

  const hidden = mixRgb(base, white, 0.22);
  const hover = mixRgb(base, black, 0.18);

  return {
    hidden: rgbToHex(hidden),
    hover: rgbToHex(hover)
  };
}

function buildCustomCss(theme) {
  const { gradientAngle, color1: c1, color2: c2, color3: c3,
    color1Opacity, color2Opacity, color3Opacity } = theme;
  const color1 = rgbaFromHex(c1, color1Opacity);
  const color2 = rgbaFromHex(c2, color2Opacity);
  const color3 = rgbaFromHex(c3, color3Opacity);
  const gradient = `linear-gradient(${gradientAngle}deg, ${color1} 0%, ${color2} 75%, ${color3} 100%)`;
  const spoiler = deriveSpoilerColors(c1, c2, c3);
  return `
.theme-dark { --discord-theme-gradient-underlay: #313338; }
.theme-light { --discord-theme-gradient-underlay: #f2f3f5; }
.theme-dark, .theme-light {
  --discord-theme-gradient: ${gradient};
  --discord-theme-surface-1: ${color1};
  --discord-theme-surface-2: ${color2};
  --discord-theme-surface-3: ${color3};
  --background-base-lowest: var(--discord-theme-surface-1) !important;
  --background-base-lower: var(--discord-theme-surface-2) !important;
  --background-base-low: var(--discord-theme-surface-2) !important;
  --background-surface-high: var(--discord-theme-surface-2) !important;
  --background-surface-higher: var(--discord-theme-surface-1) !important;
  --background-surface-highest: var(--discord-theme-surface-1) !important;
  --chat-background-default: var(--discord-theme-surface-1) !important;
  --background-primary: var(--discord-theme-surface-1) !important;
  --background-secondary: var(--discord-theme-surface-2) !important;
  --background-secondary-alt: var(--discord-theme-surface-2) !important;
  --background-tertiary: var(--discord-theme-surface-3) !important;
  --background-floating: var(--discord-theme-surface-1) !important;
  --background-mobile-primary: var(--discord-theme-surface-1) !important;
  --background-mobile-secondary: var(--discord-theme-surface-2) !important;
  --background-nested-floating: var(--discord-theme-surface-1) !important;
  --bg-base-primary: var(--discord-theme-surface-1) !important;
  --bg-base-secondary: var(--discord-theme-surface-2) !important;
  --bg-base-tertiary: var(--discord-theme-surface-3) !important;
  --bg-surface-raised: var(--discord-theme-surface-1) !important;
  --bg-surface-overlay: var(--discord-theme-surface-1) !important;
  --bg-surface-overlay-tmp: var(--discord-theme-surface-2) !important;
  --channeltextarea-background: var(--discord-theme-surface-2) !important;
  --input-background: var(--discord-theme-surface-2) !important;
  --modal-background: var(--discord-theme-surface-1) !important;
  --redesign-only-background-default: var(--discord-theme-surface-1) !important;
  --redesign-only-background-overlay: var(--discord-theme-surface-2) !important;
  --redesign-only-background-raised: var(--discord-theme-surface-2) !important;
  --redesign-only-background-sunken: var(--discord-theme-surface-3) !important;

  --spoiler-hidden-background: ${spoiler.hidden} !important;
  --spoiler-hidden-background-hover: ${spoiler.hover} !important;
}
`;
}

function removeTheme() {
  document.getElementById(STYLE_ID)?.remove();
  document.documentElement.classList.remove(SOLID_CLASS);
  appliedKey = null;
  setInputTracking(false);
}

async function applyLatest() {
  const ticket = revision;
  if (!settings?.discordThemeEnabled) return;
  const name = settings.discordThemeName === "custom" ? "custom" :
    PRESETS.has(settings.discordThemeName) ? settings.discordThemeName : "blue";
  const custom = name === "custom" ? normalizeCustom(settings.customTheme) : null;
  const key = custom ? JSON.stringify(custom) : name;
  try {
    let style = document.getElementById(STYLE_ID);
    if (key !== appliedKey || !style) {
      const [common, palette] = await Promise.all([
        loadCssText("styles/common.css"),
        custom ? buildCustomCss(custom) : loadCssText(`styles/${name}.css`)
      ]);
      // Old fetches cannot override a newer choice or re-enable a disabled theme.
      if (ticket !== revision || !settings.discordThemeEnabled) return;
      style = document.getElementById(STYLE_ID);
      const css = `${palette}\n${common}`;
      if (!style) {
        style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = css;
        (document.head || document.documentElement).appendChild(style);
      } else if (style.textContent !== css) {
        style.textContent = css;
      }
      appliedKey = key;
    }
    document.documentElement.classList.toggle(SOLID_CLASS, !!settings.discordThemeSolid);
    setInputTracking(true);
  } catch (error) {
    if (ticket === revision) console.warn("[Discord Theme] Could not apply theme:", error);
  }
}

function scheduleApply() {
  revision++;
  if (!settings?.discordThemeEnabled) {
    if (applyTimer !== null) clearTimeout(applyTimer);
    applyTimer = null;
    removeTheme();
    return;
  }
  if (applyTimer !== null) return;
  // A fixed coalescing window, not an unbounded debounce.
  applyTimer = setTimeout(() => {
    applyTimer = null;
    void applyLatest();
  }, 100);
}

// Listen before the initial read and merge any changes that arrive during it.
const initialChanges = {};
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  let relevant = false;
  for (const key of KEYS) {
    if (!Object.prototype.hasOwnProperty.call(changes, key)) continue;
    (settings || initialChanges)[key] = changes[key].newValue;
    relevant = true;
  }
  if (relevant && settings) scheduleApply();
});

chrome.storage.local.get(KEYS).then(result => {
  settings = { ...result, ...initialChanges };
  scheduleApply();
}).catch(error => console.warn("[Discord Theme] Could not load settings:", error));
})();
