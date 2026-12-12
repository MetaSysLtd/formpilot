# Design brief: FormPilot logo and first-run screens

Paste everything below the line into Claude Design.

---

Design a logo and the first-run (welcome and onboarding) screens for **FormPilot**, a phone app that works as a personal gym trainer. It is made by MetaSys.

**What the app does:** it opens on today's workout (warm-up, exercises, cardio, cool-down). Every exercise has a real video demo plus a side-angle view with joint angles. You log sets, it times your rests, and a voice coach counts the tempo. A big red "Something hurts" button is always on screen. It is built for beginners and for people with a lower back or neck history, so it feels safe and calm, never hard-core. Paid users get an AI coach.

**Who it's for:** adults aged 25 to 45 who are new to the gym or coming back after an injury. They want to be told exactly what to do, and they want to feel safe doing it.

**Feel:** premium, calm, confident. Think of a good physio crossed with a modern fitness app. Avoid gym-bro aggression, cartoon emoji, neon overload and stock-photo clichés.

**Most important rule: much less text and no clutter.** The current app has too much text and too many boxes on every screen. Rules for every screen:
- One main job per screen and one primary button.
- A headline of 6 words or fewer, and at most one short line under it.
- No paragraphs. If something needs explaining, put it behind an "i" tap or a "More" link.
- At most 3 items in any list, and no stacked coloured boxes. Use plenty of empty space.
- Icons and visuals instead of words wherever they say the same thing.
- Safety notes are small and quiet, not loud warning boxes.

**Brand colours (keep these):**
- Dark theme (default): page #0F1418, cards #1F272D, text #F5F8F9, muted #A6AFB5
- Accent: teal gradient #17B4CC to #2DD4BF. Energy accent (sparingly): orange #E8952A
- Light theme: page #EDF1F3, cards #FFFFFF, text #0E2230, accent #0B7285
- Safety red for the "Something hurts" button only

**Type:** a clean geometric sans for headings (for example Inter Display, Manrope or SF Pro Display), with tight letter spacing on headings and plain body text. No emoji anywhere in the UI.

## 1. Logo
- A simple mark plus the wordmark "FormPilot", with a small "by MetaSys" line.
- Idea to explore: good form plus guidance. For example, a figure in a perfect squat whose spine line becomes a pilot's heading arrow, or a dumbbell merged with a compass needle. Give 3 directions and pick the strongest.
- It must read clearly at 48 px as an app icon on a dark rounded square, and as a maskable Android icon (keep the safe zone in the centre 80%).
- Deliver: the mark alone, mark plus wordmark (horizontal), the app icon at 512 and 192 px, the Apple touch icon at 180 px, and a monochrome version. SVG preferred.

## 2. Welcome screen (the very first screen)
It replaces a plain pop-up with an emoji. Make it a full-screen, beautiful first impression on a 390 x 844 phone:
- Logo at the top, then a strong headline, for example "Train safely. Get stronger." The subline: "Your pocket personal trainer, built around protecting your back and neck."
- 3 short benefit rows with simple line icons: Today's workout, ready when you are. Real video demos for every move. Pain button and gentle ramp-up for safety.
- A calm "Not medical advice" note: a small, readable line, not a loud red box.
- Primary button: "Get started". Secondary text link: "I already use FormPilot, bring my workouts".
- An "Add to Home Screen" hint only for iPhone Safari users. Show it after onboarding as a small bottom sheet with the Share icon, not on the first screen.

## 3. Onboarding quiz (5 short steps, one question per screen, progress dots at the top)
1. Your goal: get stronger, lose fat, move better or general fitness
2. Experience: new, some or regular
3. Days per week: 2, 3, 4, 5 or 6
4. Anything to protect: lower back, neck, knees, shoulders, or none (multi-select)
5. When does week 1 start: this week, next Monday or last week

Use big tappable cards, not dropdowns. End on a "Your plan is ready" screen that previews today's workout, with one "Start training" button.

## 4. Today screen (the main screen) and the exercise screen, decluttered
Today screen: show only the day name and week, one big "Start workout" card with the exercise count and minutes, and then the exercise list as clean rows (name, sets x reps, a small thumbnail). Move check-ins, tips and coach prompts into one small row or a sheet, not a stack of cards.

Exercise screen: the video at the top, then sets x reps and the weight, then one "Log set" button. Form tips should be 3 short bullets at most, with the rest behind "More".

## 5. Deliver
- Dark and light versions of every screen.
- Spacing, radius and shadow tokens so a developer can build it in plain HTML and CSS (no framework).
- Keep text short and plain. No em dashes. Every tap target at least 44 px.
