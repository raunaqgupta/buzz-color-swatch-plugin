// Color swatches for Buzz (buzz-color-swatch-plugin).
// Renders inline syntax in message text (prose, lists and table cells):
//   {{swatch #0000000d}}             color chip + the color's hex
//   {{swatch #0000000d black-a5}}    color chip + a label
//   {{swatch #0000000d on #1c1c1c}}  chip drawn over a given backdrop
// Colors: #rgb, #rgba, #rrggbb, #rrggbbaa. Brackets around a part are ignored,
// so {{swatch #ccc [gray-1]}} works too. Hovering a swatch shows the color as
// hex, RGB, HSL, HSV and OKLCH.

export const inject = ["react", "conversation"];

const PATTERN = /\{\{\s*swatch\s+([^{}\n]+?)\s*\}\}/gi;
const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const CHECKER = "repeating-conic-gradient(#d4d4d4 0 25%, #ffffff 0 50%) 50% / 5px 5px";

/** Parse a whole {{swatch …}}; returns null when it isn't valid syntax. */
export function parse(text) {
  const m = /^\{\{\s*swatch\s+([^{}\n]+?)\s*\}\}$/i.exec(text);
  if (!m) return null;
  const words = m[1].split(/\s+/).map((w) => w.replace(/^\[|\]$/g, "")).filter(Boolean);
  const color = words.shift();
  if (!color || !HEX.test(color)) return null;
  let backdrop;
  const on = words.findIndex((w) => w.toLowerCase() === "on");
  if (on !== -1) {
    backdrop = words[on + 1];
    if (!backdrop || !HEX.test(backdrop)) return null;
    words.splice(on, 2);
  }
  return { color, backdrop, label: words.join(" ") || color };
}

// ---------- Color conversions ----------

export function rgba(hex) {
  let h = hex.slice(1);
  if (h.length <= 4) h = [...h].map((c) => c + c).join("");
  const n = (i) => parseInt(h.slice(i, i + 2), 16);
  return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 };
}

/** Parse a computed CSS color ("rgb(…)", "rgba(…)", "color(srgb …)"). */
function cssColor(value) {
  const nums = (value || "").match(/[\d.]+%?/g);
  if (!nums || nums.length < 3) return null;
  const srgb = value.startsWith("color(");
  const ch = (v) => (srgb ? parseFloat(v) * 255 : parseFloat(v));
  const a = nums[3] === undefined ? 1 : nums[3].endsWith("%") ? parseFloat(nums[3]) / 100 : parseFloat(nums[3]);
  return { r: ch(nums[0]), g: ch(nums[1]), b: ch(nums[2]), a };
}

/** `top` drawn over an opaque `bottom`. */
function over(top, bottom) {
  const mix = (k) => top[k] * top.a + bottom[k] * (1 - top.a);
  return { r: mix("r"), g: mix("g"), b: mix("b"), a: 1 };
}

