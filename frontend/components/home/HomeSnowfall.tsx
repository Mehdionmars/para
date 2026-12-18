"use client";

import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import Snowfall from "react-snowfall";

/**
 * Snow crystals drifting down over the homepage.
 *
 * One fixed layer above the page that never takes a click (pointer-events:
 * none) and is hidden from screen readers. Deliberately sparse: a few dozen
 * slow flakes on a desktop and half that on a phone, so it reads as a winter
 * touch for Para d'Hiver rather than weather over the products.
 *
 * Nothing renders for visitors who ask their system for reduced motion, and
 * the snow stops if they switch that preference on mid-visit. Browsers already
 * suspend the animation frame loop in a hidden tab, and react-snowfall moves
 * each flake by the time elapsed and wraps it round, so coming back to the tab
 * does not bring every flake down at once.
 */

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const PHONE = "(max-width: 639px)";

type Mode = "off" | "phone" | "desktop";

function subscribe(onChange: () => void) {
  const queries = [REDUCED_MOTION, PHONE].map((query) => window.matchMedia(query));
  for (const query of queries) query.addEventListener("change", onChange);
  return () => {
    for (const query of queries) query.removeEventListener("change", onChange);
  };
}

function getMode(): Mode {
  if (window.matchMedia(REDUCED_MOTION).matches) return "off";
  return window.matchMedia(PHONE).matches ? "phone" : "desktop";
}

// The server knows neither preference, so it renders nothing and the snow
// starts once the page has hydrated — never a canvas the client then removes.
function getServerMode(): Mode {
  return "off";
}

const FLAKE_COUNT = { desktop: 30, phone: 15 } as const;

// A frosted blue-grey rather than white: the page ground is white, where white
// flakes would vanish, and this tone still shows softly over the plum bands
// and photographs.
const FROST = "#a0b8cc";

// Three six-fold crystals, each drawn as one arm repeated every 60°. Strokes
// are thick for their 100-unit box because a flake is drawn at ~11–22px.
const sixfold = (arm: string) => [0, 60, 120, 180, 240, 300].map((a) => `<g transform="rotate(${a})">${arm}</g>`).join("");
const CRYSTALS = [
  // Fern: a spine with two pairs of side branches.
  sixfold('<path d="M0 0V-45M0-29l-11-11M0-29l11-11M0-15l-8-8M0-15l8-8"/>'),
  // Arrow tips around a small hexagonal core.
  `${sixfold('<path d="M0-11V-44M-9-35L0-44 9-35"/>')}<path d="M0-11 9.5-5.5V5.5L0 11-9.5 5.5V-5.5Z"/>`,
  // Star with beaded tips.
  sixfold(`<path d="M0 0V-34"/><circle cy="-42" r="6" fill="${FROST}" stroke="none"/>`),
];

// Rasterised once, close to the size they are drawn at, so the downscale each
// flake gets stays clean instead of shimmering on thin lines.
const RASTER = 48;

function crystalCanvas(body: string): Promise<HTMLCanvasElement> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${RASTER}" height="${RASTER}" viewBox="-50 -50 100 100" fill="none" stroke="${FROST}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = RASTER;
      canvas.height = RASTER;
      canvas.getContext("2d")?.drawImage(img, 0, 0, RASTER, RASTER);
      resolve(canvas);
    };
    img.onerror = reject;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

// For image flakes react-snowfall reads `radius` as the drawn size in px.
const SIZE: [number, number] = [11, 22];
const SPEED: [number, number] = [0.35, 1];
const WIND: [number, number] = [-0.2, 0.5];
const ROTATION: [number, number] = [-0.6, 0.6];
const OPACITY: [number, number] = [0.6, 0.95];

const LAYER: CSSProperties = { position: "fixed", inset: 0, pointerEvents: "none", zIndex: 40 };

export function HomeSnowfall() {
  const mode = useSyncExternalStore(subscribe, getMode, getServerMode);
  const [crystals, setCrystals] = useState<HTMLCanvasElement[] | null>(null);

  useEffect(() => {
    if (mode === "off" || crystals) return;
    let cancelled = false;
    Promise.all(CRYSTALS.map(crystalCanvas))
      .then((canvases) => {
        if (!cancelled) setCrystals(canvases);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mode, crystals]);

  if (mode === "off" || !crystals) return null;

  return (
    <div aria-hidden="true" style={LAYER}>
      <Snowfall
        images={crystals}
        opacity={OPACITY}
        radius={SIZE}
        rotationSpeed={ROTATION}
        snowflakeCount={FLAKE_COUNT[mode]}
        speed={SPEED}
        wind={WIND}
      />
    </div>
  );
}
