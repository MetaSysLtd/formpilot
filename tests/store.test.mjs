// Builder D (Android and store): the TWA manifest, asset links, .vercelignore, the public legal pages
// and the Play store package. Pure file checks plus tools/assetlinks.mjs; no network, no database.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync, mkdtempSync, writeFileSync, mkdirSync, chmodSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const EM_DASH = '—';

function walk(dir, skip = new Set(['node_modules', '.git'])) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walk(p, skip));
    else out.push(p);
  }
  return out;
}

const storeFiles = () => walk(join(ROOT, 'store')).map((p) => relative(ROOT, p));

/** The copy blocks in store/listing.md: { title, text, count, max }. */
function listingBlocks() {
  const md = read('store/listing.md');
  const re = /^## ([^\n]+)\n[\s\S]*?```text\n([\s\S]*?)\n```\n\nCharacters: (\d+) of (\d+)/gm;
  const blocks = [];
  let m;
  while ((m = re.exec(md))) blocks.push({ title: m[1].trim(), text: m[2], count: Number(m[3]), max: Number(m[4]) });
  return blocks;
}

const PRICE_RE = /(\$\s?\d)|(\d\s?(USD|EUR|GBP|PKR)\b)|\b\d+\.99\b|\bper (month|year)\b.*\d|\b(US\$|USD)\s?\d/i;
const BANNED_RE = /\bfree\b|\bbest\b|#1|\bno ads\b|\bnumber one\b|\btop[- ]rated\b/i;

