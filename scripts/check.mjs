// Drives the real page in headless Chrome and checks that it behaves.
// Run from the project root: node scripts/check.mjs
// Needs Google Chrome installed. Starts and stops its own server and browser.
import { launch, sleep } from "./lib/cdp.mjs";
import { serve } from "./lib/serve.mjs";

const server = await serve(new URL("..", import.meta.url).pathname);
const page = await launch();
const results = [];

function check(name, passed, detail = "") {
  results.push({ name, passed });
  console.log(`${passed ? "ok  " : "FAIL"}  ${name}${passed || !detail ? "" : `  →  ${detail}`}`);
}

const read = (expression) => page.evaluate(expression);
const activeLabel = () => read(`document.querySelector('.index__item[aria-current="true"] .index__label')?.textContent`);
const panelTitle = () => read(`document.querySelector('.panel__slot .panel__title .sr-only')?.textContent`);
const waitFor = async (expression, timeout = 12000) => {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await read(expression)) return true;
    await sleep(100);
  }
  return false;
};

try {
  await page.viewport(1440, 900);
  await page.goto(server.url);

  // The page loads, then waits for one press: that press is what allows sound to start.
  const invited = `document.querySelector('.loader')?.dataset.ready === 'true'`;
  check("enter screen appears once the page has loaded", await waitFor(invited));
  await page.wheel(700, 400, 240);
  await sleep(500);
  check(
    "nothing moves before entering",
    await read(`document.getElementById('app').dataset.revealed === 'false' && document.getElementById('app').dataset.moved === 'false'`),
  );
  await page.click(720, 450);
  check("one click enters and the page is revealed", await waitFor(`document.getElementById('app').dataset.revealed === 'true'`));
  check("the opening sound plays on that click", await waitFor(`document.documentElement.dataset.opening === 'a'`, 3000));
  check("enter screen is gone afterwards", await waitFor(`document.querySelector('.loader') === null`, 4000));
  check("sky is drawn with WebGL", await read(`document.querySelector('canvas.sky') !== null`));
  const entryCount = await read(`document.querySelectorAll('.index__item').length`);
  check("index lists every entry", entryCount >= 3, `found ${entryCount}`);
  check(
    "every entry's drawing is ready",
    await waitFor(`Number(document.querySelector('canvas.sky').dataset.drawn) >= ${entryCount}`),
    await read(`document.querySelector('canvas.sky').dataset.drawn`),
  );
  const logoTiles = await read(`[...document.querySelectorAll('.index__item img.entry-icon')].filter((image) => image.complete && image.naturalWidth > 0).length`);
  check("index tiles are drawn", logoTiles === 6, `loaded ${logoTiles}`);
  check(
    "home shows his own line",
    (await panelTitle()) === "I have no master, except the wind that blows free.",
    await panelTitle(),
  );
  check("Terac is in the index", await read(`[...document.querySelectorAll('.index__label')].some((label) => label.textContent === 'Terac')`));
  const homeLabel = await activeLabel();

  await page.key("ArrowDown");
  await sleep(600);
  const second = await activeLabel();
  check("arrow key moves to the next entry", second !== homeLabel && Boolean(second), `active: ${second}`);
  check("details panel follows the entry", (await panelTitle()) === second, `panel: ${await panelTitle()}`);
  check("backdrop shows for a work entry", await read(`document.querySelector('.backdrop').dataset.visible === 'true'`));

  // The logo in the middle: hovering lights it, clicking opens the entry's link.
  const logoState = () => read(`document.getElementById('app').dataset.logo`);
  await sleep(900);
  await read(`(() => { window.__opened = null; window.open = (url) => { window.__opened = url; return null; }; return true; })()`);
  await page.move(720, 378);
  check("hovering the logo marks it as a link", await waitFor(`document.getElementById('app').dataset.logo === 'link'`, 3000), await logoState());
  await page.click(720, 378);
  check("clicking the logo opens the entry's link", (await read(`window.__opened`)) === "https://nudgy.run", String(await read(`window.__opened`)));
  await page.move(720, 120);
  check("moving off the logo clears it", await waitFor(`document.getElementById('app').dataset.logo === 'off'`, 3000), await logoState());
  check("first move hides the scroll hint", await read(`document.getElementById('app').dataset.moved === 'true'`));

  await sleep(400);
  await page.wheel(700, 400, 120);
  await sleep(600);
  const third = await activeLabel();
  check("scrolling moves to the next entry", third !== second, `active: ${third}`);

  await page.key("Home");
  await sleep(400);
  check("Home returns to the start", (await activeLabel()) === homeLabel);

  await page.key("End");
  await sleep(1600);
  check("End opens the hello screen", await read(`document.getElementById('app').dataset.hello === 'true'`));
  check(
    "header button offers the way back",
    await read(`document.querySelector('.pill-button').getAttribute('aria-label') === 'Back to the sky'`),
  );
  check("ground is painted", await read(`document.querySelector('.ground__canvas').width > 0`));

  // A suggested question gets its written answer.
  const firstChip = await read(`document.querySelector('.chat__chip')?.textContent`);
  await read(`document.querySelector('.chat__chip').click()`);
  check("asking shows the question as a bubble", (await read(`document.querySelector('.chat__bubble')?.textContent`)) === firstChip);
  check("an answer arrives with a way to write", await waitFor(`document.querySelector('.chat__mail') !== null`, 8000));
  const answerLength = await read(`document.querySelector('.chat__reply .chat__text')?.textContent.trim().length`);
  check("the answer has words", answerLength > 20, `length ${answerLength}`);

  // Something it can't answer is handed to email.
  await read(`(() => {
    const input = document.querySelector('.chat__input');
    input.value = 'zzqx unrelated';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('.chat__form').requestSubmit();
  })()`);
  check(
    "an unknown question is handed to email",
    await waitFor(`document.querySelector('.chat__mail')?.textContent.includes('Email me your question')`, 8000),
  );
  check(
    "the email link carries the question",
    await read(`decodeURIComponent(document.querySelector('.chat__mail').href).includes('zzqx unrelated')`),
  );

  await page.key("Escape");
  await sleep(600);
  check("Escape leaves the hello screen", await read(`document.getElementById('app').dataset.hello === 'false'`));

  // Sound: unlocked by the key presses above, and switchable.
  const soundState = await read(`import('/src/sound/engine.js').then(({ sound }) => {
    const engine = sound();
    engine.tick();
    engine.sparkle();
    return { state: engine.context?.state ?? 'none', enabled: engine.enabled };
  })`);
  check("sound engine is running after a key press", soundState.state === "running", JSON.stringify(soundState));
  await read(`document.querySelector('.round-button').click()`);
  check("sound button mutes", await read(`document.querySelector('.round-button').getAttribute('aria-pressed') === 'false'`));
  await read(`document.querySelector('.round-button').click()`);

  // Phone layout.
  await page.viewport(375, 812, { mobile: true, scale: 2 });
  await page.goto(server.url);
  await waitFor(invited);
  await page.click(187, 400);
  await waitFor(`document.getElementById('app').dataset.revealed === 'true'`);
  await sleep(500);
  check("phone: index is a horizontal row", await read(`getComputedStyle(document.querySelector('.index__list')).display === 'flex'`));
  check(
    "phone: nothing overflows sideways",
    await read(`document.documentElement.scrollWidth <= window.innerWidth`),
  );
  check(
    "phone: details sit above the index row",
    await read(`document.querySelector('.panel').getBoundingClientRect().bottom <= document.querySelector('.index').getBoundingClientRect().top + 1`),
  );

  // The second opening: the plane takes off and the sky sweeps down. A key press enters too.
  await page.viewport(1440, 900);
  await page.goto(`${server.url}?intro=b`);
  await waitFor(invited);
  await page.key("Enter");
  check("opening B: a key press enters", await waitFor(`document.getElementById('app').dataset.revealed === 'true'`));
  check("opening B: its own sound plays", await waitFor(`document.documentElement.dataset.opening === 'b'`, 3000));
  check("opening B: the plane has left", await waitFor(`document.querySelector('.loader') === null`, 4000));

  const undrawn = page.logs.filter((line) => line.includes("could not draw") || line.includes("Could not load"));
  check("every logo loaded", undrawn.length === 0, undrawn.join(" | "));
  const errors = page.logs.filter((line) => line.startsWith("exception") || line.startsWith("error"));
  check("no console errors", errors.length === 0, errors.join(" | "));
} finally {
  await page.close();
  server.close();
}

const failed = results.filter((result) => !result.passed).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
