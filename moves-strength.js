/* FormPilot: dumbbell and band moves for home, no bench needed. Loads after data.js and adds to window.FP.
   Same format as data.js: 300x300 box, y grows downward, ground at y=249, angles 0 down, 90 forward, 180 up. */
(function () {
  const FP = typeof window !== 'undefined' && window.FP;
  if (!FP || !FP.exercises) return;

  const G = 249; // ground
  const ground = { k: 'line', a: [10, G], b: [290, G], w: 2, o: 0.35 };
  const door = { k: 'rect', x: 236, y: 20, w: 12, h: 229, r: 2, o: 0.6 };
  const doorBehind = { k: 'rect', x: 48, y: 20, w: 12, h: 229, r: 2, o: 0.6 };
  const mat = { k: 'rect', x: 106, y: 82, w: 88, h: 164, r: 8, o: 0.6 }; // floor mat, seen from above
  const db = { k: 'db', j: 'hand' }, dbFar = { k: 'db', j: 'hand2' };
  const chair = [
    { k: 'rect', x: 190, y: 202, w: 46, h: 7, r: 3, o: 0.9 },
    { k: 'line', a: [196, 209], b: [196, G], w: 4, o: 0.8 },
    { k: 'line', a: [232, 146], b: [232, G], w: 4, o: 0.8 },
  ];

  // ---------- shared poses ----------
  const STAND = { hip: [150, 152], tr: 180, th: 0, sh: 0, th2: 0, sh2: 0 };
  const STAGGER = { ...STAND, th: 14, sh: 6, th2: -12, sh2: -12, ft: 90 };
  // on the back, head to the left, knees bent, feet flat
  const LIE = { hip: [162, 238], tr: 270, nk: 270, foot: [214, 246], foot2: [210, 246], kb: 1, kb2: 1, ft: 90, ft2: 90 };
  // the same position seen from above (front skeleton, legs shortened because the knees point at you)
  const ABOVE = { py: 192, tl: 64, kn: [7, 24], an: [9, 46] };
  const FRONT_LEGS = { kn: [3, 48], an: [5, 94] };

  // ---------- animations ----------
  const A = {
    floor_press: {
      side: {
        scene: [ground, dbFar, db],
        frames: [
          { ...LIE, elbow: [116, 242], hand: [115, 208] },
          { ...LIE, elbow: [97, 201], hand: [96, 167] },
        ],
        labels: ['PRESS', 'HOLD', 'LOWER', ''],
        hot: ['chest', 'triceps'],
        guides: [{ t: 'angle', j: 'elbow', target: 90, tol: 20, label: 'elbows rest softly on the floor' }, { t: 'path', j: 'hand', label: 'press over the chest' }],
      },
    },

    floor_fly: {
      front: {
        scene: [mat, dbFar, db],
        frames: [
          { ...ABOVE, el: [36, 6], hd: [64, -4] },
          { ...ABOVE, el: [14, 13], hd: [-16, 14] },
        ],
        labels: ['HUG', 'SQUEEZE', 'OPEN', ''],
        hot: ['chest'],
        guides: [{ t: 'text', label: 'seen from above, elbows soft' }],
      },
    },

    squeeze_press: {
      side: {
        scene: [ground, dbFar, db],
        frames: [
          { ...LIE, elbow: [126, 238], hand: [108, 212] },
          { ...LIE, elbow: [98, 201], hand: [97, 167] },
        ],
        labels: ['PRESS', 'SQUEEZE', 'LOWER', ''],
        hot: ['chest', 'triceps'],
        guides: [{ t: 'path', j: 'hand', label: 'straight up from the chest' }, { t: 'text', label: 'push the dumbbells together' }],
      },
      front: {
        scene: [mat, dbFar, db],
        frames: [
          { ...ABOVE, el: [14, 32], hd: [-19, 24] },
          { ...ABOVE, el: [-2, 16], hd: [-19, 14] },
        ],
        labels: ['PRESS', 'SQUEEZE', 'LOWER', ''],
        hot: ['chest'],
        guides: [{ t: 'text', label: 'seen from above, always touching' }],
      },
    },

    one_arm_row: {
      side: {
        scene: [ground, ...chair, db],
        frames: [
          { hip: [112, 160], tr: 108, foot: [86, 246], foot2: [140, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, ua: 2, fa: 0, hand2: [198, 198], eb2: -1 },
          { hip: [112, 160], tr: 108, foot: [86, 246], foot2: [140, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, ua: -108, fa: 4, hand2: [198, 198], eb2: -1 },
        ],
        labels: ['PULL', 'SQUEEZE', 'LOWER', ''],
        hot: ['upperBack', 'lats'],
        guides: [{ t: 'spine', label: 'back long and flat' }, { t: 'path', j: 'hand', label: 'elbow goes back to your hip' }],
      },
    },

    bent_reverse_fly: {
      side: {
        scene: [ground, dbFar, db],
        frames: [
          { hip: [122, 160], tr: 114, foot: [150, 246], foot2: [146, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, elbow: [188, 168], hand: [186, 201] },
          { hip: [122, 160], tr: 114, foot: [150, 246], foot2: [146, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, elbow: [182, 134], hand: [176, 126] },
        ],
        labels: ['OPEN', 'SQUEEZE', 'LOWER', ''],
        hot: ['rearDelts', 'upperBack'],
        guides: [{ t: 'spine', label: 'hips back, flat back' }],
      },
      front: {
        scene: [ground, dbFar, db],
        frames: [
          { py: 162, tl: 26, el: [3, 34], hd: [0, 66], kn: [5, 42], an: [7, 84] },
          { py: 162, tl: 26, el: [37, 4], hd: [69, 4], kn: [5, 42], an: [7, 84] },
        ],
        labels: ['OPEN', 'SQUEEZE', 'LOWER', ''],
        hot: ['rearDelts'],
        guides: [{ t: 'text', label: 'leaning toward you, arms out wide' }],
      },
    },

    half_kneeling_press: {
      side: {
        scene: [ground, db],
        frames: [
          { hip: [146, 196], tr: 180, th: 0, sh: -90, ft: -90, foot2: [194, 246], kb2: 1, hand: [166, 118], eb: -1, hand2: [176, 186], eb2: -1 },
          { hip: [146, 196], tr: 180, th: 0, sh: -90, ft: -90, foot2: [194, 246], kb2: 1, hand: [150, 56], eb: -1, hand2: [176, 186], eb2: -1 },
        ],
        labels: ['PRESS', 'HOLD', 'LOWER', ''],
        hot: ['delts', 'triceps'],
        guides: [{ t: 'spine' }, { t: 'path', j: 'hand', label: 'straight up beside the ear' }],
      },
    },

    db_rdl: {
      side: {
        scene: [ground, dbFar, db],
        frames: [
          { hip: [150, 153], tr: 180, foot: [150, 246], foot2: [146, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, hand: [162, 153], eb: -1 },
          { hip: [116, 162], tr: 114, foot: [150, 246], foot2: [146, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, hand: [168, 204], eb: -1 },
        ],
        labels: ['HIPS BACK', 'HOLD', 'STAND', ''],
        tempo: [3, 1, 2, 0.6],
        phaseOrder: 'down',
        hot: ['hams', 'glutes'],
        guides: [{ t: 'spine' }, { t: 'path', j: 'hand', label: 'weights stay close to the legs' }],
      },
    },

    db_split_squat: {
      side: {
        scene: [ground, dbFar, db],
        frames: [
          { hip: [146, 160], tr: 180, foot: [186, 246], foot2: [104, 242], kb: 1, kb2: 1, ft: 90, ft2: 40, ua: 2, fa: 2 },
          { hip: [144, 198], tr: 178, foot: [186, 246], foot2: [104, 242], kb: 1, kb2: 1, ft: 90, ft2: 40, ua: 2, fa: 2 },
        ],
        labels: ['LOWER', 'HOLD', 'RISE', ''],
        tempo: [3, 1, 2, 0.6],
        phaseOrder: 'down',
        hot: ['quads', 'glutes'],
        guides: [{ t: 'angle', j: 'knee', target: 90, tol: 15, label: 'front knee about 90° at the bottom' }, { t: 'spine' }],
      },
    },

    floor_triceps: {
      side: {
        scene: [ground, dbFar, db],
        frames: [
          { ...LIE, ua: 184, fa: 298 },
          { ...LIE, ua: 184, fa: 184 },
        ],
        labels: ['EXTEND', 'SQUEEZE', 'BEND', ''],
        hot: ['triceps'],
        guides: [{ t: 'angle', j: 'elbow', target: 170, tol: 15, label: 'straighten the arms' }, { t: 'text', label: 'upper arms stay still' }],
      },
    },

    band_row: {
      side: {
        scene: [ground, door, { k: 'cable', a: [236, 104], j: 'hand2' }, { k: 'cable', a: [236, 104], j: 'hand' }],
        frames: [
          { ...STAGGER, hip: [138, 154], hand: [204, 104], eb: -1 },
          { ...STAGGER, hip: [138, 154], hand: [150, 116], eb: -1 },
        ],
        labels: ['PULL', 'SQUEEZE', 'RETURN', ''],
        hot: ['upperBack', 'lats'],
        guides: [{ t: 'spine' }, { t: 'path', j: 'hand', label: 'hands to the lower ribs' }],
      },
    },

    band_pulldown: {
      side: {
        scene: [ground, door, { k: 'rect', x: 116, y: 205, w: 52, h: 8, r: 3, o: 0.9 }, { k: 'line', a: [122, 213], b: [122, G], w: 4, o: 0.8 }, { k: 'line', a: [162, 213], b: [162, G], w: 4, o: 0.8 }, { k: 'cable', a: [236, 32], j: 'hand2' }, { k: 'cable', a: [236, 32], j: 'hand' }],
        frames: [
          { hip: [142, 199], tr: 178, th: 88, sh: 0, th2: 88, sh2: 0, hand: [192, 81], eb: -1 },
          { hip: [142, 199], tr: 183, th: 88, sh: 0, th2: 88, sh2: 0, hand: [160, 130], eb: -1 },
        ],
        labels: ['PULL', 'SQUEEZE', 'RETURN', ''],
        hot: ['lats', 'biceps'],
        guides: [{ t: 'spine', label: 'chest up' }, { t: 'path', j: 'hand', label: 'elbows down to your ribs' }],
      },
    },

    band_pull_apart: {
      front: {
        scene: [ground, { k: 'rope2' }],
        frames: [
          { py: 152, ...FRONT_LEGS, el: [5, 9], hd: [-2, 12] },
          { py: 152, ...FRONT_LEGS, el: [38, 2], hd: [72, 4] },
        ],
        labels: ['PULL APART', 'SQUEEZE', 'RETURN', ''],
        hot: ['rearDelts', 'upperBack'],
        guides: [{ t: 'path', j: 'hand', label: 'open out to a T at chest height' }],
      },
    },

    band_chest_press: {
      side: {
        scene: [ground, doorBehind, { k: 'cable', a: [60, 104], j: 'hand2' }, { k: 'cable', a: [60, 104], j: 'hand' }],
        frames: [
          { ...STAGGER, hip: [150, 154], tr: 175, hand: [172, 106], eb: -1 },
          { ...STAGGER, hip: [150, 154], tr: 175, hand: [223, 96], eb: -1 },
        ],
        labels: ['PRESS', 'SQUEEZE', 'RETURN', ''],
        hot: ['chest', 'triceps'],
        guides: [{ t: 'spine' }, { t: 'path', j: 'hand', label: 'press at chest height' }],
      },
    },

    band_curl: {
      side: {
        scene: [ground, { k: 'cable', a: [156, 247], j: 'hand2' }, { k: 'cable', a: [156, 247], j: 'hand' }],
        frames: [
          { ...STAND, hand: [153, 154], eb: -1 },
          { ...STAND, hand: [170, 98], eb: -1 },
        ],
        labels: ['CURL', 'SQUEEZE', 'LOWER', ''],
        hot: ['biceps'],
        guides: [{ t: 'angle', j: 'elbow', label: 'only the elbows bend' }],
      },
    },

    band_pressdown: {
      side: {
        scene: [ground, door, { k: 'cable', a: [236, 32], j: 'hand2' }, { k: 'cable', a: [236, 32], j: 'hand' }],
        frames: [
          { ...STAND, hip: [154, 153], tr: 173, th: 5, sh: -3, th2: 5, sh2: -3, hand: [192, 106], eb: -1 },
          { ...STAND, hip: [154, 153], tr: 173, th: 5, sh: -3, th2: 5, sh2: -3, hand: [172, 154], eb: -1 },
        ],
        labels: ['PUSH DOWN', 'SQUEEZE', 'RETURN', ''],
        hot: ['triceps'],
        guides: [{ t: 'angle', j: 'elbow', target: 170, tol: 15, label: 'straighten the arms' }, { t: 'spine' }],
      },
    },

    // The picture follows the body, so the feet widen and close while you travel sideways.
    band_side_step: {
      front: {
        scene: [ground, { k: 'cable', a: [150, 200], j: 'knee' }, { k: 'cable', a: [150, 200], j: 'knee2' }],
        frames: [
          { py: 164, el: [9, 31], hd: [-18, 18], kn: [10, 36], an: [8, 82], kn2: [10, 36], an2: [8, 82] },
          { py: 164, el: [9, 31], hd: [-18, 18], kn: [22, 33], an: [28, 73], kn2: [16, 36], an2: [18, 82] },
          { py: 164, el: [9, 31], hd: [-18, 18], kn: [24, 36], an: [32, 82], kn2: [24, 36], an2: [32, 82] },
          { py: 164, el: [9, 31], hd: [-18, 18], kn: [16, 36], an: [18, 82], kn2: [20, 33], an2: [22, 73] },
        ],
        seq: [[1, 0.6, 'STEP OUT'], [2, 0.5, 'PLANT'], [3, 0.6, 'FOLLOW SLOWLY'], [0, 0.6, 'FEET HIP-WIDTH']],
        hot: ['glutes'],
      },
    },
  };

  // ---------- exercises ----------
  const C = (t, back) => ({ t, back: !!back });
  const DOOR = 'Use a proper door anchor in a solid, shut door. Stand on the side where you push the door open, so your pull holds it shut.';
  const BAND_CHECK = C('Check the band for nicks or cracks before each use, and never let go of it while it is stretched.');
  const X = {
    db_floor_press: {
      name: 'Dumbbell floor press', g: 'chest', s: 'press', role: 'main', lvl: 1, needs: [['dumbbells']], style: 'weights', avoid: ['shoulders'],
      muscle: 'Chest, triceps, front shoulders', equip: 'Two dumbbells, floor or mat',
      sets: 3, reps: [8, 12], start: 6, startNote: 'Light: a weight you could press 15 times', each: true, inc: 1, rest: 90, tempo: [2, 1, 3], anim: A.floor_press,
      setup: ['Sit on the floor with a dumbbell on each thigh, then roll back slowly with the weights held close to your chest.', 'Knees bent, feet flat, head resting on the floor.', 'Elbows about 45° from your body, upper arms on the floor.', 'Wrists straight, stacked over the elbows.'],
      move: ['Press both dumbbells up over your chest for 2 s, breathing out.', 'Stop just before the elbows lock and hold 1 s.', 'Lower for 3 s until the upper arms touch the floor softly.'],
      feel: 'Across the chest and the back of the upper arms.',
      cautions: [C("Don't drop or bounce the elbows on the floor."), C('Lower back stays relaxed on the floor, no big arch.', true), C('To finish, bring the weights to your chest and roll to one side, or set them down beside you.')],
      demo: 'dumbbell floor press proper form', easier: 'incline_push_up', harder: 'db_bench_press',
    },
    db_floor_fly: {
      name: 'Dumbbell floor fly', g: 'chest', s: 'fly', role: 'acc', lvl: 2, needs: [['dumbbells']], style: 'weights', avoid: ['shoulders'],
      muscle: 'Chest', equip: 'Two light dumbbells, floor or mat',
      sets: 3, reps: [10, 15], start: 3, startNote: 'Very light, form first', each: true, inc: 1, rest: 60, tempo: [2, 1, 3], anim: A.floor_fly,
      setup: ['Lie on your back, knees bent, feet flat.', 'Hold the dumbbells over your chest, palms facing each other.', 'Bend the elbows a little and keep that bend the whole time.'],
      move: ['Open the arms out wide for 3 s until the upper arms touch the floor softly.', 'Bring the weights back together over your chest for 2 s, like hugging a tree.', 'Squeeze the chest for 1 s.'],
      feel: 'A stretch, then a squeeze, across the chest.',
      cautions: [C('Go much lighter than your press. This is not a heavy lift.'), C("Don't straighten the arms at the bottom or drop them to the floor."), C('Keep the ribs down, lower back relaxed.', true)],
      demo: 'dumbbell floor fly proper form', easier: 'db_squeeze_press', harder: null,
    },
    db_squeeze_press: {
      name: 'Dumbbell squeeze press (floor)', g: 'chest', s: 'fly', role: 'acc', lvl: 1, needs: [['dumbbells']], style: 'weights', avoid: ['shoulders'],
      muscle: 'Chest, triceps', equip: 'Two dumbbells, floor or mat',
      sets: 3, reps: [10, 12], start: 4, startNote: 'Lighter than your floor press', each: true, inc: 1, rest: 60, tempo: [2, 1, 3], anim: A.squeeze_press,
      setup: ['Lie on your back, knees bent, feet flat.', 'Hold the dumbbells side by side over the middle of your chest, palms facing each other.', 'Press the two dumbbells firmly together.'],
      move: ['Keep pushing the dumbbells into each other and press up for 2 s.', 'Squeeze hard for 1 s at the top.', 'Lower for 3 s until they are just above your chest, still pressed together.'],
      feel: 'The middle of the chest, all the way through.',
      cautions: [C('If the dumbbells drift apart, the weight is too heavy.'), C('Flat-sided dumbbells work best. Round ones can slip, so go lighter and slower.'), C('Lower back stays relaxed on the floor.', true)],
      demo: 'dumbbell squeeze press floor form', easier: 'knee_push_up', harder: 'db_floor_fly',
    },
    db_row: { type: 'perSide',
      name: 'One-arm dumbbell row', g: 'back', s: 'horizontal', role: 'main', lvl: 1, needs: [['dumbbells']], style: 'weights', avoid: [],
      muscle: 'Mid-back, lats, biceps', equip: 'One dumbbell, a sturdy chair or sofa',
      sets: 3, reps: [10, 12], start: 6, startNote: 'Light, one arm at a time', each: true, inc: 1, rest: 75, tempo: [2, 1, 3], anim: A.one_arm_row,
      setup: ['Push a sturdy chair against a wall so it cannot slide.', 'Put one hand on the seat and step the leg on the weight side back.', 'Push the hips back until your chest leans over, back flat, knees soft.', 'Let the dumbbell hang straight down under your shoulder.'],
      move: ['Pull the elbow back toward your hip for 2 s, keeping it close to your side.', 'Squeeze the shoulder blade for 1 s.', 'Lower for 3 s until the arm is long.', 'Do all reps on one side, then switch.'],
      feel: 'The side and middle of your back on the working side.',
      cautions: [C("Don't twist or jerk to lift the weight.", true), C('Keep weight on the supporting hand so your lower back can stay flat.', true), C('Look at the floor a little ahead of you, neck long.')],
      demo: 'one arm dumbbell row with chair proper form', easier: 'band_row', harder: 'inverted_row',
    },
    db_reverse_fly: {
      name: 'Bent-over reverse fly', g: 'shoulders', s: 'rear', role: 'acc', lvl: 2, needs: [['dumbbells']], style: 'weights', lumbar: true, avoid: [],
      muscle: 'Back of the shoulders, upper back', equip: 'Two light dumbbells',
      sets: 3, reps: [12, 15], start: 2, startNote: 'Very light', each: true, inc: 1, rest: 60, tempo: [2, 1, 3], anim: A.bent_reverse_fly,
      setup: ['Stand with feet hip-width and knees soft.', 'Push the hips back and lean over with a flat back.', 'Let the arms hang, palms facing each other, elbows a little bent.'],
      move: ['Open the arms out to the sides for 2 s, up to shoulder level.', 'Squeeze the shoulder blades for 1 s.', 'Lower for 3 s.'],
      feel: 'Back of the shoulders and between the shoulder blades.',
      cautions: [C('Lumbar alert: if your back rounds or gets tired before your shoulders, stand up and rest.', true), C("Don't swing the weights up. Go lighter instead.", true), C('Neck long, shoulders away from the ears.')],
      demo: 'bent over dumbbell reverse fly form', easier: 'band_pull_apart', harder: null,
    },
    db_kneeling_press: { type: 'perSide',
      name: 'Half-kneeling dumbbell press', g: 'shoulders', s: 'press', role: 'main', lvl: 1, needs: [['dumbbells']], style: 'weights', avoid: ['shoulders', 'neck', 'knees'],
      muscle: 'Shoulders, triceps, core', equip: 'One dumbbell, a cushion or folded towel',
      sets: 3, reps: [8, 12], start: 4, startNote: 'Light, one arm at a time', each: true, inc: 1, rest: 75, tempo: [2, 1, 3], anim: A.half_kneeling_press,
      setup: ['Kneel on one knee on a cushion, other foot flat in front, both knees at about 90°.', 'Hold the dumbbell at shoulder height on the side of the knee that is down.', 'Palm facing in, wrist straight over the elbow.', 'Squeeze the glute of the kneeling leg and keep the ribs down.'],
      move: ['Press straight up beside your ear for 2 s, breathing out.', 'Hold 1 s with the arm almost straight.', 'Lower for 3 s to shoulder height.', 'Do all reps, then switch arm and knee.'],
      feel: 'Top and side of the shoulder, with the belly working to keep you still.',
      cautions: [C("Don't lean back or to the side to get the weight up.", true), C("Don't push the head forward."), C('Check there is clear space above you.')],
      demo: 'half kneeling single arm dumbbell press form', easier: null, harder: 'pike_push_up',
    },
    db_rdl: {
      name: 'Dumbbell Romanian deadlift', g: 'legs', s: 'ham', role: 'main', lvl: 2, needs: [['dumbbells']], style: 'weights', lumbar: true, avoid: [],
      muscle: 'Back of the thighs, glutes', equip: 'Two dumbbells',
      sets: 3, reps: [8, 12], start: 6, startNote: 'Light until the hip movement feels natural', each: true, inc: 2, rest: 90, tempo: [3, 1, 2], anim: A.db_rdl,
      setup: ['Stand tall, feet hip-width, dumbbells in front of your thighs.', 'Soften the knees and keep that small bend.', 'Shoulders down and back, belly braced.'],
      move: ['Push your hips straight back for 3 s, as if closing a car door behind you.', 'Slide the weights down close to your legs until you feel a stretch behind the thighs, around knee to mid-shin.', 'Pause 1 s, then drive the hips forward for 2 s to stand tall.'],
      feel: 'A stretch behind the thighs, then the glutes as you stand.',
      cautions: [C('Lumbar alert: stop going down the moment your lower back starts to round.', true), C('This is a hip movement, not a squat and not a toe touch.', true), C("Don't lean back at the top.", true)],
      demo: 'dumbbell romanian deadlift beginner form', easier: 'glute_bridge', harder: null,
    },
    db_split_squat: {
      type: 'perSide', name: 'Dumbbell split squat', g: 'legs', s: 'quad', role: 'main', lvl: 2, needs: [['dumbbells']], style: 'weights', avoid: ['knees'],
      muscle: 'Thighs and glutes', equip: 'Two dumbbells',
      sets: 3, reps: [8, 12], start: 4, startNote: 'Do your first set with no weight', each: true, inc: 1, rest: 90, tempo: [3, 1, 2], anim: A.db_split_squat,
      setup: ['Take a long step forward and stay there, feet hip-width apart like on train tracks.', 'Front foot flat, back heel up.', 'Dumbbells at your sides, torso tall.'],
      move: ['Lower straight down for 3 s until the back knee is just above the floor.', 'Pause 1 s.', 'Push through the whole front foot for 2 s to rise.', 'Do all reps on one leg, then switch.'],
      feel: 'Front thigh and glute of the front leg.',
      cautions: [C('Front knee points the same way as the toes, never caving in.'), C('If you wobble, put the weights down and hold a wall.'), C('Stay tall, no leaning or arching.', true)],
      demo: 'dumbbell split squat proper form', easier: 'split_squat', harder: 'bulgarian_split_squat',
    },
    db_floor_triceps: {
      name: 'Lying dumbbell triceps extension', g: 'arms', s: 'triceps', role: 'acc', lvl: 1, needs: [['dumbbells']], style: 'weights', avoid: [],
      muscle: 'Back of the upper arm', equip: 'Two light dumbbells, floor or mat',
      sets: 3, reps: [10, 12], start: 2, startNote: 'Very light, the weights pass near your head', each: true, inc: 1, rest: 60, tempo: [2, 1, 3], anim: A.floor_triceps,
      setup: ['Lie on your back, knees bent, feet flat.', 'Hold the dumbbells straight up over your shoulders, palms facing each other.', 'Elbows shoulder-width and pointing at the ceiling.'],
      move: ['Bend only the elbows and lower the weights beside your ears for 3 s.', 'Straighten the arms for 2 s.', 'Squeeze 1 s. The upper arms stay still.'],
      feel: 'Back of the upper arms.',
      cautions: [C('Lower slowly and keep the weights to the sides of your head, never over your face.'), C("Don't let the elbows spread wide."), C('Stop one or two reps early. A tired grip near your head is not worth it.')],
      demo: 'lying dumbbell triceps extension floor form', easier: 'band_pressdown', harder: 'diamond_push_up',
    },

    band_row: {
      name: 'Band row', g: 'back', s: 'horizontal', role: 'main', lvl: 1, needs: [['bands']], style: 'weights', avoid: [],
      muscle: 'Mid-back, lats, biceps', equip: 'Long band with a door anchor',
      sets: 3, reps: [12, 15], start: null, rest: 60, tempo: [2, 1, 3], anim: A.band_row,
      setup: ['Fix the band at chest height.', DOOR, 'Face the door, one end in each hand, and step back until the band is just tight.', 'One foot forward, knees soft, stand tall.'],
      move: ['Pull your hands to your lower ribs for 2 s, elbows close to your sides.', 'Squeeze the shoulder blades for 1 s.', 'Let the arms go long again for 3 s.'],
      feel: 'Between and below the shoulder blades.',
      cautions: [C("Don't lean back to pull. Step closer if it is too hard.", true), C('Shoulders stay away from the ears.'), BAND_CHECK],
      demo: 'standing resistance band row door anchor form', easier: null, harder: 'db_row',
    },
    band_pulldown: {
      name: 'Band pulldown', g: 'back', s: 'vertical', role: 'main', lvl: 1, needs: [['bands']], style: 'weights', avoid: ['shoulders'],
      muscle: 'Lats (sides of the back), biceps', equip: 'Long band with a door anchor, sturdy chair',
      sets: 3, reps: [12, 15], start: null, rest: 60, tempo: [2, 1, 3], anim: A.band_pulldown,
      setup: ['Fix the band at the top of the door.', DOOR, 'Sit on a sturdy chair that cannot slide, facing the door, feet flat.', 'Hold one end in each hand, arms long and reaching up, band just tight.'],
      move: ['Pull the elbows down toward your ribs for 2 s, chest up.', 'Squeeze 1 s with the hands beside your upper chest.', 'Let the arms reach up again for 3 s.'],
      feel: 'The sides of your back, below the armpits.',
      cautions: [C('Pull in front of you, never behind the neck.'), C("Don't rock back to pull.", true), BAND_CHECK],
      demo: 'seated resistance band lat pulldown door anchor', easier: null, harder: 'negative_pull_up',
    },
    band_pull_apart: {
      name: 'Band pull-apart', g: 'back', s: 'upper', role: 'acc', lvl: 1, needs: [['bands']], style: 'weights', avoid: [],
      muscle: 'Upper back, back of the shoulders', equip: 'Light band',
      sets: 3, reps: [12, 15], start: null, rest: 45, tempo: [2, 1, 3], anim: A.band_pull_apart,
      setup: ['Stand tall, feet hip-width, knees soft.', 'Hold a light band in front of you at chest height, hands shoulder-width, palms down.', 'Arms almost straight, shoulders down.'],
      move: ['Pull the hands apart for 2 s until the band touches your chest.', 'Squeeze the shoulder blades for 1 s.', 'Return for 3 s without letting the band go slack.'],
      feel: 'Between the shoulder blades and behind the shoulders.',
      cautions: [C("Don't shrug. If you do, take a wider grip or a lighter band."), C('Ribs down, no leaning back.', true), BAND_CHECK],
      demo: 'band pull apart proper form', easier: null, harder: 'db_reverse_fly',
    },
    band_chest_press: {
      name: 'Band chest press', g: 'chest', s: 'press', role: 'main', lvl: 1, needs: [['bands']], style: 'weights', avoid: [],
      muscle: 'Chest, triceps, front shoulders', equip: 'Long band with a door anchor',
      sets: 3, reps: [12, 15], start: null, rest: 60, tempo: [2, 1, 3], anim: A.band_chest_press,
      setup: ['Fix the band at chest height behind you.', DOOR, 'Face away from the door, one end in each hand beside your chest, and step forward until the band is tight.', 'One foot in front, elbows about 45° from your body.'],
      move: ['Press both hands forward for 2 s, breathing out.', 'Squeeze the chest for 1 s, elbows almost straight.', 'Return for 3 s until the hands are beside your chest.'],
      feel: 'Across the chest.',
      cautions: [C("Don't let the band pull your shoulders or lower back into an arch.", true), C('No door anchor? Pass the band around your upper back, under the armpits, and press the same way.'), BAND_CHECK],
      demo: 'standing resistance band chest press form', easier: null, harder: 'db_floor_press',
    },
    band_curl: {
      name: 'Band curl', g: 'arms', s: 'biceps', role: 'acc', lvl: 1, needs: [['bands']], style: 'weights', avoid: [],
      muscle: 'Front of the upper arm', equip: 'Long band, shoes on',
      sets: 3, reps: [12, 15], start: null, rest: 45, tempo: [2, 1, 3], anim: A.band_curl,
      setup: ['Wear shoes and stand on the middle of the band with both feet, hip-width.', 'Hold one end in each hand, palms forward.', 'Elbows by your sides, stand tall.'],
      move: ['Curl the hands toward your shoulders for 2 s.', 'Squeeze 1 s.', 'Lower for 3 s until the arms are straight.'],
      feel: 'Front of the upper arm.',
      cautions: [C('Keep the whole foot on the band so it cannot slip out and snap up.'), C("Don't swing or lean back.", true), BAND_CHECK],
      demo: 'resistance band bicep curl form', easier: null, harder: 'db_curl',
    },
    band_pressdown: {
      name: 'Band pressdown', g: 'arms', s: 'triceps', role: 'acc', lvl: 1, needs: [['bands']], style: 'weights', avoid: [],
      muscle: 'Back of the upper arm', equip: 'Long band with a door anchor',
      sets: 3, reps: [12, 15], start: null, rest: 45, tempo: [2, 1, 3], anim: A.band_pressdown,
      setup: ['Fix the band at the top of the door.', DOOR, 'Face the door, one end in each hand, hands at chest height.', 'Elbows by your ribs, knees soft, lean forward a little.'],
      move: ['Push the hands down for 2 s until the arms are straight.', 'Squeeze 1 s.', 'Let the hands come back up to chest height for 3 s, elbows still.'],
      feel: 'Back of the upper arm.',
      cautions: [C('Elbows stay by your ribs. If they move, use a lighter band.'), C("Don't bend over the band to push it down.", true), BAND_CHECK],
      demo: 'resistance band triceps pressdown door anchor', easier: null, harder: 'db_floor_triceps',
    },
    band_side_step: {
      name: 'Band side step', g: 'glutes', s: 'abd', role: 'acc', lvl: 1, needs: [['bands']], style: 'weights', type: 'perSide', avoid: [],
      muscle: 'Side of the glutes', equip: 'Loop band, a little floor space',
      sets: 2, reps: [10, 12], start: null, rest: 45, tempo: [1, 1, 2], anim: A.band_side_step,
      setup: ['Put a loop band just above your knees.', 'Feet hip-width, toes forward, band just tight.', 'Bend the knees a little and push the hips back slightly, chest up.'],
      move: ['Step one foot out to the side and plant it.', 'Follow slowly with the other foot, back to hip-width. The band never goes slack.', 'Do all steps one way, then come back the other way.'],
      feel: 'The side of the hips and glutes.',
      cautions: [C('Push the knees out over the toes, never let them cave in.'), C('Stay level. No rocking side to side.', true), C('Check the band for nicks or cracks, and clear the floor around you.')],
      demo: 'band lateral walk above knees form', easier: 'side_leg_raise', harder: null,
    },
  };

  // Three short form cues for the exercise screen.
  const CUES = {
    db_floor_press: ['Elbows about 45° out.', 'Touch the floor softly.', 'Wrists over elbows.'],
    db_floor_fly: ['Elbows soft and fixed.', 'Open slowly.', 'Hug the weights together.'],
    db_squeeze_press: ['Push the dumbbells together.', 'Press straight up.', 'Never let them part.'],
    db_row: ['One hand on the chair.', 'Back flat.', 'Elbow back to your hip.'],
    db_reverse_fly: ['Hips back, back flat.', 'Arms out wide.', 'Light and slow.'],
    db_kneeling_press: ['Squeeze the back glute.', 'Ribs down.', 'Press beside your ear.'],
    db_rdl: ['Push the hips back.', 'Weights close to the legs.', 'Back stays flat.'],
    db_split_squat: ['Torso tall.', 'Lower straight down.', 'Push through the front foot.'],
    db_floor_triceps: ['Upper arms still.', 'Lower beside your ears.', 'Slow and light.'],
    band_row: ['Stand tall.', 'Hands to the lower ribs.', 'Squeeze the shoulder blades.'],
    band_pulldown: ['Chest up.', 'Elbows down to your ribs.', 'Slow on the way up.'],
    band_pull_apart: ['Arms almost straight.', 'Band to your chest.', 'Shoulders stay low.'],
    band_chest_press: ['Ribs down, body still.', 'Press at chest height.', 'Slow on the way back.'],
    band_curl: ['Both feet on the band.', 'Elbows by your sides.', 'Lower all the way.'],
    band_pressdown: ['Elbows by your ribs.', 'Straighten the arms.', 'Slow on the way up.'],
    band_side_step: ['Knees out over toes.', 'Keep the band tight.', 'Stay level.'],
  };

  Object.assign(FP.exercises, X);
  FP.cues = Object.assign(FP.cues || {}, CUES);
})();
