// Every word and link on the site lives here. Change this file to make the site yours.
// Facts come from Matthew's own portfolio copy (matthewportfolio/src/simple/content.js).
// Lines marked DRAFT are stand-ins until he sends his own.

const BIRTHDAY = new Date(2010, 9, 12);

function ageToday(now = new Date()) {
  const hadBirthday =
    now.getMonth() > BIRTHDAY.getMonth() ||
    (now.getMonth() === BIRTHDAY.getMonth() && now.getDate() >= BIRTHDAY.getDate());
  return now.getFullYear() - BIRTHDAY.getFullYear() - (hadBirthday ? 0 : 1);
}

const AGE = ageToday();

export const site = {
  name: "Matthew Park",
  tagline: "I build things and ship them.", // DRAFT
  description: `I'm Matthew Park, a ${AGE}-year-old kid from Kentucky. Founder of Nudgy and Axiom Pathways.`,
  summary: `Matthew Park is a ${AGE}-year-old founder from Kentucky. He builds Nudgy, an iPhone assistant, and runs Axiom Pathways, a nonprofit that helps young people land internships at startups.`,
  email: "matthew.parkk0@gmail.com",
  status: "Building Nudgy · Running Axiom Pathways",
  owner: "Matthew Park",
  year: 2026,
  about: {
    headline: `${AGE}, from Kentucky.`, // DRAFT
    body: "I learn by building, then I watch people use what I built and fix it.", // DRAFT
  },
};

// Four short strengths shown on the About entry. DRAFT.
export const strengths = [
  { title: "Design", body: "Apps and sites, start to finish." },
  { title: "Code", body: "iPhone, Mac and the web." },
  { title: "Content", body: "Building in public." },
  { title: "Company", body: "Nudgy and Axiom Pathways." },
];

export const people = [
  {
    id: "matthew",
    name: "Matthew Park",
    role: "Founder",
    initials: "MP",
    photo: null, // e.g. "assets/images/matthew.webp"
    href: "https://www.instagram.com/matty.park/",
    linkLabel: "@matty.park",
  },
];

// `logo` is the mark drawn in characters in the middle of the sky, and on the small tile in the index.
// Any image with a transparent background works. `logoScale` evens out marks that look big or small.
// `tile` sets the small tile's colours; set `icon` to an image path to use a finished icon instead.
// `backdrop` is the soft colour wash behind the entry; set `photo` to an image path to replace it.
const works = [
  {
    id: "nudgy",
    name: "Nudgy",
    meta: "iPhone",
    kind: "iPhone app",
    group: "Building",
    description: "An iPhone assistant that listens to your day and quietly does the next thing.",
    href: "https://nudgy.run",
    logo: "assets/logos/nudgy.png",
    logoScale: 0.92,
    icon: null,
    tile: { letter: "N", background: "#7cc4f5", foreground: "#ffffff" },
    backdrop: ["#8fd0f2", "#3f8fd6", "#d9eefb", "#2f6fb8"],
    stats: [],
  },
  {
    id: "axiom",
    name: "Axiom Pathways",
    meta: "Nonprofit",
    kind: "Nonprofit, founder",
    description: "A nonprofit that helps young people land real internships at startups.",
    href: "https://axiompathways.org",
    logo: "assets/logos/axiom.png",
    logoScale: 1.08,
    icon: null,
    tile: { letter: "A", background: "#101010", foreground: "#ffffff" },
    backdrop: ["#c9c4b8", "#6f6a60", "#efece4", "#3a3833"],
    stats: [
      { value: "800+", label: "interns" },
      { value: "10+", label: "startups" },
    ],
  },
  {
    id: "instagram",
    name: "Instagram",
    meta: "@matty.park",
    kind: "@matty.park",
    group: "Online",
    description: "Where I post what I'm building.", // DRAFT
    href: "https://www.instagram.com/matty.park/",
    logo: "assets/logos/instagram.svg",
    icon: null,
    tile: { letter: "I", background: "#e8618c", foreground: "#ffffff" },
    backdrop: ["#f3a6b9", "#d9577f", "#fbd9b0", "#8e4fb8"],
    stats: [],
  },
  {
    id: "youtube",
    name: "YouTube",
    meta: "@Matty_park",
    kind: "@Matty_park",
    description: "The longer videos.", // DRAFT
    href: "https://www.youtube.com/@Matty_park",
    logo: "assets/logos/youtube.svg",
    logoScale: 1.1,
    icon: null,
    tile: { letter: "Y", background: "#e5483f", foreground: "#ffffff" },
    backdrop: ["#f0b8a8", "#c9483c", "#f6e3cf", "#7a2f2a"],
    stats: [],
  },
  {
    id: "github",
    name: "GitHub",
    meta: "mattypark",
    kind: "mattypark",
    description: "The code, including this site.", // DRAFT
    href: "https://github.com/mattypark",
    logo: "assets/logos/github.svg",
    icon: null,
    tile: { letter: "G", background: "#24292f", foreground: "#ffffff" },
    backdrop: ["#aab6c4", "#4d5866", "#e3e8ee", "#262c34"],
    stats: [],
  },
];

const workEntry = (work) => ({
  id: work.id,
  label: work.name,
  meta: work.meta,
  group: work.group,
  drawing: work.logo ? { kind: "logo", src: work.logo, scale: work.logoScale ?? 1 } : { kind: "icon" },
  work,
});

// The index. The first entry is home and the last one is the "say hello" screen.
export const entries = [
  { id: "home", label: site.name, sky: true, drawing: { kind: "figure" } },
  ...works.map(workEntry),
  { id: "about", label: "About", group: "Matthew", sky: true, glyph: "figure", drawing: { kind: "figure" } },
  { id: "hello", label: "Say hello", glyph: "hello", drawing: { kind: "figure", place: "top" } },
];

export const HELLO_INDEX = entries.length - 1;

// The say-hello box answers from this list. Anything it can't match is handed to email.
export const chat = {
  greeting: "Hi, I'm Matthew. Ask me anything, or pick a question.",
  placeholder: "Ask me anything",
  thinking: "Folding a reply…",
  fallback: "Good question, and one for me. Email it over and I'll reply.",
  questions: [
    {
      question: "What are you working on?",
      keywords: ["building", "now", "next", "working on", "new", "focus", "current", "nudgy"],
      answer: "Nudgy, an iPhone assistant that listens to your day and quietly does the next thing.",
    },
    {
      question: "What is Axiom Pathways?",
      keywords: ["axiom", "nonprofit", "intern", "internship", "startup", "chapter"],
      answer:
        "A nonprofit that helps young people land real internships at startups. 800+ interns and 10+ startups so far.",
    },
    {
      question: "How do I reach you?",
      keywords: ["reach", "contact", "email", "dm", "message", "talk", "call", "hire", "work with"],
      answer: "Email matthew.parkk0@gmail.com, or message @matty.park on Instagram.",
    },
  ],
};
