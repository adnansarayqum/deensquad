import screens from "./splash-screens.json";

/**
 * The launch pictures an installed iPhone or iPad app shows while it opens (drawn by `npm run splash` into
 * public/splash). iOS picks the one whose media query matches the screen exactly, and shows none otherwise.
 */
export const STARTUP_IMAGES = (screens as [number, number, number][]).map(([w, h, ratio]) => ({
  url: `/splash/${w}x${h}@${ratio}.png`,
  media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
}));
