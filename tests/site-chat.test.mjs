// The ready-answer site chat on welcome.html (site-chat/): settings, matching, links, and that it stays out of the app.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import config from '../site-chat/chat.config.js';
import { checkConfig, createMatcher } from '../site-chat/match.js';

const at = (f) => new URL(`../${f}`, import.meta.url), read = (f) => readFileSync(at(f), 'utf8');
const match = createMatcher(config.items);
const find = (t) => { const r = match(t); return r.kind === 'answer' ? r.item.id : r.kind; };

describe('site chat', () => {
  test('the settings have no mistakes', () => {
    // links here are relative (the site also runs under /formpilot/); the shared check wants a leading slash
    const rooted = { ...config, items: config.items.map((i) => ({ ...i, links: i.links.map((l) => ({ ...l, href: l.href.replace(/^(\.\/)?/, '/') })) })) };
    assert.deepEqual(checkConfig(rooted), []);
  });

  test('real questions find the right answer', () => {
    const asked = {
      'what is this app': 'what', 'how much does it cost': 'free', 'do i have to sign up': 'account', 'can i train at home without equipment': 'equipment',
      'only calisthenics': 'ways', 'how do i lose belly fat': 'focus', 'i have never trained before': 'beginner', 'do you have videos': 'demos',
      'how many days a week': 'plan', 'can i edit my plan': 'change-plan', 'is there a rest timer': 'timer', 'can i see my history': 'progress',
      'does it work without wifi': 'offline', 'how do i install it on my iphone': 'install', 'is it on google play': 'install', 'my knee hurts': 'hurts',
      'i have a bad back': 'sore', 'i am pregnant': 'medical', 'where is my data stored': 'data', 'i got a new phone': 'new-phone',
      'can my son use it': 'age', 'the app does not load': 'help', 'who made this': 'who', 'can i talk to a human': 'human',
      // chest pain must never open the chest exercises
      'chest pain': 'urgent', 'my chest hurts': 'urgent', 'i feel dizzy': 'urgent', 'cant breathe': 'urgent', 'my heart is racing': 'urgent', 'chest workout': 'focus',
      'how do i start': 'plan', 'lose weight': 'plan', 'app wont open': 'help', 'no sound': 'help', 'is it free': 'free', 'delete my data': 'data', 'over 60': 'age',
    };
    for (const [t, id] of Object.entries(asked)) assert.equal(find(t), id, t);
  });

  test('unrelated questions get no answer', () => {
    for (const t of ['what is the weather in Dallas', 'asdf qwer', 'who won the match last night', 'pizza near me', 'fix my laptop']) assert.equal(find(t), 'none', t);
  });

  test('every link is relative and goes to something that exists', () => {
    const app = read('app.js'), welcome = read('welcome.html');
    for (const { href } of [{ href: config.privacyUrl }, ...config.items.flatMap((i) => i.links)]) {
      const [file, hash] = href.replace(/^\.\//, '').split('#');
      assert.ok(!/^(\/|https?:)/.test(href), href);
      if (file) assert.ok(existsSync(at(file)), href);
      else if (hash?.startsWith('/')) assert.ok(app.includes(`'${hash.slice(1)}'`), href);
      else if (hash) assert.ok(welcome.includes(`id="${hash}"`), href);
    }
  });

  test('true in both editions: no Pro, price or billing, and plain dashes only', () => {
    const said = [config.greeting, config.noAnswer, config.contact.text, ...config.items.flatMap((i) => [i.q, i.short || '', i.a, ...i.links.map((l) => l.label)])];
    for (const s of said) { assert.doesNotMatch(s, /\bPro\b|\$\s?\d|billing|subscri|trial|\bAI\b/, s); assert.doesNotMatch(s, /[—–]/, s); }
  });

  test('numbers and safety wording are the site\'s own', () => {
    const welcome = read('welcome.html'), a = (id) => config.items.find((i) => i.id === id).a;
    const [, all, video, drawn] = welcome.match(/All (\d+) exercises come with a demo[^.]*\. (\d+) have a video, the other (\d+)/);
    assert.ok(a('demos').includes(`All ${all} `) && a('demos').includes(`${video} have a video`) && a('demos').includes(`${drawn} have a clear`));
    assert.ok(welcome.includes('sharp pain, numbness or tingling') && a('hurts').includes('sharp pain, numbness or tingling'));
    assert.ok(read('terms.html').includes('a heart, lung or blood pressure condition') && a('medical').includes('a heart, lung or blood pressure condition'));
    for (const s of read('app.js').match(/const URGENT = \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)) assert.ok(a('urgent').includes(s[1]), s[1]);
    assert.ok(read('support.js').includes(config.contact.href), 'the same email link as the Help page');
  });

  test('only the welcome page loads it, never the app, and it is saved for offline use', () => {
    for (const f of readdirSync(at('.')).filter((f) => f.endsWith('.html'))) assert.equal(read(f).includes('site-chat/'), f === 'welcome.html', f);
    for (const f of ['start.js', 'chat.config.js', 'site-chat.js', 'match.js']) assert.ok(read('sw.js').includes(`'./site-chat/${f}'`), f);
  });
});
