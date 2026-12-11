// Drives the real page in headless Chrome and checks that it behaves.
// Run from the project root: node scripts/check.mjs
// Needs Google Chrome installed. Starts and stops its own server and browser. Sends nothing anywhere.
// On a busy machine the software renderer gets slow enough to trip the waits; CHECK_GPU=1 draws
// with the Mac's own graphics instead: CHECK_GPU=1 node scripts/check.mjs
import { launch, sleep } from "./lib/cdp.mjs";
import { serve } from "./lib/serve.mjs";

const server = await serve(new URL("..", import.meta.url).pathname);
const page = await launch({ gpu: process.env.CHECK_GPU === "1" });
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
    if (await read(expression).catch(() => false)) return true;
    await sleep(100);
  }
  return false;
};

const revealed = `document.getElementById('app').dataset.revealed === 'true'`;
const onHello = `document.getElementById('app').dataset.hello === 'true'`;

// ---- Helpers for the say-hello box ---------------------------------------------------

const press = (text) =>
  read(`(() => {
    const node = [...document.querySelectorAll('.chat button, .chat a')].find((item) => item.textContent.trim() === ${JSON.stringify(text)});
    if (!node) return false;
    node.click();
    return true;
  })()`);
const field = `[...document.querySelectorAll('.chat__input')].find((item) => !item.hidden)`;
const type = (text) =>
  read(`(() => {
    const field = ${field};
    field.value = ${JSON.stringify(text)};
    field.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
const submit = () => read(`document.querySelector('.chat__form').requestSubmit()`);
const answer = async (text) => {
  await type(text);
  await submit();
  await sleep(150);
};
const said = (text) => `[...document.querySelectorAll('.chat__text')].some((item) => item.textContent.includes(${JSON.stringify(text)}))`;
const fieldFocused = () => read(`document.activeElement === ${field}`);
const centreOf = (selector) =>
  read(`(() => {
    const rect = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  })()`);

async function openHello(query = "") {
  await page.goto(`${server.url}${query}`);
  await sleep(300);
  await waitFor(revealed);
  await sleep(900);
  await page.key("End");
  await waitFor(onHello);
  await sleep(1200);
}

// Stands in for the full site's API: says it exists, records what is posted, sends nothing.
// An address of fail@example.com is refused, the way a broken relay would be.
const STAND_IN = `
  window.__posts = [];
  document.addEventListener("DOMContentLoaded", () => {
    const meta = document.createElement("meta");
    meta.name = "sky:api";
    meta.content = "/api";
    document.head.append(meta);
  });
  const realFetch = window.fetch.bind(window);
  window.fetch = (url, init) => {
    if (!String(url).startsWith("/api/")) return realFetch(url, init);
    const body = JSON.parse(init.body);
    window.__posts.push({ url: String(url), body });
    const failed = body.email === "fail@example.com";
    return Promise.resolve(new Response(JSON.stringify({ success: !failed }), { status: failed ? 502 : 200 }));
  };
`;
const MESSAGE = "Hello from the checks, with enough words to be a real note.";

try {
  await page.viewport(1440, 900);
  await page.goto(server.url);

  // The page opens on its own: the plane, then the site comes in around it.
  check("the page opens on its own once it has loaded", await waitFor(revealed));
  check("no opening sound before a press", (await read(`document.documentElement.dataset.opening ?? ''`)) === "");
  await page.click(720, 450);
  check("the opening sound plays on the first press", await waitFor(`document.documentElement.dataset.opening === 'a'`, 3000));
  check("the first screen is gone afterwards", await waitFor(`document.querySelector('.loader') === null`, 4000));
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
  check("End opens the hello screen", await read(onHello));
  check(
    "header button offers the way back",
    await read(`document.querySelector('.pill-button').getAttribute('aria-label') === 'Back to the sky'`),
  );
  check("ground is painted", await read(`document.querySelector('.ground__canvas').width > 0`));

  // The card bottom right: his photo, and a click that reaches it.
  check("the person card shows his photo", await waitFor(`document.querySelector('img.person__photo')?.naturalWidth > 0`, 4000));
  const card = await centreOf(".person");
  check(
    "a click on the person card lands on the card",
    await read(`Boolean(document.elementFromPoint(${card.x}, ${card.y})?.closest('.person'))`),
    await read(`document.elementFromPoint(${card.x}, ${card.y})?.className`),
  );
  check("the person card opens his Instagram", await read(`document.querySelector('.person').href === 'https://www.instagram.com/matty.park/'`));

  // The ball: under the pointer it only shows it can be grabbed. A press sends it up, and
  // gravity brings it back to rest.
  const ballState = () => read(`document.querySelector('.ball-spot').dataset.state`);
  const ball = await centreOf(".ball");
  await page.move(ball.x, ball.y);
  await sleep(700);
  check("hovering the ball does not move it", (await ballState()) === "rest", await ballState());
  check("the ball shows the open hand", await read(`getComputedStyle(document.querySelector('.ball')).cursor === 'grab'`));
  await page.click(ball.x, ball.y);
  check("the ball leaves the grass when pressed", await waitFor(`document.querySelector('.ball-spot').dataset.state === 'air'`, 1500), await ballState());
  await page.move(ball.x, ball.y - 200);
  // On a busy machine the software renderer draws slowly and the ball takes longer to settle.
  check("the ball comes back to rest", await waitFor(`document.querySelector('.ball-spot').dataset.state === 'rest'`, 20000), await ballState());

  // The box opens on a menu. Asking a question: a suggested one gets its written answer.
  const picks = () => read(`[...document.querySelectorAll('.chat__pick')].map((item) => item.textContent)`);
  check("the menu offers three things", (await picks()).join(" | ") === "Send a message | Book a call | Ask a question", (await picks()).join(" | "));
  await press("Ask a question");
  const firstChip = await read(`document.querySelector('.chat__chip')?.textContent`);
  await read(`document.querySelector('.chat__chip').click()`);
  check("asking shows the question as a bubble", (await read(`document.querySelector('.chat__bubble')?.textContent`)) === firstChip);
  check("an answer arrives with a way to write", await waitFor(`document.querySelector('.chat__mail') !== null`, 8000));
  const answerLength = await read(`document.querySelector('.chat__reply .chat__text')?.textContent.trim().length`);
  check("the answer has words", answerLength > 20, `length ${answerLength}`);

  // Something it can't answer is handed to email.
  await answer("zzqx unrelated");
  check(
    "an unknown question is handed to email",
    await waitFor(`document.querySelector('.chat__mail')?.textContent.includes('Email me your question')`, 8000),
  );
  check(
    "the email link carries the question",
    await read(`decodeURIComponent(document.querySelector('.chat__mail').href).includes('zzqx unrelated')`),
  );

  // This repo has no API, so a message ends in the visitor's own email app.
  check("no API here: no privacy link", await read(`document.querySelector('.hello__privacy') === null`));
  await press("Back");
  await press("Send a message");
  await press("Nudgy");
  await answer(MESSAGE);
  check(
    "no API here: the message is handed to email, topic and all",
    await waitFor(`(() => { const href = decodeURIComponent(document.querySelector('.chat__mail')?.href ?? ''); return href.includes(${JSON.stringify(MESSAGE)}) && href.includes('Nudgy'); })()`, 3000),
  );
  await press("Done");

  await read(`document.activeElement?.blur()`);
  await page.key("Escape");
  await sleep(600);
  check("Escape leaves the hello screen", await read(`document.getElementById('app').dataset.hello === 'false'`));

  // Sound: unlocked by the presses above, and switchable.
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

  // ---- The say-hello box where there is an API (stand-in: nothing leaves this machine) ----
  const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", { source: STAND_IN });
  await openHello();
  check("with an API: the privacy link shows", await read(`document.querySelector('.hello__privacy')?.getAttribute('href') === '/privacy'`));
  check("the hidden field is out of reach", await read(`(() => { const trap = document.querySelector('.chat__trap'); return trap.tabIndex === -1 && trap.getAttribute('aria-hidden') === 'true' && trap.getBoundingClientRect().right < 0; })()`));
  check("every menu row is a real button", await read(`[...document.querySelectorAll('.chat__pick')].every((item) => item.tagName === 'BUTTON')`));

  await press("Book a call");
  check("the call button goes to the call page", await read(`document.querySelector('.chat__mail')?.getAttribute('href') === '/call'`));
  await press("Back");
  check("coming back puts the focus on the menu", await read(`document.activeElement?.classList.contains('chat__pick')`));

  await press("Send a message");
  check("a message starts with its topic, and the focus is on the first one", await read(`document.activeElement?.classList.contains('chat__pick') && document.activeElement.textContent === 'Work with me'`));
  await press("Nudgy");
  check("the message field takes the focus", await fieldFocused());
  await type(MESSAGE);
  await read(`${field}.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`);
  await sleep(150);
  check("Enter moves on to the name", await read(said("Who's it from?")) && (await fieldFocused()));
  await answer("Check Runner");
  check("the email is asked for in plain words", await read(said("What's your email?")));
  await answer("not-an-email");
  check("a wrong email is named in a sentence", await read(`document.querySelector('.chat__error')?.textContent === "That email doesn't look right."`));
  check("the wrong email stays in the field", (await read(`${field}.value`)) === "not-an-email");
  await answer("check@example.com");
  check("the note is shown before it goes", await read(`document.querySelector('.chat__letter-text')?.textContent === ${JSON.stringify(MESSAGE)}`));
  check("nothing is posted before Send", (await read(`window.__posts.length`)) === 0);
  await press("Send");
  check("while it sends, the plane sits in the middle of its guide lines", await waitFor(`document.querySelector('.sending .sending__plane svg') !== null && document.querySelectorAll('.sending__guide').length >= 5`, 2000));
  check("the message is sent and says so", await waitFor(said("Sent. I'll write back to check@example.com."), 10000));
  const sent = await read(`window.__posts[0]`);
  check(
    "the post carries topic, name, email and message",
    sent?.url === "/api/message" && sent.body.topic === "Nudgy" && sent.body.name === "Check Runner" && sent.body.email === "check@example.com" && sent.body.message === MESSAGE,
    JSON.stringify(sent),
  );
  check("the hidden field goes empty and the wait is honest", sent?.body.website === "" && sent.body.elapsed >= 3000, JSON.stringify(sent?.body));

  await press("Back");
  await press("Send a message");
  await press("Just saying hi");
  await answer(MESSAGE);
  await answer("Check Runner");
  await answer("fail@example.com");
  await press("Send");
  check("a failed send says so", await waitFor(said("That didn't send. Your message is still here."), 10000));
  check("a failed send offers to try again", await read(`[...document.querySelectorAll('.chat button')].some((item) => item.textContent === 'Try again')`));
  await press("Change it");
  check("the message is still there after a failed send", (await read(`${field}.value`)) === MESSAGE);

  // The ball can be picked up and dropped; left where it lands, it rolls back to the middle.
  await openHello();
  const carried = await centreOf(".ball");
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: carried.x, y: carried.y, button: "left", clickCount: 1 });
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: carried.x + 60, y: carried.y - 90, button: "left" });
  check("the ball can be picked up", await waitFor(`document.querySelector('.ball-spot').dataset.state === 'held'`, 5000), await ballState());
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: carried.x + 60, y: carried.y - 90, button: "left", clickCount: 1 });
  await page.move(carried.x + 300, carried.y - 300);
  check("let go, it falls and lands away from its place", await waitFor(`document.querySelector('.ball-spot').dataset.state === 'rest' && document.querySelector('.ball-spot').dataset.home === 'false'`, 20000), await ballState());
  check("left alone, it rolls back to the middle", await waitFor(`document.querySelector('.ball-spot').dataset.state === 'rest' && document.querySelector('.ball-spot').dataset.home === 'true'`, 25000), await ballState());

  // Phone layout.
  await page.viewport(375, 812, { mobile: true, scale: 2 });
  await page.goto(server.url);
  await waitFor(revealed);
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
  await openHello();
  const fits = `(() => {
    const box = document.querySelector('.hello__card').getBoundingClientRect();
    const people = document.querySelector('.hello__people').getBoundingClientRect();
    return box.top >= 0 && box.right <= window.innerWidth && box.bottom <= people.top && document.documentElement.scrollWidth <= window.innerWidth;
  })()`;
  check("phone: the box stays on screen with the menu in it", await read(fits));
  await press("Send a message");
  await press("Nudgy");
  await answer(MESSAGE);
  await answer("Check Runner");
  await answer("check@example.com");
  check("phone: the box stays on screen with the note in it", await read(fits));

  // Tablet: the box on the left must stop short of the ball and the name in the middle.
  await page.viewport(768, 1024);
  await openHello();
  check(
    "tablet: the box ends short of the sign-off",
    await read(`document.querySelector('.hello__card').getBoundingClientRect().right < document.querySelector('.hello__name').getBoundingClientRect().left`),
  );

  // ---- The box in glass: two looks until one is picked ----------------------------------
  // How solid the most solid piece is: 1 would be a sheet of paper, glass stays well under half.
  const mostSolid = () =>
    read(`Math.max(...[...document.querySelectorAll('.chat__list, .chat__pick, .chat__letter, .chat__action')].map((item) => {
      const parts = getComputedStyle(item).backgroundColor.match(/[\\d.]+/g).map(Number);
      return parts.length > 3 ? parts[3] : 1;
    }))`);
  const toTheNote = async () => {
    await press("Send a message");
    await press("Nudgy");
    await answer(MESSAGE);
    await answer("Check Runner");
    await answer("check@example.com");
  };
  for (const look of ["a", "b"]) {
    await page.viewport(1440, 900);
    await openHello(`?hello=${look}`);
    check(`look ${look}: the box wears it`, await read(`document.querySelector('.hello__chat').dataset.look === '${look}'`));
    check(`look ${look}: the menu is glass, not paper`, (await mostSolid()) < 0.5, String(await mostSolid()));
    check(`look ${look}: the menu still offers three buttons`, await read(`document.querySelectorAll('button.chat__pick').length === 3`));
    await press("Send a message");
    check(`look ${look}: the topics are glass`, (await mostSolid()) < 0.5, String(await mostSolid()));
    await press("Never mind");
    await toTheNote();
    check(`look ${look}: the note is glass`, (await read(`document.querySelector('.chat__letter') !== null`)) && (await mostSolid()) < 0.5, String(await mostSolid()));
    await press("Send");
    check(`look ${look}: a message still gets sent`, await waitFor(said("Sent. I'll write back to check@example.com."), 9000));
  }
  // Look B on its own: tiles side by side, a light that follows the pointer, and room on a phone.
  await openHello("?hello=b");
  check(
    "look b: the menu is three tiles in a row with their icons",
    await read(`(() => {
      const tiles = [...document.querySelectorAll('.chat__list--menu .chat__pick')].map((item) => item.getBoundingClientRect());
      const icons = [...document.querySelectorAll('.chat__pick-icon')].every((item) => item.getBoundingClientRect().width > 0);
      return icons && tiles.length === 3 && tiles[0].top === tiles[2].top && tiles[0].right <= tiles[1].left && tiles[1].right <= tiles[2].left;
    })()`),
  );
  const glassCard = await centreOf(".hello__card");
  await page.move(glassCard.x - 40, glassCard.y);
  await page.move(glassCard.x, glassCard.y);
  check("look b: the card lights up under the pointer", await waitFor(`document.querySelector('.hello__card').dataset.lit === 'true'`, 2000));
  await page.viewport(375, 812, { mobile: true, scale: 2 });
  await openHello("?hello=b");
  check("look b, phone: the box stays on screen with the menu in it", await read(fits));
  check(
    "look b, phone: every tile's name fits its tile",
    await read(`[...document.querySelectorAll('.chat__pick')].every((item) => item.scrollWidth <= item.clientWidth + 1)`),
  );
  await toTheNote();
  check("look b, phone: the box stays on screen with the note in it", await read(fits));

  // ---- The cursor: two looks until one is picked -------------------------------------------
  check("cursor: a touch screen gets none", await read(`document.querySelector('.cursor') === null`));
  const cursorAt = () =>
    read(`(() => {
      const matrix = new DOMMatrix(getComputedStyle(document.querySelector('.cursor__pointer')).transform);
      return { x: matrix.m41, y: matrix.m42 };
    })()`);
  const cursorState = () => read(`document.querySelector('.cursor').dataset.state`);
  const cursorIs = (state) => waitFor(`document.querySelector('.cursor').dataset.state === '${state}'`, 2000);
  // The turn of the plane, in radians.
  const planeTurn = () =>
    read(`(() => {
      const matrix = new DOMMatrix(getComputedStyle(document.querySelector('.cursor__turn')).transform);
      return Math.atan2(matrix.b, matrix.a);
    })()`);
  const glide = async (fromX, y) => {
    for (let step = 0; step <= 16; step++) {
      await page.move(fromX + step * 18, y);
      await sleep(30);
    }
  };

  await page.viewport(1440, 900);
  await page.goto(server.url);
  await waitFor(revealed);
  await sleep(900);
  check("cursor: the normal cursor stays until the mouse moves", await read(`document.documentElement.dataset.cursor !== 'on' && document.querySelector('.cursor').dataset.shown === 'false'`));
  await page.move(700, 180);
  await page.move(712, 198);
  await sleep(200);
  const where = await cursorAt();
  check("cursor: it sits exactly where the pointer is", Math.abs(where.x - 712) <= 1 && Math.abs(where.y - 198) <= 1, JSON.stringify(where));
  check(
    "cursor: it replaces the normal one",
    await read(`document.querySelector('.cursor').dataset.shown === 'true' && getComputedStyle(document.body).cursor === 'none' && getComputedStyle(document.querySelector('.index__item')).cursor === 'none'`),
  );
  check("cursor: it never takes a click", await read(`getComputedStyle(document.querySelector('.cursor')).pointerEvents === 'none'`));
  check("cursor: over the open sky it is at rest", (await cursorState()) === "idle", await cursorState());
  const indexItem = await centreOf(".index__item");
  await page.move(indexItem.x, indexItem.y);
  check("cursor: it opens over an index entry", await cursorIs("press"), await cursorState());
  await page.key("ArrowDown");
  await sleep(1500);
  await page.move(720, 300);
  await page.move(720, 378);
  check("cursor: it opens over the linked logo in the middle", await cursorIs("press"), await cursorState());
  await page.move(720, 120);
  check("cursor: and closes again off it", await cursorIs("idle"), await cursorState());

  await openHello();
  const grabbable = await centreOf(".ball");
  await page.move(grabbable.x, grabbable.y - 60);
  await page.move(grabbable.x, grabbable.y);
  check(
    "cursor: the ball keeps its open hand",
    (await cursorIs("own")) && (await waitFor(`getComputedStyle(document.querySelector('.ball')).cursor === 'grab' && getComputedStyle(document.querySelector('.cursor')).opacity === '0'`, 2000)),
    await cursorState(),
  );
  // A press that takes the button away from under a resting pointer must not leave it open.
  const leaving = await centreOf(".chat__pick");
  await page.move(leaving.x, leaving.y - 20);
  await page.move(leaving.x, leaving.y);
  await cursorIs("press");
  await page.click(leaving.x, leaving.y);
  await sleep(900);
  const under = await read(`(() => { const node = document.elementFromPoint(${leaving.x}, ${leaving.y}); return Boolean(node?.closest('a[href], button')); })()`);
  check("cursor: it follows what is under it after a press, without a move", (await cursorState()) === (under ? "press" : "idle"), `${await cursorState()}, button under it: ${under}`);
  await press("Never mind");
  await press("Ask a question");
  const askField = await centreOf("#ask");
  await page.move(askField.x, askField.y - 30);
  await page.move(askField.x, askField.y);
  check(
    "cursor: the text field keeps the text cursor",
    (await cursorIs("text")) && (await read(`getComputedStyle(document.querySelector('#ask')).cursor === 'text'`)),
    await cursorState(),
  );

  await page.goto(`${server.url}?cursor=b`);
  await waitFor(revealed);
  await sleep(900);
  await page.move(300, 200);
  await sleep(200);
  const resting = await planeTurn();
  await glide(300, 200);
  const flying = await planeTurn();
  check("cursor b: the plane turns to face where it is going", Math.abs(flying - resting) > 0.5 && Math.abs(flying) < 0.6, `rest ${resting}, flying right ${flying}`);
  check("cursor b: it leaves a trail of three dots", await read(`document.querySelectorAll('.cursor__trail').length === 3`));
  const planeAt = await cursorAt();
  check("cursor b: the nose is exactly where the pointer is", Math.abs(planeAt.x - (300 + 16 * 18)) <= 1 && Math.abs(planeAt.y - 200) <= 1, JSON.stringify(planeAt));

  // Look C: a halftone cloud on a grid that stays put on the screen.
  await page.goto(`${server.url}?cursor=c`);
  await waitFor(revealed);
  await sleep(900);
  await page.move(500, 240);
  await page.move(523, 251);
  await sleep(250);
  const cloud = () =>
    read(`(() => {
      const dots = [...document.querySelectorAll('.cursor__dot')].map((dot) => {
        const rect = dot.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, size: rect.width };
      });
      const biggest = dots.reduce((best, dot) => (dot.size > best.size ? dot : best));
      return { biggest, showing: dots.filter((dot) => dot.size > 0.5).length, onGrid: dots.every((dot) => Math.abs(dot.x - Math.round(dot.x / 8) * 8) < 0.05 && Math.abs(dot.y - Math.round(dot.y / 8) * 8) < 0.05) };
    })()`);
  const atRest = await cloud();
  check("cursor c: the biggest dot is the one nearest the pointer", Math.abs(atRest.biggest.x - 523) <= 4 && Math.abs(atRest.biggest.y - 251) <= 4, JSON.stringify(atRest.biggest));
  check("cursor c: its dots sit on a grid fixed to the screen", atRest.onGrid && atRest.showing >= 3, JSON.stringify(atRest));
  const cloudItem = await centreOf(".index__item");
  await page.move(cloudItem.x, cloudItem.y);
  await cursorIs("press");
  await sleep(500);
  const bloomed = await cloud();
  check("cursor c: the cloud grows over something to press", bloomed.showing > atRest.showing + 4, `${atRest.showing} → ${bloomed.showing}`);

  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await page.goto(`${server.url}?cursor=b`);
  await waitFor(revealed);
  await sleep(900);
  await page.move(300, 200);
  await sleep(200);
  const calm = await planeTurn();
  await glide(300, 200);
  check("cursor b, Reduce Motion: the plane does not turn", Math.abs((await planeTurn()) - calm) < 0.001, `${calm} → ${await planeTurn()}`);
  check("cursor b, Reduce Motion: no trail", await read(`document.querySelectorAll('.cursor__trail').length === 0`));
  await page.send("Emulation.setEmulatedMedia", { features: [] });

  await page.goto(`${server.url}?cursor=off`);
  await waitFor(revealed);
  await page.move(500, 300);
  await sleep(200);
  check("cursor off: the normal cursor, nothing added", await read(`document.querySelector('.cursor') === null && document.documentElement.dataset.cursor === undefined`));
  await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });

  // The second opening: the plane takes off and the sky sweeps down.
  await page.viewport(1440, 900);
  await page.goto(`${server.url}?intro=b`);
  check("opening B: it opens on its own too", await waitFor(revealed));
  await page.key("ArrowDown");
  check("opening B: its own sound plays on the first press", await waitFor(`document.documentElement.dataset.opening === 'b'`, 3000));
  check("opening B: the plane has left", await waitFor(`document.querySelector('.loader') === null`, 4000));

  // An error while starting must not raise the error box if the page starts anyway.
  const stumble = await page.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `document.addEventListener("DOMContentLoaded", () => {
      window.dispatchEvent(new ErrorEvent("error", { message: "a stumble while starting", filename: location.origin + "/src/main.js" }));
    });`,
  });
  await page.goto(server.url);
  await waitFor(revealed);
  await sleep(5000);
  check("an error in a start that still succeeds shows no box", await read(`document.querySelector('.trouble') === null`));
  await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: stumble.identifier });

  const alarms = page.logs.filter((line) => line.includes("Showing the"));
  check("the error box never appeared on its own", alarms.length === 0, alarms.join(" | "));
  const undrawn = page.logs.filter((line) => line.includes("could not draw") || line.includes("Could not load"));
  check("every logo loaded", undrawn.length === 0, undrawn.join(" | "));
  const errors = page.logs.filter((line) => line.startsWith("exception") || line.startsWith("error"));
  check("no console errors", errors.length === 0, errors.join(" | "));

  // When the page can't start, or breaks later, a box says so.
  await page.goto(`${server.url}?trouble=load`);
  check("a page that can't start says so and offers to try again", await waitFor(`document.querySelector('.trouble[data-kind="load"] .trouble__retry') !== null`, 20000));
  check("the box carries the plane, nose down", await waitFor(`document.querySelector('.trouble__mark svg') !== null && document.querySelector('.trouble__title').textContent === "The plane didn't take off."`, 5000));
  check("the try-again button has the focus", await read(`document.activeElement?.className === 'trouble__retry'`));
  await page.goto(`${server.url}?trouble=late`);
  await waitFor(`document.querySelector('.trouble[data-kind="late"]') !== null`, 20000);
  await read(`document.querySelector('.trouble__dismiss').click()`);
  check("a later error can be dismissed", await read(`document.querySelector('.trouble') === null`));
} finally {
  await page.close();
  server.close();
}

const failed = results.filter((result) => !result.passed).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
