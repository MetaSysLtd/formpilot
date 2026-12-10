# FormPilot

A phone-installable personal trainer (PWA). Opens on today's workout, shows animated form demos with joint-angle guides and tempo, logs sets, runs rest timers, tracks progress, and works offline. No backend, no login — all data stays on the phone.

- `data.js` — every exercise, day, warm-up, cool-down, animation pose, rotation and suggestion in one structure. Edit here.
- `anim.js` — animation engine (pose data → shaded mannequin SVG with angle guides).
- `app.js` — screens, logging, safety rules, progress, settings.
- `sw.js` + `manifest.webmanifest` — offline + install.

Run locally: `python3 -m http.server 5173` then open http://localhost:5173.

Install on iPhone: open the live link in Safari → Share → Add to Home Screen.

Not medical advice.