describe('store listing copy', () => {
  test('has the app name, short and full description with honest character counts within Play limits', () => {
    const blocks = listingBlocks();
    const byTitle = Object.fromEntries(blocks.map((b) => [b.title, b]));
    const limits = { 'App name': 30, 'Short description': 80, 'Full description': 4000 };
    for (const [title, max] of Object.entries(limits)) {
      const b = byTitle[title];
      assert.ok(b, `missing block: ${title}`);
      const n = [...b.text].length;
      assert.equal(b.count, n, `${title}: the "Characters:" line says ${b.count}, the text has ${n}`);
      assert.equal(b.max, max, `${title}: limit should be ${max}`);
      assert.ok(n <= max, `${title} is ${n} characters, over ${max}`);
      assert.ok(n > 0, `${title} is empty`);
    }
    for (const b of blocks) assert.ok([...b.text].length <= b.max, `${b.title} over its limit`);
  });

  test('the app name matches android/twa-manifest.json and has no emoji', () => {
    const name = listingBlocks().find((b) => b.title === 'App name').text;
    assert.equal(name, JSON.parse(read('android/twa-manifest.json')).name);
    assert.ok(!/\p{Extended_Pictographic}/u.test(name));
  });

  test('the full description carries the required medical device line', () => {
    const full = listingBlocks().find((b) => b.title === 'Full description').text;
    assert.ok(full.includes('FormPilot is not a medical device and does not diagnose, treat, cure or prevent any medical condition.'));
    assert.ok(/DeepSeek/.test(full), 'the AI provider is disclosed');
  });

  test('listing copy has no prices, no "free", "best", "#1" or "no ads", and no emoji', () => {
    for (const b of listingBlocks()) {
      assert.ok(!PRICE_RE.test(b.text), `${b.title} contains a price: ${b.text.match(PRICE_RE)?.[0]}`);
      assert.ok(!BANNED_RE.test(b.text), `${b.title} contains a banned word: ${b.text.match(BANNED_RE)?.[0]}`);
      assert.ok(!/\p{Extended_Pictographic}/u.test(b.text), `${b.title} contains an emoji`);
    }
  });

  test('the feature graphic is self-contained, 1024 x 500, with no price or banned words in its text', () => {
    const html = read('store/feature-graphic.html');
    assert.match(html, /width: 1024px; height: 500px/);
    assert.ok(!/(src|href)=["']https?:/i.test(html), 'no external resources');
    assert.ok(!/<script/i.test(html), 'no scripts');
    const body = html.slice(html.indexOf('<body>')).replace(/<[^>]+>/g, ' ');
    assert.ok(!PRICE_RE.test(body));
    assert.ok(!BANNED_RE.test(body), body.match(BANNED_RE)?.[0]);
  });

  test('no file in store/ shows a price', () => {
    for (const f of storeFiles()) {
      if (f.endsWith('.html')) continue; // checked above (it embeds a base64 icon)
      if (/\.(png|jpe?g|webp)$/i.test(f)) continue; // images: binary, checked by eye (see store/screenshot-plan.md)
      const t = read(f);
      assert.ok(!PRICE_RE.test(t), `${f} contains a price: ${t.match(PRICE_RE)?.[0]}`);
    }
  });

  test('the store package has every declaration file', () => {
    for (const f of ['README.md', 'listing.md', 'data-safety.md', 'health-declaration.md', 'content-rating.md', 'target-audience.md', 'app-access.md', 'ads.md', 'feature-graphic.html', 'screenshot-plan.md']) {
      assert.ok(existsSync(join(ROOT, 'store', f)), `store/${f}`);
    }
    const ds = read('store/data-safety.md');
    for (const s of ['DeepSeek', 'AdSense', 'Email address', 'User IDs', 'Health info', 'Fitness info', 'Purchase history', 'Device or other IDs', 'https://formpilot.metasysltd.com/delete-account']) assert.ok(ds.includes(s), `data-safety: ${s}`);
    assert.match(read('store/health-declaration.md'), /Activity and Fitness/);
    assert.match(read('store/target-audience.md'), /18 and over/);
    assert.match(read('store/target-audience.md'), /Restrict Minor Access/);
    assert.match(read('store/ads.md'), /\*\*Yes, my app contains ads\.\*\*/);
    const access = read('store/app-access.md');
    for (const s of ['REVIEWER_EMAIL', 'REVIEWER_CODE', 'COMP_EMAILS']) assert.ok(access.includes(s), `app-access: ${s}`);
    const shots = read('store/screenshot-plan.md');
    assert.equal((shots.match(/^\| [1-6] \|/gm) || []).length, 6, 'six screenshots planned');
    for (const alt of shots.matchAll(/^\| [1-6] \|[^|]+\|[^|]+\| ([^|]+) \|$/gm)) assert.ok(alt[1].trim().length <= 140, `alt text over 140: ${alt[1]}`);
  });
});

describe('no em dashes in user-facing files', () => {
  test('store/, PLAY-LAUNCH.md, android/BUILD.md and the public pages', () => {
    const files = [...storeFiles(), 'PLAY-LAUNCH.md', 'android/BUILD.md', 'delete-account.html', 'privacy.html', 'terms.html', 'welcome.html'];
    for (const f of files) assert.ok(!read(f).includes(EM_DASH), f);
  });
});

describe('android/twa-manifest.json (Bubblewrap 1.28.1)', () => {
  const m = JSON.parse(read('android/twa-manifest.json'));
  const web = JSON.parse(read('manifest.webmanifest'));

  test('package, host, start URL and display', () => {
    assert.equal(m.packageId, 'com.metasysltd.formpilot');
    assert.equal(m.host, 'formpilot.metasysltd.com');
    assert.equal(m.startUrl, '/?source=twa');
    assert.equal(m.launcherName, 'FormPilot');
    assert.ok([...m.name].length <= 30);
    assert.equal(m.display, 'standalone');
    assert.equal(m.orientation, 'portrait');
  });

  test('Play Billing is on, with the notifications Bubblewrap requires for it', () => {
    assert.equal(m.features?.playBilling?.enabled, true);
    assert.equal(m.enableNotifications, true);
    assert.equal(m.fallbackType, 'customtabs');
  });

  test('versions, SDK and signing key', () => {
    assert.equal(m.minSdkVersion, 24);
    assert.equal(m.appVersionCode, 1);
    assert.equal(m.appVersion, '1.0.0'); // Bubblewrap reads the version name from "appVersion"
    assert.ok(!('targetSdkVersion' in m), 'Bubblewrap 1.28.1 fixes targetSdk 36 in its template');
    assert.deepEqual(m.signingKey, { path: '~/.formpilot-keys/upload.jks', alias: 'upload' });
    assert.deepEqual(m.fingerprints, []);
  });

  test('colors come from manifest.webmanifest and icons are absolute https PNG URLs', () => {
    for (const k of ['themeColor', 'themeColorDark', 'navigationColor', 'navigationColorDark']) assert.equal(m[k].toLowerCase(), web.theme_color.toLowerCase(), k);
    assert.equal(m.backgroundColor.toLowerCase(), web.background_color.toLowerCase());
    for (const k of ['iconUrl', 'maskableIconUrl']) assert.match(m[k], /^https:\/\/[^/]+\/.+\.png$/, k);
  });

  test('package.json android scripts pin Bubblewrap 1.28.1 and pass the absolute key path', () => {
    const s = JSON.parse(read('package.json')).scripts;
    assert.match(s['android:generate'], /@bubblewrap\/cli@1\.28\.1 update --manifest=\.\/twa-manifest\.json --skipVersionUpgrade/);
    assert.match(s['android:build-release'], /@bubblewrap\/cli@1\.28\.1 build/);
    assert.match(s['android:build-release'], /--signingKeyPath="\$HOME\/\.formpilot-keys\/upload\.jks"/);
    assert.match(s['android:fingerprint'], /tools\/assetlinks\.mjs --print-upload/);
    assert.match(s['android:assetlinks'], /tools\/assetlinks\.mjs/);
  });

  test('no signing key anywhere in the repo, and no app bundle outside android/ build outputs', () => {
    const files = walk(ROOT).map((p) => relative(ROOT, p));
    assert.deepEqual(files.filter((f) => /\.(jks|keystore|p12)$/i.test(f)), [], 'keys live only in ~/.formpilot-keys/');
    // android:build-release writes android/*.aab and *.apk locally (git-ignored, and .vercelignore keeps android/ off the site).
    assert.deepEqual(files.filter((f) => /\.(aab|apk)$/i.test(f) && !f.startsWith('android/')), []);
  });
});

describe('.well-known/assetlinks.json and tools/assetlinks.mjs', async () => {
  const tool = await import('../tools/assetlinks.mjs');

  test('the committed file parses, has the right relation and package, and only placeholders or valid fingerprints', () => {
    const doc = JSON.parse(read('.well-known/assetlinks.json'));
    assert.ok(Array.isArray(doc) && doc.length === 1);
    assert.deepEqual(doc[0].relation, ['delegate_permission/common.handle_all_urls']);
    assert.equal(doc[0].target.namespace, 'android_app');
    assert.equal(doc[0].target.package_name, 'com.metasysltd.formpilot');
    const r = tool.checkAssetLinks(read('.well-known/assetlinks.json'));
    assert.equal(r.ok, true, r.errors.join('; '));
  });

  test('--check passes on the committed file; --strict fails while placeholders remain', () => {
    const ok = spawnSync(process.execPath, [join(ROOT, 'tools/assetlinks.mjs'), '--check'], { encoding: 'utf8' });
    assert.equal(ok.status, 0, ok.stderr);
    const doc = JSON.parse(read('.well-known/assetlinks.json'));
    if (doc[0].target.sha256_cert_fingerprints.some(tool.isPlaceholder)) {
      const strict = spawnSync(process.execPath, [join(ROOT, 'tools/assetlinks.mjs'), '--check', '--strict'], { encoding: 'utf8' });
      assert.equal(strict.status, 1);
    }
  });

  test('normalizeFingerprint accepts colon, plain and lower-case forms and rejects anything else', () => {
    const fp = 'AB:'.repeat(31) + 'AB';
    assert.equal(tool.normalizeFingerprint(fp), fp);
    assert.equal(tool.normalizeFingerprint('ab'.repeat(32)), fp);
    assert.equal(tool.normalizeFingerprint(' ab:AB'.repeat(16)), fp);
    for (const bad of ['', 'AB:CD', 'ZZ'.repeat(32), 'AB'.repeat(33), null, 42]) assert.equal(tool.normalizeFingerprint(bad), null, String(bad));
  });

  test('checkAssetLinks flags bad JSON, wrong package, wrong relation and bad fingerprints', () => {
    const pkg = 'com.metasysltd.formpilot';
    assert.equal(tool.checkAssetLinks('[{,}]').ok, false);
    assert.equal(tool.checkAssetLinks('{}').ok, false);
    const good = tool.buildAssetLinks(pkg, ['01:'.repeat(31) + '01']);
    assert.equal(tool.checkAssetLinks(good, { strict: true }).ok, true);
    assert.equal(tool.checkAssetLinks(good.replace(pkg, 'com.example.app')).ok, false);
    assert.equal(tool.checkAssetLinks(good.replace('handle_all_urls', 'get_login_creds')).ok, false);
    assert.equal(tool.checkAssetLinks(good.replace('01:01', '01-01')).ok, false);
    assert.doesNotThrow(() => JSON.parse(tool.buildAssetLinks(pkg, [])));
    assert.equal(tool.checkAssetLinks(tool.buildAssetLinks(pkg, []), { strict: true }).ok, false);
  });

  test('writing merges fingerprints, drops placeholders, and --reset starts over', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fp-al-'));
    try {
      const file = join(dir, 'assetlinks.json');
      writeFileSync(file, tool.buildAssetLinks('com.metasysltd.formpilot', []));
      const run = (...args) => spawnSync(process.execPath, [join(ROOT, 'tools/assetlinks.mjs'), '--file', file, ...args], { encoding: 'utf8' });
      const a = 'aa'.repeat(32), b = 'BB:'.repeat(31) + 'BB', c = 'cc'.repeat(32);
      assert.equal(run('--play', a, '--upload', b).status, 0);
      let r = tool.checkAssetLinks(readFileSync(file, 'utf8'), { strict: true });
      assert.equal(r.ok, true, r.errors.join('; '));
      assert.deepEqual(r.fingerprints, [tool.normalizeFingerprint(a), b]);
      assert.equal(run('--play', c).status, 0);
      r = tool.checkAssetLinks(readFileSync(file, 'utf8'));
      assert.equal(r.fingerprints.length, 3);
      assert.equal(run('--remove', a).status, 0);
      assert.equal(tool.checkAssetLinks(readFileSync(file, 'utf8')).fingerprints.length, 2);
      assert.equal(run('--reset', '--play', c).status, 0);
      assert.deepEqual(tool.checkAssetLinks(readFileSync(file, 'utf8')).fingerprints, [tool.normalizeFingerprint(c)]);
      assert.equal(run('--play', 'not-a-fingerprint').status, 1);
      assert.equal(run('--bogus').status, 2);
      assert.equal(run('--check', '--strict').status, 0);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  // A self-signed test certificate; its SHA-256 was computed with `openssl x509 -noout -fingerprint -sha256`.
  const PEM = `-----BEGIN CERTIFICATE-----
MIIC8jCCAdqgAwIBAgIUK/2E31EdQGgfC7FMlnVMI0R+GcEwDQYJKoZIhvcNAQEL
BQAwGTEXMBUGA1UEAwwORm9ybVBpbG90IHRlc3QwHhcNMjYxMjEyMTExNDA1WhcN
MjYxMjEzMTExNDA1WjAZMRcwFQYDVQQDDA5Gb3JtUGlsb3QgdGVzdDCCASIwDQYJ
KoZIhvcNAQEBBQADggEPADCCAQoCggEBAIWY+k3DIJJYotCWkYzskOKeX3kAIxax
86jzB/xqrQduqhBSvBy+ltTx+mhyUcS0pjVEmP7JHTWIerjOQxo5iQAxYhUdu6GB
ADzpKkamZ73slYdgpc1hLkydG4bKO4pyvjJMIdA59p3JrDwOI3wtqwO5yVXedqLF
P2NjaDsO7zJZ0I0avX8UOpZUauOnjMRK+SFiSqorA+BoCtyepFGNv4eT4GZFUIcX
a0OYVt5zjel3Yu6umYJ+Q+zn7G1UsjXgLt83LijYdlyC1AVNMzz50LLQSFT07s+s
f5FQJqeiUFWWvWpYIzMkt4hb1gW1e/eqthtI6imjmIAitLgubqKVhHUCAwEAAaMy
MDAwHQYDVR0OBBYEFArZEgn7cvPm3wJf+dwieoUP0dFxMA8GA1UdEwEB/wQFMAMB
Af8wDQYJKoZIhvcNAQELBQADggEBAILHT268ZSjIgHkBeGG5socWJDoRROYU1sO5
z/YbKbw2H01TqoNAw/s8eqLV9HyWMfzQMLjhLm51qu7d9sY8CZ9c8+kYzSLoK2B/
qwebyHX43u+gjRmGoR/qGPmScuhvNaQIFy7z3erxIFUtf1gSWwNK7aC4Ks62cxMp
qLFuLxzvKU/es/Cs1VK5T5edEdvn5mAR8QG/QLhC9O8DSO8NMnuFNkAJdR8bSSZf
DcypII2RtJNp+kWmJL25EJZDTOB8pEKT8C44tRIAwNxlJiTPN8hs3mGsjjj+2J1b
jUtBQ9RnMo+hnNJtdmIVvpf8qKcwOOImfMKhMngZAQ7/6D026Ig=
-----END CERTIFICATE-----
`;
  const PEM_FP = '93:08:D9:3D:BC:6E:6D:02:D7:84:C3:8A:29:90:21:9D:A5:0C:35:C8:EC:5C:13:9E:10:4A:40:B0:88:8A:C0:BD';

  test('fingerprintFromPem hashes the DER certificate', () => {
    assert.equal(tool.fingerprintFromPem(PEM), PEM_FP);
    assert.equal(tool.fingerprintFromPem('nothing here'), null);
  });

  test('--print-upload runs keytool with the password in an env var, never on the command line', { skip: process.platform === 'win32' }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'fp-kt-'));
    try {
      mkdirSync(join(dir, 'jdk', 'bin'), { recursive: true });
      const log = join(dir, 'args.txt');
      writeFileSync(join(dir, 'cert.pem'), PEM);
      // Fake keytool: records its arguments, needs the password from FP_KEYTOOL_PASS, prints the PEM.
      writeFileSync(join(dir, 'jdk', 'bin', 'keytool'), `#!/bin/sh\necho "$@" > "${log}"\n[ "$FP_KEYTOOL_PASS" = "letters123" ] || { echo "keytool error: wrong password" >&2; exit 1; }\ncat "${join(dir, 'cert.pem')}"\n`);
      chmodSync(join(dir, 'jdk', 'bin', 'keytool'), 0o755);
      const ks = join(dir, 'upload.jks');
      writeFileSync(ks, 'not a real keystore');
      const env = { ...process.env, JAVA_HOME: join(dir, 'jdk'), BUBBLEWRAP_KEYSTORE_PASSWORD: 'letters123' };
      const r = spawnSync(process.execPath, [join(ROOT, 'tools/assetlinks.mjs'), '--print-upload', '--keystore', ks], { encoding: 'utf8', env });
      assert.equal(r.status, 0, r.stderr);
      assert.ok(r.stdout.includes(PEM_FP));
      const args = readFileSync(log, 'utf8');
      assert.ok(!args.includes('letters123'), 'password must not be in argv');
      assert.match(args, /-exportcert -rfc -keystore .*upload\.jks -alias upload -storepass:env FP_KEYTOOL_PASS/);
      const bad = spawnSync(process.execPath, [join(ROOT, 'tools/assetlinks.mjs'), '--print-upload', '--keystore', ks], { encoding: 'utf8', env: { ...env, BUBBLEWRAP_KEYSTORE_PASSWORD: 'wrong' } });
      assert.equal(bad.status, 1);
      assert.match(bad.stderr, /keytool failed/);
      const missing = spawnSync(process.execPath, [join(ROOT, 'tools/assetlinks.mjs'), '--print-upload', '--keystore', join(dir, 'nope.jks')], { encoding: 'utf8', env });
      assert.equal(missing.status, 1);
      assert.match(missing.stderr, /No keystore/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('.vercelignore', () => {
  const lines = read('.vercelignore').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const has = (dir) => lines.some((l) => l.replace(/^\//, '').replace(/\/$/, '') === dir);

  test('keeps the Android project, docs, store copy, tests, tools, markdown and local files off the site', () => {
    for (const d of ['android', 'docs', 'store', 'tests', 'tools', 'dev-server.mjs']) assert.ok(has(d), d);
    assert.ok(lines.includes('*.md'));
    assert.ok(lines.some((l) => /^\/?\.env\*$/.test(l)), '.env* (including .env.example)');
    for (const k of ['*.jks', '*.keystore', '*.aab', '*.apk']) assert.ok(lines.includes(k), k);
  });

  test('never ignores what the server functions need, or the asset links file', () => {
    for (const d of ['api', 'lib', 'db', 'node_modules', '.well-known', 'package.json', 'package-lock.json', 'vercel.json', 'icons']) {
      assert.ok(!has(d), `${d} must stay uploaded`);
    }
    for (const l of lines) {
      assert.ok(!/^\/?(api|lib|db|\.well-known)(\/|$)/.test(l), `rule ${l} would hide server code or asset links`);
      assert.ok(!/^\*\.(js|mjs|json|sql|html|png|css)$/.test(l), `rule ${l} is too broad`);
      assert.ok(!l.startsWith('!') && l !== '/*' && l !== '*', 'no allowlist mode');
    }
  });
});

describe('public legal pages', () => {
  test('delete-account.html: names the app and developer, in-app steps, Play and web cancellation, support email', () => {
    const html = read('delete-account.html');
    assert.match(html, /FormPilot by MetaSys/);
    assert.match(html, /<link rel="stylesheet" href="landing\.css">/);
    assert.match(html, /<link rel="canonical" href="https:\/\/formpilot\.metasysltd\.com\/delete-account">/);
    for (const s of ['Settings', 'Account', 'Delete account', 'Payments and subscriptions', 'Manage billing', 'mailto:support@metasysltd.com', 'What is kept']) assert.ok(html.includes(s), s);
    // static page: the only scripts are the public settings and the small external helper that keeps web prices
    // out of the Android app and the static edition
    assert.ok(!/<script/i.test(html.replace('<script src="config.js"></script>', '').replace('<script src="twa-web-only.js"></script>', '')), 'static page, no other scripts');
    assert.ok(!/\son[a-z]+\s*=/i.test(html), 'no inline handlers');
  });

  test('privacy.html covers DeepSeek, Google Play, AI consent and reports, the reviewer account, and links /delete-account', () => {
    const html = read('privacy.html');
    for (const s of ['DeepSeek', 'Google Play', 'id="ai"', 'href="/delete-account"', 'China', 'Turn off AI', 'Report', 'App review account', 'purchase token', '18']) assert.ok(html.includes(s), s);
    assert.ok(!html.includes('We do not use your data to train AI models.'), 'old absolute AI training claim removed');
    assert.ok(html.includes('mailto:support@metasysltd.com'));
  });

  test('terms.html covers Google Play billing, the AI coach, age 18, and has no web prices', () => {
    const html = read('terms.html');
    for (const s of ['Google Play', 'DeepSeek', 'at least 18', 'not a medical device', 'href="/delete-account"', 'privacy.html#ai']) assert.ok(html.includes(s), s);
    const body = html.replace(/our total liability[^<]+/i, ''); // the liability floor is not a product price
    assert.ok(!/\$\d/.test(body), 'no product prices in the terms (they are shown at checkout or by Google Play)');
  });

  test('welcome.html links the delete account page and explains cancelling in Google Play', () => {
    const html = read('welcome.html');
    assert.ok(html.includes('href="delete-account.html"'));
    assert.ok(html.includes('Payments and subscriptions'));
  });
});

describe('PLAY-LAUNCH.md', () => {
  test('has the products, the push URL, the 12-tester rule and every Play env var', () => {
    const md = read('PLAY-LAUNCH.md');
    for (const s of ['pro_monthly', 'pro_yearly', 'pro_lifetime', 'https://formpilot.metasysltd.com/api/billing/play-rtdn', '12 testers', 'D-U-N-S', 'License testing', 'App integrity',
      'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON', 'PLAY_RTDN_AUDIENCE', 'PLAY_RTDN_SA_EMAIL', 'REVIEWER_EMAIL', 'REVIEWER_CODE', 'DEEPSEEK_API_KEY', 'AI_DAILY_BUDGET_USD',
      'google-play-developer-notifications@system.gserviceaccount.com', 'Token Creator', 'npm run android:assetlinks']) assert.ok(md.includes(s), s);
  });
});
