// Draws the iPhone and iPad launch pictures (public/splash/*.png): the crest on mowing stripes, shown for the
// moment the installed app takes to open. iOS only shows one whose size matches the screen exactly, hence the list;
// Android draws its own from the manifest's background colour and icon. Run with `npm run splash` (needs
// Playwright's Chromium; PLAYWRIGHT_CHROMIUM_PATH to reuse an installed one) after changing the crest or the list.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "@playwright/test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "public", "splash");

/** Portrait screens in CSS pixels with their pixel ratio. Keep in step with src/lib/splash.ts. */
const SCREENS = JSON.parse(await readFile(path.join(root, "src", "lib", "splash-screens.json"), "utf8"));

const crest = (await readFile(path.join(root, "public", "icons", "icon-512.png"))).toString("base64");
const font = (
  await readFile(path.join(root, "node_modules", "@fontsource", "bebas-neue", "files", "bebas-neue-latin-400-normal.woff2"))
).toString("base64");

const html = `<!doctype html><html><head><style>
@font-face{font-family:Bebas;src:url(data:font/woff2;base64,${font})}
html,body{margin:0;height:100%}
body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;
background:repeating-linear-gradient(90deg,#1f3d27 0 49px,#26482f 49px 98px)}
img{width:132px;height:132px;border-radius:30px;box-shadow:0 10px 30px rgba(0,0,0,.3)}
span{font:40px/1 Bebas;letter-spacing:2px;color:#fff4e3}
</style></head><body><img src="data:image/png;base64,${crest}"><span>Deen Squad</span></body></html>`;

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });
for (const [w, h, ratio] of SCREENS) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: ratio });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await writeFile(path.join(out, `${w}x${h}@${ratio}.png`), await page.screenshot({ type: "png" }));
  await page.close();
}
await browser.close();
console.log(`Wrote ${SCREENS.length} launch pictures to public/splash`);