function luminance({ r, g, b }) {
  const lin = (v) => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(x, y) {
  const [hi, lo] = [luminance(x), luminance(y)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

/** The opaque color actually showing behind `el`: its own and its ancestors'
 * backgrounds, composited from the page up. */
function effectiveBackground(el) {
  const layers = [];
  for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
    const c = cssColor(getComputedStyle(node).backgroundColor);
    if (c && c.a > 0) {
      layers.push(c);
      if (c.a >= 1) break;
    }
  }
  const dark = document.documentElement.classList.contains("dark");
  let bg = dark ? { r: 0, g: 0, b: 0, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
  for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
  return bg;
}

/** Below this contrast with what's behind it, the dot gets a ring. */
export const RING_BELOW = 1.5;

const round = (v, d = 0) => {
  const f = 10 ** d;
  const x = Math.round(v * f) / f;
  return Object.is(x, -0) ? 0 : x;
};

function hueOf(r, g, b, max, delta) {
  if (delta === 0) return 0;
  let h;
  if (max === r) h = ((g - b) / delta) % 6;
  else if (max === g) h = (b - r) / delta + 2;
  else h = (r - g) / delta + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

/** All the formats shown in the tooltip, as display strings. */
export function formats(hex) {
  const { r, g, b, a } = rgba(hex);
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B), delta = max - min;
  const hue = hueOf(R, G, B, max, delta);

  const l = (max + min) / 2;
  const sl = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  const sv = max === 0 ? 0 : delta / max;

  // sRGB → linear → OKLab → OKLCH (Björn Ottosson's matrices).
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const lr = lin(R), lg = lin(G), lb = lin(B);
  const L_ = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const M_ = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const S_ = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const okL = 0.2104542553 * L_ + 0.793617785 * M_ - 0.0040720468 * S_;
  const okA = 1.9779984951 * L_ - 2.428592205 * M_ + 0.4505937099 * S_;
  const okB = 0.0259040371 * L_ + 0.7827717662 * M_ - 0.808675766 * S_;
  const C = Math.sqrt(okA * okA + okB * okB);
  let okH = (Math.atan2(okB, okA) * 180) / Math.PI;
  if (okH < 0) okH += 360;
  if (C < 0.0002) okH = 0;

  const alpha = a < 1 ? ` / ${round(a * 100)}%` : "";
  const hexOut = hex.length === 4 || hex.length === 5
    ? "#" + [...hex.slice(1)].map((c) => c + c).join("")
    : hex;
  return [
    ["HEX", hexOut.toLowerCase()],
    ["RGB", `rgb(${r} ${g} ${b}${alpha})`],
    ["HSL", `hsl(${round(hue)} ${round(sl * 100)}% ${round(l * 100)}%${alpha})`],
    ["HSV", `hsv(${round(hue)} ${round(sv * 100)}% ${round(max * 100)}%${alpha})`],
    ["OKLCH", `oklch(${round(okL * 100, 1)}% ${round(C, 3)} ${round(okH, 1)}${alpha})`],
  ];
}

// ---------- Rendering ----------

export function apply(ctx) {
  const React = ctx.react;
  const h = React.createElement;

  // The host's Tooltip renders in a portal, so it escapes the message list's
  // clipping; a position:fixed popover inside the row did not show.
  const ui = ctx.reflect?.get?.("ui");
  const mono = { fontFamily: "ui-monospace, monospace" };

  function Details({ spec }) {
    const rows = formats(spec.color);
    if (spec.backdrop) rows.push(["ON", spec.backdrop.toLowerCase()]);
    return h(
      "span",
      {
        style: {
          display: "grid",
          gridTemplateColumns: "auto auto",
          columnGap: "10px",
          rowGap: "2px",
          textAlign: "left",
          whiteSpace: "nowrap",
        },
      },
      rows.flatMap(([name, value]) => [
        h("span", { key: name + "k", style: { opacity: 0.7 } }, name),
        h("span", { key: name + "v", style: mono }, value),
      ]),
    );
  }

  function Swatch({ spec }) {
    const pillRef = React.useRef(null);
    const [ring, setRing] = React.useState(true);
    React.useEffect(() => {
      const el = pillRef.current;
      if (!el) return undefined;
      const measure = () => {
        const bg = effectiveBackground(el);
        let dot = rgba(spec.color);
        if (dot.a < 1) dot = over(dot, spec.backdrop ? rgba(spec.backdrop) : bg);
        setRing(contrast(dot, bg) < RING_BELOW);
      };
      measure();
      // Re-check when the theme flips (Buzz toggles html.dark).
      const observer = new MutationObserver(measure);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
      return () => observer.disconnect();
    }, [spec.color, spec.backdrop]);
    const fill = `linear-gradient(${spec.color}, ${spec.color})`;
    const isHex = spec.label === spec.color;
    const plainTitle = formats(spec.color).map(([n, v]) => `${n}  ${v}`).join("\n")
      + (spec.backdrop ? `\nON  ${spec.backdrop.toLowerCase()}` : "");
    // A pill like Buzz's inline code (Markdown.module.css `.document code`):
    // the subtle filled background, with a circular chip and the label.
    const body = h(
      "span",
      {
        ref: pillRef,
        tabIndex: 0,
        title: ui?.Tooltip ? undefined : plainTitle,
        style: {
          display: "inline-flex",
          alignItems: "center",
          gap: "0.35em",
          verticalAlign: "baseline",
          padding: "var(--space-half, 2px) var(--space-1h, 6px) var(--space-half, 2px) var(--space-half, 2px)",
          borderRadius: "999px",
          background: "var(--affordance-subtle)",
          lineHeight: 1.2,
          whiteSpace: "nowrap",
          cursor: "default",
          outline: "none",
        },
      },
      h("span", {
        "aria-hidden": "true",
        style: {
          display: "inline-block",
          flexShrink: 0,
          // Whole pixels and a real border: an inset shadow on a fractional
          // 1em circle antialiased into a broken-looking ring.
          boxSizing: "border-box",
          width: "12px",
          height: "12px",
          borderRadius: "50%",
          border: `1px solid ${ring ? "var(--border-standard)" : "transparent"}`,
          background: `${fill}, ${spec.backdrop ? `linear-gradient(${spec.backdrop}, ${spec.backdrop})` : CHECKER}`,
          // The fill runs under a transparent border, so ringless dots stay round.
          backgroundOrigin: "border-box",
        },
      }),
      h(
        "span",
        {
          style: isHex
            ? { fontFamily: "var(--font-system-mono, ui-monospace, monospace)", fontSize: "var(--text-mono-sm, 0.9em)" }
            : { fontSize: "0.9em" },
        },
        spec.label,
      ),
    );
    return ui?.Tooltip ? h(ui.Tooltip, { content: h(Details, { spec }) }, body) : body;
  }

  ctx.conversation.registerInline({
    id: "swatches",
    title: "Color swatches",
    matches: (content) => {
      const ranges = [];
      for (const m of content.text.matchAll(PATTERN)) {
        if (parse(m[0])) ranges.push({ start: m.index, end: m.index + m[0].length });
      }
      return ranges;
    },
    component: ({ text }) => {
      const spec = parse(text);
      return spec ? h(Swatch, { spec }) : text;
    },
  });
}
