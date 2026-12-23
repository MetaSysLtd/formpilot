# FormPilot: notes for Claude

Read `README.md` first. Real people use the live copy at https://metasysltd.github.io/formpilot/, published from `main`:
every push to `main` goes to them.

## Checks

- `npm test` runs everything. `PKR 850.00` vs `PKR 850` in `tests/play.test.mjs` can fail on some computers (Node currency
  data); every other test must pass. Never weaken, skip or delete a test to get there.
- Run `AI_FAKE=1 PORT=5190 node dev-server.mjs` and look at each changed screen at 360x640, 390x844, 412x915 and 768x1024,
  in light and dark, in the server edition and in the static edition (`localStorage 'formpilot.forceStatic' = '1'`).

## Push once

Commit locally as you go. Push one time, at the end, when the checks pass. Never push again and again for small fixes.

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
