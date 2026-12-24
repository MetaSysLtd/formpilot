// THE internal lead email: subject, HTML and plain text for everything a website form sends the team.
//
// This is lib/leadEmail.ts of the MetaSys website repositories with its TypeScript types removed (this project is
// plain JavaScript). Only the BRAND block differs per site; copy any other change to all of them.
export const BRAND = {
    /** Shown when an email has no label of its own. */
    business: "FormPilot",
    /** Buttons and the line on top. White text on it must stay readable. */
    color: "#0E6F7C",
    /** The same colour, light enough for text on a dark background. */
    colorOnDark: "#4AD6C4",
    /** Where people write from: the app itself, on more than one address. */
    site: "the FormPilot app",
};
// How it reads (owner, 24 Dec 2026): who it is and how to reach them, what they want in their own words, one
// clear button, then the useful details. Where it came from and the consent proof sit small at the bottom.
//
// Rules for a caller:
//   - Pass every fact. Empty values are left out, so there is no need for "Not provided".
//   - Everything a visitor typed is cleaned and escaped here, in the subject, the HTML, the text and the links.
//   - Rendering never throws, whatever is passed: a lead must never be lost to its own email.
//   - Facts go to machines through the ERP and the lead store, never by reading this email.
/** Marked test leads use this domain (the ERP's rule: shared/lead-intake-receipts.ts). */
export const TEST_LEAD_DOMAIN = "leadtest.metasysltd.com";
export const SUBJECT_LIMIT = 90;
// ---------------------------------------------------------------------------
// Cleaning and escaping
// ---------------------------------------------------------------------------
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g;
/** Bidi overrides and isolates (used to disguise text) and halves of a cut emoji. */
const DISGUISE = /[\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]|\p{Surrogate}/gu;
/** Free text with its line breaks. Anything that is not text becomes "". */
function block(v) {
    if (typeof v !== "string")
        return "";
    return v
        .replace(/\r\n?|[\u2028\u2029]/g, "\n")
        .replace(/\t/g, "  ")
        .replace(CONTROL, "")
        .replace(DISGUISE, "")
        .trim();
}
/** One line of text: nothing in it can start a new line in the email or the subject. */
function line(v) {
    return block(v).replace(/\s+/g, " ");
}
export function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
/** Visitor text in the plain version: "> " on every line, so it can never pass for one of our own lines. */
function quoted(s) {
    return s
        .split("\n")
        .map((l) => `> ${l}`)
        .join("\n");
}
function cut(s, max) {
    const chars = Array.from(s);
    return chars.length <= max ? s : `${chars.slice(0, max - 1).join("").trimEnd()}…`;
}
const webHref = (url) => (/^https?:\/\/[^\s"'<>]+$/i.test(line(url)) ? line(url) : "");
function mailHref(email) {
    return /^[^\s@<>"]+@[^\s@<>"]+$/.test(email) ? `mailto:${encodeURIComponent(email).replace(/%40/g, "@")}` : "";
}
function telHref(phone) {
    const digits = phone.replace(/\D/g, "");
    if (!/^\+?[0-9\s().-]+$/.test(phone) || digits.length < 7 || digits.length > 20)
        return "";
    return `tel:${phone.startsWith("+") ? "+" : ""}${digits}`;
}
// ---------------------------------------------------------------------------
// Words for codes
// ---------------------------------------------------------------------------
const CAPITALS = new Set(["ai", "roi", "rfp", "mc", "hipaa", "cta", "ltl", "us", "erp", "faq"]);
const PLACES = {
    hero: "top of the page",
    top: "top of the page",
    mid: "middle of the page",
    inline: "inside the article",
    final: "bottom of the page",
    footer: "bottom of the page",
    results: "after the results",
};
/** "ai_agent_development_hero_form" -> { topic: "AI agent development", place: "top of the page" } */
export function formWords(source) {
    const words = line(source).toLowerCase().split("_").filter(Boolean);
    if (words.length > 1 && words[words.length - 1] === "form")
        words.pop();
    const place = words.length > 1 ? (PLACES[words[words.length - 1]] ?? "") : "";
    if (place)
        words.pop();
    const topic = words.map((w) => (CAPITALS.has(w) ? w.toUpperCase() : w)).join(" ");
    return { topic: topic.charAt(0).toUpperCase() + topic.slice(1), place };
}
// The fixed sentence a page adds to a short lead form, e.g. "Landing page: AI for logistics companies (hero form)."
// One list for every site: a new page sentence that fits none of these would show as the visitor's own words.
const PAGE_NOTE = new RegExp(`^(?:${[
    "(?:Landing|Capability|Service|Hub) page: .+ form\\)\\.",
    "Product early access: .+",
    "(?:Homepage|About page)(?: [a-z]+)? form: .+",
    "Book-a-call page: .+",
    "Read the guide: .+ \\(/\\S+\\)\\. [a-z]+ form\\.",
    "(?:.+ )?requested .+ (?:from the /\\S+ page|\\([a-z, ]+form\\))\\.",
    ".+ (?:via|from) the /\\S+ (?:page \\([a-z -]+form\\)|[a-z ]*form)\\.",
    ".+ \\(/\\S+ [a-z ]+form\\)\\.(?: See message for .+\\.)?",
].join("|")})$`, "i");
/** Splits a short lead form's text into the visitor's own words and the page's fixed sentence, if it ends with one. */
export function splitPageNote(text) {
    const at = text.lastIndexOf("\n\n");
    const last = text.slice(at < 0 ? 0 : at + 2);
    return !last.includes("\n") && PAGE_NOTE.test(last) ? { words: at < 0 ? "" : text.slice(0, at), pageNote: last } : { words: text, pageNote: "" };
}
/** The "where it came from" rows every form shares. */
export function originRows(o) {
    const a = o.attribution ?? {};
    const { topic, place } = formWords(o.source);
    // The form's own words, unless its name already says them.
    const extra = topic.split(" ").every((w) => o.form.toLowerCase().includes(w.toLowerCase())) ? "" : /^[A-Z][a-z]/.test(topic) ? topic.charAt(0).toLowerCase() + topic.slice(1) : topic;
    const join = (pairs) => pairs
        .filter(([k]) => line(a[k]))
        .map(([k, word]) => `${word} ${cut(line(a[k]), 200)}`.trim())
        .join(", ");
    return [
        { label: "Form", value: [o.form, extra, place].filter(Boolean).join(", ") },
        { label: "Page", value: o.pageUrl || "not known", href: o.pageUrl },
        { label: "How they found us", value: o.channel },
        {
            label: "Campaign",
            value: join([["utm_campaign", ""], ["utm_source", "source"], ["utm_medium", "type"], ["utm_term", "search term"], ["utm_content", "ad"]]),
        },
        { label: "First page they opened", value: a.landingPage },
        { label: "Came from", value: a.referrer && cut(line(a.referrer), 300) },
        {
            label: "Ad click id",
            value: join(["gclid", "gbraid", "wbraid", "msclkid", "fbclid", "li_fat_id"].map((k) => [k, k])),
        },
        { label: "Form code", value: o.source },
        { label: "Lead record", value: o.stored ? "" : "not stored (lead store not configured or unavailable)" },
    ];
}
// ---------------------------------------------------------------------------
// Subject
// ---------------------------------------------------------------------------
function isTest(m) {
    return m.test ?? line(m.person?.email).toLowerCase().endsWith(`@${TEST_LEAD_DOMAIN}`);
}
export function leadSubject(m) {
    const seen = new Set();
    const parts = m.subject
        // Only our own label may stand in square brackets.
        .map((p) => line(p).replace(/\[/g, "(").replace(/\]/g, ")"))
        .filter((p) => p && !seen.has(p.toLowerCase()) && seen.add(p.toLowerCase()));
    const start = `${isTest(m) ? "TEST " : ""}${m.spam ? "Possible spam " : ""}[${line(m.label) || BRAND.business}] ${line(m.kind)}`;
    if (!parts.length)
        return cut(start, SUBJECT_LIMIT);
    // One very long name must not push the rest out.
    const shown = parts.length > 1 ? parts.map((p) => cut(p, 32)) : parts;
    return cut(`${start}: ${shown.join(", ")}`, SUBJECT_LIMIT);
}
function cleanRows(rows) {
    return (rows ?? [])
        .map((r) => ({ label: line(r.label), value: r.long ? block(r.value) : line(r.value), href: webHref(r.href), long: !!r.long }))
        .filter((r) => r.value);
}
const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
/** Long words, addresses and links break instead of widening the email. */
const WRAP = "overflow-wrap:anywhere;word-break:break-word";
const INK = "#12232B";
const QUIET = "#56676F";
const LINE = "#DCE5E8";
// Everything is styled inline. This block only adds the dark colours, for apps that ask for them.
const STYLE = `<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
@media (prefers-color-scheme:dark){
.bg{background:#0B1418!important}
.card{background:#132027!important;border-color:${BRAND.color} #2A3B43 #2A3B43!important}
.ink{color:#EAF1F3!important}
.quiet{color:#A3B4BB!important}
.link{color:${BRAND.colorOnDark}!important}
.rule{border-color:#2A3B43!important}
.said{background:#1A2A32!important}
.warn{background:#3A2C10!important;color:#FBE3B0!important}
.line2{background:#132027!important;color:#EAF1F3!important;border-color:#5B6E77!important}
}
</style>`;
const a = (href, label) => `<a class="link" href="${escapeHtml(href)}" style="color:${BRAND.color};text-decoration:underline">${escapeHtml(label)}</a>`;
const td = (style, inner, cls = "") => `<tr><td${cls ? ` class="${cls}"` : ""} style="${FONT};${WRAP};${style}">${inner}</td></tr>`;
const title = (s) => td(`padding:26px 0 6px;font-size:13px;line-height:18px;font-weight:700;color:${INK}`, escapeHtml(s), "ink");
function paragraphs(s) {
    return s
        .split(/\n{2,}/)
        .map((p, i) => `<div dir="auto"${i ? ' style="padding-top:12px"' : ""}>${escapeHtml(p).replace(/\n/g, "<br>")}</div>`)
        .join("");
}
/** Label and value rows. `small` is the quiet part at the bottom. */
function rowsHtml(rows, small = false) {
    if (!rows.length)
        return "";
    const size = small ? "font-size:12px;line-height:18px" : "font-size:15px;line-height:22px";
    const pad = small ? "padding:2px 0" : "padding:7px 0";
    const edge = small ? "" : `;border-top:1px solid ${LINE}`;
    const valueInk = small ? QUIET : INK;
    const body = rows
        .map((r) => {
        // Without "https://" an address fits on one line of a phone.
        const value = r.href ? a(r.href, r.value.replace(/^https?:\/\//i, "")) : r.long ? paragraphs(r.value) : escapeHtml(r.value);
        if (r.long) {
            return `<tr><td colspan="2" class="rule" style="${FONT};${WRAP};${pad}${edge}"><div class="quiet" style="font-size:13px;line-height:19px;color:${QUIET}">${escapeHtml(r.label)}</div><div class="${small ? "quiet" : "ink"}" style="${size};padding-top:2px;color:${valueInk}">${value}</div></td></tr>`;
        }
        return `<tr><td class="quiet rule" width="36%" valign="top" style="${FONT};${WRAP};${size};${pad};padding-right:12px;color:${QUIET}${edge}">${escapeHtml(r.label)}</td><td class="${small ? "quiet" : "ink"} rule" valign="top" dir="auto" style="${FONT};${WRAP};${size};${pad};color:${valueInk}${edge}">${value}</td></tr>`;
    })
        .join("");
    return `<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;table-layout:fixed;border-collapse:collapse">${body}</table></td></tr>`;
}
function rowText(r) {
    return r.long ? `${r.label}\n${quoted(r.value)}` : `${r.label}: ${r.value}`;
}
export function renderLeadEmail(m) {
    const subject = leadSubject(m);
    const top = `${line(m.label) || BRAND.business}: ${line(m.kind)}`;
    const p = m.person ?? {};
    const name = line(p.name);
    const company = line(p.company);
    const email = line(p.email);
    const phone = line(p.phone);
    const mail = p.emailNote ? "" : mailHref(email);
    const tel = p.phoneNote ? "" : telHref(phone);
    const phoneLabel = line(p.phoneLabel) || "Phone";
    const noted = (v, note) => (note ? `${v} (${line(note)})` : v);
    // The biggest line: the person, or the best thing we know about them.
    const who = name || company || (p.emailNote ? "" : email) || (p.phoneNote ? "" : phone) || email || phone;
    const underWho = name && company.toLowerCase() !== name.toLowerCase() ? company : "";
    const contacts = [
        { label: phoneLabel, value: noted(phone, p.phoneNote), href: tel, show: !!phone && who !== phone },
        { label: "Email", value: noted(email, p.emailNote), href: mail, show: !!email && who !== email },
    ].filter((c) => c.show);
    const whoHref = who === email ? mail : who === phone ? tel : "";
    const whoNote = who === email ? line(p.emailNote) : who === phone ? line(p.phoneNote) : "";
    const wants = cleanRows(m.wants ? [m.wants] : [])[0];
    const message = block(m.message?.text);
    const messageLabel = line(m.message?.label);
    const record = webHref(m.record?.url);
    const recordLabel = line(m.record?.label) || "Open the lead record";
    const details = cleanRows(m.details);
    const sections = (m.sections ?? [])
        .map((s) => ({ title: line(s.title), rows: cleanRows(s.rows), list: (s.list ?? []).map(line).filter(Boolean) }))
        .filter((s) => s.rows.length || s.list.length);
    const origin = [{ label: "Website", value: BRAND.site, href: "", long: false }, ...cleanRows(m.origin)];
    const consent = cleanRows(m.consent);
    const warnings = [];
    if (isTest(m))
        warnings.push({ text: "TEST. This is a made-up lead sent to check the form. Nobody to call.", label: "", href: "" });
    if (m.spam)
        warnings.push({ text: `Possible spam${typeof m.spam === "string" && line(m.spam) ? `: ${line(m.spam)}` : ""}. Check before you reply.`, label: "", href: "" });
    if (line(m.notice?.text))
        warnings.push({ text: line(m.notice?.text), label: line(m.notice?.link?.label), href: webHref(m.notice?.link?.url) });
    // -- Plain text: the same facts in the same order. Every typed value stands behind our label or a "> ", so a name
    // like "SMS consent: YES" can never pass for one of our own lines. --
    const whoLabel = name ? "Name" : company ? "Company" : who === email ? "Email" : phoneLabel;
    const text = [
        [top, ...warnings.map((w) => w.text + (w.href ? `\n${w.label}: ${w.href}` : ""))].join("\n"),
        [
            who && `${whoLabel}: ${whoNote ? `${who} (${whoNote})` : who}`,
            underWho && `Company: ${underWho}`,
            ...contacts.map((c) => `${c.label}: ${c.value}`),
            wants && rowText(wants),
        ]
            .filter(Boolean)
            .join("\n"),
        message && `${messageLabel}:\n${quoted(message)}`,
        record && `${recordLabel}: ${record}`,
        details.length && ["DETAILS", ...details.map(rowText)].join("\n"),
        ...sections.map((s) => [s.title.toUpperCase(), ...s.rows.map(rowText), ...s.list.map((l) => `- ${l}`)].join("\n")),
        ["WHERE IT CAME FROM", ...origin.map(rowText)].join("\n"),
        consent.length && ["CONSENT", ...consent.map(rowText)].join("\n"),
    ]
        .filter(Boolean)
        .join("\n\n");
    // -- HTML --
    const preview = line(m.preview) || cut([wants?.value, line(message)].filter(Boolean).join(". ") || contacts.map((c) => c.value).join(", ") || top, 140);
    const button = (href, label, main) => `<a${main ? "" : ' class="line2"'} href="${escapeHtml(href)}" style="display:inline-block;margin:0 8px 10px 0;padding:11px 20px;border-radius:8px;border:1px solid ${main ? BRAND.color : "#9FB0B7"};background:${main ? BRAND.color : "#FFFFFF"};color:${main ? "#FFFFFF" : INK};${FONT};font-size:15px;line-height:20px;font-weight:600;text-decoration:none">${escapeHtml(label)}</a>`;
    const actions = [
        mail && { href: mail, label: "Reply" },
        tel && { href: tel, label: "Call" },
        record && { href: record, label: recordLabel },
    ].filter((x) => !!x);
    const body = [
        td(`font-size:13px;line-height:18px;font-weight:600;color:${QUIET}`, escapeHtml(top), "quiet"),
        ...warnings.map((w) => `<tr><td style="padding-top:12px"><div class="warn" style="${FONT};${WRAP};background:#FFF1CC;color:#4A3500;border-radius:8px;padding:12px 14px;font-size:15px;line-height:22px">${escapeHtml(w.text)}${w.href ? `<br><a class="warn" href="${escapeHtml(w.href)}" style="color:#4A3500;font-weight:600;text-decoration:underline">${escapeHtml(w.label)}</a>` : ""}</div></td></tr>`),
        who &&
            td(`padding-top:10px;font-size:${Array.from(who).length > 40 ? "19px;line-height:26px" : "24px;line-height:31px"};font-weight:700;color:${INK}`, `<div dir="auto">${whoHref ? a(whoHref, who) : escapeHtml(who)}${whoNote ? ` (${escapeHtml(whoNote)})` : ""}</div>`, "ink"),
        underWho && td(`padding-top:2px;font-size:16px;line-height:23px;color:${INK}`, `<span class="quiet" style="color:${QUIET}">Company:</span> <span dir="auto">${escapeHtml(underWho)}</span>`, "ink"),
        ...contacts.map((c, i) => td(`padding-top:${i ? 4 : 12}px;font-size:16px;line-height:24px;color:${INK}`, `<span class="quiet" style="color:${QUIET}">${escapeHtml(c.label)}:</span> ${c.href ? a(c.href, c.value) : escapeHtml(c.value)}`, "ink")),
        wants &&
            td(`padding-top:14px;font-size:16px;line-height:24px;color:${INK}`, `<span class="quiet" style="color:${QUIET}">${escapeHtml(wants.label)}:</span> <b dir="auto">${escapeHtml(wants.value)}</b>`, "ink"),
        message &&
            `${td(`padding:16px 0 6px;font-size:13px;line-height:18px;color:${QUIET}`, escapeHtml(messageLabel), "quiet")}<tr><td class="said ink" style="${FONT};${WRAP};background:#F1F6F7;border-radius:8px;padding:14px 16px;font-size:16px;line-height:24px;color:${INK}">${paragraphs(message)}</td></tr>`,
        actions.length && `<tr><td style="padding-top:20px">${actions.map((x, i) => button(x.href, x.label, i === 0)).join("")}</td></tr>`,
        details.length && title("Details") + rowsHtml(details),
        ...sections.map((s) => title(s.title) +
            rowsHtml(s.rows) +
            s.list.map((l) => td(`padding:3px 0;font-size:15px;line-height:22px;color:${INK}`, `<div dir="auto">&#8226; ${escapeHtml(l)}</div>`, "ink")).join("")),
    ]
        .filter(Boolean)
        .join("\n");
    const small = [
        td(`padding-bottom:4px;font-size:12px;line-height:18px;font-weight:700;color:${QUIET}`, "Where it came from", "quiet"),
        rowsHtml(origin, true),
        consent.length && td(`padding:14px 0 4px;font-size:12px;line-height:18px;font-weight:700;color:${QUIET}`, "Consent", "quiet") + rowsHtml(consent, true),
    ]
        .filter(Boolean)
        .join("\n");
    const table = (style, cls, pad, inner) => `<table role="presentation" align="center" class="${cls}" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:640px;${style}"><tr><td style="padding:${pad}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;table-layout:fixed">${inner}</table></td></tr></table>`;
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${escapeHtml(subject)}</title>
${STYLE}</head>
<body class="bg" style="margin:0;padding:0;background:#EEF3F5">
<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:transparent">${escapeHtml(preview)}${"&#847;&nbsp;".repeat(90)}</div>
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background:#EEF3F5"><tr><td style="padding:16px 8px 28px">
${table(`background:#FFFFFF;border:1px solid ${LINE};border-top:4px solid ${BRAND.color};border-radius:10px`, "card", "20px 20px 24px", body)}
${table("", "quiet", "18px 21px 0", small)}
</td></tr></table>
</body></html>`;
    return { subject, html, text };
}
