// Makes the paper plane posters as 2160 × 2700 PNGs (4:5), in headless Chrome.
// Run from the project root: node scripts/posters.mjs
// Files land in build/posters/. Each one is painted from scratch by scripts/posters/poster.js.
import { launch, sleep } from "./lib/cdp.mjs";
import { serve } from "./lib/serve.mjs";

const WIDTH = 1080;
const HEIGHT = 1350;
const root = new URL("..", import.meta.url).pathname;
const outDir = `${root}build/posters`;
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;

const POSTERS = ["sky", "field", "rush", "reply"];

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
  await page.viewport(WIDTH, HEIGHT, { scale: 2 });

  for (const name of POSTERS) {
    if (only && !name.includes(only)) continue;
    await page.goto(`${server.url}scripts/posters/index.html?p=${name}`);
    await waitFor(`document.documentElement.dataset.painted === 'true'`);
    await sleep(400);
    await page.shot(`${outDir}/plane-${name}.png`);
    console.log(`plane-${name}.png`);
  }
} finally {
  await page.close();
  server.close();
}
