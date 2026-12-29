// Site chat, part 2: the window. One copy for every website; what differs is in each site's settings file.
// MASTER COPY: metasys-brain/tools/site-chat. Never edit it inside a website; run sync.mjs instead.
//
// Ready answers only. What a visitor types is matched in the browser and goes nowhere, until they press send on
// the lead form: then the questions they asked travel with it (the form says so). All text is set as text, never HTML.

import { createMatcher } from "./match.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const FIELD = {
  name: { label: "Your name", type: "text", autocomplete: "name", max: 120 },
  email: { label: "Email", type: "email", autocomplete: "email", max: 160, inputmode: "email" },
  phone: { label: "Phone number", type: "tel", autocomplete: "tel", max: 40, inputmode: "tel" },
  company: { label: "Company", type: "text", autocomplete: "organization", max: 120 },
  message: { label: "What do you need?", type: "area", autocomplete: "off", max: 1500 },
};

const ICON = {
  chat: "M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.7A8.4 8.4 0 1 1 21 11.5Z",
  close: "M6 6l12 12M18 6L6 18",
  send: "M5 12h13M12 5l7 7-7 7",
  again: "M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5",
};

const CSS = `
:host{all:initial;font-family:inherit;--bg:#f6f7f9;--card:#fff;--ink:#1a1d21;--soft:#535b66;--line:rgba(26,29,33,.12);--field:#7b838d;--bad:#a1261b;
--ease:cubic-bezier(.2,.8,.2,1);font-size:16px;line-height:1.5;color:var(--ink)}
:host([data-dark]){--bg:#12181d;--card:#1f272e;--ink:#edf2f5;--soft:#b3bec7;--line:rgba(255,255,255,.14);--field:#84919c;--bad:#ffb4a8}
*{box-sizing:border-box;font-family:inherit}
[hidden]{display:none!important}
button,input,textarea,a{font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}
button{cursor:pointer;border:0;background:none}
svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;display:block}
:focus-visible{outline:3px solid var(--link);outline-offset:2px}
.open{position:fixed;right:calc(16px + env(safe-area-inset-right));bottom:calc(16px + env(safe-area-inset-bottom) + var(--lift,0px));z-index:var(--z);height:56px;min-width:56px;padding:0 20px 0 17px;
display:flex;align-items:center;gap:10px;border-radius:28px;background:var(--accent);color:var(--on);font-weight:600;font-size:15px;
box-shadow:0 0 0 1px rgba(255,255,255,.18),0 8px 24px -6px rgba(22,34,51,.35);transition:bottom .2s var(--ease),opacity .16s,transform .16s var(--ease)}
.open:active{transform:scale(.97)}
.open.away{opacity:0;pointer-events:none;visibility:hidden}
.panel{position:fixed;right:calc(20px + env(safe-area-inset-right));bottom:calc(20px + env(safe-area-inset-bottom));z-index:var(--zp);width:384px;height:min(620px,calc(100dvh - 40px));
display:flex;flex-direction:column;overflow:hidden;border-radius:24px;background:var(--bg);color:var(--ink);outline:none;
box-shadow:0 0 0 1px var(--line),0 8px 24px -6px rgba(22,34,51,.18),0 24px 56px -20px rgba(22,34,51,.4);animation:in .2s var(--ease)}
@keyframes in{from{opacity:0;transform:translateY(12px)}}
.top{display:flex;align-items:center;gap:4px;padding:10px 8px 10px 18px;background:var(--card);box-shadow:0 1px 0 var(--line)}
.top div{flex:1;min-width:0}
h2{margin:0;font-size:16px;line-height:1.3;font-weight:700}
.top p{margin:0;font-size:13px;color:var(--soft)}
.icon{width:48px;height:48px;display:grid;place-items:center;border-radius:14px;color:var(--soft)}
.icon svg{width:20px;height:20px}
.log{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:16px;display:flex;flex-direction:column;gap:10px}
.log>*{flex:none}
.msg{margin:0;max-width:88%;padding:11px 15px;border-radius:18px;font-size:15px;white-space:pre-line;overflow-wrap:anywhere}
.bot{align-self:flex-start;background:var(--card);border-bottom-left-radius:6px;box-shadow:0 0 0 1px var(--line)}
.me{align-self:flex-end;background:var(--accent);color:var(--on);border-bottom-right-radius:6px}
.note{margin:0;font-size:13px;color:var(--soft)}
.links,.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{display:inline-flex;align-items:center;min-height:48px;padding:9px 16px;border-radius:24px;text-align:left;font-size:14.5px;line-height:1.3;font-weight:600;background:var(--card);color:var(--link);box-shadow:inset 0 0 0 1.5px var(--link);text-decoration:none}
.go1{background:var(--accent);color:var(--on);box-shadow:none}
.go{display:inline-flex;align-items:center;min-height:48px;padding:9px 18px;border-radius:24px;font-size:14.5px;font-weight:600;text-decoration:none;background:var(--accent);color:var(--on)}
.q{display:block;margin-bottom:4px;font-weight:600}.note a,.bot a,.err a{color:var(--link);font-weight:600}
@media(hover:hover){.chip:hover{background:var(--accent);color:var(--on);box-shadow:none}.icon:hover{background:var(--line)}}
.ask{display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:var(--card);box-shadow:0 -1px 0 var(--line)}
input,textarea{width:100%;min-height:48px;padding:11px 14px;border:1px solid var(--field);border-radius:14px;background:var(--card);color:var(--ink);font-size:16px;margin:0}
textarea{min-height:84px;resize:vertical;display:block}
::placeholder{color:var(--soft);opacity:1}
.send{flex:none;width:48px;height:48px;display:grid;place-items:center;border-radius:14px;background:var(--accent);color:var(--on)}
form.lead{display:grid;gap:12px;padding:16px;border-radius:20px;background:var(--card);box-shadow:0 0 0 1px var(--line)}
label{display:block;font-size:13.5px;font-weight:600;margin:0 0 5px}
.opt{font-weight:400;color:var(--soft)}
.tick{display:grid;grid-template-columns:24px 1fr;gap:10px;align-items:start;font-size:13px;font-weight:400;color:var(--soft);margin:0;padding:4px 0;cursor:pointer}
.tick input{width:22px;height:22px;min-height:0;padding:0;accent-color:var(--accent)}
.tick a{color:var(--link);font-weight:600}
.err{margin:5px 0 0;font-size:13.5px;font-weight:600;color:var(--bad)}
.main{min-height:48px;padding:12px 20px;border-radius:24px;background:var(--accent);color:var(--on);font-weight:700;font-size:15px}
.main[disabled]{opacity:.65;cursor:default}
.trap{display:none}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(max-width:560px){.panel{inset:0;width:auto;height:var(--vh,100dvh);border-radius:0;animation-duration:.16s}.open span{display:none}.open{padding:0;justify-content:center}
.top{padding-top:calc(10px + env(safe-area-inset-top))}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
@media print{:host{display:none}}
`;

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k === "text") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  n.append(...kids.filter(Boolean));
  return n;
}

