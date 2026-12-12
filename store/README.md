# Google Play store package

Everything to copy into Play Console for the FormPilot Android app. `PLAY-LAUNCH.md` (repo root) says when to use each file. This folder is never published on the website (`.vercelignore`).

| File | Use it for |
|---|---|
| `listing.md` | App name, short and full description, release notes, category and contact details |
| `feature-graphic.html` | The 1024 x 500 feature graphic (open it and screenshot it) |
| `screenshot-plan.md` | The 6 phone screenshots: routes, states and alt text |
| `data-safety.md` | The Data safety form |
| `health-declaration.md` | The Health apps declaration (Activity and Fitness, Nutrition and Weight Management) |
| `content-rating.md` | The IARC content rating questionnaire |
| `target-audience.md` | Target audience (18 and over, Restrict Minor Access) |
| `ads.md` | The Ads declaration (Yes) |
| `app-access.md` | Sign-in details for Google's reviewers |

## The other App content answers

Play Console > Policy and programs > App content. Each item must show a green tick before you can publish.

| Item | Answer |
|---|---|
| Privacy policy | `https://formpilot.metasysltd.com/privacy` |
| App access | See `app-access.md` |
| Ads | Yes, see `ads.md` |
| Content rating | See `content-rating.md` |
| Target audience and content | 18 and over only, see `target-audience.md` |
| Data safety | See `data-safety.md` |
| Health apps | Activity and Fitness, Nutrition and Weight Management, see `health-declaration.md` |
| Financial features | "My app doesn't provide any financial features" (selling Pro is not a financial feature) |
| Government apps | No |
| News apps | No |
| Advertising ID | **No**, the app does not use the Android advertising ID. The Android shell has no ads SDK; the web ads inside it use Google's web cookies, which are declared in Data safety. |
| COVID-19 contact tracing and status apps | My app is not a publicly available COVID-19 contact tracing or status app |
| Account deletion (inside Data safety) | `https://formpilot.metasysltd.com/delete-account`, plus Settings > Account > Delete account in the app |

## Words to keep out of the listing

No prices or sale text, no "free", no "best", "#1", "top" or other rankings, no "no ads", no emojis, no comparisons with other apps, no testimonials. `tests/store.test.mjs` checks the listing text for these.
