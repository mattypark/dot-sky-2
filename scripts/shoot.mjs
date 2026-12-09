// Takes screenshots of the hello screen's states for the design boards, in headless Chrome.
// Run from the project root:
//   node scripts/shoot.mjs                     this repo, with a stand-in for the API
//   node scripts/shoot.mjs --base http://127.0.0.1:4793/   a running copy of the full site
//   node scripts/shoot.mjs --only b-review --sizes 1440
// Files land in build/screenshots/hello/<size>/<scene>.png. Nothing is sent anywhere.
import { launch, sleep } from "./lib/cdp.mjs";
import { serve } from "./lib/serve.mjs";

const SIZES = {
  375: { width: 375, height: 812, mobile: true, scale: 2 },
  768: { width: 768, height: 1024, mobile: false, scale: 2 },
  1440: { width: 1440, height: 900, mobile: false, scale: 1 },
};
const MESSAGE = "Hey Matthew, I run a small design studio in Austin. Want to talk about Nudgy?";

const args = process.argv.slice(2);
const option = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : null);
const root = new URL("..", import.meta.url).pathname;
const outDir = option("out") ?? `${root}build/screenshots/hello`;
const only = option("only");
const sizes = (option("sizes") ?? "375,768,1440").split(",");

// Runs before the page's own code: says there is an API and answers it without a network.
const STAND_IN = `
  document.addEventListener("DOMContentLoaded", () => {
    const meta = document.createElement("meta");
    meta.name = "sky:api";
    meta.content = "/api";
    document.head.append(meta);
  });
  const realFetch = window.fetch.bind(window);
  window.fetch = (url, init) => {
    if (!String(url).startsWith("/api/")) return realFetch(url, init);
    const failed = String(init?.body ?? "").includes("fail@example.com");
    return Promise.resolve(new Response(JSON.stringify({ success: !failed }), { status: failed ? 502 : 200 }));
  };
`;

const press = (text) => `(() => {
  const node = [...document.querySelectorAll('.chat button, .chat a')].find((item) => item.textContent.trim() === ${JSON.stringify(text)});
  if (!node) throw new Error('no button: ' + ${JSON.stringify(text)});
  node.click();
})()`;
const type = (text) => `(() => {
  const field = [...document.querySelectorAll('.chat__input')].find((item) => !item.hidden);
  field.value = ${JSON.stringify(text)};
  field.dispatchEvent(new Event('input', { bubbles: true }));
})()`;
const submit = `document.querySelector('.chat__form').requestSubmit()`;
const answer = (text) => [type(text), submit];

// Each scene: which version, then the steps that lead to the moment to photograph.
const SCENES = [
  { name: "a-home", query: "", steps: [] },
  { name: "a-message", query: "", steps: [press("Send me a message"), type(MESSAGE)] },
  { name: "a-email", query: "", steps: [press("Send me a message"), ...answer(MESSAGE), ...answer("Dana Reyes"), type("dana@reyes.studio")] },
  { name: "a-wrong-email", query: "", steps: [press("Send me a message"), ...answer(MESSAGE), ...answer("Dana Reyes"), ...answer("dana@reyes")] },
  { name: "a-sent", query: "", steps: [press("Send me a message"), ...answer(MESSAGE), ...answer("Dana Reyes"), ...answer("dana@reyes.studio")], settle: 4200 },
  { name: "a-failed", query: "", steps: [press("Send me a message"), ...answer(MESSAGE), ...answer("Dana Reyes"), ...answer("fail@example.com")], settle: 4200 },
  { name: "b-home", query: "?hello=b", steps: [] },
  { name: "b-topic", query: "?hello=b", steps: [press("Send a message")] },
  { name: "b-message", query: "?hello=b", steps: [press("Send a message"), press("Nudgy"), type(MESSAGE)] },
  { name: "b-review", query: "?hello=b", steps: [press("Send a message"), press("Nudgy"), ...answer(MESSAGE), ...answer("Dana Reyes"), ...answer("dana@reyes.studio")] },
  { name: "b-sent", query: "?hello=b", steps: [press("Send a message"), press("Nudgy"), ...answer(MESSAGE), ...answer("Dana Reyes"), ...answer("dana@reyes.studio"), press("Send")], settle: 4800 },
  { name: "b-call", query: "?hello=b", steps: [press("Book a call")] },
  { name: "b-news", query: "?hello=b", steps: [press("Get the newsletter"), type("dana@reyes.studio")] },
  { name: "b-news-sent", query: "?hello=b", steps: [press("Get the newsletter"), ...answer("dana@reyes.studio")], settle: 1200 },
];

const server = option("base") ? null : await serve(root);
const base = option("base") ?? server.url;
// The Mac's own graphics: the software renderer draws this page about once a second.
const page = await launch({ gpu: true });

async function waitFor(expression, timeout = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await page.evaluate(expression).catch(() => false)) return;
    await sleep(100);
  }
  throw new Error(`timed out waiting for ${expression}`);
}

// Enter the site, go to the hello screen, and wait until the sky has finished lifting.
async function openHello(url) {
  await page.goto(url);
  await sleep(300);
  await waitFor(`document.querySelector('.loader')?.dataset.ready === 'true'`);
  await page.key("Enter");
  await waitFor(`document.getElementById('app').dataset.revealed === 'true'`);
  await sleep(1200);
  await page.key("End");
  await waitFor(`document.getElementById('app').dataset.hello === 'true'`);
  // Wait for the box itself, then for the sky to finish lifting.
  await waitFor(`getComputedStyle(document.querySelector('.hello__chat')).opacity === '1'`, 40000);
  await sleep(2200);
}

try {
  if (!option("base")) await page.send("Page.addScriptToEvaluateOnNewDocument", { source: STAND_IN });
  for (const size of sizes) {
    const { width, height, mobile, scale } = SIZES[size];
    await page.viewport(width, height, { mobile, scale });
    for (const scene of SCENES) {
      if (only && !scene.name.includes(only)) continue;
      await openHello(`${base}${scene.query}`);
      for (const step of scene.steps) {
        await page.evaluate(step);
        await sleep(350);
      }
      await sleep(scene.settle ?? 700);
      await page.shot(`${outDir}/${size}/${scene.name}.png`);
      console.log(`${size}/${scene.name}.png`);
    }
  }
} finally {
  await page.close();
  server?.close();
}
