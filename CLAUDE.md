# FormPilot: notes for Claude

## PUSH RULE: once every 2 days (owner, 29 December 2026)

**This replaces every other line in this file about pushing, including "push after every task" and "never leave work unpushed".**

- Commit locally as often as you like. **Push this project at most once every 2 days**, everything together, after all checks pass. One changed word, one fix or one finished task is never a reason to push.
- Sooner only when the owner says in this chat to push now, or to push that particular fix: `PUSH_OK="<his words>" git push origin main`. Never write that without his words and never use `--no-verify`. If the live site is broken, tell him and ask.
- A task is finished when it is committed and checked. Say in one line what is waiting to go out.
- Cloud session: before it ends, keep the work safe with `git push origin HEAD:refs/heads/save/<topic>` and open no pull request. That branch builds nothing. The next session merges any `save/` branch first.
- `scripts/push-guard.sh` refuses a push that comes too soon. Do not remove it or work around it.
- Never commit secrets (.env files, keystores, credentials).

Read `README.md` first. Real people use the live copy at https://metasysltd.github.io/formpilot/, published from `main`:
every push to `main` goes to them.

## Checks

- `npm test` runs everything. `PKR 850.00` vs `PKR 850` in `tests/play.test.mjs` can fail on some computers (Node currency
  data); every other test must pass. Never weaken, skip or delete a test to get there.
- Run `AI_FAKE=1 PORT=5190 node dev-server.mjs` and look at each changed screen at 360x640, 390x844, 412x915 and 768x1024,
  in light and dark, in the server edition and in the static edition (`localStorage 'formpilot.forceStatic' = '1'`).


## Site chat (welcome page only)

- `site-chat/`: `chat.config.js` (questions and answers), `start.js` (loader). Only `welcome.html` loads it: never add it to
  `index.html` or a workout screen. Test: `tests/site-chat.test.mjs`.
- `match.js`, `site-chat.js` and the two `.d.ts` files are shared by all MetaSys sites. Change them only in the metasys-brain
  repo, `tools/site-chat`, then copy with `sync.mjs`. Never edit them here.
- Answers must match the welcome page, the Help page and the terms, stay true in both editions (no Pro, prices or billing)
  and give no health advice beyond the site's own words. Exercise facts come from `data.js` and `moves-*.js`: change an
  exercise there, then check its answer here.
- Keep at least 100 answers. Each one answers first, then leads to opening the app. Speak as "we": no line about bots,
  ready answers or handing over to a person. Every new item needs a real visitor phrasing in the test.

## Do not break

- `newHomeLive` in `config.js` stays `false` until the server is online (README, "Web address and going live"). After
  changing it, run `npm run site:url`.
- Relative links only: the site runs under `/formpilot/` on GitHub Pages and at the root on Vercel.
- The inline script in `index.html` is allowed by its sha256 in `vercel.json`. Editing it means updating the hash.
- Changed a file that `sw.js` caches? Raise the `CACHE` version. New app file? Add it to `ASSETS`.
- Inside the Android app, never show web prices or Stripe (`data-web-only`, `data-app-only`, `play.js`).
- Prices, plans, safety limits, storage keys and the manifest `id` stay as they are.
- Main app screens changed? Retake `img/` with `tools/site-shots.mjs`.
- Visible text: plain words, no em dashes, no emoji, "MetaSys Solutions LLC" in full in legal text, nothing invented
  (users, reviews, results), health wording cautious.
- Never commit secrets.
