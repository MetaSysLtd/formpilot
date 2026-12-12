#!/usr/bin/env node
// Digital Asset Links helper for the FormPilot Android app (Trusted Web Activity).
//
// Chrome opens the site full screen (no URL bar) only when /.well-known/assetlinks.json lists the
// SHA-256 fingerprint of the key that signed the installed app. With Play App Signing that is every
// key Play Console shows under Test and release > Setup > App integrity > App signing, plus your own
// upload key (for builds you install yourself).
//
//   npm run android:fingerprint                         print the upload key SHA-256 (asks for its password)
//   npm run android:assetlinks -- --play <SHA256> [--play <SHA256> ...] [--upload <SHA256>]
//   npm run android:assetlinks -- --upload-from-keystore  add the upload key read from the keystore
//   npm run android:assetlinks -- --check [--strict]    validate the file (--strict: no placeholders allowed)
//   npm run android:assetlinks -- --help
//
// No dependencies. Never prints or stores a password. The keystore never leaves ~/.formpilot-keys/.
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ASSETLINKS_PATH = join(ROOT, '.well-known', 'assetlinks.json');
export const TWA_MANIFEST_PATH = join(ROOT, 'android', 'twa-manifest.json');
export const DEFAULT_PACKAGE = 'com.metasysltd.formpilot';
export const DEFAULT_KEYSTORE = join(homedir(), '.formpilot-keys', 'upload.jks');
export const DEFAULT_ALIAS = 'upload';
export const RELATION = 'delegate_permission/common.handle_all_urls';
export const PLACEHOLDERS = ['REPLACE_WITH_PLAY_APP_SIGNING_SHA256', 'REPLACE_WITH_UPLOAD_KEY_SHA256'];
const FP_RE = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

/** 'aa:bb..' or 64 hex chars (any case, colons or spaces optional) -> 'AA:BB:...'; null when not a SHA-256. */
export function normalizeFingerprint(input) {
  if (typeof input !== 'string') return null;
  const hex = input.trim().replace(/[\s:]/g, '').toUpperCase();
  if (!/^[0-9A-F]{64}$/.test(hex)) return null;
  const out = hex.match(/.{2}/g).join(':');
  return FP_RE.test(out) ? out : null;
}

export function isPlaceholder(v) {
  return typeof v === 'string' && /^REPLACE_WITH_[A-Z0-9_]+$/.test(v);
}

/** The package id from android/twa-manifest.json, falling back to the default. */
export function packageId(manifestPath = TWA_MANIFEST_PATH) {
  try {
    const id = JSON.parse(readFileSync(manifestPath, 'utf8')).packageId;
    if (typeof id === 'string' && /^[a-zA-Z][\w]*(\.[a-zA-Z][\w]*)+$/.test(id)) return id;
  } catch { /* fall through */ }
  return DEFAULT_PACKAGE;
}

/** Builds the exact JSON text Chrome expects (no trailing commas, one statement). */
export function buildAssetLinks(pkg, fingerprints) {
  const list = fingerprints.length ? fingerprints : PLACEHOLDERS;
  const doc = [{ relation: [RELATION], target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: list } }];
  return JSON.stringify(doc, null, 2) + '\n';
}

/**
 * Validates assetlinks.json text. Returns { ok, errors, warnings, fingerprints, placeholders }.
 * Placeholders are a warning (the file is a valid template); with strict they are an error.
 */
export function checkAssetLinks(text, { pkg = DEFAULT_PACKAGE, strict = false } = {}) {
  const errors = [];
  const warnings = [];
  let doc;
  try { doc = JSON.parse(text); } catch (e) { return { ok: false, errors: [`Not valid JSON: ${e.message}`], warnings, fingerprints: [], placeholders: [] }; }
  if (!Array.isArray(doc) || doc.length === 0) return { ok: false, errors: ['The file must be a JSON array with one statement.'], warnings, fingerprints: [], placeholders: [] };
  const fingerprints = [];
  const placeholders = [];
  doc.forEach((st, i) => {
    const at = `statement ${i + 1}`;
    if (!st || typeof st !== 'object') { errors.push(`${at} is not an object.`); return; }
    if (!Array.isArray(st.relation) || !st.relation.includes(RELATION)) errors.push(`${at}: relation must include "${RELATION}".`);
    const t = st.target || {};
    if (t.namespace !== 'android_app') errors.push(`${at}: target.namespace must be "android_app".`);
    if (t.package_name !== pkg) errors.push(`${at}: target.package_name must be "${pkg}" (found ${JSON.stringify(t.package_name)}).`);
    const list = t.sha256_cert_fingerprints;
    if (!Array.isArray(list) || list.length === 0) { errors.push(`${at}: sha256_cert_fingerprints must be a non-empty array.`); return; }
    for (const v of list) {
      if (isPlaceholder(v)) placeholders.push(v);
      else if (typeof v === 'string' && FP_RE.test(v)) fingerprints.push(v);
      else errors.push(`${at}: ${JSON.stringify(v)} is not a SHA-256 fingerprint like AA:BB:...:FF (32 pairs, upper case).`);
    }
  });
  if (new Set(fingerprints).size !== fingerprints.length) warnings.push('A fingerprint is listed twice.');
  if (placeholders.length) {
    const msg = `Placeholders still in the file: ${placeholders.join(', ')}. The Android app will show a URL bar until real fingerprints replace them.`;
    if (strict) errors.push(msg); else warnings.push(msg);
  }
  return { ok: errors.length === 0, errors, warnings, fingerprints, placeholders };
}

