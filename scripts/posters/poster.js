// Paints one poster, or one banner. The grounds are made here from noise, colour and blur, so
// every pixel is ours: a grainy sky, a field seen from something moving, leaves rushing past, a
// dark green sweep, and two in the site's own look, a soft wash of colour under halftone dot
// clouds. The same seed always gives the same picture.
//
// ?p= picks the ground (sky, field, rush, reply, green, blue). ?shape=banner makes a wide LinkedIn banner
// instead of the tall poster: no words, the plane on the right, clear of the profile photo.
import { createFigure } from "/src/figure/logo.js";
import { chat, site } from "/src/content.js";
import { clearMap, fillClouds } from "/src/sky/clouds.js";

const SCALE = 2;
// `focus` is where the plane sits, as a share of the sheet: the grounds keep that spot calm.
// `clouds` is where the sky's cloud gathers ([x, y, reach]), and `opening` where the second patch
// of sky shows through the leaves: both are placed to leave the plane on a plain part of the sheet.
const SHAPES = {
  poster: {
    width: 1080,
    height: 1350,
    focus: { x: 0.5, y: 0.445 },
    clouds: [
      [0.12, 0.08, 0.75],
      [0.92, 0.78, 0.62],
    ],
    opening: { across: [0.6, 1.05], band: [0.56, 0.8] },
  },
  banner: {
    width: 1584,
    height: 396,
    focus: { x: 0.8, y: 0.5 },
    clouds: [
      [0.14, 0.05, 0.5],
      [0.46, 1.0, 0.36],
    ],
    opening: { across: [0.3, 0.56], band: [0.55, 0.95] },
  },
};
const query = new URLSearchParams(window.location.search);
const shapeName = query.get("shape") === "banner" ? "banner" : "poster";
const shape = SHAPES[shapeName];
// Blobs, blurs and smears were tuned on the poster; this keeps them in proportion on any sheet.
const UNIT = Math.sqrt(shape.width * shape.height) / Math.sqrt(SHAPES.poster.width * SHAPES.poster.height);

const POSTERS = {
  sky: { paint: paintSky, line: "No master, except the wind." },
  field: { paint: paintField, line: "Folded, then flown." },
  rush: { paint: paintRush, line: "Let go and it flies." },
  reply: { paint: paintSweep, question: chat.questions[0].question, answer: chat.thinking },
  // The site's own look. Green is the wash behind Axiom Pathways; blue is the home sky.
  green: { paint: (canvas) => paintDots(canvas, { wash: ["#a8d9a2", "#2c8f38", "#e2f4db", "#0f4f1d"], seed: 71, drift: { poster: 61, banner: 208 } }), line: "The wind that blows free." },
  blue: { paint: (canvas) => paintDots(canvas, { sky: ["#0f56bd", "#5a9de4"], seed: 83, drift: { poster: 133, banner: 322 } }), line: site.tagline },
};

// ---- Numbers that repeat ---------------------------------------------------------------

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth noise built from a grid of random values, summed over a few sizes.
function cloudNoise(seed) {
  const random = seeded(seed);
  const SIZE = 64;
  const grid = Float32Array.from({ length: SIZE * SIZE }, () => random());
  const at = (x, y) => grid[(((y % SIZE) + SIZE) % SIZE) * SIZE + (((x % SIZE) + SIZE) % SIZE)];
  const fade = (t) => t * t * (3 - 2 * t);
  const single = (x, y) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = fade(x - x0);
    const ty = fade(y - y0);
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
    const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
    return top + (bottom - top) * ty;
  };
  return (x, y) => {
    let total = 0;
    let weight = 0;
    for (let octave = 0; octave < 5; octave++) {
      const strength = 0.5 ** octave;
      total += single(x * 2 ** octave, y * 2 ** octave) * strength;
      weight += strength;
    }
    return total / weight;
  };
}

