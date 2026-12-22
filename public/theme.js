// Loaded in <head> so a saved colour is applied before the first paint.
const DEFAULT_COLOUR = "#9d2bff";
const COLOURS = [
  ["Red", "#ff2b3d"], ["Orange", "#ff7a1a"], ["Amber", "#ffb01f"], ["Yellow", "#ffe330"],
  ["Lime", "#b4f02c"], ["Green", "#2fd651"], ["Forest", "#1d7a3e"], ["Mint", "#5cf2b8"],
  ["Teal", "#12b5a6"], ["Cyan", "#22e0f5"], ["Sky", "#4fb4ff"], ["Blue", "#2463ff"],
  ["Navy", "#1b2a8f"], ["Indigo", "#5b3dff"], ["Purple", "#9d2bff"], ["Lilac", "#c9a2ff"],
  ["Magenta", "#f02bd6"], ["Hot pink", "#ff3d94"], ["Blush", "#ffb3cb"], ["Maroon", "#8c1531"],
  ["Brown", "#8a5230"], ["White", "#ffffff"], ["Silver", "#a9adb8"], ["Black", "#111111"]
];

const colour = (() => {
  const isHex = value => /^#[0-9a-f]{6}$/i.test(value);
  const toRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const toHex = rgb => `#${rgb.map(v => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

  function toHsl(hex) {
    const [r, g, b] = toRgb(hex).map(v => v / 255);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const range = max - min;
    const l = (max + min) / 2;
    if (!range) return { h: 0, s: 0, l: l * 100 };
    const s = range / (1 - Math.abs(2 * l - 1));
    let h = max === r ? ((g - b) / range) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
    h = (h * 60 + 360) % 360;
    return { h, s: s * 100, l: l * 100 };
  }

  function fromHsl({ h, s, l }) {
    const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
    const channel = n => {
      const k = (n + h / 30) % 12;
      return 255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    };
    return toHex([channel(0), channel(8), channel(4)]);
  }

  function luminance(hex) {
    const [r, g, b] = toRgb(hex).map(v => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrast(a, b) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  }

  // Lighten a colour only as far as it needs to be readable on the background.
  function readableOn(hex, background, target) {
    const rgb = toRgb(hex);
    for (let mix = 0; mix < 1; mix += 0.04) {
      const candidate = toHex(rgb.map(v => v + (255 - v) * mix));
      if (contrast(candidate, background) >= target) return candidate;
    }
    return "#ffffff";
  }

  function apply(hex) {
    const { h, s, l } = toHsl(hex);
    const grey = s < 12;
    const tint = Math.min(s, 60);
    const panel = fromHsl({ h, s: tint * 0.7, l: 13 });
    const shift = (degrees, lightness) => grey
      ? fromHsl({ h, s, l: Math.max(20, Math.min(92, l + (l > 50 ? -1 : 1) * Math.abs(degrees) / 2.5)) })
      : fromHsl({ h: (h + degrees + 360) % 360, s: Math.max(s, 60), l: lightness });
    const values = {
      "--accent": hex,
      "--accent-2": shift(48, 60),
      "--accent-3": shift(-62, 66),
      "--on-accent": contrast("#ffffff", hex) >= 3.6 ? "#ffffff" : "#15101c",
      "--accent-text": readableOn(hex, panel, 5),
      "--wall": fromHsl({ h, s: tint * 0.75, l: 9 }),
      "--wall-lit": fromHsl({ h, s: tint, l: 20 }),
      "--panel": panel,
      "--deep": fromHsl({ h, s: tint, l: 5 })
    };
    for (const [name, value] of Object.entries(values)) {
      document.documentElement.style.setProperty(name, value);
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", values["--wall"]);
  }

  return { isHex, toHsl, fromHsl, apply };
})();

let savedColour = null;
try { savedColour = localStorage.getItem("snow-lii-colour"); } catch { /* storage blocked */ }
let currentColour = colour.isHex(savedColour) ? savedColour : DEFAULT_COLOUR;
colour.apply(currentColour);