/** Merges new fingerprints into the existing file's real ones (placeholders dropped). */
export function mergeFingerprints(existing, added, removed = []) {
  const drop = new Set(removed);
  const out = [];
  for (const v of [...existing, ...added]) if (!drop.has(v) && !out.includes(v)) out.push(v);
  return out;
}

/** SHA-256 of the certificate in a PEM text (what keytool -exportcert -rfc prints). */
export function fingerprintFromPem(pem) {
  const m = /-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/.exec(pem || '');
  if (!m) return null;
  const der = Buffer.from(m[1].replace(/\s+/g, ''), 'base64');
  if (!der.length) return null;
  return normalizeFingerprint(createHash('sha256').update(der).digest('hex'));
}

function findKeytool() {
  const candidates = [];
  if (process.env.JAVA_HOME) candidates.push(join(process.env.JAVA_HOME, 'bin', 'keytool'));
  const bw = join(homedir(), '.bubblewrap', 'jdk');
  if (existsSync(bw)) {
    for (const d of readdirSync(bw)) {
      candidates.push(join(bw, d, 'Contents', 'Home', 'bin', 'keytool')); // macOS layout
      candidates.push(join(bw, d, 'bin', 'keytool'));                     // Linux layout
    }
  }
  for (const c of candidates) if (existsSync(c)) return c;
  return 'keytool'; // from PATH
}

async function askHidden(question) {
  if (!process.stdin.isTTY) return '';
  process.stdout.write(question);
  return new Promise((resolve) => {
    let s = '';
    const { stdin } = process;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (ch) => {
      if (ch === '\r' || ch === '\n' || ch === '\u0004') { stdin.setRawMode(false); stdin.pause(); stdin.off('data', onData); process.stdout.write('\n'); resolve(s); }
      else if (ch === '\u0003') { stdin.setRawMode(false); process.stdout.write('\n'); process.exit(130); }
      else if (ch === '\u007f' || ch === '\b') s = s.slice(0, -1);
      else s += ch;
    };
    stdin.on('data', onData);
  });
}

/** Reads the upload key certificate with keytool and returns its SHA-256. The password goes through an env var, never argv. */
export async function uploadFingerprint({ keystore = DEFAULT_KEYSTORE, alias = DEFAULT_ALIAS } = {}) {
  if (!existsSync(keystore)) throw new Error(`No keystore at ${keystore}. Create it first (android/BUILD.md, step 2).`);
  let pass = process.env.BUBBLEWRAP_KEYSTORE_PASSWORD || '';
  if (!pass) pass = await askHidden(`Password for ${keystore}: `);
  if (!pass) throw new Error('No password given. Set BUBBLEWRAP_KEYSTORE_PASSWORD or run this in a terminal.');
  const r = spawnSync(findKeytool(), ['-exportcert', '-rfc', '-keystore', keystore, '-alias', alias, '-storepass:env', 'FP_KEYTOOL_PASS'], {
    env: { ...process.env, FP_KEYTOOL_PASS: pass }, encoding: 'utf8',
  });
  if (r.error) throw new Error(`Could not run keytool (${r.error.code || r.error.message}). Run "bubblewrap doctor" first, or set JAVA_HOME.`);
  if (r.status !== 0) throw new Error(`keytool failed: ${(r.stderr || r.stdout || '').trim().split('\n')[0] || 'unknown error'} (wrong password or alias?)`);
  const fp = fingerprintFromPem(r.stdout);
  if (!fp) throw new Error('keytool did not print a certificate.');
  return fp;
}

