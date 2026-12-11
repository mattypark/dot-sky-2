# dot-sky-2

A one-screen personal site. A blue sky of halftone dot clouds, a paper plane drawn in ASCII characters, an index you scroll through, and a "say hello" screen where the sky lifts over a field.

This is the second version of [dot-sky](https://github.com/mattypark/dot-sky). The site is the same. The change is in the middle of the sky: each project and social link now draws its real logo in characters, the way the plane is drawn, where the first version showed a letter on a tile.

No framework, no build step, no dependencies. Plain HTML, CSS and ES modules.

## Run it

```sh
node scripts/serve.mjs
```

Then open http://127.0.0.1:4792/. Any static server works too.

## Make it yours

Every word, link and entry is in [`src/content.js`](src/content.js).

| To change | Edit |
| --- | --- |
| Name, tagline, email, status line | `site` |
| The index entries | `works` (add, remove, reorder) |
| The logo drawn in the sky | set `logo` to an image with a transparent background (PNG or SVG); `logoScale` makes it bigger or smaller |
| An entry's small tile | it shows the logo on the `tile` colours; set `icon` to an image path to use a finished icon |
| An entry's background | `photo` is the painted picture behind it (repaint with `node scripts/posters.mjs`; which ground goes behind which entry is in that script); `backdrop` is the colour wash under it, shown alone with `?backdrop=wash` |
| The chat answers | `chat.questions` |
| The words for sending a message, the topics, the menu | `chat.send`, `chat.menu`, `chat.call` |
| The words in the error boxes | `trouble` |
| The person card on the hello screen | `people` |
| Sky colours | `PALETTE` in `src/sky/sky.js` and the tokens in `styles/tokens.css` |
| The figure in the sky | `src/figure/plane.js` |

Lines marked `DRAFT` in `content.js` are stand-ins.

## How it works

- **Sky** (`src/sky/`): one WebGL2 fragment shader draws the gradient, the cloud dots and the figure. Clouds are drifting noise sampled on a 12px grid. The figure is rasterised to a 6px grid and each cell picks a character from `. : - = + * # @` by how much of the drawing covers it. Clouds keep clear of the figure and of any element marked `data-clear`.
- **Opening** (`src/ui/gate.js`, `src/sound/opening.js`): the page starts on the plane alone on the blue, then the site comes in around it once it has loaded. Browsers only allow sound after a click, tap or key press, so the opening sound waits for the first one. Two openings exist: the default fades the screen and lets the clouds grow in; add `?intro=b` and the plane takes off while the sky sweeps down the screen in characters.
- **When it breaks** (`src/failsafe.js`): a small watcher loaded beside the site's own code. If the page throws while starting and then does not start, or has not reached its first screen after 25 seconds, a box with the plane nose down says so and offers to load it again. A slow start is not treated as a broken one: the box waits a moment before showing and leaves by itself if the page gets going. An error after the page is up shows a smaller box that can be dismissed. `?trouble=load` and `?trouble=late` show the boxes.
- **Logos** (`src/sky/logo-ink.js`): only a logo's outline is read. For every character cell the code measures how much of the shape covers it, then shades the result from top-left to bottom-right, so heavy characters (`@`, `#`) fill the body and the edges thin out to `:` and `.`. A band of light crosses the logo and it bobs half a cell, in 24 frames. Switching entries uses the same left-to-right scatter as everything else in the sky.
- **Logo as a link** (`src/ui/logo-link.js`): the drawing in the middle catches the light where the pointer is (the shader prints heavier characters there and adds a faint glow). For an entry with a link, clicking the drawing opens it in a new tab. The same link is in the details panel for keyboard users.
- **Figure** (`src/figure/`): the plane is a set of horizontal rounded bars, sixteen frames, generated from a few points. The same bars make the logo, the loader and the favicon.
- **Index** (`src/state.js`, `src/input.js`): wheel, swipe, arrow keys, `j`/`k`, Home and End step through entries. Hovering a row goes there.
- **Hello screen** (`src/ui/hello.js`, `ground.js`): the shader cuts the sky off at a ragged row of characters. The field underneath is painted on a canvas.
- **Say-hello box** (`src/ui/chat.js`, `chat-compose.js`, `chat-post.js`, `chat-sending.js`): it opens on a short menu: send a message, book a call, ask a question. Questions are answered from a list, and anything else is handed on. A message is taken one step at a time in the same box (topic, message, name, email), then shown as a note before it goes. While it is on its way the box shows the plane on a blueprint of guide lines, and the plane flies off when it has gone.
- **The box's look** (`styles/chat-glass.css`): liquid glass. The card catches the pointer with a soft light, the menu is three tiles with an icon each, topics are pills, the note before sending is a glass card, and the text field is a strip along the card's bottom edge.
- **Cursor** (`src/ui/cursor.js`, `styles/cursor.css`): for a mouse or trackpad the site draws its own cursor, a small halftone cloud. Its dots sit on an 8px grid fixed to the screen and each is as big as it is near the pointer, so the cloud slides through the grid the way the clouds in the sky do; over something to press it swells. It is never shown on touch. Text fields keep the text cursor and the ball keeps its hand.
- **Other pages** (`src/page/shell.js`, `src/page/parts.js`, `styles/page.css`): every page but home shares one frame: the same sky and dot clouds, the page's name drawn in characters, the header, the grain and the cursor, with the page's words in glass cards. `privacy.html` (`src/pages/privacy.js`) is the one in this repo; the full site builds its shop pages on the same frame. Two layouts exist until one is picked: cards in a column under the name, or (`?layout=b`, wide screens) docked on the right with the name in the middle of the sky. Check them with `node scripts/check-pages.mjs`.
- **Where a message goes**: this repo is a static site, so here the finished message opens in the visitor's email app. A site that has an API says so with `<meta name="sky:api" content="/api">` in its `index.html`; the box then posts `{ topic, message, name, email, website, elapsed }` to `/api/message` and shows a privacy link. `website` is a hidden field only a script fills in, and `elapsed` is how long the visitor took, so the server can drop both kinds of spam.
- **Ball** (`src/ui/ball.js`): the tennis ball moves under gravity, squashes when it lands and bounces lower each time; its shadow stays on the grass. Under the pointer it only shows it can be grabbed; press it for a hop. It can be picked up, dropped and tossed, and left where it lands it rolls slowly back to the middle.
- **Sound** (`src/sound/engine.js`): hover ticks, a sparkle on every switch, a whoosh into the hello screen and a quiet wind, all synthesised with Web Audio. Browsers only allow sound after a click or key press. The speaker button mutes it and the choice is remembered.

Honours `prefers-reduced-motion`. Falls back to a plain gradient without WebGL2.

## Check it

```sh
node scripts/check.mjs
```

Drives the real page in headless Chrome (needs Google Chrome installed) and checks the opening, keys, scrolling, logos, the say-hello box (with a stand-in for the API, so nothing is sent), the ball, the error boxes, sound and the phone and tablet layouts. On a busy machine run it as `CHECK_GPU=1 node scripts/check.mjs`.

Two more tools make the pictures for design boards. Both use the Mac's own graphics and need `ffmpeg` for the recordings:

```sh
node scripts/shoot.mjs     # stills of every say-hello state at 375, 768 and 1440
node scripts/record.mjs    # short clips and GIFs of the ball, the opening and the box
node scripts/posters.mjs   # posters and LinkedIn banners of the plane (build/posters/), and the entries' backgrounds (assets/grounds/)
```

Everything `posters.mjs` makes is painted from scratch in `scripts/posters/`: `sheet.js` is the sheet and the tools, `grounds.js` the backgrounds (a grainy sky, a field and leaves in motion, dark sweeps in green, blue, red and graphite, a sunset, and the site's own wash and dot clouds), `poster.js` puts a sheet together. A poster has the plane small in the middle, a short line and the name at the foot. A banner (1584 × 396) has the plane alone on the right, clear of where LinkedIn lays the profile photo. A `screen` is the bare ground at 1600 × 1000, saved as a small WebP and shown behind an entry on the site, under the dot clouds.

## Credits

The layout and motion follow [lio.studio](https://lio.studio) by Lio Studio, which is the design reference for this project. The code, the plane, the painted field, the sounds and the words here are original. Nothing was copied from their site.

Type is [Host Grotesk](https://fonts.google.com/specimen/Host+Grotesk), under the SIL Open Font License.

Logos: the Nudgy mascot, the Axiom Pathways mark and the Terac mark are Matthew's own projects' marks. The Instagram, YouTube and GitHub shapes come from [Simple Icons](https://simpleicons.org/) (CC0). Those three marks are trademarks of their owners and are used here only to point at his accounts.