function icon(name) {
  const NS = "http://www.w3.org/2000/svg";
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", ICON[name]);
  s.append(p);
  return s;
}

/** "Read our [Privacy Policy](/privacy)." -> text and links. */
function rich(text) {
  return String(text)
    .split(/(\[[^\]]+\]\([^)\s]+\))/g)
    .map((part) => {
      const m = /^\[([^\]]+)\]\(((?:\/(?!\/)|https:\/\/|mailto:)[^)\s]*)\)$/.exec(part);
      return m ? el("a", { href: m[2], text: m[1], ...(m[2].startsWith("https:") ? { target: "_blank", rel: "noopener" } : {}) }) : document.createTextNode(part);
    });
}

const underPath = (path, list) => (list || []).some((p) => path === p || path.startsWith(p.endsWith("/") ? p : `${p}/`));

/**
 * Puts the chat on the page. Returns { open, close, setPath, destroy }.
 *   config   the site's settings (see README.md)
 *   hooks.send(lead)      -> { ok: true } or { ok: false, error?: "words for the visitor" }; needed when config.lead is set
 *   hooks.track(name, id) optional; never receives anything the visitor typed
 */
export function mountSiteChat(config, hooks = {}) {
  const match = createMatcher(config.items);
  const byId = new Map(config.items.map((i) => [i.id, i]));
  const key = `site-chat:${config.id}`;
  const track = (name, id) => { try { hooks.track?.(name, id); } catch { /* counting never breaks the chat */ } };
  let path = location.pathname;
  let lines = restore();
  let isOpen = false;
  let leadShown = false;
  let gone = false;

  const host = el("div", { "data-site-chat": config.id, "data-lenis-prevent": true });
  const root = host.attachShadow({ mode: "open" });
  // A constructed sheet is allowed by a strict Content-Security-Policy, where an inline style tag is not.
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [sheet];
  } catch {
    root.append(el("style", { text: CSS }));
  }
  const set = (k, v) => host.style.setProperty(k, v);
  set("--accent", config.accent);
  set("--on", config.onAccent || "#fff");
  set("--z", String(config.z || 45));
  set("--zp", String(config.zPanel || 70));

  const label = config.button || "Ask a question";
  const opener = el("button", { class: "open", type: "button", "aria-haspopup": "dialog", "aria-label": `${label}: ${config.name}`, onclick: open }, icon("chat"), el("span", { text: label }));
  const log = el("div", { class: "log", tabindex: "0", role: "group", "aria-label": "Conversation" });
  const spoken = el("p", { class: "sr", role: "status" });
  const input = el("input", { id: "q", type: "text", maxlength: "300", autocomplete: "off", enterkeyhint: "send", placeholder: "Type your question" });
  // Not a <form>: it sends nothing, and a site's own scripts and tests that look for a form must not find it.
  const ask = el("div", { class: "ask", onkeydown: (e) => { if (e.key === "Enter" && e.target === input && !e.isComposing) { e.preventDefault(); typed(input.value); } } },
    el("label", { class: "sr", for: "q", text: "Your question" }), input,
    el("button", { class: "send", type: "button", "aria-label": "Send", onclick: () => typed(input.value) }, icon("send")));
  const panel = el("div", { class: "panel", role: "dialog", "aria-label": config.name, tabindex: "-1", hidden: true, onkeydown: keys },
    el("div", { class: "top" },
      el("div", {}, el("h2", { text: config.name }), ...(config.tagline ? [el("p", { text: config.tagline })] : [])),
      el("button", { class: "icon", type: "button", "aria-label": "Start again", onclick: restart }, icon("again")),
      el("button", { class: "icon", type: "button", "aria-label": "Close chat", onclick: close }, icon("close"))),
    log, spoken, ask);
  root.append(opener, panel);

  // ---------- the conversation ----------
  function restore() {
    try {
      const v = JSON.parse(sessionStorage.getItem(key) || "null");
      return Array.isArray(v?.lines) ? v.lines.filter((l) => l && typeof l === "object").slice(-60) : [];
    } catch { return []; }
  }
  function save() {
    try { sessionStorage.setItem(key, JSON.stringify({ lines: lines.slice(-60), open: isOpen })); } catch { /* private mode: it just forgets */ }
  }
  function wasOpen() {
    try { return JSON.parse(sessionStorage.getItem(key) || "null")?.open === true; } catch { return false; }
  }

  function starters() {
    return ((config.pages || []).find((p) => underPath(path, [p.path])) || config).start;
  }

  function add(line) {
    lines.push(line);
    save();
    draw(true);
    spoken.textContent = line.bot?.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") || (line.typed ? `${byId.get(line.item)?.q} ` : "") + (byId.get(line.item)?.a || "");
    // The button just pressed is gone; keep the keyboard inside the window.
    if (!root.activeElement) log.focus({ preventScroll: true });
  }

  function chips(ids, extra = true, cta) {
    const box = el("div", { class: "chips" });
    const reach = !extra ? [] : [
      ...(config.call ? [el("a", { class: "chip go1", href: config.call.href, text: config.call.label, onclick: () => track("chat_call") })] : []),
      contactButton(cta),
    ];
    // Under an answer the next step comes first: call, or leave details. Before the first question the topics do.
    if (lines.length) box.append(...reach);
    for (const id of ids) {
      const item = byId.get(id);
      if (item) box.append(el("button", { class: "chip", type: "button", text: item.short || item.q, onclick: () => { lines.push({ me: item.q }); answer(item, "button"); } }));
    }
    if (!lines.length) box.append(...reach);
    return box;
  }

  function contactButton(cta) {
    const text = cta || config.talk || "Contact us";
    // One solid button at a time: a call or a lead wins; on a free tool site the tool under the answer does.
    const kind = config.call || !(config.lead || cta) ? "chip" : "chip go1";
    return config.lead
      ? el("button", { class: kind, type: "button", text, onclick: () => { lines.push({ me: text, ask: true }); person(); } })
      : el("a", { class: kind, href: config.contact.href, text, onclick: () => track("chat_contact") });
  }

  function draw(scroll) {
    if (leadShown) return;
    log.replaceChildren();
    log.append(el("p", { class: "msg bot", text: config.greeting }));
    let newest = null;
    lines.forEach((l) => {
      if (l.me) log.append((newest = el("p", { class: "msg me" }, el("span", { class: "sr", text: "You: " }), document.createTextNode(l.me))));
      else {
        const item = l.item && byId.get(l.item);
        if (l.item && !item) return;
        log.append(item
          // A typed question shows which ready question was matched, so an answer to a near miss is easy to spot.
          ? el("p", { class: "msg bot" }, ...(l.typed ? [el("strong", { class: "q", text: item.q })] : []), document.createTextNode(item.a)) : el("p", { class: "msg bot" }, ...rich(l.bot)));
        if (item?.links?.length) {
          const box = el("div", { class: "links" });
          for (const k of item.links) box.append(el("a", { class: "go", href: k.href, text: k.label, onclick: () => track("chat_link", item.id) }));
          log.append(box);
        }
      }
    });
    const last = lines[lines.length - 1];
    if (!lines.length) log.append(chips(starters()));
    else if (last.form) return drawLead(scroll, newest);
    else if (!last.me) log.append(chips(last.chips || (last.item && byId.get(last.item)?.next) || starters().filter((s) => !lines.some((l) => l.item === s)).slice(0, 3), !last.sent, last.item && byId.get(last.item)?.cta));
    if (!lines.length) log.append(el("p", { class: "note" }, ...rich(`[Privacy Policy](${config.privacyUrl})`)));
    if (scroll) reveal(newest);
  }

  /** Shows the visitor's own line at the top with the answer under it, so a long answer is read from its start. */
  function reveal(newest) {
    requestAnimationFrame(() => {
      log.scrollTop = newest ? newest.offsetTop - log.offsetTop - 12 : 0;
    });
  }

  function answer(item, how) {
    track(how === "button" ? "chat_button" : "chat_answer", item.id);
    add({ item: item.id, typed: how === "typed" });
  }

  function typed(raw) {
    const text = raw.trim().slice(0, 300);
    if (!text) return input.focus();
    input.value = "";
    if (leadShown) { leadShown = false; lines = lines.filter((l) => !l.form); }
    lines.push({ me: text });
    const m = match(text);
    if (m.kind === "answer") return answer(m.item, "typed");
    if (m.kind === "human") {
      // "talk to a human" is not what they need help with: it stays out of the message.
      if (text.length < 60) lines[lines.length - 1].ask = true;
      return person();
    }
    if (m.kind === "maybe") {
      track("chat_maybe");
      return add({ bot: m.items.length > 1 ? "Did you mean one of these?" : "Did you mean this?", chips: m.items.map((i) => i.id) });
    }
    if (m.kind === "hello") return add({ bot: "Hello! Pick a topic or type your question.", chips: starters() });
    if (m.kind === "thanks") return add({ bot: "You're welcome. Anything else?" });
    if (m.kind === "bot") return add({ bot: "Our team wrote the answers here. Ask about anything on this site, or contact us about your own case.", chips: starters() });
    track("chat_no_answer");
    add({ bot: config.noAnswer || `We don't have that one here. ${config.lead ? "Send it to us and we will reply." : "Please contact us and we will help."}`, chips: [] });
  }

  function person() {
    track("chat_talk");
    if (!config.lead) return add({ bot: config.contact.text || "Our team can help with that. Use the button below.", chips: [] });
    add({ bot: config.lead.intro, form: true });
  }

  function restart() {
    lines = [];
    leadShown = false;
    save();
    draw(true);
    log.focus();
  }

  // ---------- the lead form ----------
  function drawLead(scroll, newest) {
    const L = config.lead;
    const startedAt = Date.now();
    const questions = lines.filter((l) => l.me && !l.ask).map((l) => l.me);
    const typedLast = questions[questions.length - 1] || "";
    const inputs = {};
    const form = el("form", { class: "lead", novalidate: true, "aria-label": "Your details" });
    for (const f of L.fields) {
      const d = { ...FIELD[f.id], ...f };
      const id = `f-${f.id}`;
      const box = el(d.type === "area" ? "textarea" : "input", { id, name: f.id, type: d.type === "area" ? undefined : d.type, maxlength: String(d.max), autocomplete: d.autocomplete, inputmode: d.inputmode, "aria-required": d.required ? "true" : undefined });
      if (f.id === "message" && typedLast && !byQuestion(typedLast)) box.value = typedLast;
      inputs[f.id] = box;
      const lab = el("label", { for: id, text: d.label });
      if (!d.required) lab.append(el("span", { class: "opt", text: " (optional)" }));
      form.append(el("div", {}, lab, box, el("p", { class: "err", id: `${id}-e`, role: "alert", hidden: true })));
    }
    const trap = el("input", { type: "text", name: "chat-check", tabindex: "-1", autocomplete: "off" });
    form.append(el("div", { class: "trap", "aria-hidden": "true" }, el("label", {}, document.createTextNode("Leave this empty"), trap)));
    const tick = (id, text) => {
      const box = el("input", { type: "checkbox", id });
      form.append(el("div", {}, el("label", { class: "tick", for: id }, box, el("span", {}, ...rich(text))), el("p", { class: "err", id: `${id}-e`, role: "alert", hidden: true })));
      return box;
    };
    const consent = L.consent ? tick("f-consent", L.consent) : null;
    const sms = L.sms ? tick("f-sms", L.sms) : null;
    const fail = el("p", { class: "err", role: "alert", hidden: true });
    const go = el("button", { class: "main", type: "submit", text: L.button || "Send" });
    form.append(fail, go, el("p", { class: "note", text: "The questions you asked in this chat are sent with this form." }));

    const show = (id, words) => {
      const e = form.querySelector(`#f-${id}-e`);
      const box = form.querySelector(`#f-${id}`);
      e.textContent = words || "";
      e.hidden = !words;
      if (words) { box.setAttribute("aria-invalid", "true"); box.setAttribute("aria-describedby", e.id); }
      else { box.removeAttribute("aria-invalid"); box.removeAttribute("aria-describedby"); }
      return words ? box : null;
    };
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (go.disabled) return;
      const v = Object.fromEntries(Object.entries(inputs).map(([k, b]) => [k, b.value.trim()]));
      const wrong = [];
      for (const f of L.fields) {
        const name = (f.label || FIELD[f.id].label).toLowerCase();
        let words = "";
        if (f.required && !v[f.id]) words = f.id === "message" ? "Please tell us what you need." : `Please enter ${name.startsWith("your ") ? name : `your ${name}`}.`;
        else if (f.id === "email" && v.email && !EMAIL.test(v.email)) words = "Please check this email address.";
        else if (f.id === "phone" && v.phone && v.phone.replace(/\D/g, "").length < 7) words = "Please check this phone number.";
        else if (f.min && v[f.id] && v[f.id].length < f.min) words = `Please write a little more (at least ${f.min} characters).`;
        wrong.push(show(f.id, words));
      }
      if (L.either && !v.email && !v.phone) wrong.push(show("phone", "Please enter a phone number or an email."));
      if (consent) wrong.push(show("consent", consent.checked ? "" : "Please tick this box so we can reply."));
      const first = wrong.find(Boolean);
      if (first) return first.focus();
      go.disabled = true;
      go.textContent = "Sending...";
      fail.hidden = true;
      let r;
      try {
        r = await hooks.send({ ...v, consent: !!consent?.checked, sms: !!sms?.checked, trap: trap.value, startedAt, page: path, questions: questions.slice(-12) });
      } catch { r = { ok: false }; }
      if (gone) return;
      if (r?.ok) {
        track("chat_lead");
        leadShown = false;
        lines = lines.filter((l) => !l.form);
        add({ bot: L.success, chips: [], sent: true });
        return log.focus();
      }
      go.disabled = false;
      go.textContent = L.button || "Send";
      fail.replaceChildren(...rich(`${r?.error || "That did not go through."} ${config.contact?.fallback || ""}`.trim()));
      fail.hidden = false;
    });
    log.append(form);
    leadShown = true;
    if (scroll) reveal(newest);
  }
  function byQuestion(q) { return config.items.some((i) => i.q === q); }

  // ---------- open, close, keys ----------
  const small = () => matchMedia("(max-width:560px)").matches;
  let pageScroll = null;

  function open(ev) {
    isOpen = true;
    save();
    draw(false);
    panel.hidden = false;
    opener.hidden = true;
    fit();
    if (small()) { pageScroll = document.documentElement.style.overflow; document.documentElement.style.overflow = "hidden"; panel.setAttribute("aria-modal", "true"); }
    // On a phone, focusing the box would throw the keyboard over the greeting.
    if (ev) (small() ? panel : input).focus({ preventScroll: true });
    log.scrollTop = lines.length ? log.scrollHeight : 0;
    if (ev) track("chat_open");
  }
  function close() {
    isOpen = false;
    save();
    panel.hidden = true;
    panel.removeAttribute("aria-modal");
    if (pageScroll !== null) { document.documentElement.style.overflow = pageScroll; pageScroll = null; }
    place();
    opener.focus({ preventScroll: true });
  }
  function keys(e) {
    // Site shortcuts ("/" for search) must not fire while someone types here.
    e.stopPropagation();
    if (e.key === "Escape") return close();
    if (e.key !== "Tab" || !small()) return;
    const all = [...panel.querySelectorAll("a[href],button:not([disabled]),input:not([tabindex='-1']),textarea")];
    const at = root.activeElement;
    if (e.shiftKey && (at === all[0] || at === panel)) { e.preventDefault(); all[all.length - 1].focus(); }
    else if (!e.shiftKey && at === all[all.length - 1]) { e.preventDefault(); all[0].focus(); }
  }
  /** Keeps the typing box above a phone's keyboard. */
  function fit() {
    const v = window.visualViewport;
    if (v && small()) { set("--vh", `${Math.round(v.height)}px`); panel.style.top = `${Math.round(v.offsetTop)}px`; }
    else { host.style.removeProperty("--vh"); panel.style.top = ""; }
  }

  // ---------- staying out of the way ----------
  const CONTROLS = ["form button,form input:not([type=hidden]),form select,form textarea,form label,[data-chat-avoid]", ...(config.avoid || [])].join(",");
  let frame = 0;
  function place() {
    frame = 0;
    if (gone) return;
    const off = underPath(path, config.hiddenOn) || (config.onlyOn && !config.onlyOn.includes(path)) || !!(config.hiddenWhen && document.querySelector(config.hiddenWhen));
    if (off && isOpen) { isOpen = false; panel.hidden = true; if (pageScroll !== null) { document.documentElement.style.overflow = pageScroll; pageScroll = null; } save(); }
    opener.hidden = off || isOpen;
    if (opener.hidden) return;
    // Sit above bars and buttons the site already keeps at the bottom; step aside if there is no room.
    let lift = 0;
    const H = innerHeight, W = innerWidth, w = opener.offsetWidth;
    const bars = (config.above || []).flatMap((s) => [...document.querySelectorAll(s)]).map((b) => [b, b.getBoundingClientRect()]).filter(([b, r]) =>
      r.width > 0 && r.height > 0 && r.top < H && r.bottom > H - 220 && r.right > W - w - 24 && r.left < W - 8 && getComputedStyle(b).visibility !== "hidden" && Number(getComputedStyle(b).opacity) > 0.05);
    for (const [, r] of bars) lift = Math.max(lift, H - r.top - 4);
    set("--lift", `${Math.max(0, Math.round(lift))}px`);
    const top = H - lift - 76, left = W - w - 22;
    const covers = [...document.querySelectorAll(CONTROLS)].some((n) => {
      const r = n.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.right > left && r.left < W - 10 && r.bottom > top && r.top < top + 68 && !n.closest("[aria-hidden=true]");
    });
    opener.classList.toggle("away", lift > H * 0.42 || covers);
  }
  let settle = 0;
  // Now, and once more when bars that slide in have stopped moving.
  const queue = () => {
    if (!frame) frame = requestAnimationFrame(place);
    clearTimeout(settle);
    settle = setTimeout(() => { if (!frame) frame = requestAnimationFrame(place); }, 450);
  };
  const theme = () => {
    const dark = config.darkWhen ? document.documentElement.matches(config.darkWhen) : false;
    host.toggleAttribute("data-dark", dark);
    set("--link", dark ? config.linkDark || "#8fd6e6" : config.link || config.accent);
  };
  const EVENTS = ["scroll", "resize", "click", "focusin", "transitionend", "animationend"];
  EVENTS.forEach((e) => addEventListener(e, queue, { passive: true, capture: true }));
  window.visualViewport?.addEventListener("resize", fit);
  window.visualViewport?.addEventListener("scroll", fit);
  const watch = new MutationObserver(() => { theme(); queue(); });
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "style"] });
  watch.observe(document.body, { childList: true, subtree: Boolean(config.watchAll) });
  const late = setTimeout(queue, 600);

  document.body.append(host);
  theme();
  place();
  // A wide screen keeps the window open from page to page. A phone does not: it would cover the page just opened.
  if (wasOpen() && !small() && !opener.hidden) open();

  return {
    open: () => open(true),
    close,
    setPath(p) { if (p === path) return; path = p; if (isOpen && small()) close(); if (isOpen && !lines.length) draw(true); queue(); setTimeout(queue, 600); },
    destroy() {
      gone = true;
      clearTimeout(late);
      clearTimeout(settle);
      cancelAnimationFrame(frame);
      watch.disconnect();
      EVENTS.forEach((e) => removeEventListener(e, queue, { capture: true }));
      window.visualViewport?.removeEventListener("resize", fit);
      window.visualViewport?.removeEventListener("scroll", fit);
      if (pageScroll !== null) document.documentElement.style.overflow = pageScroll;
      host.remove();
    },
  };
}
