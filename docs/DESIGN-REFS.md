# Design reference

One reference: https://lio.studio (Matthew's ask, 2026-12-04: copy the UI, then swap in his own name and apps).

Frames are saved in `~/Documents/Reference images/lio-studio-ref/`:

- `desktop-1440/` every entry at 1440×900
- `intro/` the opening, a frame every ~170 ms
- `switch/` five frames of each entry change
- `tablet-768/`, `phone-375/` home, one entry, hello

Comparison board: `build/screenshots/lio-vs-dot-sky-board.png` (not committed).

## What was measured

**Colour**

| Token | Value |
| --- | --- |
| Sky top / bottom | `#0f56bd` / `#5a9de4` |
| Cloud dots | `#f6f5f0` |
| Character ink | `#fffdf5` |
| Text ("paper") | `#f4f3ee` |
| Ground base | `#5b8f3a` |
| Status dot | `#9be08f` |

**Type**: Host Grotesk, variable 300 to 800. Body letter-spacing −0.01em. Sizes 10 / 11 / 12 / 13 / 14 / 15 px. Titles 15px weight 500 at −0.02em. Body 13px, line-height 1.5, 80% opacity.

**Spacing**: 28px page edge (20px under 640px). Index 300px wide, rows 26px tall, 10px gaps. Details panel 320px. Header buttons 32px tall. Phone layout under 720px: 44px pills, 76px header space.

**Grids**: character cell 6px (5px on phones). Cloud dots on twice that. Dot size has five steps.

**Motion**

| What | Timing |
| --- | --- |
| Loader | at least 0.8s, fades over 0.6s |
| Interface entrance | 0.8s, `cubic-bezier(.22, 1, .36, 1)`, rises 10px with 4px blur, staggered 0.3s to 0.8s |
| Clouds growing in | 1.8s, cubic in-out |
| Cloud drift | about one dot per second, field redrawn every 90 ms |
| Figure frames | every 62 ms |
| Switch between drawings | 0.7s wipe, left to right with scatter |
| Panel text | out 0.12s, in 0.35s rising 6px; title types in through `.:-=+*#@` at 28 ms a step |
| Backdrop change | 0.9s, dots growing on a 9px grid |
| Button label swap | 0.15s out and in, width follows over 0.3s |
| Hello screen pieces | 0.6s, delayed 0.75s to 1s |

**Sound**: a short filtered-noise tick on hover and on every switch, panned to where the pointer is. A 0.6s sweep of high pings on each switch. A one-second band-passed whoosh in and out of the hello screen. Wind bed at low volume.

## What is ours

Borrowed: structure, layout, type scale, timings, the halftone-and-characters technique.

Not borrowed: their horse, logo, photos, app icons, copy and audio file. Here the figure is a paper plane generated in code, backgrounds are colour washes, the field is painted on a canvas, the ball replaces their horse photo, and every sound is synthesised.

## Version 2 (2026-12-06)

Matthew's ask: a second copy with its own repo where the middle shows the real logos "like the dots or the same animation rather than literally putting the logo there", for Nudgy, Axiom Pathways and the socials. The paper plane stays on the home entry.

- Logo height: 34 character cells (27 on phones), against 24 for the plane.
- Shading: full weight at the top-left of the logo down to 52% at the bottom-right, so the characters run from `@` and `#` to `+` and `=`.
- Motion: 24 frames at 62 ms. A band of light crosses the logo once per loop and the logo bobs half a cell.
- Switch: the same 0.7s left-to-right scatter wipe as the first version.
- Sources: the Nudgy mascot from the Nudgy repo's `brand/` folder; the Axiom Pathways mark cropped from the logo on axiompathways.org; Instagram, YouTube and GitHub shapes from Simple Icons (CC0).

Board: `build/screenshots/dot-sky-vs-dot-sky-2-board.png` (not committed), the first version beside this one.

## Opening (2026-12-07)

Matthew's note: "the sound doesn't work until I'm 3 seconds into the website. Make there be a beginning sound animation." Sound was waiting on his first click, which browsers require. The page now asks for that click up front.

| | A (default) | B (`?intro=b`) |
| --- | --- | --- |
| Enter screen | plane, "Click to enter", "Sound on" with four moving bars | the same |
| On the press | screen fades over 0.6s; clouds grow in over 1.8s | the plane winds up and flies off to the top right in 1.15s; the sky comes down the screen in characters over 1.7s |
| Sound | rising air, four notes going up (E, G sharp, B, E), then the sparkle | paper flaps, wind passing left to right, four notes (D, F sharp, A, D), then the sparkle |

Keys and scrolling do nothing until the visitor has entered. Any key enters. With reduced motion the press reveals the page with no sweep.

Also on 12-07: his own tagline and line under it, a Terac entry (placeholder words until he says what it is), and Axiom Pathways in the green of its logo.
