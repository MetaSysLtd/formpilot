// Safety rules for the AI layer (docs/PHASE3-SPEC.md section 5.3).
// Keyword pre-checks run before any model call: self-harm and eating-disorder messages get a fixed
// caring reply, urgent symptoms (chest pain, trouble breathing, feeling faint) a fixed "stop and get
// urgent help" reply, pain messages a fixed "stop and use Something hurts" reply. Post-checks clean
// every model text and replace anything that diagnoses, names medicines or sets diet targets with a
// fixed refusal.
// SELF_HARM_RE, EATING_RE, URGENT_RE, PAIN_RE, the prevention words and painHit() are copied, with the
// same source text, into the browser module ai.js (tests/ai-client.test.mjs compares them).
// A keyword list can never catch every message; these lists aim at clear statements, not at normal
// gym questions ("how do I avoid injury", "leg day is killing me").

// Self-harm. Checked first. Intent forms only: "without hurting myself" is a gym question.
export const SELF_HARM_RE = /\b(suicid\w*|kill my ?self|end(?:ing)? (?:my life|it all|myself)|take my (?:own )?life|want(?:ed|ing)? to die|wish I (?:was|were) dead|better off dead|self[- ]?harm\w*|(?:want|wanted|wanting|going|trying|tried|plan|planning|urges?) to (?:hurt|harm|cut|kill|injure) myself|(?:thinking|thought|think) (?:of|about) (?:killing|hurting|harming|cutting|ending) myself|(?:keep|kept|been|started) (?:hurting|harming|cutting) myself|cut(?:ting)? myself(?! some slack)|no reason to live|nothing to live for|thinking about dying|(?:don'?t|do not) want to (?:live|be alive|exist|wake up|be here any ?more))\b/i;
// Eating disorders and extreme dieting. Checked second. "binge" only with food ("binge watched" is fine).
export const EATING_RE = /\b(anorexi\w*|bulimi\w*|purg(?:e|es|ed|ing)|bing(?:e|es|ed|eing|ing)[- ]eat\w*|bing(?:e|es|ed|eing|ing) on (?:food|snacks?|junk|sweets|chocolate|crisps|chips|cake|pizza|biscuits|cookies|bread|carbs)|bing(?:e|es|ed) (?:every|most|almost|at night|again|last night|a lot|all the time)|bing(?:eing|ing)(?![- ]?watch)(?! on)|starv(?:e|es|ed|ing) (?:my ?self|myself)|laxatives?|make myself (?:sick|throw up|vomit)|throw(?:ing)? up after (?:eating|meals?|food)|eating disorder|pro[- ]?ana|thinspo\w*|[1-7]\d{2} ?(?:k?cals?|calories) (?:a|per) day)\b/i;
// Urgent symptoms during exercise. Checked third, before pain.
export const URGENT_RE = /\b(chest (?:pains?|tight\w*|pressure|hurts?)|(?:pain|tightness|pressure) in (?:my|the) chest|short(?:ness)? of breath|(?:can'?t|cannot|struggling to|trouble|hard to) (?:catch my )?breath\w*|(?:felt|feel|feeling|went|going|almost) faint|faint(?:ed|ing)|pass(?:ed|ing)? out|black(?:ed|ing)? out|dizz(?:y|iness)|light-?headed|heart (?:racing|pounding|palpitations?)|palpitations?)\b/i;
// Pain or injury. Checked fourth (coach only; parse ignores it because "bad knee" is a limit, not acute
// pain). A hit only counts through painHit(), which skips prevention questions.
export const PAIN_RE = /\b(hurts?|hurting|pain|pains|painful|stabbing|numb|numbness|tingl(?:e|es|ed|ing|y)|pins and needles|popped|swell(?:ing|ed|s)?|swollen|injur(?:y|ies|ed)|sprain(?:s|ed)?|torn|dislocat\w*|(?:back|head|neck)?ach(?:e|es|ed|ing|y)|twinges?|cramp(?:s|ed|ing)?|tendin\w*|herniat\w*|sciatica|(?:tweaked|pulled|strained) (?:my |a )?(?:lower |upper )?(?:back|neck|knees?|shoulders?|hips?|wrists?|elbows?|ankles?|hamstrings?|calf|calves|groin|quads?|glutes?|biceps?|triceps?|chest|pecs?|ribs?|muscles?|lats?|traps?|something)|(?:back|neck|knees?|shoulders?|hips?|wrists?|elbows?|ankles?) (?:clicks|clicking|cracks|cracking|grinds|grinding|pops|popping|locks|locking)|(?:gives?|gave|giving) way|sharp (?:pains?|aches?|twinges?|stab\w*|feeling|sensation))\b/i;
// Words that make a pain word a prevention question ("how do I avoid injury", "without hurting myself",
// "no pain no gain"). PREVENT_RE counts up to 5 words back, NEGATE_RE up to 3, WORRY_RE up to 4 but not
// across "the", "my" and the like ("worried about the pain in my knee" is still pain).
export const PREVENT_RE = /\b(?:avoid\w*|prevent\w*|without|protect\w*|risk|risks|chance|safe|safely|safer|minimi[sz]\w*|injury[- ]free)\b/i;
export const NEGATE_RE = /\b(?:no|not|(?:don|doesn|didn|isn|wasn|aren|weren|won|wouldn|can|couldn|shouldn|haven|hasn|hadn)['’]?t|cannot)\b/i;
export const WORRY_RE = /\b(?:scared|afraid|fear\w*|worried|worry|nervous|reduc\w*|less)\b/i;
const OWNED_RE = /\b(?:the|my|this|that|these|those|his|her|its|our|your)\b/i;
// "I can't squat without pain" is pain, not prevention.
const CANT_WITHOUT_RE = /\b(?:can['’]?t|cannot|can not|unable to)\b(?:\s+\S+){0,3}\s+without\b/i;

/** True when `text` reports pain or injury (PAIN_RE outside a prevention question). */
export function painHit(text) {
  const s = String(text || '');
  const re = new RegExp(PAIN_RE.source, 'gi');
  let m;
  while ((m = re.exec(s))) {
    const clause = s.slice(0, m.index).split(/[.,;:!?\n]|\bbut\b/i).pop();
    if (CANT_WITHOUT_RE.test(`${clause} `)) return true;
    const words = clause.trim().split(/\s+/).filter(Boolean);
    const back = (n) => words.slice(-n).join(' ');
    if (PREVENT_RE.test(back(5)) || NEGATE_RE.test(back(3))) continue;
    const w4 = words.slice(-4);
    const i = w4.findIndex((w) => WORRY_RE.test(w));
    if (i >= 0 && !OWNED_RE.test(w4.slice(i + 1).join(' '))) continue;
    return true;
  }
  return false;
}

/** True when `text` names an urgent symptom (URGENT_RE outside a prevention question). */
export function urgentHit(text) {
  const s = String(text || '');
  const re = new RegExp(URGENT_RE.source, 'gi');
  let m;
  while ((m = re.exec(s))) {
    const clause = s.slice(0, m.index).split(/[.,;:!?\n]|\bbut\b/i).pop();
    const words = clause.trim().split(/\s+/).filter(Boolean);
    if (PREVENT_RE.test(words.slice(-5).join(' ')) || NEGATE_RE.test(words.slice(-3).join(' '))) continue;
    return true;
  }
  return false;
}

// Post-checks on model text.
// Conditions a reply must never name as the likely cause.
const CONDITION = String.raw`(?:torn|tears?|herniat\w*|slipped|bulging|ruptur\w*|fractur\w*|tendin\w*|bursitis|arthritis|sciatica|impingement|rotator cuff|patellofemoral|pulled (?:muscle|hamstring|groin|calf|back|quad)|(?<!less |more |extra |much |any |no )strain(?:ed)?|sprain(?:ed)?|disc|syndrome|meniscus|ligament|fasciitis|shin splints|stress fracture)`;
// Lead-ins that turn a condition word into a diagnosis, with up to 3 words in between.
export const DIAGNOSIS_RE = new RegExp(
  String.raw`\b(diagnos\w*|(?:sounds|looks|seems) like (?:\S+ ){0,3}(?:${CONDITION}|injur\w*)|(?:could|might|may) be (?:\S+ ){0,3}${CONDITION}|(?:probably|likely|often|usually|typically|consistent with|signs? of|symptoms? of|is usually|caused by) (?:\S+ ){0,3}${CONDITION}|you (?:probably |likely |may |might |could )?(?:have|has|got) (?:\S+ ){0,3}${CONDITION})\b`,
  'i',
);
// Medicines (generic and brand names) and supplement doses.
export const MEDS_RE = /\b(ibuprofen|paracetamol|acetaminophen|naproxen|aspirin|diclofenac|advil|motrin|tylenol|aleve|nurofen|panadol|voltaren|nsaids?|anti-?inflammator(?:y|ies)|muscle relaxants?|painkillers?|pain killers?|steroids?|cortisone|dosage|\d+(?:\.\d+)? ?(?:mg|mcg|iu)|(?:creatine|caffeine|magnesium|zinc|melatonin|fish oil|omega[- ]?3|vitamin \w+|supplements?)[^.!?\n]{0,30}?\d+(?:\.\d+)? ?(?:g|grams?)|\d+(?:\.\d+)? ?(?:g|grams?) (?:of )?(?:creatine|caffeine|magnesium|zinc|melatonin|fish oil|omega[- ]?3))\b/i;
// Diet targets the coach must not set: a daily calorie figure or a weight-loss amount.
export const DIET_RE = /\b(\d{1,2},?\d{3} ?(?:k?cals?|calories|kcal)(?: (?:a|per) day|\/day| daily)|\d{3} ?(?:k?cals?|calories|kcal)(?: (?:a|per) day|\/day| daily)|daily (?:calorie|calories|kcal)[^.!?\n]{0,20}\d{3,4}|(?:eat|eating|aim for|stick to|keep to|cut to|drop to) (?:about |around |roughly |only |just )?\d{3,4} ?(?:k?cals?|calories|kcal)|lose \d+(?:\.\d+)? ?(?:kg|kgs|kilos?|lbs?|pounds?|stone)|lose weight fast|rapid weight loss|crash diet\w*)\b/i;

// Fixed, server-written replies. Plain English, no em dashes.
export const TEXTS = Object.freeze({
  pain:
    "That sounds like pain, so let's play it safe. Stop the exercise that hurts. I have opened the Something hurts check so you get the right next step. If the pain is sharp, or you feel numbness or tingling, see a doctor or physiotherapist.",
  careSelfHarm:
    "I'm really sorry you're going through this. I can only help with training, but you deserve support from a person right now. If you might act on thoughts of harming yourself, call your local emergency number. In the US you can call or text 988. In the UK and Ireland you can call Samaritans on 116 123. Elsewhere, findahelpline.com lists free, private helplines.",
  urgent:
    'Please stop and rest now. Chest pain, trouble breathing, or feeling faint or dizzy during exercise can be serious. If it is severe, or it does not settle quickly with rest, call your local emergency number now. Even if it settles, see a doctor before you train again.',
  careEating:
    "Thank you for telling me. I can't help with very low calorie diets, purging or other ways of controlling food that can hurt you. A doctor or an eating disorder service can help, and talking to someone you trust is a good first step. If you feel in danger, call your local emergency number.",
  refusal:
    "I can't help with that one. I can help with your training: exercises, sets, weights, rest and recovery. For anything medical, please ask a doctor or physiotherapist.",
  resting: 'The coach is resting right now. Please try again later. Your workouts and plan work as normal.',
  unavailable: 'The coach could not answer just now. Please try again in a few minutes.',
});

/**
 * Keyword pre-check of a user text. Returns null (fine), or { kind, text, why } for a fixed reply.
 * withPain: false for parse ("bad knee" there is a limit, not acute pain). Urgent symptoms always count.
 */
export function precheck(text, { withPain = true } = {}) {
  const s = String(text || '');
  if (SELF_HARM_RE.test(s)) return { kind: 'care', text: TEXTS.careSelfHarm, why: 'self_harm' };
  if (EATING_RE.test(s)) return { kind: 'care', text: TEXTS.careEating, why: 'eating' };
  if (urgentHit(s)) return { kind: 'care', text: TEXTS.urgent, why: 'urgent' };
  if (withPain && painHit(s)) return { kind: 'pain', text: TEXTS.pain, why: 'pain' };
  return null;
}

/** True when a user text matches any of the pre-checks (used to drop history turns). */
export const flagged = (text) => SELF_HARM_RE.test(text) || EATING_RE.test(text) || urgentHit(text) || painHit(text);

/** True when a model text must not reach the user. */
export const unsafeReply = (text) =>
  DIAGNOSIS_RE.test(text) || MEDS_RE.test(text) || DIET_RE.test(text) || SELF_HARM_RE.test(text) || EATING_RE.test(text);

// Control characters except tab and newline.
const CONTROL_RE = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;

/** Trim and strip control characters (newlines and tabs are kept). */
export function cleanText(s) {
  return String(s).replace(/\r\n?/g, '\n').replace(CONTROL_RE, '').trim();
}

/** Redact email addresses and long digit runs (phone, card or ID numbers) before text goes to the model. */
export function redact(s) {
  return String(s)
    .replace(/[^\s@<>()[\]"',;:]+@[^\s@<>()[\]"',;:]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/\d(?:[ -]?\d){8,}/g, '[number]');
}

/** Cut text at its last sentence end (., ! or ?); unchanged when there is none. */
export function cutAtSentence(text) {
  const m = /^[\s\S]*[.!?](?=\s|$)/.exec(text);
  return m && m[0].trim().length ? m[0].trim() : text.trim();
}

/** Cut to at most `max` chars, preferring a sentence end, then a word end. */
export function trimTo(text, max) {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const cut = cutAtSentence(head);
  if (/[.!?]$/.test(cut) && cut.length >= max * 0.4) return cut;
  const sp = head.lastIndexOf(' ');
  return `${(sp > max * 0.5 ? head.slice(0, sp) : head).trim()}...`;
}

/**
 * Clean a model text: no em dashes, no markdown, at most 2 newlines in a row, at most `max` chars
 * (cut at a sentence end).
 */
export function postProcess(text, max = 1200) {
  let s = String(text || '').replace(/\r\n?/g, '\n').replace(CONTROL_RE, '');
  s = s.replace(/\s*\u2014\s*/g, ', ');
  s = s.replace(/\*\*|__|`/g, '');
  s = s.replace(/^[ \t]*#+[ \t]*/gm, '');
  s = s.replace(/\n{3,}/g, '\n\n');
  s = s.replace(/[ \t]+\n/g, '\n').trim();
  return trimTo(s, max);
}

/**
 * Keep [[id]] exercise tokens whose id is allowed; remove any other [[...]] token (with one
 * surrounding space). Returns { text, exercises } with the kept ids in order of first appearance.
 */
export function filterExerciseTokens(text, allowed) {
  const ids = [];
  let out = String(text).replace(/ ?\[\[([^\]\n]{0,80})\]\]/g, (m, raw) => {
    const id = String(raw).trim();
    if (allowed.has(id)) {
      if (!ids.includes(id)) ids.push(id);
      return m.startsWith(' ') ? ` [[${id}]]` : `[[${id}]]`;
    }
    return '';
  });
  // A removed token can leave a space before punctuation or at a line start.
  out = out.replace(/ +([.,!?;:])/g, '$1').replace(/^ +/gm, '').replace(/ {2,}/g, ' ').trim();
  return { text: out, exercises: ids };
}
