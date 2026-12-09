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
const invited = `document.querySelector('.loader')?.dataset.ready === 'true'`;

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

  // The ball: a hover sends it up, gravity brings it back to rest.
  const ballState = () => read(`document.querySelector('.ball-spot').dataset.state`);
  const ball = await centreOf(".ball");
  await page.move(ball.x, ball.y);
  check("the ball leaves the grass when touched", await waitFor(`document.querySelector('.ball-spot').dataset.state === 'air'`, 1500), await ballState());
  await page.move(ball.x, ball.y - 200);
  // On a busy machine the software renderer draws slowly and the ball takes longer to settle.
  check("the ball comes back to rest", await waitFor(`document.querySelector('.ball-spot').dataset.state === 'rest'`, 20000), await ballState());

  // A suggested question gets its written answer.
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
  await press("Send me a message");
  await answer(MESSAGE);
  check(
    "no API here: the message is handed to email",
    await waitFor(`decodeURIComponent(document.querySelector('.chat__mail')?.href ?? '').includes(${JSON.stringify(MESSAGE)})`, 3000),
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

  await press("Send me a message");
  check("A: the message field takes the focus", await fieldFocused());
  await type(MESSAGE);
  await read(`${field}.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`);
  await sleep(150);
  check("A: Enter moves on to the name", await read(said("Who's it from?")) && (await fieldFocused()));
  await answer("Check Runner");
  await answer("not-an-email");
  check("A: a wrong email is named in a sentence", await read(`document.querySelector('.chat__error')?.textContent === "That email doesn't look right."`));
  check("A: the wrong email stays in the field", (await read(`${field}.value`)) === "not-an-email");
  check("A: nothing is posted for a wrong email", (await read(`window.__posts.length`)) === 0);
  await answer("check@example.com");
  check("A: while it sends, the plane sits in the middle of its guide lines", await waitFor(`document.querySelector('.sending[data-look="a"] .sending__plane svg') !== null && document.querySelectorAll('.sending__guide').length >= 5`, 2000));
  check("A: the message is sent and says so", await waitFor(said("Sent. I'll write back to check@example.com."), 10000));
  const sent = await read(`window.__posts[0]`);
  check(
    "A: the post carries name, email and message",
    sent?.url === "/api/message" && sent.body.name === "Check Runner" && sent.body.email === "check@example.com" && sent.body.message === MESSAGE,
    JSON.stringify(sent),
  );
  check("A: the hidden field goes empty and the wait is honest", sent?.body.website === "" && sent.body.elapsed >= 3000, JSON.stringify(sent?.body));

  await press("Send me a message");
  await answer(MESSAGE);
  await answer("Check Runner");
  await answer("fail@example.com");
  check("A: a failed send says so", await waitFor(said("That didn't send. Your message is still here."), 10000));
  check("A: a failed send offers to try again", await read(`[...document.querySelectorAll('.chat button')].some((item) => item.textContent === 'Try again')`));
  await press("Change it");
  check("A: the message is still there after a failed send", (await read(`${field}.value`)) === MESSAGE);

  // Version B: a menu, the topic first, the note shown before it goes.
  await openHello("?hello=b");
  await read(`window.__posts.length = 0`);
  const options = await read(`[...document.querySelectorAll('.chat__option')].map((item) => item.textContent)`);
  check("B: the menu offers four things", options.join(" | ") === "Send a message | Book a call | Get the newsletter | Ask a question", options.join(" | "));
  await press("Book a call");
  check("B: the call button goes to the call page", await read(`document.querySelector('.chat__mail')?.getAttribute('href') === '/call'`));
  await press("Back");
  await press("Send a message");
  await press("Nudgy");
  await answer(MESSAGE);
  await answer("Check Runner");
  await answer("check@example.com");
  check("B: the note is shown before it goes", await read(`document.querySelector('.chat__letter-text')?.textContent === ${JSON.stringify(MESSAGE)}`));
  check("B: nothing is posted before Send", (await read(`window.__posts.length`)) === 0);
  await press("Send");
  check("B: the message is sent and says so", await waitFor(said("Sent. I'll write back to check@example.com."), 10000));
  check("B: the topic goes with it", (await read(`window.__posts[0]?.body.topic`)) === "Nudgy");
  await press("Back");
  await press("Get the newsletter");
  await answer("check@example.com");
  check("B: the newsletter sign-up says so", await waitFor(said("You're on the list."), 8000));
  check("B: the sign-up goes to its own address", (await read(`window.__posts[1]?.url`)) === "/api/subscribe");

  // The second sending animation: rings and a bold arc around the plane.
  await openHello("?send=b");
  await press("Send me a message");
  await answer(MESSAGE);
  await answer("Check Runner");
  await answer("check@example.com");
  check("sending B: rings turn around the plane", await waitFor(`document.querySelector('.sending[data-look="b"] .sending__arc') !== null && document.querySelector('.sending__plane svg') !== null`, 2000));
  check("sending B: the message still arrives", await waitFor(said("Sent. I'll write back to check@example.com."), 10000));

  // Version B of the ball: it can be picked up and dropped.
  await openHello("?ball=b");
  const carried = await centreOf(".ball");
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: carried.x, y: carried.y, button: "left", clickCount: 1 });
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: carried.x + 30, y: carried.y - 90, button: "left" });
  check("ball B: it can be picked up", await waitFor(`document.querySelector('.ball-spot').dataset.state === 'held'`, 5000), await ballState());
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: carried.x + 30, y: carried.y - 90, button: "left", clickCount: 1 });
  check("ball B: let go, it falls and comes to rest", await waitFor(`document.querySelector('.ball-spot').dataset.state === 'rest'`, 20000), await ballState());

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
  await openHello("?hello=b");
  await press("Send a message");
  await press("Nudgy");
  await answer(MESSAGE);
  await answer("Check Runner");
  await answer("check@example.com");
  check(
    "phone: the box stays on screen with the note in it",
    await read(`(() => {
      const box = document.querySelector('.hello__card').getBoundingClientRect();
      const people = document.querySelector('.hello__people').getBoundingClientRect();
      return box.top >= 0 && box.right <= window.innerWidth && box.bottom <= people.top && document.documentElement.scrollWidth <= window.innerWidth;
    })()`),
  );
  // Tablet: the box on the left must stop short of the ball and the name in the middle.
  await page.viewport(768, 1024);
  await openHello();
  check(
    "tablet: the box ends short of the sign-off",
    await read(`document.querySelector('.hello__card').getBoundingClientRect().right < document.querySelector('.hello__name').getBoundingClientRect().left`),
  );
  await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });

  // The earlier way in: the page waits for one press, which starts the sound too.
  await page.viewport(1440, 900);
  await page.goto(`${server.url}?enter=click`);
  check("click to enter: the invitation appears", await waitFor(invited));
  await page.wheel(700, 400, 240);
  await sleep(500);
  check(
    "click to enter: nothing moves before entering",
    await read(`document.getElementById('app').dataset.revealed === 'false' && document.getElementById('app').dataset.moved === 'false'`),
  );
  await page.click(720, 450);
  check("click to enter: one click enters", await waitFor(revealed));
  check("click to enter: the sound plays on that click", await waitFor(`document.documentElement.dataset.opening === 'a'`, 3000));

  // The second opening: the plane takes off and the sky sweeps down. A key press enters too.
  await page.goto(`${server.url}?intro=b&enter=click`);
  await waitFor(invited);
  await page.key("Enter");
  check("opening B: a key press enters", await waitFor(revealed));
  check("opening B: its own sound plays", await waitFor(`document.documentElement.dataset.opening === 'b'`, 3000));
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
