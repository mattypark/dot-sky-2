// The grounds: every background the posters, the banners and the site's entries are painted on.
// Each is made from noise, colour and blur, so every pixel is ours, and the same seed always gives
// the same picture. A ground paints itself onto whatever sheet sheet.js describes.
import { clearMap, fillClouds } from "/src/sky/clouds.js";
import { SCALE, UNIT, cloudNoise, gradient, grain, scatter, seeded, shape, shapeName, sheet, smear, smooth } from "./sheet.js";

// A summer sky: blue deepening upward, with cloud coming in from the corners.
function paintSky(canvas) {
  const context = canvas.getContext("2d");
  // Behind the site's white words the sky stays a deeper blue all the way down.
  const blues = shape.plain ? ["#2a84cf", "#3c95d8", "#56a6df"] : ["#2f8fd6", "#4fa5df", "#86c5ec"];
  context.fillStyle = gradient(context, canvas.height, [
    [0, blues[0]],
    [0.55, blues[1]],
    [1, blues[2]],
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
  // Sky showing through: two large openings, solid enough to stay blue after the smear. The
  // shape places them so the middle and the foot stay leafy and whatever sits there reads.
  scatter(context, random, { count: 5, colours: ["#bfe0f7", "#a5d2f2", "#e4f2fb"], minSize: 300, maxSize: 520, ...shape.openings[0], heart: 0.6 });
  scatter(context, random, { count: 5, colours: ["#bfe0f7", "#a5d2f2", "#e4f2fb"], minSize: 280, maxSize: 480, ...shape.openings[1], heart: 0.6 });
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

// A dark sweep of light in one colour family: deep forest green for the poster with words on it,
// and blue, red and graphite for the site's entries.
const SWEEPS = {
  forest: { seed: 59, angle: 1.05, base: ["#1d4a39", "#17402f", "#0d2a24"], depths: ["#2c6b4a", "#1f5a3d", "#0c2620", "#356f52"], lights: ["#b9d9c0", "#8fbfa0", "#dcebdd"], foot: "#0a1f1b" },
  deep: { seed: 67, angle: 0.95, base: ["#1c22c8", "#10128f", "#070852"], depths: ["#2a36f0", "#1418a8", "#05063c", "#3a49ff"], lights: ["#aab6ff", "#7f90ff", "#dfe4ff"], foot: "#04052e" },
  ember: { seed: 73, angle: 1.2, base: ["#c9433a", "#96281f", "#4c1414"], depths: ["#e5483f", "#b02f25", "#3a0f10", "#d95a4a"], lights: ["#f6c9b0", "#f0a08a", "#fbe3d3"], foot: "#2a0a0b" },
  slate: { seed: 79, angle: 0.85, base: ["#3d4652", "#272d36", "#14181d"], depths: ["#4d5866", "#2c333c", "#0e1114", "#5a6675"], lights: ["#aab6c4", "#8492a3", "#e3e8ee"], foot: "#0b0e11" },
};

function paintSweep(canvas, { seed, angle, base, depths, lights, foot }) {
  const random = seeded(seed);
  const still = sheet(canvas.width, canvas.height);
  const context = still.getContext("2d");
  context.fillStyle = gradient(context, still.height, [
    [0, base[0]],
    [0.5, base[1]],
    [1, base[2]],
  ]);
  context.fillRect(0, 0, still.width, still.height);
  scatter(context, random, { count: 20, colours: depths, minSize: 260, maxSize: 560, heart: 0.3 });
  scatter(context, random, { count: 7, colours: lights, minSize: 140, maxSize: 300, band: [0, 0.7], heart: 0.35 });

  const main = canvas.getContext("2d");
  smear(canvas, still, { length: 1300, angle, soften: 8 });
  // Darker toward the foot, so whatever is written there reads.
  main.fillStyle = gradient(main, canvas.height, [
    [0.55, `${foot}00`],
    [1, `${foot}99`],
  ]);
  main.fillRect(0, 0, canvas.width, canvas.height);
  grain(main, seed + 2, 0.2);
}

// A sunset: indigo overhead falling through purple and pink to orange at the horizon, with long
// bars of cloud catching the light.
function paintDusk(canvas) {
  const random = seeded(89);
  const still = sheet(canvas.width, canvas.height);
  const context = still.getContext("2d");
  context.fillStyle = gradient(context, still.height, [
    [0, "#33246f"],
    [0.3, "#7a3f9e"],
    [0.55, "#cf4f84"],
    [0.76, "#ee7b52"],
    [0.9, shape.plain ? "#ef9552" : "#f6a85a"],
    [1, shape.plain ? "#f0aa62" : "#f9cf8e"],
  ]);
  context.fillRect(0, 0, still.width, still.height);
  // The glow where the sun has just gone, low and a little right of the middle.
  scatter(context, random, { count: 3, colours: ["#ffd98a", "#ffbf6e"], minSize: 380, maxSize: 560, band: [0.86, 0.98], across: shape.plain ? [0.36, 0.56] : [0.52, 0.72], heart: 0.2 });
  // Cloud bars: dark ones high up, lit ones lower down.
  scatter(context, random, { count: 12, colours: ["#3b2a78", "#5a3391", "#8a3f97"], minSize: 60, maxSize: 130, band: [0.08, 0.4], stretch: 8, heart: 0.3 });
  scatter(context, random, { count: 14, colours: ["#e8618c", "#f08a6a", "#b8468f", "#f6a05e"], minSize: 50, maxSize: 120, band: [0.42, 0.8], stretch: 9, heart: 0.3 });
  scatter(context, random, { count: 6, colours: ["#ffd7a0", "#ffc48a"], minSize: 40, maxSize: 80, band: [0.66, 0.86], stretch: 10, heart: 0.3 });

  smear(canvas, still, { length: 520, soften: 12 });
  grain(canvas.getContext("2d"), 91, 0.24);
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

export const GROUNDS = {
  sky: paintSky,
  field: paintField,
  rush: paintRush,
  reply: (canvas) => paintSweep(canvas, SWEEPS.forest),
  deep: (canvas) => paintSweep(canvas, SWEEPS.deep),
  ember: (canvas) => paintSweep(canvas, SWEEPS.ember),
  slate: (canvas) => paintSweep(canvas, SWEEPS.slate),
  dusk: paintDusk,
  // The site's own look. Green is the wash behind Axiom Pathways; blue is the home sky.
  green: (canvas) => paintDots(canvas, { wash: ["#a8d9a2", "#2c8f38", "#e2f4db", "#0f4f1d"], seed: 71, drift: { poster: 61, banner: 208, screen: 90 } }),
  blue: (canvas) => paintDots(canvas, { sky: ["#0f56bd", "#5a9de4"], seed: 83, drift: { poster: 133, banner: 322, screen: 40 } }),
};
