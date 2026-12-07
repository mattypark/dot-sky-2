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
| An entry's background | set `photo` to an image path, or change its four `backdrop` colours |
| The chat answers | `chat.questions` |
| The person card on the hello screen | `people` |
| Sky colours | `PALETTE` in `src/sky/sky.js` and the tokens in `styles/tokens.css` |
| The figure in the sky | `src/figure/plane.js` |

Lines marked `DRAFT` in `content.js` are stand-ins.

## How it works

- **Sky** (`src/sky/`): one WebGL2 fragment shader draws the gradient, the cloud dots and the figure. Clouds are drifting noise sampled on a 12px grid. The figure is rasterised to a 6px grid and each cell picks a character from `. : - = + * # @` by how much of the drawing covers it. Clouds keep clear of the figure and of any element marked `data-clear`.
- **Enter screen** (`src/ui/gate.js`, `src/sound/opening.js`): browsers only allow sound after a click, tap or key press. So once the page has loaded it waits on the plane and "Click to enter". That one press starts the sound and the opening together. Two openings exist while Matthew picks one: the default fades the screen and lets the clouds grow in; add `?intro=b` to the address and the plane takes off while the sky sweeps down the screen in characters.
- **Logos** (`src/sky/logo-ink.js`): only a logo's outline is read. For every character cell the code measures how much of the shape covers it, then shades the result from top-left to bottom-right, so heavy characters (`@`, `#`) fill the body and the edges thin out to `:` and `.`. A band of light crosses the logo and it bobs half a cell, in 24 frames. Switching entries uses the same left-to-right scatter as everything else in the sky.
- **Logo as a link** (`src/ui/logo-link.js`): the drawing in the middle catches the light where the pointer is (the shader prints heavier characters there and adds a faint glow). For an entry with a link, clicking the drawing opens it in a new tab. The same link is in the details panel for keyboard users.
- **Figure** (`src/figure/`): the plane is a set of horizontal rounded bars, sixteen frames, generated from a few points. The same bars make the logo, the loader and the favicon.
- **Index** (`src/state.js`, `src/input.js`): wheel, swipe, arrow keys, `j`/`k`, Home and End step through entries. Hovering a row goes there.
- **Hello screen** (`src/ui/hello.js`, `ground.js`, `chat.js`): the shader cuts the sky off at a ragged row of characters. The field underneath is painted on a canvas. The chat answers from a list and hands anything else to email.
- **Sound** (`src/sound/engine.js`): hover ticks, a sparkle on every switch, a whoosh into the hello screen and a quiet wind, all synthesised with Web Audio. Browsers only allow sound after a click or key press. The speaker button mutes it and the choice is remembered.

Honours `prefers-reduced-motion`. Falls back to a plain gradient without WebGL2.

## Check it

```sh
node scripts/check.mjs
```

Drives the real page in headless Chrome (needs Google Chrome installed) and checks the keys, scrolling, logos, chat, sound and phone layout.

## Credits

The layout and motion follow [lio.studio](https://lio.studio) by Lio Studio, which is the design reference for this project. The code, the plane, the painted field, the sounds and the words here are original. Nothing was copied from their site.

Type is [Host Grotesk](https://fonts.google.com/specimen/Host+Grotesk), under the SIL Open Font License.

Logos: the Nudgy mascot, the Axiom Pathways mark and the Terac mark are Matthew's own projects' marks. The Instagram, YouTube and GitHub shapes come from [Simple Icons](https://simpleicons.org/) (CC0). Those three marks are trademarks of their owners and are used here only to point at his accounts.
