// Snow crystals drifting down over the homepage.
//
// Deliberately outside React. As a client component the layer could only
// appear once the whole homepage had streamed and hydrated — measured at
// ~750 ms after navigation, half a second after the page was already on
// screen, which is exactly the lag that reads as "the snow takes a while to
// start". Driven from `instrumentation-client.ts` instead, it runs before
// hydration and the flakes are falling as soon as the document is there.
//
// The animation itself is still react-snowfall: `SnowfallCanvas` is the
// engine behind its component and takes a plain canvas, so nothing about the
// flakes' look or motion changed with the move.
import { SnowfallCanvas } from "react-snowfall";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const PHONE = "(max-width: 639px)";

type Mode = "off" | "phone" | "desktop";

/** Nothing at all for visitors who ask their system for reduced motion. */
function getMode(): Mode {
  if (window.matchMedia(REDUCED_MOTION).matches) return "off";
  return window.matchMedia(PHONE).matches ? "phone" : "desktop";
}

// A few dozen slow flakes on a desktop and half that on a phone, so it reads
// as a winter touch for Para d'Hiver rather than weather over the products.
const FLAKE_COUNT = { desktop: 30, phone: 15 } as const;

// A frosted blue-grey rather than white: the page ground is white, where white
// flakes would vanish, and this tone still shows softly over the plum bands
// and photographs.
const FROST = "#a0b8cc";

// Rasterised once, close to the size they are drawn at, so the downscale each
// flake gets stays clean instead of shimmering on thin lines. The drawings
// use a 100-unit box centred on the origin.
const RASTER = 48;
const BOX = 100;

/** One arm repeated every 60°, which is what makes a crystal read as a crystal. */
function sixfold(ctx: CanvasRenderingContext2D, arm: (ctx: CanvasRenderingContext2D) => void) {
  for (let angle = 0; angle < 360; angle += 60) {
    ctx.save();
    ctx.rotate((angle * Math.PI) / 180);
    arm(ctx);
    ctx.restore();
  }
}

// Three six-fold crystals. Strokes are thick for their 100-unit box because a
// flake is drawn at ~11–22px.
const CRYSTALS: ((ctx: CanvasRenderingContext2D) => void)[] = [
  // Fern: a spine with two pairs of side branches.
  (ctx) => sixfold(ctx, (c) => c.stroke(new Path2D("M0 0V-45M0-29l-11-11M0-29l11-11M0-15l-8-8M0-15l8-8"))),
  // Arrow tips around a small hexagonal core.
  (ctx) => {
    sixfold(ctx, (c) => c.stroke(new Path2D("M0-11V-44M-9-35L0-44 9-35")));
    ctx.stroke(new Path2D("M0-11 9.5-5.5V5.5L0 11-9.5 5.5V-5.5Z"));
  },
  // Star with beaded tips.
  (ctx) =>
    sixfold(ctx, (c) => {
      c.stroke(new Path2D("M0 0V-34"));
      c.beginPath();
      c.arc(0, -42, 6, 0, Math.PI * 2);
      c.fill();
    }),
];

/**
 * The three flakes, drawn once and kept.
 *
 * Painted straight onto a canvas with Path2D rather than rasterised from an
 * SVG data URL through an `Image`: decoding that image is asynchronous, and
 * the snow cannot start before it resolves.
 */
let crystalCache: HTMLCanvasElement[] | null = null;

function crystals(): HTMLCanvasElement[] {
  if (crystalCache) return crystalCache;
  const scale = RASTER / BOX;
  crystalCache = CRYSTALS.map((draw) => {
    const canvas = document.createElement("canvas");
    canvas.width = RASTER;
    canvas.height = RASTER;
    const ctx = canvas.getContext("2d");
    if (!ctx) return canvas;
    ctx.translate(RASTER / 2, RASTER / 2);
    ctx.scale(scale, scale);
    ctx.strokeStyle = FROST;
    ctx.fillStyle = FROST;
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    draw(ctx);
    return canvas;
  });
  return crystalCache;
}

// For image flakes react-snowfall reads `radius` as the drawn size in px.
const SIZE: [number, number] = [11, 22];
const SPEED: [number, number] = [0.35, 1];
const WIND: [number, number] = [-0.2, 0.5];
const ROTATION: [number, number] = [-0.6, 0.6];
const OPACITY: [number, number] = [0.6, 0.95];

/** The homepage, and only the homepage. */
const SNOWS_HERE = (pathname: string) => pathname === "/";

type Layer = { canvas: HTMLCanvasElement; engine: SnowfallCanvas };

let layer: Layer | null = null;
let listening = false;
let currentPath = "/";

/** The canvas is stretched by CSS; its backing store has to follow the pixels. */
function resize() {
  if (!layer) return;
  layer.canvas.width = layer.canvas.clientWidth;
  layer.canvas.height = layer.canvas.clientHeight;
}

function start(mode: Exclude<Mode, "off">) {
  if (layer) {
    layer.engine.updateConfig({ snowflakeCount: FLAKE_COUNT[mode] });
    return;
  }
  const canvas = document.createElement("canvas");
  // Never takes a click, and hidden from screen readers: it is decoration.
  // setAttribute rather than the `ariaHidden` property, which only older
  // browsers would quietly ignore — leaving a canvas in the a11y tree.
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40";
  document.body.appendChild(canvas);
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight;

  const engine = new SnowfallCanvas(canvas, {
    images: crystals(),
    opacity: OPACITY,
    radius: SIZE,
    rotationSpeed: ROTATION,
    snowflakeCount: FLAKE_COUNT[mode],
    speed: SPEED,
    wind: WIND,
  });
  layer = { canvas, engine };
}

function stop() {
  if (!layer) return;
  layer.engine.pause();
  layer.canvas.remove();
  layer = null;
}

/**
 * Puts the snow where it belongs for a given route.
 *
 * Called once on load and again on every client navigation, so leaving the
 * homepage takes the canvas down with it instead of snowing over the shop.
 */
export function syncSnow(pathname: string) {
  currentPath = pathname;

  if (!listening) {
    listening = true;
    // Switching the preference mid-visit stops (or starts) the snow, and a
    // window resized across the phone breakpoint re-reads the flake count.
    for (const query of [REDUCED_MOTION, PHONE]) {
      window.matchMedia(query).addEventListener("change", () => syncSnow(currentPath));
    }
    window.addEventListener("resize", resize);
  }

  const mode = getMode();
  if (mode === "off" || !SNOWS_HERE(pathname)) {
    stop();
    return;
  }
  start(mode);
  resize();
}
