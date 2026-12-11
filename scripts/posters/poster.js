// Puts one sheet together: paints the ground, then lays the plane and the words over it.
//
// ?p= picks the ground (see GROUNDS in grounds.js). ?shape= picks the sheet: a tall poster with
// the plane, a line and his name; a wide LinkedIn banner with the plane alone on the right; or
// `screen`, the bare ground, used as a background on the site.
import { createFigure } from "/src/figure/logo.js";
import { chat, site } from "/src/content.js";
import { GROUNDS } from "./grounds.js";
import { SCALE, query, shape, shapeName } from "./sheet.js";

// What a poster says. A ground with no words here carries the plane and his name only.
const WORDS = {
  sky: { line: "No master, except the wind." },
  field: { line: "Folded, then flown." },
  rush: { line: "Let go and it flies." },
  reply: { question: chat.questions[0].question, answer: chat.thinking },
  green: { line: "The wind that blows free." },
  blue: { line: site.tagline },
};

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

const name = GROUNDS[query.get("p")] ? query.get("p") : "sky";
const words = WORDS[name] ?? {};
const sheetElement = document.getElementById("poster");
sheetElement.dataset.shape = shapeName;
sheetElement.style.width = `${shape.width}px`;
sheetElement.style.height = `${shape.height}px`;
const canvas = document.querySelector(".poster__ground");
canvas.width = shape.width * SCALE;
canvas.height = shape.height * SCALE;
GROUNDS[name](canvas);

const middle = document.getElementById("middle");
middle.style.left = `${shape.focus.x * 100}%`;
middle.style.top = `${shape.focus.y * 100}%`;
if (shapeName === "screen") {
  // A background for the site: the ground alone. The site draws everything else over it.
} else if (shapeName === "banner") {
  // A banner carries the mark alone; the profile under it says the rest.
  middle.append(mark());
} else if (words.question) {
  const answer = text("p", "poster__answer", "");
  answer.append(mark(), words.answer);
  middle.classList.add("poster__middle--reply");
  middle.style.left = "";
  middle.append(text("p", "poster__bubble", words.question), answer);
  document.getElementById("name").textContent = site.name;
} else {
  middle.append(mark(), words.line ? text("p", "poster__line", words.line) : "");
  document.getElementById("name").textContent = site.name;
}

await document.fonts.ready;
document.documentElement.dataset.painted = "true";
