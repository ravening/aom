/**
 * The mouse pointers, drawn as SVG so the player can see what a click will do
 * before they make it: a sword over an enemy, a pick over a tree, a hammer over
 * a building site. A CSS keyword cursor cannot say "attack", which made
 * right-clicking an enemy feel like guesswork.
 */

/** The spot the pointer's point sits on, in pixels inside the 32×32 box. */
interface Hotspot {
  x: number;
  y: number;
}

function svgCursor(body: string, hotspot: Hotspot, fallback: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${body}</svg>`;
  // The data URL is quoted because the SVG holds '#' colours.
  const url = `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}") ${hotspot.x} ${hotspot.y}`;
  return `${url}, ${fallback}`;
}

/**
 * A sword pointing at the enemy: steel blade, gold crossguard, brown grip and a
 * dark outline, so it reads on grass, sand and water alike.
 */
export const SWORD_CURSOR = svgCursor(
  `<g stroke="#1a1410" stroke-width="1.4" stroke-linejoin="round">
     <path d="M26 4 L28 6 L14 20 L11 21 L12 18 Z" fill="#d8dee6"/>
     <path d="M11 18 L14 21 L10.5 24.5 L7.5 21.5 Z" fill="#8a9099"/>
     <path d="M7 21 L11 25 L8.5 27.5 L4.5 23.5 Z" fill="#c9a13b"/>
     <path d="M4 23 L9 28 L6.5 30.5 L1.5 25.5 Z" fill="#7a5a36"/>
     <circle cx="2.6" cy="29.4" r="2.2" fill="#c9a13b"/>
   </g>`,
  { x: 26, y: 4 },
  "crosshair",
);

/** A red-ringed sword: the enemy is out of reach of anything the player has selected. */
export const SWORD_FORBIDDEN_CURSOR = svgCursor(
  `<g stroke="#1a1410" stroke-width="1.4" stroke-linejoin="round" opacity="0.85">
     <path d="M26 4 L28 6 L14 20 L11 21 L12 18 Z" fill="#a8aeb6"/>
     <path d="M11 18 L14 21 L10.5 24.5 L7.5 21.5 Z" fill="#6a7079"/>
     <path d="M7 21 L11 25 L8.5 27.5 L4.5 23.5 Z" fill="#8a7231"/>
     <path d="M4 23 L9 28 L6.5 30.5 L1.5 25.5 Z" fill="#5c4529"/>
   </g>
   <circle cx="16" cy="16" r="14" fill="none" stroke="#c93b3b" stroke-width="2.4" opacity="0.9"/>
   <path d="M7 25 L25 7" stroke="#c93b3b" stroke-width="2.4" opacity="0.9"/>`,
  { x: 26, y: 4 },
  "crosshair",
);

/** A hammer over a half-built building: click to keep building it. */
export const HAMMER_CURSOR = svgCursor(
  `<g stroke="#1a1410" stroke-width="1.4" stroke-linejoin="round">
     <rect x="12" y="3" width="13" height="7" rx="1.5" fill="#9aa1aa"/>
     <rect x="16.5" y="9" width="4" height="20" rx="1.5" fill="#8a6238"/>
   </g>`,
  { x: 18, y: 6 },
  "pointer",
);

const CURSORS = {
  attack: SWORD_CURSOR,
  forbidden: SWORD_FORBIDDEN_CURSOR,
  build: HAMMER_CURSOR,
} as const;

export type CursorName = keyof typeof CURSORS;

/** The CSS cursor value for a named pointer. */
export function cursorCss(name: CursorName): string {
  return CURSORS[name];
}
