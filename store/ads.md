# Ads declaration

Where: Play Console > Policy and programs > App content > Ads.

## Answer

**Yes, my app contains ads.**

Why: users without Pro see one small Google AdSense banner on the plan, progress and library screens (never during a workout, a timer, a video demo or the Something hurts flow). Google's ads definition covers display and banner ads served inside the app, not only ad SDKs, so Yes is required. AdSense allows ads inside Trusted Web Activities.

The store listing then shows "Contains ads".

## Rules to keep following

- Ads must not be more mature than the app's content rating.
- No ads that pretend to be part of the app, block it, or appear right before or during a purchase.
- If you change the ad placement, check the Google Play Ads policy again.
- `store/data-safety.md` declares Device or other IDs and approximate location as shared with Google AdSense. Keep both in step.

If ads are ever removed for everyone (for example `adsenseClient` left empty in `config.js` for good), change this answer to No and update Data safety.
