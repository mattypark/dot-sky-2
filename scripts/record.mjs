// Records the parts of the site that move, for the design boards: the ball, the opening and the
// say-hello box. Headless Chrome with the Mac's own graphics, frames stitched by ffmpeg.
// Run from the project root:
//   node scripts/record.mjs                    this repo, with a stand-in for the API
//   node scripts/record.mjs --base http://127.0.0.1:4794/   a running copy of the full site
//   node scripts/record.mjs --only ball
//   node scripts/record.mjs --only hello-glass-b    one clip per run is kindest to a busy Mac
// The looks of the box and of the cursor are recorded one clip each (…-a, …-b, …-c);
// scripts/pair.py then sets them side by side.
// Files land in build/screenshots/motion/<name>.mp4 and .gif. Nothing is sent anywhere.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { launch, sleep } from "./lib/cdp.mjs";
import { serve } from "./lib/serve.mjs";

const WIDTH = 1440;
const HEIGHT = 900;
const GIF_FPS = 20;
const MESSAGE = "Hey Matthew, I run a small design studio in Austin. Want to talk about Nudgy?";
const TYPING_MS = 28;

const args = process.argv.slice(2);
const option = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : null);
const root = new URL("..", import.meta.url).pathname;
const outDir = option("out") ?? `${root}build/screenshots/motion`;
const only = option("only");

// Same stand-in as shoot.mjs: says there is an API and answers it without a network.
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
    return Promise.resolve(new Response(JSON.stringify({ success: true }), { status: 200 }));
  };
`;

const server = option("base") ? null : await serve(root);
const base = option("base") ?? server.url;
const page = await launch({ gpu: true });

let frames = null;
page.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
  frames?.push({ data, at: metadata.timestamp });
  page.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
});

const read = (expression) => page.evaluate(expression);

async function waitFor(expression, timeout = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await read(expression).catch(() => false)) return;
    await sleep(50);
  }
  throw new Error(`timed out waiting for ${expression}`);
}

async function openHello(query = "") {
  await page.goto(`${base}${query}`);
  await sleep(300);
  await waitFor(`document.getElementById('app').dataset.revealed === 'true'`);
  await sleep(1500);
  await page.key("End");
  await waitFor(`getComputedStyle(document.querySelector('.hello__chat')).opacity === '1'`);
  await sleep(2200);
}

const centreOf = (selector) =>
  read(`(() => {
    const rect = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  })()`);
const mouse = (type, x, y, extra = {}) => page.send("Input.dispatchMouseEvent", { type, x, y, ...extra });
const press = (text) =>
  read(`[...document.querySelectorAll('.chat button, .chat a')].find((item) => item.textContent.trim() === ${JSON.stringify(text)}).click()`);
const submit = () => read(`document.querySelector('.chat__form').requestSubmit()`);

// Types into the box one letter at a time, the way it looks when a person does it.
async function typeOut(text) {
  for (let length = 1; length <= text.length; length++) {
    await read(`(() => {
      const field = [...document.querySelectorAll('.chat__input')].find((item) => !item.hidden);
      field.value = ${JSON.stringify(text.slice(0, length))};
      field.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(TYPING_MS);
  }
  await sleep(450);
}

async function answer(text) {
  await typeOut(text);
  await submit();
  await sleep(900);
}

