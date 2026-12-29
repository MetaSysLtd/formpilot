// The site chat on welcome.html (site-chat/): settings, matching, links, and that it stays out of the app.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import config from '../site-chat/chat.config.js';
import { checkConfig, createMatcher } from '../site-chat/match.js';

const at = (f) => new URL(`../${f}`, import.meta.url), read = (f) => readFileSync(at(f), 'utf8');
const match = createMatcher(config.items);
const find = (t) => { const r = match(t); return r.kind === 'answer' ? r.item.id : r.kind; };

// the app's own exercise data, loaded the way index.html does
function exerciseData() {
  const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
  for (const f of ['data.js', 'moves-strength.js', 'moves-upper.js', 'moves-lower.js', 'moves-cardio.js']) vm.runInContext(read(f), ctx, { filename: f });
  return ctx.FP.exercises;
}

describe('site chat', () => {
  test('the settings have no mistakes', () => {
    // links here are relative (the site also runs under /formpilot/); the shared check wants a leading slash
    const rooted = { ...config, items: config.items.map((i) => ({ ...i, links: i.links.map((l) => ({ ...l, href: l.href.replace(/^(\.\/)?/, '/') })) })) };
    assert.deepEqual(checkConfig(rooted), []);
  });

  // how a visitor would really type it: short, sloppy, with typos. At least one for every item.
  const asked = {
    'what is this app': 'what', 'whats this thing for': 'what', 'how much does it cost': 'free', 'is it free': 'free', 'do i have to sign up': 'account', 'can i train at home without equipment': 'no-kit', 'must i join a gym': 'equipment',
    'only calisthenics': 'ways', 'can i just do cardio and nothing else': 'ways', 'i want a bigger chest, extra chest work': 'focus', 'six pack': 'focus', 'i have never trained before': 'beginner', 'do you have videos': 'demos',
    'make a plan for me': 'plan', 'how do i start': 'plan', 'can i edit my plan': 'change-plan', 'is there a rest timer': 'timer', 'can i see my history': 'progress',
    'does it work without wifi': 'offline', 'how do i install it on my iphone': 'install', 'is it on google play': 'app-store', 'i got a new phone': 'new-phone', 'where is my data stored': 'data',
    // chest pain must never open the chest exercises
    'chest pain': 'urgent', 'my chest hurts': 'urgent', 'i feel dizzy': 'urgent', 'cant breathe': 'urgent', 'my heart is racing': 'urgent', 'chest workout': 'focus',
    'something hurts what do i press': 'hurts', 'i have an old injury': 'sore', 'i am pregnant': 'medical', 'can my son use it': 'age', 'over 60': 'age', 'the app does not load': 'help', 'app wont open': 'help', 'no sound': 'help', 'who made this': 'who',
    'can i talk to a human': 'human',
    'what features are in the free version': 'what-free', 'is this a real app or just a website': 'web-app', 'cant find you in the apple store': 'app-store', 'do i need to install updates': 'update',
    'what fitness goals can i pick': 'goals', 'lose weight': 'lose-fat', 'help me loose fat fast': 'lose-fat', 'i want to get bigger': 'muscle', 'i just want to be stronger': 'stronger', 'my posture is awful': 'posture',
    'i cant do a single pull up': 'skill-pullup', 'cant do even one pushup': 'skill-pushup', 'teach me dips': 'skill-dip', 'pistol squats': 'skill-squat',
    'ive got no weights': 'no-kit', 'i only own dumbells': 'dumbbells', 'got some resistence bands': 'bands', 'i bought a door pull up bar': 'pullup-bar', 'never used gym machines': 'machines', 'gym on monday and home on friday, both gym and home': 'mixed-places',
    'how many days a week': 'days', 'is 3 times a week enough': 'days', 'i only have 20 minutes': 'minutes', 'i skipped a day': 'missed', 'want to do something else today': 'today-other', 'are there days off': 'rest-day',
    'is there a warmup': 'warmup', 'do i stretch after': 'cooldown', 'im too tired today': 'checkin', 'my legs are so sore from yesterday': 'very-sore',
    'show me the ready made plans': 'ready-plans', 'got a full body routine': 'plan-fullbody', 'upper lower': 'plan-upperlower', 'a plan gentle on my back': 'plan-back', 'home dumbell plan': 'plan-dumbbell', 'body weight program': 'plan-calisthenics',
    'cardio program please': 'plan-cardio', 'im really stiff, need flexibility': 'plan-mobility', 'i dont like my plan': 'another', 'i want to make my own workout': 'build-own',
    'should i go to failure': 'how-hard', 'how heavy should i go': 'start-weight', 'when do i go heavier': 'add-weight', 'how many reps do i do': 'sets-reps', 'can i skip the rest': 'rest-length', 'should reps be slow': 'tempo',
    'does it save my last weight': 'last-time', 'i typed the wrong weight': 'fix-set', 'will it time my plank': 'hold-timer', 'do you have hiit': 'cardio-timer', 'couch to 5k': 'running', 'cardio in an apartment': 'cardio-home', 'i have a treadmill': 'cardio-machines',
    'let me browse exercises': 'library', 'play the video in slow motion': 'demo-speed', 'did i lose my streak': 'streak', 'can i see workouts from last month': 'history-length',
    'switch to lbs': 'units', 'dark theme': 'dark', 'how to mute it': 'voice', 'send me reminders': 'calendar', 'can i start on monday': 'week-one', 'why is there a weight limit': 'leg-caps', 'how much water should i drink': 'daily',
    'home screen app is empty': 'iphone-moved', 'how to back up': 'backup', 'does import overwrite my stuff': 'import', 'all my workouts disappeared': 'lost', 'delete my data': 'erase', 'do you track me': 'privacy', 'can i pause and finish later': 'pause',
    'i pulled my back': 'back-hurts', 'my knee hurts': 'joint', 'muscles burning is that ok': 'burn', 'when do i go to the doctor': 'see-doctor', 'i have a slipped disk': 'limit-back', 'i have a bad back': 'limit-back', 'bad knees': 'limit-knees',
    'rotator cuff trouble': 'limit-shoulders', 'my wrists hurt in push ups': 'limit-wrists', 'neck is stiff': 'limit-neck',
    'show me how to squat': 'ex-squat', 'my foot is broken': 'medical', 'i cant feel my hand': 'hurts', 'is my push up form ok': 'ex-pushup', 'how long should i plank': 'ex-plank', 'situps': 'ex-crunch', 'whats a deadbug': 'ex-deadbug', 'i wobble when i lunge': 'ex-lunge', 'dumbell deadlift': 'ex-rdl', 'hip bridges': 'ex-bridge',
    'hip thrusts': 'ex-hipthrust', 'one arm rows': 'ex-row', 'lat pull down': 'ex-pulldown', 'facepull': 'ex-facepull', 'bench pressing': 'ex-bench', 'i dont have a bench': 'ex-floorpress', 'overhead press': 'ex-shoulderpress', 'side raises': 'ex-lateral',
    'bicep curls': 'ex-curl', 'tricep workout': 'ex-triceps', 'how deep on leg press': 'ex-legpress', 'better grip': 'ex-farmers', 'hips are tight': 'ex-hipflexor', 'my hamstrings are tight': 'ex-hamstring', 'stretch for my back': 'ex-catcow', 'skip rope': 'ex-rope',
  };
  test('real questions find the right answer', () => {
    const wrong = Object.entries(asked).filter(([t, id]) => find(t) !== id).map(([t, id]) => `${t}: ${find(t)}, not ${id}`);
    assert.deepEqual(wrong, []);
  });

  test('at least 100 answers, and every one is asked for above', () => {
    assert.ok(config.items.length >= 100, String(config.items.length));
    const got = new Set(Object.values(asked));
    assert.deepEqual(config.items.map((i) => i.id).filter((id) => !got.has(id)), []);
  });

  test('questions the site does not answer never get a wrong answer', () => {
    for (const t of ['what is the weather in Dallas', 'asdf qwer', 'who won the match last night', 'pizza near me', 'fix my laptop']) assert.equal(find(t), 'none', t);
    const open = ['do you sell protein powder', 'what should i eat', 'give me a meal plan', 'how many calories in rice', 'does it work with apple watch', 'can i connect my garmin', 'do you have a discount code', 'can i get a refund', 'is there a family plan',
      'can i train with friends', 'can i share my workout on instagram', 'is it in spanish', 'do you support urdu', 'can i hire a trainer', 'do you have an api', 'are you hiring', 'should i take creatine', 'swimming workouts', 'yoga classes near me', 'what is my bmi',
      'how do i become a personal trainer', 'does it count my heart rate', 'can i play music', 'do you have a gym in london', 'which shoes should i buy', 'where can i buy a kettlebell', 'best protein shake', 'does it use strava', 'is there a leaderboard', 'can i be a reseller',
      'can it watch me and correct my form', 'how long till i see results', 'does it use my camera', 'will it work in my country', 'what does deload mean', 'can i talk to my doctor through it', 'how do i use a kettlebell', 'how do i do burpees'];
    const wrong = open.filter((t) => match(t).kind === 'answer').map((t) => `${t}: ${find(t)}`);
    assert.deepEqual(wrong, []);
  });

  test('every item can be reached from a button, and long questions have a short form', () => {
    const next = new Set([...config.start, ...config.items.flatMap((i) => i.next)]);
    assert.deepEqual(config.items.filter((i) => !next.has(i.id) || (i.q.length > 40 && !i.short) || i.a.length >= 420).map((i) => i.id), []);
  });

  test('it speaks as "we": no talk of bots, ready answers or handing over to a person', () => {
    const said = [config.greeting, config.button, config.talk, config.noAnswer, config.contact.text, ...config.items.flatMap((i) => [i.q, i.short || '', i.a, i.cta || '', ...i.links.map((l) => l.label)])];
    for (const t of said) assert.doesNotMatch(t, /\bbot\b|chatbot|automated|ready answer|written in advance|will not guess|won't guess|real person|\bhuman\b|call us/i, t);
  });

  test('every link is relative and goes to something that exists', () => {
    const app = read('app.js'), welcome = read('welcome.html'), exercises = exerciseData();
    for (const { href } of [{ href: config.privacyUrl }, ...config.items.flatMap((i) => i.links)]) {
      const [file, hash] = href.replace(/^\.\//, '').split('#');
      assert.ok(!/^(\/|https?:)/.test(href), href);
      if (file) assert.ok(existsSync(at(file)), href);
      else if (hash?.startsWith('/')) {
        const [, page, id] = hash.split('/');
        assert.ok(app.includes(`'${page}'`), href);
        if (page === 'ex') assert.ok(exercises[id], href);
      }
      else if (hash) assert.ok(welcome.includes(`id="${hash}"`), href);
    }
  });

  test('true in both editions: no Pro, price or billing, and plain dashes only', () => {
    const said = [config.greeting, config.noAnswer, config.contact.text, ...config.items.flatMap((i) => [i.q, i.short || '', i.a, i.cta || '', ...i.links.map((l) => l.label)])];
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
