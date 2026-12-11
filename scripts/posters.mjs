// Makes the paper plane posters as 2160 × 2700 PNGs (4:5), in headless Chrome.
// Run from the project root: node scripts/posters.mjs
// Files land in build/posters/. Set A is painted from scratch (scripts/posters/); set B is the
// site itself, photographed with its controls put away.
import { launch, sleep } from "./lib/cdp.mjs";
import { serve } from "./lib/serve.mjs";

const WIDTH = 1080;
const HEIGHT = 1350;
const root = new URL("..", import.meta.url).pathname;
const outDir = `${root}build/posters`;
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;

const PAINTED = ["sky", "field", "rush", "reply"];

// Set B: where on the site to stand, what to put away, and the words to lay over the picture.
const FROM_THE_SITE = [
  { name: "plane", entry: 0, line: "No master, except the wind." },
  { name: "nudgy", entry: 1, line: "An assistant that does the next thing." },
  { name: "axiom", entry: 2, line: "Real internships, for young people." },
  { name: "grass", entry: "hello", line: "Say hello.", top: "44%" },
];

// Everything on the site that is a control, not a picture, is taken out, so the clouds fill in
// where it was. The words laid over the picture are marked data-clear, which the sky reads to
// keep its clouds off them.
const PUT_AWAY = `
  .header, .dock, .index, .panel, .hint, .swipe, .hello__chat, .hello__people, .hello__legal { display: none !important; }
  .site-poster { position: fixed; inset: 0; z-index: 90; pointer-events: none; font-family: var(--font-sans); color: #fff; -webkit-font-smoothing: antialiased; }
  .site-poster p { position: absolute; left: 50%; margin: 0; padding: 14px 34px; font-weight: 500; white-space: nowrap; transform: translateX(-50%); text-shadow: 0 2px 22px rgb(0 0 0 / 0.22); }
  .site-poster__line { top: 53.5%; font-size: 27px; letter-spacing: -0.015em; }
  .site-poster__name { bottom: 48px; font-size: 21px; letter-spacing: -0.01em; }
  .hello__sign .hello__name { font-size: 21px; }
`;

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

  for (const name of PAINTED) {
    if (only && !`a-${name}`.includes(only)) continue;
    await page.goto(`${server.url}scripts/posters/index.html?p=${name}`);
    await waitFor(`document.documentElement.dataset.painted === 'true'`);
    await sleep(400);
    await page.shot(`${outDir}/a-${name}.png`);
    console.log(`a-${name}.png`);
  }

  for (const poster of FROM_THE_SITE) {
    if (only && !`b-${poster.name}`.includes(only)) continue;
    await page.goto(server.url);
    await sleep(300);
    await waitFor(`document.getElementById('app').dataset.revealed === 'true'`);
    await sleep(1800);
    if (poster.entry === "hello") {
      await page.key("End");
      await waitFor(`document.getElementById('app').dataset.hello === 'true'`);
    } else {
      for (let step = 0; step < poster.entry; step++) {
        await page.key("ArrowDown");
        await sleep(900);
      }
    }
    await page.evaluate(`(() => {
      const style = document.createElement('style');
      style.textContent = ${JSON.stringify(PUT_AWAY)};
      document.head.append(style);
      const layer = document.createElement('div');
      layer.className = 'site-poster';
      const line = document.createElement('p');
      line.className = 'site-poster__line';
      line.dataset.clear = 'true';
      line.textContent = ${JSON.stringify(poster.line)};
      layer.append(line);
      // On the grass the site signs its own name under the ball.
      if (${JSON.stringify(poster.entry !== "hello")}) {
        const name = document.createElement('p');
        name.className = 'site-poster__name';
        name.dataset.clear = 'true';
        name.textContent = 'Matthew Park';
        layer.append(name);
      }
      document.body.append(layer);
      window.dispatchEvent(new Event('resize'));
    })()`);
    if (poster.top) await page.evaluate(`document.querySelector('.site-poster__line').style.top = ${JSON.stringify(poster.top)}`);
    await sleep(5200);
    await page.shot(`${outDir}/b-${poster.name}.png`);
    console.log(`b-${poster.name}.png`);
  }
} finally {
  await page.close();
  server.close();
}