const smooth = (low, high, value) => {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

function sheet(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function gradient(context, height, stops) {
  const fill = context.createLinearGradient(0, 0, 0, height);
  stops.forEach(([at, colour]) => fill.addColorStop(at, colour));
  return fill;
}

// The blur of something moving. Each step averages the picture with a copy of itself slid along
// the line, by half as far as the step before: seven steps stand in for 128 copies. Averaging two
// at a time keeps the colours true, where adding many faint copies rounds them away to grey.
function smear(target, source, options) {
  const { angle = 0, steps = 7 } = options;
  const length = options.length * UNIT;
  const soften = (options.soften ?? 0) * UNIT;
  const pad = Math.ceil(length / 2) + 8;
  let from = sheet(target.width + pad * 2, target.height + pad * 2);
  from.getContext("2d").drawImage(source, 0, 0, from.width, from.height);
  let offset = length / 4;
  for (let step = 0; step < steps; step++) {
    const to = sheet(from.width, from.height);
    const context = to.getContext("2d");
    const dx = Math.cos(angle) * offset;
    const dy = Math.sin(angle) * offset;
    // The unmoved copy underneath keeps the edges covered.
    context.drawImage(from, 0, 0);
    context.drawImage(from, dx, dy);
    context.globalAlpha = 0.5;
    context.drawImage(from, -dx, -dy);
    from = to;
    offset /= 2;
  }
  const context = target.getContext("2d");
  context.save();
  context.filter = soften ? `blur(${soften}px)` : "none";
  context.drawImage(from, -pad, -pad);
  context.restore();
}

// Film grain over everything, the same weight on every poster.
function grain(context, seed, amount = 0.2) {
  const random = seeded(seed);
  const tile = sheet(512, 512);
  const tileContext = tile.getContext("2d");
  const pixels = tileContext.createImageData(512, 512);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const value = 128 + (random() - 0.5) * 255;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
    pixels.data[i + 3] = 255;
  }
  tileContext.putImageData(pixels, 0, 0);
  context.save();
  context.globalAlpha = amount;
  context.globalCompositeOperation = "overlay";
  context.fillStyle = context.createPattern(tile, "repeat");
  context.fillRect(0, 0, context.canvas.width, context.canvas.height);
  context.restore();
}

// Soft blobs of colour scattered over a sheet: the raw material for the moving grounds.
// `heart` is how much of each blob stays solid before it fades; `stretch` flattens blobs into
// long lozenges, which read as streaks once the sheet is smeared.
function scatter(context, random, { count, colours, minSize, maxSize, band = [0, 1], across = [0, 1], heart = 0, stretch = 1 }) {
  const { width, height } = context.canvas;
  for (let i = 0; i < count; i++) {
    const size = (minSize + random() * (maxSize - minSize)) * UNIT;
    const x = (across[0] + random() * (across[1] - across[0])) * width;
    const y = (band[0] + random() * (band[1] - band[0])) * height;
    const colour = colours[Math.floor(random() * colours.length)];
    const blob = context.createRadialGradient(0, 0, 0, 0, 0, size);
    blob.addColorStop(0, colour);
    blob.addColorStop(heart, colour);
    blob.addColorStop(1, `${colour}00`);
    context.save();
    context.translate(x, y);
    context.scale(stretch, 1);
    context.fillStyle = blob;
    context.fillRect(-size, -size, size * 2, size * 2);
    context.restore();
  }
}

// ---- The four grounds ---------------------------------------------------------------------

// A summer sky: blue deepening upward, with cloud coming in from the corners.
function paintSky(canvas) {
  const context = canvas.getContext("2d");
  context.fillStyle = gradient(context, canvas.height, [
    [0, "#2f8fd6"],
    [0.55, "#4fa5df"],
    [1, "#86c5ec"],
  ]);
  context.fillRect(0, 0, canvas.width, canvas.height);

  const noise = cloudNoise(7);
  const small = sheet(Math.round(canvas.width / 8), Math.round(canvas.height / 8));
  const smallContext = small.getContext("2d");
  const pixels = smallContext.createImageData(small.width, small.height);
  const wide = canvas.width / canvas.height;
  const cell = 700 * UNIT;
  for (let y = 0; y < small.height; y++) {
    for (let x = 0; x < small.width; x++) {
      const u = x / small.width;
      const v = y / small.height;
      // Cloud gathers where the shape says, and thins out gently toward the plane.
      const corner = Math.max(...shape.clouds.map(([x, y, reach]) => smooth(reach, 0.05, Math.hypot(u - x, v - y))));
      const fromPlane = Math.hypot((u - shape.focus.x) * Math.max(1, wide) * 1.15, (v - shape.focus.y) / Math.min(1, wide));
      const open = smooth(0.1, wide > 1 ? 1.1 : 0.36, fromPlane);
      const cover = smooth(0.44, 0.74, noise((u * canvas.width) / cell, (v * canvas.height) / cell) * 0.72 + corner * 0.42) * open;
      const index = (y * small.width + x) * 4;
      pixels.data[index] = pixels.data[index + 1] = pixels.data[index + 2] = 255;
      pixels.data[index + 3] = cover * 215;
    }
  }
  smallContext.putImageData(pixels, 0, 0);
  context.save();
  context.filter = `blur(${26 * UNIT}px)`;
  context.imageSmoothingQuality = "high";
  context.drawImage(small, -40, -40, canvas.width + 80, canvas.height + 80);
  context.restore();
  grain(context, 11, 0.3);
}

// A field and a line of trees, seen from something moving sideways.
function paintField(canvas) {
  const random = seeded(23);
  const still = sheet(canvas.width, canvas.height);
  const context = still.getContext("2d");
  context.fillStyle = gradient(context, still.height, [
    [0, "#dfe4d8"],
    [0.3, "#cfd8c6"],
    [0.44, "#a9bf9c"],
    [0.5, "#79a866"],
    [0.66, "#559a52"],
    [0.84, "#3f8245"],
    [1, "#6c9d57"],
  ]);
  context.fillRect(0, 0, still.width, still.height);
  // The tree line: a dark mass left of centre, another running off the right edge, one autumn tree.
  scatter(context, random, { count: 6, colours: ["#1f4a2c", "#2b5c35", "#34683b"], minSize: 300, maxSize: 520, band: [0.25, 0.43], across: [0.18, 0.5], heart: 0.45 });
  scatter(context, random, { count: 4, colours: ["#18402a", "#27573a"], minSize: 320, maxSize: 560, band: [0.22, 0.44], across: [0.82, 1.05], heart: 0.5 });
  scatter(context, random, { count: 2, colours: ["#c98a52", "#d6a064"], minSize: 230, maxSize: 330, band: [0.3, 0.4], across: [0.02, 0.16], heart: 0.4 });
  // The meadow: long light and dark lozenges that the smear turns into streaks.
  scatter(context, random, { count: 34, colours: ["#8dbb6f", "#3a7a40", "#a8c47e", "#2f6c3b", "#6aa457"], minSize: 60, maxSize: 150, band: [0.5, 1.02], stretch: 7, heart: 0.3 });
  scatter(context, random, { count: 8, colours: ["#b9b878", "#c7c48a"], minSize: 50, maxSize: 110, band: [0.86, 1], stretch: 9, heart: 0.3 });

  smear(canvas, still, { length: 460, soften: 14 });
  grain(canvas.getContext("2d"), 29, 0.26);
}

// Leaves and sky rushing past at an angle.
function paintRush(canvas) {
  const random = seeded(41);
  const still = sheet(canvas.width, canvas.height);
  const context = still.getContext("2d");
  context.fillStyle = gradient(context, still.height, [
    [0, "#3f8a3c"],
    [0.5, "#5a9f42"],
    [1, "#3d8440"],
  ]);
  context.fillRect(0, 0, still.width, still.height);
  scatter(context, random, { count: 46, colours: ["#2f7a35", "#6aad40", "#9fc843", "#2a6b33", "#7db848"], minSize: 180, maxSize: 460, heart: 0.35 });
  // Sky showing through: two large openings, upper left and lower right, solid enough to stay
  // blue after the smear. The middle and the foot stay leafy, so the plane and the name read.
  scatter(context, random, { count: 5, colours: ["#bfe0f7", "#a5d2f2", "#e4f2fb"], minSize: 300, maxSize: 520, band: [0.08, 0.34], across: [0, 0.42], heart: 0.6 });
  scatter(context, random, { count: 5, colours: ["#bfe0f7", "#a5d2f2", "#e4f2fb"], minSize: 280, maxSize: 480, ...shape.opening, heart: 0.6 });
  scatter(context, random, { count: 22, colours: ["#e4e65a", "#d4e36a", "#f1ee8a"], minSize: 70, maxSize: 190, heart: 0.4 });

  smear(canvas, still, { length: 780, angle: -0.42, soften: 4 });
  const main = canvas.getContext("2d");
  // Deeper green toward the foot, under the name.
  main.fillStyle = gradient(main, canvas.height, [
    [0.72, "#1f5a2c00"],
    [1, "#1f5a2c8c"],
  ]);
  main.fillRect(0, 0, canvas.width, canvas.height);
  grain(main, 43, 0.24);
}

// A dark green sweep of light, for the poster with words on it.
function paintSweep(canvas) {
  const random = seeded(59);
  const still = sheet(canvas.width, canvas.height);
  const context = still.getContext("2d");
  context.fillStyle = gradient(context, still.height, [
    [0, "#1d4a39"],
    [0.5, "#17402f"],
    [1, "#0d2a24"],
  ]);
  context.fillRect(0, 0, still.width, still.height);
  scatter(context, random, { count: 20, colours: ["#2c6b4a", "#1f5a3d", "#0c2620", "#356f52"], minSize: 260, maxSize: 560, heart: 0.3 });
  scatter(context, random, { count: 7, colours: ["#b9d9c0", "#8fbfa0", "#dcebdd"], minSize: 140, maxSize: 300, band: [0, 0.7], heart: 0.35 });

  const main = canvas.getContext("2d");
  smear(canvas, still, { length: 1300, angle: 1.05, soften: 8 });
  // Darker toward the foot, so the name reads.
  main.fillStyle = gradient(main, canvas.height, [
    [0.55, "#0a1f1b00"],
    [1, "#0a1f1b99"],
  ]);
  main.fillRect(0, 0, canvas.width, canvas.height);
  grain(main, 61, 0.2);
}

// The site's own look: a wash of colour (or its blue sky) with halftone dot clouds over it.
// The wash is the one the site lays behind an entry (src/ui/backdrop.js): four soft blobs of
// colour over a diagonal blend. The clouds are the site's own (src/sky/clouds.js), drawn the way
// its shader draws them: one dot every 12 px, in five sizes. `drift` picks which stretch of the
// drifting cloud field each shape shows.
const DOT_PITCH = 12;
const DOT_COLOUR = "rgb(246 245 240 / 0.94)";
const KEEP_CLEAR = { padding: 26, feather: 64 };

// The parts of the sheet the clouds part around: the plane and, on a poster, the words.
function quietZones() {
  const { width, height, focus } = shape;
  const around = (x, y, across, down) => ({
    rect: { left: x - across / 2, right: x + across / 2, top: y - down / 2, bottom: y + down / 2 },
    ...KEEP_CLEAR,
  });
  const plane = around(focus.x * width, focus.y * height, shapeName === "banner" ? 190 : 250, shapeName === "banner" ? 110 : 150);
  if (shapeName === "banner") return [plane];
  return [plane, around(width / 2, focus.y * height + 122, 640, 40), around(width / 2, height - 74, 200, 30)];
}

function paintDots(canvas, { wash, sky, seed, drift }) {
  const context = canvas.getContext("2d");
  const { width, height } = canvas;
  if (sky) {
    context.fillStyle = gradient(context, height, [
      [0, sky[0]],
      [1, sky[1]],
    ]);
    context.fillRect(0, 0, width, height);
  } else {
    const [first, second, third, fourth] = wash;
    const diagonal = context.createLinearGradient(width * 0.35, 0, width * 0.65, height);
    diagonal.addColorStop(0, first);
    diagonal.addColorStop(1, second);
    context.fillStyle = diagonal;
    context.fillRect(0, 0, width, height);
    // [colour, centre x, centre y, reach across, reach down, where it has faded out]
    const blobs = [
      [second, 0.25, 0.85, 0.6, 0.6, 0.75],
      [fourth, 0.7, 0.88, 0.7, 0.7, 0.7],
      [first, 0.82, 0.3, 0.55, 0.6, 0.72],
      [third, 0.18, 0.22, 0.6, 0.7, 0.7],
    ];
    for (const [colour, x, y, across, down, fade] of blobs) {
      context.save();
      context.translate(x * width, y * height);
      context.scale(across * width, down * height);
      const blob = context.createRadialGradient(0, 0, 0, 0, 0, 1);
      blob.addColorStop(0, colour);
      blob.addColorStop(fade, `${colour}00`);
      context.fillStyle = blob;
      context.fillRect(-1, -1, 2, 2);
      context.restore();
    }
    // The site lays a faint dark tint over every wash.
    context.fillStyle = "rgb(10 20 32 / 0.16)";
    context.fillRect(0, 0, width, height);
  }
  grain(context, seed, 0.2);

  const cols = Math.ceil(shape.width / DOT_PITCH);
  const rows = Math.ceil(shape.height / DOT_PITCH);
  const field = new Uint8Array(cols * rows);
  // 0.045 is the cloud field's drift per second: `drift` is in the field's own units.
  fillClouds(field, { cols, rows, seconds: drift[shapeName] / 0.045, intro: 1, phone: false, clear: clearMap(cols, rows, quietZones()) });
  const pitch = DOT_PITCH * SCALE;
  context.fillStyle = DOT_COLOUR;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const level = Math.round((field[row * cols + col] / 255) * 5) / 5;
      if (level === 0) continue;
      context.beginPath();
      context.arc((col + 0.5) * pitch, (row + 0.5) * pitch, 0.47 * Math.sqrt(level) * pitch, 0, Math.PI * 2);
      context.fill();
    }
  }
}

