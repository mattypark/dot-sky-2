// Makes the paper plane posters as 2160 × 2700 PNGs (4:5), and LinkedIn banners of the same four
// grounds as 3168 × 792 PNGs (4:1), in headless Chrome.
// Run from the project root: node scripts/posters.mjs
// Files land in build/posters/. Each one is painted from scratch by scripts/posters/poster.js.
import { launch, sleep } from "./lib/cdp.mjs";
import { serve } from "./lib/serve.mjs";

const SHAPES = [
  { shape: "poster", width: 1080, height: 1350, prefix: "plane" },
  { shape: "banner", width: 1584, height: 396, prefix: "linkedin" },
];
const root = new URL("..", import.meta.url).pathname;
const outDir = `${root}build/posters`;
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;

const POSTERS = ["sky", "field", "rush", "reply", "green", "blue"];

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

try {
  for (const { shape, width, height, prefix } of SHAPES) {
    await page.viewport(width, height, { scale: 2 });
    for (const name of POSTERS) {
      const file = `${prefix}-${name}.png`;
      if (only && !file.includes(only)) continue;
      await page.goto(`${server.url}scripts/posters/index.html?p=${name}&shape=${shape}`);
      await waitFor(`document.documentElement.dataset.painted === 'true'`);
      await sleep(400);
      await page.shot(`${outDir}/${file}`);
      console.log(file);
    }
  }
} finally {
  await page.close();
  server.close();
}