export function parseArgs(argv) {
  const o = { play: [], upload: [], remove: [], check: false, strict: false, reset: false, printUpload: false, uploadFromKeystore: false, help: false, keystore: DEFAULT_KEYSTORE, alias: DEFAULT_ALIAS, file: ASSETLINKS_PATH, bad: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const eq = a.indexOf('=');
    const name = a.startsWith('--') && eq > 0 ? a.slice(0, eq) : a;
    const val = () => (a.startsWith('--') && eq > 0 ? a.slice(eq + 1) : argv[++i]);
    switch (name) {
      case '--play': o.play.push(val()); break;
      case '--upload': o.upload.push(val()); break;
      case '--remove': o.remove.push(val()); break;
      case '--keystore': o.keystore = val(); break;
      case '--alias': o.alias = val(); break;
      case '--file': o.file = val(); break;
      case '--check': o.check = true; break;
      case '--strict': o.strict = true; break;
      case '--reset': o.reset = true; break;
      case '--print-upload': o.printUpload = true; break;
      case '--upload-from-keystore': o.uploadFromKeystore = true; break;
      case '-h': case '--help': o.help = true; break;
      default: o.bad.push(a);
    }
  }
  return o;
}

const HELP = `FormPilot asset links helper

  --print-upload             print the SHA-256 of the upload key (${DEFAULT_KEYSTORE})
  --play <SHA256>            add a Play App Signing fingerprint (repeat for each key Play Console shows)
  --upload <SHA256>          add the upload key fingerprint
  --upload-from-keystore     read the upload key fingerprint from the keystore and add it
  --remove <SHA256>          remove a fingerprint
  --reset                    start from an empty list instead of keeping the fingerprints already in the file
  --check [--strict]         validate .well-known/assetlinks.json (--strict also fails on placeholders)
  --keystore <path>          keystore to read (default ${DEFAULT_KEYSTORE})
  --alias <name>             key alias (default ${DEFAULT_ALIAS})
  --file <path>              file to check or write (default .well-known/assetlinks.json)

Fingerprints look like AA:BB:...:FF (32 pairs). Lower case and missing colons are fixed for you.
Password: set BUBBLEWRAP_KEYSTORE_PASSWORD, or type it when asked (it is never shown or saved).`;

export async function main(argv = process.argv.slice(2), out = console) {
  const o = parseArgs(argv);
  if (o.help) { out.log(HELP); return 0; }
  if (o.bad.length) { out.error(`Unknown option: ${o.bad.join(' ')}\n\n${HELP}`); return 2; }
  const pkg = packageId();

  if (o.printUpload) {
    const fp = await uploadFingerprint(o);
    out.log(`Upload key SHA-256 (${o.alias}):\n${fp}\n\nAdd it with: npm run android:assetlinks -- --upload ${fp}`);
    return 0;
  }

  if (o.check) {
    if (!existsSync(o.file)) { out.error(`Missing ${o.file}`); return 1; }
    const r = checkAssetLinks(readFileSync(o.file, 'utf8'), { pkg, strict: o.strict });
    for (const w of r.warnings) out.log(`Warning: ${w}`);
    for (const e of r.errors) out.error(`Error: ${e}`);
    if (r.ok) out.log(`OK: ${o.file} is valid for ${pkg} (${r.fingerprints.length} fingerprint${r.fingerprints.length === 1 ? '' : 's'}).`);
    return r.ok ? 0 : 1;
  }

  const added = [];
  const invalid = [];
  for (const v of [...o.play, ...o.upload]) { const fp = normalizeFingerprint(v); if (fp) added.push(fp); else invalid.push(v); }
  const removed = o.remove.map((v) => normalizeFingerprint(v) || v);
  if (invalid.length) { out.error(`Not a SHA-256 fingerprint: ${invalid.map((v) => JSON.stringify(v)).join(', ')}. Expected 32 pairs like AA:BB:...:FF.`); return 1; }
  if (o.uploadFromKeystore) added.push(await uploadFingerprint(o));
  if (!added.length && !removed.length && !o.reset) { out.log(HELP); return 2; }

  let existing = [];
  if (!o.reset && existsSync(o.file)) {
    const r = checkAssetLinks(readFileSync(o.file, 'utf8'), { pkg });
    existing = r.fingerprints;
  }
  const list = mergeFingerprints(existing, added, removed);
  mkdirSync(dirname(o.file), { recursive: true });
  writeFileSync(o.file, buildAssetLinks(pkg, list));
  out.log(`Wrote ${o.file} with ${list.length} fingerprint${list.length === 1 ? '' : 's'}${list.length ? '' : ' (placeholders only)'}:`);
  for (const fp of list) out.log(`  ${fp}`);
  out.log('Deploy the website, then check: curl -i https://formpilot.metasysltd.com/.well-known/assetlinks.json');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then((code) => { process.exitCode = code; }, (e) => { console.error(`Error: ${e.message}`); process.exitCode = 1; });
}
