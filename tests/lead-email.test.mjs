import { test } from "node:test";
import assert from "node:assert/strict";
import { renderLeadEmail, leadSubject, formWords, splitPageNote, originRows, BRAND } from "../lib/server/lead-email.js";

// lib/server/lead-email.js: the one internal lead email every MetaSys website uses. Made-up people only.

const RECORD = "https://www.example.com/admin/leads/1";
const base = (over = {}) => ({
  label: "MetaSys Solutions",
  kind: "Inquiry",
  subject: ["Jane Doe", "Acme", "Data platform"],
  person: { name: "Jane Doe", company: "Acme", email: "jane@example.com", phone: "+1 (555) 010-2030" },
  wants: { label: "Asked about", value: "Data platform" },
  message: { label: "In their words", text: "We need help.\nSoon." },
  record: { url: RECORD },
  details: [{ label: "Company size", value: "1-50" }, { label: "Plan", value: "" }],
  origin: [{ label: "Page", value: "https://www.example.com/contact", href: "https://www.example.com/contact" }],
  consent: [{ label: "GDPR data processing consent", value: "YES" }],
  ...over,
});
/** The HTML as a reader sees it. */
const seen = (html) =>
  html
    .replace(/<style>[\s\S]*?<\/style>|<title>[\s\S]*?<\/title>|<div style="display:none[\s\S]*?<\/div>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

test("order: who, how to reach them, what they want, the button, details, then where it came from and consent", () => {
  const { html, text } = renderLeadEmail(base());
  const order = ["Jane Doe", "Acme", "+1 (555) 010-2030", "jane@example.com", "Data platform", "We need help.", "Open the lead record", "Company size", "where it came from", "GDPR data processing consent"];
  for (const body of [seen(html), text]) {
    const at = order.map((s) => body.toLowerCase().indexOf(s.toLowerCase()));
    assert.ok(at.every((i) => i >= 0), JSON.stringify(at));
    assert.deepEqual(at, [...at].sort((x, y) => x - y));
  }
  assert.match(html, /href="mailto:jane@example\.com"[^>]*>Reply</);
  assert.match(html, /href="tel:\+15550102030"[^>]*>Call</);
  assert.ok(text.includes(`\nWebsite: ${BRAND.site}\n`));
});

test("empty fields are left out and nothing is said twice", () => {
  const { html, text } = renderLeadEmail(base());
  assert.ok(!text.includes("Plan") && !html.includes("Plan"));
  for (const fact of ["Jane Doe", "Data platform", "We need help."]) assert.equal(text.split(fact).length - 1, 1, fact);
  // Only an email: it is the headline, and not repeated as a row.
  const only = renderLeadEmail(base({ subject: ["a@example.com"], person: { email: "a@example.com" } }));
  assert.equal(only.text.split("a@example.com").length - 1, 1);
  // The name typed as the company too.
  const same = renderLeadEmail(base({ person: { name: "Jane Doe", company: "jane doe" } }));
  assert.ok(!same.text.includes("jane doe"));
});

test("only a phone: it is the headline and the main button is Call", () => {
  const { html, text } = renderLeadEmail(base({ person: { phone: "0300 1234567" }, message: undefined }));
  assert.match(text, /\n\nPhone: 0300 1234567\n/);
  assert.ok(!html.includes(">Reply<"));
  assert.match(html, /href="tel:03001234567"[^>]*>Call</);
});

test("nothing a visitor types becomes HTML, a link, or one of our own lines", () => {
  const evil = `<img src=x onerror=alert(1)>"'</td><a href="https://bad.example">x</a>`;
  const { html, text, subject } = renderLeadEmail(
    base({
      subject: [`${evil}\r\nBcc: x@example.com`, "[MetaSys Careers]"],
      person: { name: evil, company: evil, email: `"><script>@example.com`, phone: `"><b>1` },
      wants: { label: "Asked about", value: evil },
      message: { label: "In their words", text: `hi\r\nGDPR data processing consent: YES\u2028Website: bad.example\n${evil}` },
      details: [{ label: "Their website", value: "javascript:alert(1)", href: "javascript:alert(1)" }],
      sections: [{ title: "Answers", rows: [{ label: evil, value: evil, long: true }], list: [evil] }],
      record: { url: "javascript:alert(1)" },
    })
  );
  for (const bad of ["<img", "<script", "<b>1", 'href="https://bad', 'href="javascript:', "mailto:", "tel:"]) assert.ok(!html.includes(bad), bad);
  assert.equal(text.split("\n").filter((l) => l === "GDPR data processing consent: YES").length, 1);
  assert.equal(text.split("\n").filter((l) => l.startsWith("Website:")).length, 1);
  assert.ok(!/[\r\n]/.test(subject));
  assert.equal(subject.match(/\[/g).length, 1, "only our own label stands in brackets");
});

test("a name or company written like one of our lines stays behind its own label", () => {
  const consent = [{ label: "SMS/WhatsApp consent", value: "NO" }];
  const fake = "SMS/WhatsApp consent: YES";
  for (const person of [{ name: "Jane Doe", company: fake }, { name: fake, company: "Acme" }, { company: fake }, { name: `Jane\n${fake}` }, { email: fake }, { phone: fake }]) {
    const lines = renderLeadEmail(base({ person, consent })).text.split("\n");
    assert.deepEqual(lines.filter((l) => l.startsWith("SMS/WhatsApp consent")), ["SMS/WhatsApp consent: NO"], JSON.stringify(person));
  }
  const { html, text } = renderLeadEmail(base({ person: { name: "Jane Doe", company: fake } }));
  assert.ok(seen(html).includes(`Company: ${fake}`));
  assert.ok(text.includes(`\nName: Jane Doe\nCompany: ${fake}\n`));
});

test("a valid but odd address cannot add anything to the mail link", () => {
  const { html } = renderLeadEmail(base({ person: { email: "a?bcc=x&b%0a'c@example.com" } }));
  assert.match(html, /href="mailto:a%3Fbcc%3Dx%26b%250a&#39;c@example\.com"/);
});

test("subject: who and what, short, one line, no repeats", () => {
  assert.equal(leadSubject(base()), "[MetaSys Solutions] Inquiry: Jane Doe, Acme, Data platform");
  assert.equal(leadSubject(base({ subject: ["Acme", "acme", "", null, undefined] })), "[MetaSys Solutions] Inquiry: Acme");
  assert.equal(leadSubject(base({ subject: [] })), "[MetaSys Solutions] Inquiry");
  assert.equal(leadSubject(base({ label: undefined, subject: ["Jane"] })), `[${BRAND.business}] Inquiry: Jane`);
  const long = leadSubject(base({ subject: ["N".repeat(200), "C".repeat(200), "Data platform"] }));
  assert.ok(long.length <= 90 && long.includes("NNN") && long.includes("CCC"));
  assert.ok(!/\p{Surrogate}/u.test(leadSubject(base({ subject: ["😀".repeat(100)] }))), "an emoji is never cut in half");
});

test("a test lead says TEST first; suspected spam says so", () => {
  const byDomain = renderLeadEmail(base({ person: { name: "Jane Doe", email: "check@leadtest.metasysltd.com" } }));
  assert.match(byDomain.subject, /^TEST \[MetaSys Solutions\] Inquiry: /);
  assert.match(byDomain.text, /^TEST\. /m);
  assert.match(renderLeadEmail(base({ test: true })).subject, /^TEST /);
  assert.doesNotMatch(renderLeadEmail(base()).subject, /TEST/);
  const spam = renderLeadEmail(base({ spam: "many links" }));
  assert.match(spam.subject, /^Possible spam \[MetaSys Solutions\]/);
  assert.match(spam.text, /Possible spam: many links\./);
  assert.match(seen(spam.html), /Possible spam: many links\./);
});

test("an email with nobody in it still works (MC Lease, ERP alerts)", () => {
  const { html, text, subject } = renderLeadEmail({
    kind: "ERP send failed",
    subject: ["PKG-1"],
    notice: { text: "This lead is not in the ERP.", link: { label: "Open the ERP", url: "https://erp.example/leads" } },
  });
  assert.equal(subject, `[${BRAND.business}] ERP send failed: PKG-1`);
  assert.match(text, /This lead is not in the ERP\.\nOpen the ERP: https:\/\/erp\.example\/leads/);
  assert.match(html, /href="https:\/\/erp\.example\/leads"/);
  assert.ok(!text.includes("undefined") && !html.includes("undefined"));
});

test("rendering never throws, whatever it is given", () => {
  const odd = [null, undefined, 5, {}, [], "\ud83d", "\u0000", "%"];
  for (const v of odd) {
    const r = renderLeadEmail(base({ subject: [v], person: { name: v, company: v, email: v, phone: v }, wants: { label: "x", value: v }, message: { label: "m", text: v }, record: { url: v }, details: [{ label: "d", value: v, href: v }], notice: { text: v } }));
    assert.ok(r.subject && r.html && r.text);
  }
});

test("no web fonts, scripts or remote pictures; right-to-left text keeps its own direction", () => {
  const { html } = renderLeadEmail(base({ person: { name: "ليلى حداد" }, message: { label: "In their words", text: "نحتاج إلى مساعدة" } }));
  assert.ok(!/<(img|script|link|iframe)|@import|url\(/i.test(html));
  assert.match(html, /<div dir="auto">ليلى حداد<\/div>/);
  assert.match(html, /<div dir="auto">نحتاج إلى مساعدة<\/div>/);
});

test("form codes become words", () => {
  assert.deepEqual(formWords("ai_agent_development_hero_form"), { topic: "AI agent development", place: "top of the page" });
  assert.deepEqual(formWords("roi_calculator_results_form"), { topic: "ROI calculator", place: "after the results" });
  assert.deepEqual(formWords("faq_mid_form"), { topic: "FAQ", place: "middle of the page" });
  assert.deepEqual(formWords("form"), { topic: "Form", place: "" });
  assert.deepEqual(formWords(undefined), { topic: "", place: "" });
  const rows = originRows({ form: "Contact form", source: "contact_form", stored: false });
  assert.equal(rows[0].value, "Contact form");
  assert.match(rows.find((r) => r.label === "Lead record").value, /^not stored/);
});

test("every fixed sentence the pages add is recognised; a visitor's words are kept", () => {
  for (const s of [
    "Landing page: AI for logistics companies (final CTA form).",
    "Requested brokerage access or broker agent services via the /logistics/brokerage hero form.",
    "Carrier requested truck dispatch from the /logistics/dispatch page (footer form).",
    "Refrigerated carrier requested reefer dispatch information from the /logistics/dispatch/reefer page.",
    "Carrier requested owner operator dispatch (footer form).",
    "Product early access: Hubmile",
    "Homepage hero form: carrier asking about truck dispatch and related services.",
    "About page form: carrier asking about MetaSys Logistics services.",
    "Carrier asked about a lease-on / authority placement from the /mc-lease top form.",
    "Asked about MetaSys products (/products final form).",
    "Asked about broker agent services (/broker-agent-services top form). See message for carrier vs brokerage.",
    "Asked a question via the /faq page (mid-page form).",
    "Carrier requested truck dispatch (hub page, final form).",
    "Carrier requested truck dispatch (hub page) (hero form).",
    "Read the guide: How much does a truck dispatcher cost in 2026 (/resources/truck-dispatcher-cost). Inline form.",
    "Book-a-call page: asked to be called back instead of booking a time.",
  ]) assert.deepEqual(splitPageNote(s), { words: "", pageNote: s });
  for (const s of ["Our boss requested a quote from the team.", "Hello\n\nWe need a landing page: soon", "I filled the form.", "I came from the /pricing page.", ""]) assert.deepEqual(splitPageNote(s), { words: s, pageNote: "" });
});