// ---- Putting a poster together ------------------------------------------------------------

function mark() {
  const figure = createFigure({ label: "Paper plane" }).element;
  figure.classList.add("poster__mark");
  return figure;
}

function text(tag, className, words) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = words;
  return node;
}

const poster = POSTERS[query.get("p")] ?? POSTERS.sky;
const sheetElement = document.getElementById("poster");
sheetElement.dataset.shape = shapeName;
sheetElement.style.width = `${shape.width}px`;
sheetElement.style.height = `${shape.height}px`;
const canvas = document.querySelector(".poster__ground");
canvas.width = shape.width * SCALE;
canvas.height = shape.height * SCALE;
poster.paint(canvas);

const middle = document.getElementById("middle");
middle.style.left = `${shape.focus.x * 100}%`;
middle.style.top = `${shape.focus.y * 100}%`;
if (shapeName === "banner") {
  // A banner carries the mark alone; the profile under it says the rest.
  middle.append(mark());
} else if (poster.question) {
  const answer = text("p", "poster__answer", "");
  answer.append(mark(), poster.answer);
  middle.classList.add("poster__middle--reply");
  middle.style.left = "";
  middle.append(text("p", "poster__bubble", poster.question), answer);
  document.getElementById("name").textContent = site.name;
} else {
  middle.append(mark(), text("p", "poster__line", poster.line));
  document.getElementById("name").textContent = site.name;
}

await document.fonts.ready;
document.documentElement.dataset.painted = "true";
