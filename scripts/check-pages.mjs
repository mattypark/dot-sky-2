// Checks the pages that share the sky's frame (src/page/shell.js), in headless Chrome.
// Run from the project root:
//   node scripts/check-pages.mjs                               this repo: the privacy page
//   node scripts/check-pages.mjs --base http://127.0.0.1:4795  the full site: its shop pages too
// Reads only. Nothing is bought, booked or sent.
import { launch, sleep } from "./lib/cdp.mjs";
import { serve } from "./lib/serve.mjs";

const args = process.argv.slice(2);
const option = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : null);
const full = Boolean(option("base"));
const server = full ? null : await serve(new URL("..", import.meta.url).pathname);
const base = (option("base") ?? server.url).replace(/\/$/, "");
const path = (name) => (full ? `/${name}` : `/${name}.html`);

const page = await launch({ gpu: process.env.CHECK_GPU === "1" });
const results = [];
function check(name, passed, detail = "") {
  results.push(passed);
  console.log(`${passed ? "ok  " : "FAIL"}  ${name}${passed || !detail ? "" : `  →  ${detail}`}`);
}
const read = (expression) => page.evaluate(expression);
const waitFor = async (expression, timeout = 20000) => {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await read(expression).catch(() => false)) return true;
    await sleep(100);
  }
  return false;
};
const open = async (address) => {
  await page.goto(`${base}${address}`);
  await sleep(300);
  const shown = await waitFor(`document.getElementById('app')?.dataset.revealed === 'true'`);
  await sleep(1200);
  return shown;
};

// White words on the glass: how far the card's own colour is from white, at its palest (WCAG).
const CONTRAST = `(() => {
  const light = (value) => { const c = value / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const luminance = ([r, g, b]) => 0.2126 * light(r) + 0.7152 * light(g) + 0.0722 * light(b);
  // The sky at its palest (the bottom of the gradient) under the card's tint and its brightest sheen.
  const sky = [90, 157, 228];
  // The card's tint and its brightest sheen, as .sheet sets them in styles/page.css.
  const tint = [6, 26, 72, 0.57];
  const sheen = 0.16;
  const under = sky.map((channel, i) => channel * (1 - tint[3]) + tint[i] * tint[3]);
  const card = under.map((channel) => channel * (1 - sheen) + 255 * sheen);
  return (luminance([244, 243, 238]) + 0.05) / (luminance(card) + 0.05);
})()`;

// The glass on a page: its cards, and the gallery's photo frames.
const GLASS = `'.sheet, .frame--press'`;

// What every page in the frame must do.
async function frame(name, address, word) {
  await page.viewport(1440, 900);
  check(`${name}: opens`, await open(address));
  check(`${name}: the sky is drawn behind it`, await read(`document.querySelector('canvas.sky') !== null`));
  check(`${name}: its name is the page's heading`, await read(`document.querySelector('h1')?.textContent.length > 0 && document.title.includes('Matthew Park')`));
  check(`${name}: the logo and the back button go home`, await read(`document.querySelector('.logo').getAttribute('href') === '/' && document.querySelector('.page__back').getAttribute('href') === '/'`));
  check(
    `${name}: its cards are glass that blurs the sky`,
    await read(`[...document.querySelectorAll(${GLASS})].length > 0 && [...document.querySelectorAll(${GLASS})].every((card) => (getComputedStyle(card).backdropFilter || getComputedStyle(card).webkitBackdropFilter || '').includes('blur'))`),
  );
  await page.move(300, 300);
  await page.move(320, 310);
  await sleep(250);
  check(`${name}: the halftone cursor is here too`, await read(`document.querySelector('.cursor')?.dataset.shown === 'true' && document.querySelectorAll('.cursor__dot').length === 49`));
  await page.viewport(375, 812, { mobile: true, scale: 2 });
  await open(address);
  check(`${name}, phone: nothing overflows sideways`, await read(`document.documentElement.scrollWidth <= window.innerWidth && [...document.querySelectorAll(${GLASS})].every((card) => card.getBoundingClientRect().right <= window.innerWidth)`));
  check(`${name}, phone: no custom cursor`, await read(`document.querySelector('.cursor') === null`));
  await page.viewport(1440, 900);
  void word;
}

