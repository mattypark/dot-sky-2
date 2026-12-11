// Makes the pictures painted by scripts/posters/, in headless Chrome:
//   - paper plane posters, 2160 × 2700 PNGs (4:5)
//   - LinkedIn banners of the same grounds, 3168 × 792 PNGs (4:1)
//   - the backgrounds behind the site's entries, 1600 × 1000 WebPs in assets/grounds/
// Run from the project root: node scripts/posters.mjs   (add --only <part of a file name>)
// Posters and banners land in build/posters/. The backgrounds need `cwebp` (brew install webp).
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { launch, sleep } from "./lib/cdp.mjs";
import { serve } from "./lib/serve.mjs";

const root = new URL("..", import.meta.url).pathname;
const outDir = `${root}build/posters`;
const groundsDir = `${root}assets/grounds`;
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;

const POSTERS = ["sky", "field", "rush", "reply", "green", "blue"];
const SHAPES = [
  { shape: "poster", width: 1080, height: 1350, prefix: "plane" },
  { shape: "banner", width: 1584, height: 396, prefix: "linkedin" },
];
// Which ground sits behind which entry on the site (the entry's id in src/content.js).
const BEHIND = { nudgy: "sky", axiom: "rush", terac: "deep", instagram: "dusk", youtube: "ember", github: "slate" };
const SCREEN = { width: 1600, height: 1000 };
const WEBP_QUALITY = "82";

const server = await serve(root);
const page = await launch({ gpu: true });

async function waitFor(expression, timeout = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await page.evaluate(expression).catch(() => false)) return;
    await sleep(100);
  }
  throw new Error(`timed out waiting for ${expression}`);
}

async function paint(ground, shape, file) {
  await page.goto(`${server.url}scripts/posters/index.html?p=${ground}&shape=${shape}`);
  await waitFor(`document.documentElement.dataset.painted === 'true'`);
  await sleep(400);
  await page.shot(file);
}

try {
  for (const { shape, width, height, prefix } of SHAPES) {
    await page.viewport(width, height, { scale: 2 });
    for (const name of POSTERS) {
      const file = `${prefix}-${name}.png`;
      if (only && !file.includes(only)) continue;
      await paint(name, shape, `${outDir}/${file}`);
      console.log(file);
    }
  }

  // The site's backgrounds are soft, so one pixel per point is plenty, and WebP keeps them small.
  await page.viewport(SCREEN.width, SCREEN.height, { scale: 1 });
  mkdirSync(groundsDir, { recursive: true });
  for (const [entry, ground] of Object.entries(BEHIND)) {
    const file = `ground-${entry}.png`;
    if (only && !file.includes(only)) continue;
    await paint(ground, "screen", `${outDir}/${file}`);
    execFileSync("cwebp", ["-quiet", "-q", WEBP_QUALITY, `${outDir}/${file}`, "-o", `${groundsDir}/${entry}.webp`]);
    console.log(`assets/grounds/${entry}.webp`);
  }
} finally {
  await page.close();
  server.close();
}