// Records what `action` does. `crop` is the part of the screen to keep: { x, y, width, height }.
async function record(name, crop, action) {
  if (only && !name.includes(only)) return;
  const dir = `${outDir}/frames-${name}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  frames = [];
  await page.send("Page.startScreencast", { format: "jpeg", quality: 92, everyNthFrame: 1 });
  await action();
  await page.send("Page.stopScreencast");
  const taken = frames;
  frames = null;

  // Each frame is held until the next one arrived, so the clip plays at the speed it happened.
  const list = taken.map((frame, index) => {
    const file = `${dir}/${String(index).padStart(5, "0")}.jpg`;
    writeFileSync(file, Buffer.from(frame.data, "base64"));
    const held = index < taken.length - 1 ? taken[index + 1].at - frame.at : 0.3;
    return `file '${file}'\nduration ${Math.max(held, 0.001).toFixed(4)}`;
  });
  writeFileSync(`${dir}/list.txt`, `${list.join("\n")}\nfile '${dir}/${String(taken.length - 1).padStart(5, "0")}.jpg'\n`);

  const cut = `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}`;
  const ffmpeg = (...rest) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...rest]);
  ffmpeg("-f", "concat", "-safe", "0", "-i", `${dir}/list.txt`, "-vf", `${cut},fps=60,format=yuv420p`, "-c:v", "libx264", "-crf", "18", `${outDir}/${name}.mp4`);
  ffmpeg(
    "-i",
    `${outDir}/${name}.mp4`,
    "-vf",
    `fps=${GIF_FPS},scale=${Math.min(crop.width, 600)}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`,
    "-loop",
    "0",
    `${outDir}/${name}.gif`,
  );
  rmSync(dir, { recursive: true, force: true });
  console.log(`${name}: ${taken.length} frames`);
}

const wants = (name) => !only || name.includes(only);

// ---- A mouse that moves the way a hand does ----------------------------------------------
let hand = { x: 620, y: 300 };

async function glide(x, y, ms = 450) {
  const from = hand;
  const steps = Math.max(2, Math.round(ms / 16));
  for (let step = 1; step <= steps; step++) {
    const time = step / steps;
    const eased = time < 0.5 ? 2 * time * time : 1 - (-2 * time + 2) ** 2 / 2;
    await mouse("mouseMoved", from.x + (x - from.x) * eased, from.y + (y - from.y) * eased);
    await sleep(16);
  }
  hand = { x, y };
}

async function click() {
  await mouse("mousePressed", hand.x, hand.y, { button: "left", clickCount: 1 });
  await sleep(80);
  await mouse("mouseReleased", hand.x, hand.y, { button: "left", clickCount: 1 });
}

const centreOfButton = (text) =>
  read(`(() => {
    const node = [...document.querySelectorAll('.chat button, .chat a')].find((item) => item.textContent.trim() === ${JSON.stringify(text)});
    const rect = node.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  })()`);

async function hoverButton(text, pause = 260) {
  const spot = await centreOfButton(text);
  await glide(spot.x, spot.y, 380);
  await sleep(pause);
}

async function clickButton(text) {
  await hoverButton(text, 240);
  await click();
}

const WHOLE = { x: 0, y: 0, width: WIDTH, height: HEIGHT };
const CHAT = { x: 0, y: 410, width: 480, height: 490 };
const BALL = { x: 440, y: 480, width: 560, height: 420 };
const SKY = { x: 0, y: 190, width: 960, height: 540 };
const GROUND = { x: 0, y: 360, width: 960, height: 540 };

try {
  if (!option("base")) await page.send("Page.addScriptToEvaluateOnNewDocument", { source: STAND_IN });
  await page.viewport(WIDTH, HEIGHT);

  // ---- The ball: a hop, then picked up, tossed, and left to roll back to the middle --------
  if (wants("ball")) {
    await openHello();
    const ball = await centreOf(".ball");
    await mouse("mouseMoved", ball.x - 160, ball.y - 40);
    await record("ball", BALL, async () => {
      await sleep(500);
      await mouse("mouseMoved", ball.x, ball.y);
      await sleep(120);
      await mouse("mouseMoved", ball.x + 150, ball.y - 30);
      await sleep(2300);
      await mouse("mouseMoved", ball.x, ball.y - 200);
      await mouse("mousePressed", ball.x, ball.y, { button: "left", clickCount: 1 });
      // Carry it up and to the left, then swing right and let go.
      for (let step = 1; step <= 14; step++) {
        await mouse("mouseMoved", ball.x - step * 6, ball.y - step * 11, { button: "left" });
        await sleep(22);
      }
      await sleep(260);
      for (let step = 1; step <= 8; step++) {
        await mouse("mouseMoved", ball.x - 84 + step * 6, ball.y - 154 - step * 2, { button: "left" });
        await sleep(16);
      }
      await mouse("mouseReleased", ball.x - 36, ball.y - 170, { button: "left", clickCount: 1 });
      await mouse("mouseMoved", ball.x + 220, ball.y - 220);
      await sleep(8500);
    });
  }

  // ---- The say-hello box: from the menu to a sent message --------------------------------
  if (wants("hello")) {
    await openHello();
    await record("hello", CHAT, async () => {
      await sleep(900);
      await press("Send a message");
      await sleep(900);
      await press("Nudgy");
      await sleep(900);
      await answer(MESSAGE);
      await answer("Dana Reyes");
      await answer("dana@reyes.studio");
      await sleep(900);
      await press("Send");
      await sleep(5200);
    });
  }

  // ---- The box in glass, look A and look B: the same visit, by mouse -------------------------
  for (const look of ["a", "b"]) {
    const name = `hello-glass-${look}`;
    if (!wants(name)) continue;
    await openHello(`?hello=${look}`);
    hand = { x: 440, y: 560 };
    await mouse("mouseMoved", hand.x, hand.y);
    await record(name, CHAT, async () => {
      await sleep(600);
      await hoverButton("Ask a question");
      await hoverButton("Book a call");
      await clickButton("Send a message");
      await sleep(800);
      await clickButton("Nudgy");
      await sleep(800);
      await answer(MESSAGE);
      await answer("Dana Reyes");
      await answer("dana@reyes.studio");
      await sleep(500);
      await clickButton("Send");
      await glide(hand.x + 90, hand.y - 70, 500);
      await sleep(5200);
    });
  }

  // ---- The cursor, each look: over the sky, then over the ground --------------------------------
  // Where the normal cursor takes over (the ball's hand, the text cursor) the clip shows nothing:
  // headless Chrome does not draw the system cursor.
  for (const look of ["a", "b", "c"]) {
    const sky = `cursor-${look}-sky`;
    if (wants(sky)) {
      await page.goto(`${base}?cursor=${look}`);
      await sleep(300);
      await waitFor(`document.getElementById('app').dataset.revealed === 'true'`);
      await sleep(1800);
      const entries = await read(`[...document.querySelectorAll('.index__item')].slice(0, 4).map((item) => {
        const rect = item.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      })`);
      hand = { x: 640, y: 300 };
      await mouse("mouseMoved", hand.x, hand.y);
      await record(sky, SKY, async () => {
        await sleep(500);
        // Resting on a row goes to that entry; it ends on the first one with a link.
        for (const entry of [entries[1], entries[2], entries[3], entries[1]]) {
          await glide(entry.x, entry.y, 420);
          await sleep(320);
        }
        await sleep(700);
        // Out of the index sideways: crossing another row on the way up would go to that entry.
        await glide(440, entries[1].y, 320);
        // A lap of the open sky, to see it travel.
        for (const [x, y] of [[520, 330], [840, 280], [880, 520], [560, 580], [500, 320]]) await glide(x, y, 430);
        await glide(720, 378, 520);
        await sleep(900);
        await glide(880, 250, 480);
        await sleep(500);
      });
    }

    const ground = `cursor-${look}-ground`;
    if (wants(ground)) {
      await openHello(`?cursor=${look}`);
      const ball = await centreOf(".ball");
      const email = await centreOf(".hello__email");
      const ask = await centreOf("#ask");
      hand = { x: 600, y: 470 };
      await mouse("mouseMoved", hand.x, hand.y);
      await record(ground, GROUND, async () => {
        await sleep(500);
        await glide(email.x, email.y, 520);
        await sleep(450);
        await hoverButton("Send a message", 380);
        await hoverButton("Book a call", 380);
        await hoverButton("Ask a question", 380);
        await glide(ask.x, ask.y, 380);
        await sleep(600);
        await glide(560, 620, 420);
        await glide(ball.x, ball.y, 520);
        await sleep(500);
        await mouse("mousePressed", ball.x, ball.y, { button: "left", clickCount: 1 });
        for (let step = 1; step <= 14; step++) {
          await mouse("mouseMoved", ball.x - step * 6, ball.y - step * 11, { button: "left" });
          await sleep(22);
        }
        await sleep(260);
        for (let step = 1; step <= 8; step++) {
          await mouse("mouseMoved", ball.x - 84 + step * 6, ball.y - 154 - step * 2, { button: "left" });
          await sleep(16);
        }
        await mouse("mouseReleased", ball.x - 36, ball.y - 170, { button: "left", clickCount: 1 });
        hand = { x: ball.x - 36, y: ball.y - 170 };
        await glide(820, 520, 520);
        await sleep(2600);
      });
    }
  }

  // Last on purpose: after this one, Chrome has stopped answering when asked for the hello screen.
  // Start from an empty page, so the clip does not open on whatever was on screen before.
  if (wants("opening")) {
    await page.goto("about:blank");
    await sleep(400);
    await record("opening", WHOLE, async () => {
      await page.goto(base);
      await waitFor(`document.getElementById('app').dataset.revealed === 'true'`);
      await sleep(4200);
    });
  }
} finally {
  await page.close();
  server?.close();
}
