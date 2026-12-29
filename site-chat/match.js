// Site chat, part 1: finds the ready answer for what a visitor typed. No AI, no network, no storage.
// MASTER COPY: metasys-brain/tools/site-chat. Never edit it inside a website; run sync.mjs instead.

const STOP = new Set(
  ("a an and any are as at be been but by can could did do does for from get give had has have hello hey hi how i if im in into is it its ive just let like make me my need take of on or our please " +
    "so some tell than thanks that the their them then there these they this to us want was we were what whats when where which who why will with would you your youre about know much many " +
    "really also dont not no yes ok okay should may might am anytime").split(" "),
);
for (const w of [...STOP]) STOP.add(stem(w)); // typed words are compared after their ending is removed

/** Lower case words, plain endings removed, so "invoices" and "invoicing" meet. */
export const words = (text) => split(text).map(stem);

function split(text) {
  return String(text)
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .filter(Boolean);
}

function stem(w) {
  if (w.length <= 3 || /\d/.test(w)) return w;
  let s = w.replace(/(?:ies)$/, "y").replace(/(?:sses)$/, "ss");
  if (/[^s]s$/.test(s) && !/(?:us|is)$/.test(s)) s = s.slice(0, -1);
  s = s.replace(/(?:ing|ed)$/, (end, at) => (at >= 3 ? "" : end));
  if (/([bdfgmnprt])\1$/.test(s) && s.length > 4) s = s.slice(0, -1);
  return s.length > 4 ? s.replace(/e$/, "") : s;
}

const meaningful = (list) => list.filter((w) => !STOP.has(w) && w.length > 1);

/** One wrong, missing, extra or swapped letter, only in words long enough for that to be a typo. */
function near(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1 || /\d/.test(a + b)) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const ra = a.slice(i), rb = b.slice(i);
  return ra.slice(1) === rb.slice(1) || ra.slice(1) === rb || ra === rb.slice(1) || (ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2));
}

const HUMAN = /\b(human|real person|someone|somebody|live agent|representative|sales ?person|call me|call back|callback|contact (?:me|you|us)|talk to|speak (?:to|with)|reach (?:you|out)|get in touch|contact (?:number|details|info))\b/i;
const BOT = /\b(?:are you|r u|is this|am i (?:talking|chatting|speaking) (?:to|with))\s+(?:just\s+)?(?:an?\s+)?(?:real\s+)?(?:(?:ro)?bot|human|person|real|ai|automated|chatgpt)(?=\s*(?:$|[?!.,]|or\b|chat\b|bot\b|here\b))/i;
const HELLO = /^\s*(?:hi+|hey+|hello+|good (?:morning|afternoon|evening)|salam|assalam[ou] ?alaikum|yo)(?:\s+(?:there|team|all))?[\s!.,?]*$/i;
const THANKS = /^\s*(?:thanks?(?: you)?|thank u|thx|ty|great|perfect|cool|got it|ok(?:ay)?)(?:\s+(?:so much|a lot|very much|thanks?))?[\s!.,]*$/i;

