// The sheet being painted, and the tools the grounds are painted with.
//
// ?shape= picks the sheet: a tall poster (the default), a wide LinkedIn banner, or `screen`, a
// full-screen background for the site. Everything here is measured from that choice.

export const SCALE = 2;

// `focus` is where the mark (or, on the site, the drawing) sits, as a share of the sheet: the
// grounds keep that spot calm. `clouds` is where the sky's cloud gathers ([x, y, reach]), and
// `openings` where patches of sky show through the leaves. On a screen they also stay out of the
// corners, where the site's own words sit. `plain` leaves the grain off.
const SHAPES = {
  poster: {
    width: 1080,
    height: 1350,
    focus: { x: 0.5, y: 0.445 },
    clouds: [
      [0.12, 0.08, 0.75],
      [0.92, 0.78, 0.62],
    ],
    openings: [
      { across: [0, 0.42], band: [0.08, 0.34] },
      { across: [0.6, 1.05], band: [0.56, 0.8] },
    ],
  },
  banner: {
    width: 1584,
    height: 396,
    focus: { x: 0.8, y: 0.5 },
    clouds: [
      [0.14, 0.05, 0.5],
      [0.46, 1.0, 0.36],
    ],
    openings: [
      { across: [0, 0.42], band: [0.08, 0.34] },
      { across: [0.3, 0.56], band: [0.55, 0.95] },
    ],
  },
  screen: {
    width: 1600,
    height: 1000,
    focus: { x: 0.5, y: 0.47 },
    clouds: [
      [0.2, 0.34, 0.3],
      [0.82, 0.4, 0.26],
    ],
    openings: [
      { across: [0.14, 0.3], band: [0.14, 0.32] },
      { across: [0.66, 0.8], band: [0.28, 0.42] },
    ],
    plain: true,
  },
};

export const query = new URLSearchParams(window.location.search);
export const shapeName = SHAPES[query.get("shape")] ? query.get("shape") : "poster";
export const shape = SHAPES[shapeName];
// Blobs, blurs and smears were tuned on the poster; this keeps them in proportion on any sheet.
export const UNIT = Math.sqrt(shape.width * shape.height) / Math.sqrt(SHAPES.poster.width * SHAPES.poster.height);

// ---- Numbers that repeat ---------------------------------------------------------------

export function seeded(seed) {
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
export function cloudNoise(seed) {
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

export const smooth = (low, high, value) => {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

export function sheet(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function gradient(context, height, stops) {
  const fill = context.createLinearGradient(0, 0, 0, height);
  stops.forEach(([at, colour]) => fill.addColorStop(at, colour));
  return fill;
}

// The blur of something moving. Each step averages the picture with a copy of itself slid along
// the line, by half as far as the step before: seven steps stand in for 128 copies. Averaging two
// at a time keeps the colours true, where adding many faint copies rounds them away to grey.
export function smear(target, source, options) {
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
export function grain(context, seed, amount = 0.2) {
  // A background for the site goes out clean: the site lays its own grain over it.
  if (shape.plain) return;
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
export function scatter(context, random, { count, colours, minSize, maxSize, band = [0, 1], across = [0, 1], heart = 0, stretch = 1 }) {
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