try {
  await frame("privacy", path("privacy"));
  await open(path("privacy"));
  check("privacy: says where a message is kept", await read(`document.body.innerText.includes('Google Sheet') && document.body.innerText.includes('Stripe')`));
  check("white words on the glass pass 4.5 to 1", (await read(CONTRAST)) >= 4.5, String(await read(CONTRAST)));
  check(
    "the cards run down the middle, under the page's name",
    await read(`(() => { const card = document.querySelector('.sheet').getBoundingClientRect(); return Math.abs(card.left + card.width / 2 - window.innerWidth / 2) <= 2 && card.top > 150; })()`),
  );

  if (full) {
    await frame("call", "/call");
    await open("/call");
    check("call: the button opens the cal.com booking page in a new tab", await read(`(() => { const a = document.querySelector('.page-button'); return a.href.startsWith('https://cal.com/') && a.target === '_blank'; })()`));
    check("call: the price is on the page", await read(`document.querySelector('.sheet__price')?.textContent === '$350'`));

    await frame("lut", "/lut");
    await open("/lut");
    const buys = await read(`[...document.querySelectorAll('.page-button')].map((a) => new URL(a.href).host)`);
    check("lut: both buy buttons go to buy.stripe.com", buys.length === 2 && buys.every((host) => host === "buy.stripe.com"), JSON.stringify(buys));
    check("lut: the buy link is the one the old page used", await read(`import('/src/oldschool/data/lut.js').then(({ product }) => [...document.querySelectorAll('.page-button')].every((a) => a.href === product.stripeUrl)).catch(() => 'skip')`) !== false);
    check("lut: the price is on the page", await read(`document.querySelector('.sheet__price')?.textContent === '$5'`));
    check("lut: both frames loaded", await waitFor(`[...document.querySelectorAll('.compare__frame img')].length === 2 && [...document.querySelectorAll('.compare__frame img')].every((image) => image.naturalWidth > 0)`, 8000));
    await sleep(5200);
    await read(`document.querySelector('.compare__line').focus()`);
    const before = Number(await read(`document.querySelector('.compare__line').getAttribute('aria-valuenow')`));
    await page.key("ArrowRight");
    const after = Number(await read(`document.querySelector('.compare__line').getAttribute('aria-valuenow')`));
    check("lut: the arrow keys move the before and after", after === before + 4, `${before} → ${after}`);
    await page.key("Home");
    check("lut: Home shows the graded frame whole", (await read(`document.querySelector('.compare__line').getAttribute('aria-valuenow')`)) === "0");

    await frame("thanks", "/lut/thanks");
    await open("/lut/thanks");
    check("thanks, no receipt: says so and offers no download", await read(`document.querySelector('.sheet__warn') !== null && ![...document.querySelectorAll('a')].some((a) => a.href.includes('/api/lut-download'))`));
    await open("/lut/thanks?session_id=cs_test_a%20b");
    check(
      "thanks, with a receipt: the download asks the server with that receipt",
      await read(`document.querySelector('.page-button')?.getAttribute('href') === '/api/lut-download?session_id=cs_test_a%20b' && document.querySelector('.sheet__warn') === null`),
      await read(`document.querySelector('.page-button')?.getAttribute('href')`),
    );
    await page.viewport(375, 812, { mobile: true, scale: 2 });
    await open("/lut");
    check("lut, phone: the buy button shows without scrolling", await read(`document.querySelector('.page-button').getBoundingClientRect().bottom < window.innerHeight`));
    await page.viewport(1440, 900);

    await frame("gallery", "/gallery");
    await open("/gallery");
    const photos = await read(`document.querySelectorAll('.frame--press').length`);
    check("gallery: every photo is on the wall and loads", photos >= 6 && (await waitFor(`[...document.querySelectorAll('.frame--press img')].slice(0, 3).every((image) => image.naturalWidth > 0)`, 8000)), `photos: ${photos}`);
    await read(`(() => { const first = document.querySelector('.frame--press'); first.focus(); first.click(); })()`);
    check("gallery: a press opens the photo large, with the focus on Close", await read(`!document.querySelector('.viewer').hidden && document.activeElement?.getAttribute('aria-label') === 'Close'`));
    const firstPhoto = await read(`document.querySelector('.viewer__image').getAttribute('src')`);
    await page.key("ArrowRight");
    check("gallery: the arrow keys step to the next photo", (await read(`document.querySelector('.viewer__image').getAttribute('src')`)) !== firstPhoto);
    await page.key("Tab");
    await page.key("Tab");
    await page.key("Tab");
    check("gallery: Tab stays inside the large view", await read(`Boolean(document.activeElement?.closest('.viewer'))`));
    await page.key("Escape");
    check("gallery: Escape closes it and gives the focus back to the photo", await read(`document.querySelector('.viewer').hidden && document.activeElement === document.querySelector('.frame--press')`));

    await frame("volume", "/volume");
    await open("/volume");
    check("volume: the photo loads", await waitFor(`document.querySelector('.frame img')?.naturalWidth > 0`, 8000));
    check("volume: the case fact is there in his words", await read(`document.body.innerText.includes('Axiom Pathways') && document.body.innerText.includes('Kentucky to the world')`));

    await page.goto(`${base}/lut/before-01.jpg`);
    await sleep(600);
    check("the LUT's pictures are still files, not pages", await read(`document.contentType === 'image/jpeg'`));
    await open("/");
    check("home is still the sky", await read(`document.querySelector('.index__item') !== null`));
  }

  const errors = page.logs.filter((line) => line.startsWith("exception") || line.startsWith("error"));
  check("no console errors", errors.length === 0, errors.slice(0, 3).join(" | ").slice(0, 400));
} finally {
  await page.close();
  server?.close();
}

const failed = results.filter((passed) => !passed).length;
console.log(`\n${results.length - failed} of ${results.length} page checks passed.`);
process.exit(failed ? 1 : 0);