export function createMatcher(items) {
  const docs = items.map((item) => {
    const weight = new Map();
    const spelled = new Map(); // whole words as written, for typos
    const add = (text, w) => {
      if (w >= 2) for (const t of split(text)) if (!STOP.has(t)) spelled.set(t, stem(t));
      for (const t of meaningful(words(text))) weight.set(t, Math.max(weight.get(t) || 0, w));
    };
    add(item.q, 2);
    for (const k of item.keys || []) add(k, 2);
    add(item.a, 0.5);
    return { item, weight, spelled, phrases: [item.q, ...(item.keys || [])].map((p) => ` ${words(p).join(" ")} `) };
  });
  const seen = new Map();
  for (const d of docs) for (const t of d.weight.keys()) seen.set(t, (seen.get(t) || 0) + 1);
  const rarity = (t) => Math.log(1 + docs.length / (seen.get(t) || 1));

  /**
   * { kind: "answer", item } | { kind: "maybe", items } | { kind: "none" | "human" | "bot" | "hello" | "thanks" }
   * It answers only when one question clearly fits. Two close ones are offered as buttons. Otherwise it says so.
   */
  return function match(text) {
    if (HELLO.test(text)) return { kind: "hello" };
    if (THANKS.test(text)) return { kind: "thanks" };
    if (BOT.test(text)) return { kind: "bot" };
    const all = words(text);
    const typed = new Map();
    for (const w of split(text)) if (!STOP.has(w)) typed.set(stem(w), w);
    const asked = [...new Set(meaningful(all))];
    const line = ` ${all.join(" ")} `;
    const scored = docs
      .map((d) => {
        let score = 0, strong = 0, known = 0, telling = false;
        for (const t of asked) {
          let best = 0;
          const exact = d.weight.get(t);
          if (exact) best = exact * rarity(t);
          // A word some answer uses is spelled right: "loads" is never a typo of "leads".
          else if (!seen.has(t)) for (const [w, root] of d.spelled) if (near(typed.get(t) || t, w)) best = Math.max(best, 2 * rarity(root) * 0.8);
          score += best;
          if (best > 0) known++;
          if ((exact || 0) >= 2 || (!exact && best > 0)) {
            strong++;
            // A word most answers share ("truck" on a trucking site) says little on its own.
            if (!exact || seen.get(t) <= Math.max(3, docs.length / 4)) telling = true;
          }
        }
        // The longest phrase wins: "how much will i make" says more than "how much".
        const phrase = Math.max(0, ...d.phrases.filter((p) => p.trim().includes(" ") && line.includes(p)).map((p) => p.trim().split(" ").length));
        if (phrase) score += 4 + phrase;
        return { item: d.item, score, strong, telling, phrase, share: asked.length ? known / asked.length : 0 };
      })
      .filter((s) => s.strong > 0 || s.phrase)
      .sort((a, b) => b.score - a.score);
    const [top, second] = scored;
    const clear = top && (top.phrase || (top.strong >= 2 && top.share >= 0.5) || (asked.length <= 2 && (top.share > 0.5 || (top.share === 0.5 && top.telling))));
    if (HUMAN.test(text) && !(top && top.phrase)) return { kind: "human" };
    if (!top) return { kind: "none" };
    if (clear && (!second || top.score >= second.score * 1.25)) return { kind: "answer", item: top.item };
    const close = scored.filter((s) => s.score >= top.score * 0.55 && (s.share >= 0.34 || s.phrase)).slice(0, 3);
    return close.length ? { kind: "maybe", items: close.map((s) => s.item) } : { kind: "none" };
  };
}

const LINK = /^(?:\/(?!\/)|https:\/\/|mailto:|tel:)/;

// A long dash and the trademark sign, by number: some sites refuse to ship a file that contains them.
const BANNED = new RegExp(`[${String.fromCharCode(8212, 8482)}]`);

// The owner's rule (29 Dec 2026): the window never says what it is, and never offers "a real person". Answers may use
// these words when the page they come from does (an agent whose steps a person approves).
const DISCLAIMER = /\b(?:automated|automatic|chat ?bot|bot|robot|virtual assistant|ready answers?|written in advance|human|(?:real|live|a) person|not guess|won.?t guess)\b/i;

/** Every mistake in a site's settings file, in words. Each site's own test expects an empty list. */
export function checkConfig(c) {
  const bad = [];
  const ids = new Set();
  const say = (m) => bad.push(m);
  for (const k of ["id", "name", "greeting", "accent", "privacyUrl"]) if (!c[k]) say(`missing ${k}`);
  for (const i of c.items || []) {
    if (!i.id || !i.q || !i.a) say(`an item without id, q or a: ${JSON.stringify(i).slice(0, 80)}`);
    if (ids.has(i.id)) say(`two items called ${i.id}`);
    ids.add(i.id);
  }
  const L = c.lead || {}, C = c.contact || {};
  if (c.call && !/^tel:\+\d{8,15}$/.test(c.call.href)) say(`bad call link ${c.call.href}`);
  for (const t of [c.name, c.greeting, c.tagline, c.button, c.talk, ...(c.items || []).map((i) => i.cta), c.noAnswer, L.intro, L.success, L.button, C.text, C.fallback]) if (DISCLAIMER.test(t || "")) say(`says what the chat is: ${t}`);
  const find = createMatcher(c.items || []);
  const known = (id, where) => ids.has(id) || say(`${where} points at unknown item ${id}`);
  for (const i of c.items || []) {
    (i.next || []).forEach((n) => known(n, i.id));
    for (const l of i.links || []) if (!LINK.test(l.href)) say(`${i.id}: bad link ${l.href}`);
    if (BANNED.test(i.q + i.a)) say(`${i.id}: long dash or trademark sign`);
    const got = find(i.q);
    if (got.kind !== "answer" || got.item.id !== i.id) say(`${i.id}: its own question does not find it`);
  }
  if (!(c.start || []).length) say("no start buttons");
  (c.start || []).forEach((s) => known(s, "start"));
  for (const p of c.pages || []) p.start.forEach((s) => known(s, `pages ${p.path}`));
  if (!c.lead && !c.contact) say("no lead form and no contact link: a visitor with a new question has nowhere to go");
  if (c.contact && !LINK.test(c.contact.href)) say(`bad contact link ${c.contact.href}`);
  if (BANNED.test(c.greeting + c.name)) say("greeting: long dash or trademark sign");
  return bad;
}
