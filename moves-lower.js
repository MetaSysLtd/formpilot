/* FormPilot: bodyweight legs, glutes, belly and core moves.
   Loads after data.js and adds to window.FP.exercises and window.FP.cues.
   Animation coordinates are the same as in data.js: 300 x 260 box, ground at y=249,
   angles 0 = down, 90 = right, 180 = up, 270 or -90 = left. */
(function () {
  const FP = window.FP;
  if (!FP) return;

  const G = 249; // ground
  const ground = { k: 'line', a: [10, G], b: [290, G], w: 2, o: 0.35 };
  const STAND = { hip: [150, 152], tr: 180, th: 0, sh: 0, th2: 0, sh2: 0 };
  // a dining chair seen from the side, its back against a wall on the left
  const chairByWall = [
    { k: 'line', a: [62, 60], b: [62, G], w: 6, o: 0.35 },
    { k: 'rect', x: 70, y: 146, w: 6, h: 64, r: 2 },
    { k: 'rect', x: 70, y: 208, w: 54, h: 7, r: 3 },
    { k: 'line', a: [74, 215], b: [74, G], w: 4, o: 0.5 },
    { k: 'line', a: [119, 215], b: [119, G], w: 4, o: 0.5 },
  ];
  // straight-arm plank: hands under the shoulders, toes on the floor
  const PLANK = { hip: [143, 199.7], tr: 111.5, nk: 106, ft: 20, ft2: 20 };

  // ---------- animations ----------
  const A = {
    bodyweight_squat: {
      side: {
        scene: [ground],
        frames: [
          { ...STAND, foot: [150, 246], foot2: [147, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, hand: [176, 138], eb: -1 },
          { hip: [116, 192], tr: 152, nk: 160, foot: [150, 246], foot2: [147, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, hand: [217, 124], eb: -1 },
        ],
        labels: ['SIT BACK', 'HOLD', 'STAND', ''],
        tempo: [3, 1, 2, 0.6],
        phaseOrder: 'down',
        hot: ['quads', 'glutes'],
        guides: [{ t: 'angle', j: 'knee', target: 90, tol: 20, label: 'thighs about level, or higher' }, { t: 'spine', label: 'chest up, back flat' }],
      },
      front: {
        scene: [ground],
        frames: [
          { py: 152, el: [4, 34], hd: [-14, 14], kn: [7, 47], an: [13, 93] },
          { py: 194, el: [6, 34], hd: [-14, 14], kn: [24, 24], an: [13, 51] },
        ],
        labels: ['SIT BACK', 'HOLD', 'STAND', ''],
        tempo: [3, 1, 2, 0.6],
        phaseOrder: 'down',
        hot: ['quads'],
        guides: [{ t: 'text', at: [150, 24], label: 'knees point the same way as your toes' }],
      },
    },

    chair_squat: {
      side: {
        scene: [ground, ...chairByWall],
        frames: [
          { hip: [148, 152], tr: 180, foot: [150, 246], foot2: [147, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, hand: [168, 116], eb: -1 },
          { hip: [104, 198], tr: 162, foot: [150, 246], foot2: [147, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, hand: [146, 158], eb: -1 },
        ],
        labels: ['SIT SLOWLY', 'TOUCH THE SEAT', 'STAND', ''],
        tempo: [3, 1, 2, 0.6],
        phaseOrder: 'down',
        hot: ['quads', 'glutes'],
        guides: [{ t: 'spine', label: 'nose over toes to stand up' }, { t: 'path', j: 'hip', label: 'hips back to the seat, no dropping' }],
      },
    },

    reverse_lunge: {
      side: {
        scene: [ground],
        frames: [
          { hip: [178, 152], tr: 180, foot: [180, 246], foot2: [177, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, hand: [186, 142], eb: -1 },
          { hip: [162, 164], tr: 178, foot: [180, 246], foot2: [112, 228], kb: 1, kb2: 1, ft: 90, ft2: 60, hand: [170, 154], eb: -1 },
          { hip: [138, 193], tr: 175, foot: [180, 246], foot2: [96, 235], kb: 1, kb2: 1, ft: 90, ft2: 40, hand: [147, 183], eb: -1 },
        ],
        seq: [[1, 0.8, 'STEP BACK'], [2, 1.6, 'LOWER'], [2, 0.6, 'HOLD'], [1, 1.2, 'PUSH UP'], [0, 0.8, 'FEET TOGETHER']],
        phaseOrder: 'down',
        hot: ['quads', 'glutes'],
        guides: [{ t: 'angle', j: 'knee', target: 90, tol: 20 }, { t: 'spine', label: 'front foot stays flat, body tall' }],
      },
    },

    step_up: {
      side: {
        scene: [ground, { k: 'rect', x: 164, y: 218, w: 92, h: 31, r: 2 }],
        frames: [
          { hip: [138, 154], tr: 174, foot: [186, 215], foot2: [128, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, ua: 10, fa: 40, ua2: -14, fa2: 10 },
          { hip: [186, 121], tr: 180, foot: [188, 215], foot2: [184, 215], kb: 1, kb2: 1, ft: 90, ft2: 90, ua: 4, fa: 14, ua2: -2, fa2: 10 },
          { hip: [174, 131], tr: 176, foot: [187, 215], foot2: [146, 204], kb: 1, kb2: 1, ft: 90, ft2: 60, ua: -14, fa: 16, ua2: 16, fa2: 50 },
        ],
        seq: [[2, 1.3, 'PUSH THROUGH THE TOP FOOT'], [1, 0.7, 'STAND TALL'], [1, 0.6, 'HOLD'], [2, 0.9, 'STEP BACK DOWN'], [0, 1.4, 'LOWER SLOWLY'], [0, 0.4, 'RESET']],
        hot: ['quads', 'glutes'],
        guides: [{ t: 'spine', label: 'whole foot on the step' }],
      },
    },

    bulgarian_split_squat: {
      side: {
        scene: [ground, { k: 'line', a: [28, 60], b: [28, G], w: 6, o: 0.35 }, { k: 'rect', x: 36, y: 148, w: 6, h: 60, r: 2 }, { k: 'rect', x: 36, y: 204, w: 50, h: 7, r: 3 }, { k: 'line', a: [40, 211], b: [40, G], w: 4, o: 0.5 }, { k: 'line', a: [81, 211], b: [81, G], w: 4, o: 0.5 }],
        frames: [
          { hip: [158, 160], tr: 176, foot: [184, 246], foot2: [76, 198], kb: 1, kb2: 1, ft: 90, ft2: 278, hand: [167, 150], eb: -1 },
          { hip: [146, 196], tr: 170, foot: [184, 246], foot2: [76, 198], kb: 1, kb2: 1, ft: 90, ft2: 278, hand: [156, 186], eb: -1 },
        ],
        labels: ['LOWER', 'HOLD', 'RISE', ''],
        tempo: [3, 1, 2, 0.6],
        phaseOrder: 'down',
        hot: ['quads', 'glutes'],
        guides: [{ t: 'angle', j: 'knee', target: 90, tol: 20 }, { t: 'spine', label: 'front leg does the work' }],
      },
    },

    single_leg_chair_squat: {
      side: {
        scene: [ground, ...chairByWall],
        frames: [
          { hip: [148, 152], tr: 180, foot: [150, 246], foot2: [186, 226], kb: 1, kb2: 1, ft: 90, hand: [196, 112], eb: -1 },
          { hip: [104, 198], tr: 156, nk: 164, foot: [150, 246], foot2: [195, 212], kb: 1, kb2: 1, ft: 90, hand: [201, 128], eb: -1 },
        ],
        labels: ['SIT SLOWLY', 'TOUCH THE SEAT', 'STAND ON ONE LEG', ''],
        tempo: [3, 1, 2, 0.6],
        phaseOrder: 'down',
        hot: ['quads', 'glutes'],
        guides: [{ t: 'angle', j: 'knee', target: 90, tol: 20 }, { t: 'text', at: [150, 24], label: 'one foot works, the other stays off the floor' }],
      },
    },

    wall_sit: {
      side: {
        scene: [ground, { k: 'rect', x: 88, y: 40, w: 12, h: 209, r: 2 }],
        frames: [
          { hip: [111, 168], tr: 180, nk: 177, foot: [157, 246], foot2: [153, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, elbow: [127, 132], hand: [119, 101], elbow2: [124, 133], hand2: [113, 102] },
          { hip: [111, 200], tr: 180, nk: 177, foot: [158, 246], foot2: [154, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, elbow: [127, 164], hand: [119, 133], elbow2: [124, 165], hand2: [113, 134] },
        ],
        seq: [[1, 1.6, 'SLIDE DOWN'], [1, 4, 'HOLD + BREATHE'], [0, 1.4, 'SLIDE UP']],
        hot: ['quads'],
        guides: [{ t: 'angle', j: 'knee', target: 90, tol: 15, label: 'knees over ankles' }, { t: 'text', at: [150, 24], label: 'whole back against the wall' }],
      },
    },

    hamstring_walkout: {
      side: {
        scene: [ground],
        frames: [
          { hip: [135, 213.4], tr: 291.5, nk: 266, foot: [188, 243], foot2: [184, 243], kb: 1, kb2: 1, ft: 150, ft2: 150, ua: 84, fa: 90 },
          { hip: [136, 216], tr: 289, nk: 266, foot: [208, 243], foot2: [184, 243], kb: 1, kb2: 1, ft: 150, ft2: 150, ua: 84, fa: 90 },
          { hip: [137, 219], tr: 286.5, nk: 266, foot: [208, 243], foot2: [225, 243], kb: 1, kb2: 1, ft: 150, ft2: 150, ua: 84, fa: 90 },
          { hip: [138, 222], tr: 284, nk: 266, foot: [228, 243], foot2: [225, 243], kb: 1, kb2: 1, ft: 150, ft2: 150, ua: 84, fa: 90 },
        ],
        seq: [[1, 0.8, 'SMALL STEP OUT'], [2, 0.8, 'STEP OUT'], [3, 0.8, 'STEP OUT'], [3, 0.6, 'HIPS STAY UP'], [2, 0.8, 'STEP BACK IN'], [1, 0.8, 'STEP IN'], [0, 0.8, 'STEP IN'], [0, 0.5, 'HOLD']],
        hot: ['hams', 'glutes'],
        guides: [{ t: 'text', at: [150, 24], label: 'walk the heels out, then back in' }],
      },
    },

    single_leg_bridge: {
      side: {
        scene: [ground],
        frames: [
          { hip: [141, 239], tr: 270, nk: 267, foot: [190, 246], kb: 1, ft: 90, th2: 139, sh2: 139, ua: 88, fa: 90 },
          { hip: [136, 213.4], tr: 291.5, nk: 266, foot: [190, 246], kb: 1, ft: 90, th2: 111, sh2: 111, ua: 84, fa: 90 },
        ],
        labels: ['DRIVE UP', 'SQUEEZE', 'LOWER', ''],
        hot: ['glutes', 'hams'],
        guides: [{ t: 'text', at: [150, 24], label: 'one foot pushes, hips stay level' }],
      },
    },

    side_leg_raise: {
      side: {
        scene: [ground],
        frames: [
          { hip: [140, 237], tr: 248, nk: 212, elbow: [55, 243], hand: [60, 206], hand2: [112, 243], eb2: 1, th: 96, sh: 96, ft: 62, th2: 87, sh2: 87, ft2: 72 },
          { hip: [140, 237], tr: 248, nk: 212, elbow: [55, 243], hand: [60, 206], hand2: [112, 243], eb2: 1, th: 126, sh: 126, ft: 92, th2: 87, sh2: 87, ft2: 72 },
        ],
        labels: ['LIFT THE TOP LEG', 'HOLD', 'LOWER', ''],
        hot: ['glutes'],
        guides: [{ t: 'text', at: [150, 24], label: 'lying on your side, toes point forward' }, { t: 'path', j: 'ankle', label: 'a small, slow lift' }],
      },
    },

    single_leg_calf_raise: {
      side: {
        scene: [ground, { k: 'line', a: [204, 40], b: [204, G], w: 8, o: 0.4 }],
        frames: [
          { hip: [150, 152], tr: 180, th: 0, sh: 0, ft: 90, th2: 12, sh2: -72, hand: [196, 120], eb: -1 },
          { hip: [150, 141], tr: 180, th: 0, sh: 0, ft: 48, th2: 12, sh2: -72, hand: [196, 120], eb: -1 },
        ],
        tempo: [2, 1, 3, 0.5],
        labels: ['RISE', 'HOLD', 'LOWER', ''],
        hot: ['calves'],
        guides: [{ t: 'text', at: [150, 24], label: 'one foot, fingertips on the wall' }],
      },
    },

    crunch: {
      side: {
        scene: [ground],
        frames: [
          { hip: [160, 239], tr: 270, nk: 267, foot: [206, 246], foot2: [202, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, hand: [72, 228], eb: -1 },
          { hip: [160, 239], tr: 251, nk: 230, foot: [206, 246], foot2: [202, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, hand: [82, 192], eb: -1 },
        ],
        labels: ['CURL UP', 'SQUEEZE', 'LOWER', ''],
        hot: ['core'],
        guides: [{ t: 'text', at: [150, 24], label: 'lift the shoulder blades only' }],
      },
    },

    reverse_crunch: {
      side: {
        scene: [ground],
        frames: [
          { hip: [150, 239], tr: 270, nk: 267, ua: 86, fa: 88, th: 178, sh: 88, th2: 175, sh2: 85 },
          { hip: [146, 215], tr: 290, nk: 267, ua: 86, fa: 88, th: 222, sh: 132, th2: 219, sh2: 129 },
        ],
        labels: ['ROLL THE HIPS UP', 'SQUEEZE', 'LOWER', ''],
        hot: ['core'],
        guides: [{ t: 'text', at: [150, 24], label: 'knees to chest, tailbone up' }],
      },
    },

    leg_raise: {
      side: {
        scene: [ground],
        frames: [
          { hip: [140, 239], tr: 270, nk: 267, ua: 86, fa: 88, th: 180, sh: 176, th2: 177, sh2: 173 },
          { hip: [140, 239], tr: 270, nk: 267, ua: 86, fa: 88, th: 110, sh: 106, th2: 107, sh2: 103 },
        ],
        labels: ['LOWER BOTH LEGS', 'PAUSE', 'RAISE', ''],
        tempo: [3, 0.5, 2, 0.6],
        phaseOrder: 'down',
        hot: ['core'],
        guides: [{ t: 'text', at: [150, 24], label: 'stop before your lower back lifts' }, { t: 'path', j: 'ankle', label: 'long legs, slow on the way down' }],
      },
    },

    bicycle_crunch: {
      side: {
        scene: [ground],
        frames: [
          { hip: [152, 239], tr: 250, nk: 228, th: 206, sh: 96, th2: 110, sh2: 100, elbow: [94, 178], hand: [64, 194], elbow2: [118, 193], hand2: [84, 192] },
          { hip: [152, 239], tr: 250, nk: 228, th: 110, sh: 100, th2: 206, sh2: 96, elbow: [118, 193], hand: [84, 192], elbow2: [94, 178], hand2: [64, 194] },
        ],
        seq: [[1, 1.6, 'SWITCH SLOWLY'], [1, 0.8, 'ELBOW TO OPPOSITE KNEE'], [0, 1.6, 'SWITCH SLOWLY'], [0, 0.8, 'ELBOW TO OPPOSITE KNEE']],
        hot: ['core'],
        guides: [{ t: 'text', at: [150, 24], label: 'turn from the ribs, one leg long' }],
      },
    },

    hollow_hold: {
      side: {
        scene: [ground],
        frames: [
          { hip: [158, 239], tr: 270, nk: 267, ua: 268, fa: 268, th: 91, sh: 91, th2: 90, sh2: 90, ft: 110, ft2: 110 },
          { hip: [158, 239], tr: 254, nk: 246, ua: 246, fa: 246, th: 109, sh: 109, th2: 107, sh2: 107, ft: 116, ft2: 114 },
        ],
        seq: [[1, 1.6, 'LIFT ARMS + LEGS'], [1, 4, 'HOLD + BREATHE'], [0, 1.6, 'LOWER']],
        hot: ['core'],
        guides: [{ t: 'text', at: [150, 24], label: 'a shallow banana, lower back flat' }],
      },
    },

    mountain_climber: {
      side: {
        scene: [ground],
        frames: [
          { ...PLANK, th: -68.5, sh: -68.5, th2: -68.5, sh2: -68.5, hand: [208, 245], hand2: [204, 245], eb: -1, eb2: -1 },
          { ...PLANK, th: 64, sh: -78, ft: 20, th2: -68.5, sh2: -68.5, hand: [208, 245], hand2: [204, 245], eb: -1, eb2: -1 },
          { ...PLANK, th: -68.5, sh: -68.5, th2: 64, sh2: -78, ft2: 20, hand: [208, 245], hand2: [204, 245], eb: -1, eb2: -1 },
          // half way, so the moving foot passes above the floor
          { ...PLANK, hip: [139.5, 190], tr: 103, nk: 100, th: 0, sh: -128, ft: -100, th2: -62.4, sh2: -62.4, hand: [208, 245], hand2: [204, 245], eb: -1, eb2: -1 },
          { ...PLANK, hip: [139.5, 190], tr: 103, nk: 100, th: -62.4, sh: -62.4, th2: 0, sh2: -128, ft2: -100, hand: [208, 245], hand2: [204, 245], eb: -1, eb2: -1 },
        ],
        seq: [[3, 0.6, 'KNEE TO CHEST'], [1, 0.6, 'KNEE TO CHEST'], [1, 0.5, 'HOLD'], [3, 0.5, 'FOOT BACK'], [0, 0.6, 'FOOT BACK'], [4, 0.6, 'OTHER KNEE'], [2, 0.6, 'OTHER KNEE'], [2, 0.5, 'HOLD'], [4, 0.5, 'FOOT BACK'], [0, 0.6, 'FOOT BACK']],
        hot: ['core', 'quads'],
        guides: [{ t: 'text', at: [150, 24], label: 'hips stay low, shoulders over hands' }],
      },
    },

    plank_shoulder_tap: {
      side: {
        scene: [ground],
        frames: [
          { ...PLANK, th: -68.5, sh: -68.5, th2: -68.5, sh2: -68.5, elbow: [207, 211], hand: [208, 245], elbow2: [211, 211], hand2: [213, 245] },
          { ...PLANK, th: -68.5, sh: -68.5, th2: -68.5, sh2: -68.5, elbow: [225, 207], hand: [208, 178], elbow2: [211, 211], hand2: [213, 245] },
          { ...PLANK, th: -68.5, sh: -68.5, th2: -68.5, sh2: -68.5, elbow: [207, 211], hand: [208, 245], elbow2: [228, 206], hand2: [213, 178] },
        ],
        seq: [[1, 0.9, 'TAP OPPOSITE SHOULDER'], [1, 0.5, 'HIPS STILL'], [0, 0.9, 'HAND DOWN'], [2, 0.9, 'OTHER HAND'], [2, 0.5, 'HIPS STILL'], [0, 0.9, 'HAND DOWN']],
        hot: ['core', 'delts'],
        guides: [{ t: 'spine', from: 'ankle', label: 'one straight line' }, { t: 'text', at: [150, 24], label: 'feet wide, do not rock side to side' }],
      },
    },

    hanging_knee_raise: {
      side: {
        scene: [ground, { k: 'line', a: [238, 6], b: [238, G], w: 8, o: 0.4 }, { k: 'line', a: [154, 14], b: [238, 14], w: 4, o: 0.5 }, { k: 'circle', c: [150, 14], r: 4, o: 0.9 }],
        frames: [
          { hip: [150, 154], tr: 180, hand: [150, 14], eb: -1, th: 6, sh: -34, th2: 2, sh2: -38 },
          { hip: [158, 152], tr: 186.5, nk: 180, hand: [150, 14], eb: -1, th: 104, sh: 8, th2: 100, sh2: 4 },
        ],
        labels: ['KNEES UP', 'SQUEEZE', 'LOWER', ''],
        hot: ['core'],
        guides: [{ t: 'path', j: 'knee', label: 'no swinging, lower slowly' }],
      },
      front: {
        scene: [ground, { k: 'line', a: [60, 14], b: [240, 14], w: 6, o: 0.7 }, { k: 'line', a: [60, 6], b: [60, G], w: 6, o: 0.4 }, { k: 'line', a: [240, 6], b: [240, G], w: 6, o: 0.4 }],
        frames: [
          { py: 154, el: [4, -36], hd: [6, -69], kn: [2, 47], an: [3, 82] },
          { py: 152, tl: 68, el: [4, -36], hd: [6, -69], kn: [4, -8], an: [4, 36] },
        ],
        labels: ['KNEES UP', 'SQUEEZE', 'LOWER', ''],
        hot: ['core'],
        guides: [{ t: 'path', j: 'ankle', label: 'knees together, shoulders away from ears' }],
      },
    },
  };

  // ---------- exercises ----------
  const C = (t, back) => ({ t, back: !!back });
  const X = {
    bodyweight_squat: {
      name: 'Bodyweight squat', g: 'legs', s: 'quad', role: 'main', lvl: 1, needs: [], style: 'calisthenics', avoid: ['knees'],
      muscle: 'Thighs and glutes', equip: 'Floor space only',
      sets: 3, reps: [10, 15], start: null, rest: 60, tempo: [3, 1, 2], anim: A.bodyweight_squat,
      setup: ['Stand with your feet about shoulder-width apart, toes turned out a little.', 'Whole foot on the floor, chest up, eyes forward.', 'Reach your arms forward to help you balance.'],
      move: ['Sit your hips back and down for 3 s, as if to a low chair.', 'Go until your thighs are about level, or only as low as your heels stay down and your back stays flat.', 'Push the floor away and stand up in 2 s. Squeeze the glutes at the top.'],
      feel: 'Front of the thighs and glutes.',
      cautions: [C('Knees point the same way as your toes. Do not let them fall inward.'), C('If your lower back rounds at the bottom, do not go so deep.', true), C('Hold a door frame or a heavy table if you feel unsteady.')],
      demo: 'bodyweight squat proper form beginner',
      easier: 'chair_squat', harder: 'bulgarian_split_squat',
    },
    chair_squat: {
      name: 'Chair squat (sit and stand)', g: 'legs', s: 'quad', role: 'main', lvl: 1, needs: [], style: 'calisthenics', avoid: [],
      muscle: 'Thighs and glutes', equip: 'Sturdy chair against a wall',
      sets: 3, reps: [8, 12], start: null, rest: 60, tempo: [3, 1, 2], anim: A.chair_squat,
      setup: ['Put a sturdy chair with its back against a wall so it cannot slide. No wheels.', 'Stand just in front of it, feet hip-width to shoulder-width apart.', 'Cross your arms on your chest or hold them forward.'],
      move: ['Push your hips back and lower for 3 s until you touch the seat.', 'Touch it lightly for 1 s. Stay braced and do not drop.', 'Lean forward a little, push through your whole foot and stand up tall in 2 s.'],
      feel: 'Front of the thighs and glutes.',
      cautions: [C('Check that the chair cannot tip or slide before every set.'), C('Too hard? Put a firm cushion on the seat, or push lightly on your thighs with your hands.'), C('Keep your back long. Bend at the hips, not the waist.', true)],
      demo: 'sit to stand chair squat form',
      easier: null, harder: 'bodyweight_squat',
    },
    reverse_lunge: {
      type: 'perSide', name: 'Reverse lunge', g: 'legs', s: 'quad', role: 'main', lvl: 2, needs: [], style: 'calisthenics', avoid: ['knees'],
      muscle: 'Thighs and glutes', equip: 'Floor space only',
      sets: 3, reps: [8, 12], start: null, rest: 75, tempo: [2, 1, 2], anim: A.reverse_lunge,
      setup: ['Stand tall with your feet hip-width apart, hands on your hips.', 'Clear the floor behind you.', 'Stand next to a wall if you want something to touch for balance.'],
      move: ['Step one foot straight back and land on the ball of that foot.', 'Lower for 2 s until the back knee is just above the floor.', 'Push through the whole front foot to stand and bring the back foot in.', 'Do all reps on one leg, then switch.'],
      feel: 'Thigh and glute of the front leg.',
      cautions: [C('Keep your feet on two lines, not one, so you do not wobble.'), C('The front heel stays down and the front knee points over the toes.'), C('Stay tall. Do not arch your back or fold forward.', true)],
      demo: 'bodyweight reverse lunge proper form',
      easier: 'split_squat', harder: 'bulgarian_split_squat',
    },
    step_up: {
      type: 'perSide', name: 'Step-up', g: 'legs', s: 'quad', role: 'main', lvl: 1, needs: [], style: 'calisthenics', avoid: ['knees'],
      muscle: 'Thighs and glutes', equip: 'Bottom stair or a solid low step',
      sets: 3, reps: [8, 12], start: null, rest: 60, tempo: [2, 1, 2], anim: A.step_up,
      setup: ['Use the bottom stair or a solid step that cannot tip or slide. Start low.', 'Stand close to it with a rail or wall within reach.', 'Put one whole foot flat on the step.'],
      move: ['Lean forward a little and push through the top foot for 2 s until you stand tall.', 'Bring the other foot up beside it and pause 1 s.', 'Step the same foot back down slowly over 2 s.', 'Do all reps on one leg, then switch.'],
      feel: 'Thigh and glute of the leg on the step.',
      cautions: [C('Do not bounce off the floor foot. The top leg does the work.'), C('Whole foot on the step, with no heel hanging off the edge.'), C('Do not use a chair with wheels, a stool or anything that rocks.')],
      demo: 'step up exercise proper form beginner',
      easier: 'chair_squat', harder: 'reverse_lunge',
    },
    bulgarian_split_squat: {
      type: 'perSide', name: 'Rear-foot-raised split squat', g: 'legs', s: 'quad', role: 'main', lvl: 3, needs: [], style: 'calisthenics', avoid: ['knees'],
      muscle: 'Thighs and glutes', equip: 'Sturdy chair or sofa against a wall',
      sets: 3, reps: [6, 10], start: null, rest: 90, tempo: [3, 1, 2], anim: A.bulgarian_split_squat,
      setup: ['Push a sturdy chair or low sofa against a wall so it cannot slide.', 'Stand a long step in front of it, facing away.', 'Rest the top of one foot on the seat behind you.', 'Hands on your hips, or one hand on a wall for balance.'],
      move: ['Lower straight down for 3 s until the front thigh is about level.', 'Pause 1 s without resting on the back leg.', 'Push through the whole front foot to rise in 2 s.', 'Do all reps on one leg, then switch.'],
      feel: 'Thigh and glute of the front leg. A mild stretch at the front of the back hip is normal.',
      cautions: [C('Practise getting your foot on and off the seat first. Hold a wall while you do it.'), C('If the front heel lifts, move that foot further forward.'), C('Keep your ribs down. Do not arch your lower back.', true)],
      demo: 'bulgarian split squat bodyweight proper form',
      easier: 'split_squat', harder: 'single_leg_chair_squat',
    },
    single_leg_chair_squat: {
      type: 'perSide', name: 'One-leg chair squat', g: 'legs', s: 'quad', role: 'main', lvl: 3, needs: [], style: 'calisthenics', avoid: ['knees'],
      muscle: 'Thighs and glutes', equip: 'Sturdy chair against a wall',
      sets: 3, reps: [5, 8], start: null, rest: 90, tempo: [3, 1, 2], anim: A.single_leg_chair_squat,
      setup: ['Put a sturdy chair with its back against a wall so it cannot slide.', 'Stand just in front of it on one leg, the other leg held out in front.', 'Reach both arms forward for balance.'],
      move: ['Push your hips back and lower on one leg for 3 s until you touch the seat.', 'Touch it lightly for 1 s. Do not drop.', 'Lean forward, push through your whole foot and stand up on the same leg.', 'Do all reps on one leg, then switch.'],
      feel: 'Thigh and glute of the standing leg.',
      cautions: [C('Too hard? Add a firm cushion to the seat, or sit down on one leg and stand up on two.'), C('The knee stays in line with the toes. Stop the set when it starts to fall inward.'), C('Keep your back long as you sit.', true)],
      demo: 'single leg squat to chair form',
      easier: 'bulgarian_split_squat', harder: null,
    },
    wall_sit: {
      name: 'Wall sit', g: 'legs', s: 'quadiso', role: 'acc', lvl: 1, needs: [], style: 'calisthenics', type: 'time', avoid: ['knees'],
      muscle: 'Front of the thighs', equip: 'Clear wall',
      sets: 3, reps: [20, 30], start: null, rest: 60, anim: A.wall_sit,
      setup: ['Lean your whole back on a solid wall. Wear shoes or go barefoot so your feet grip.', 'Walk your feet about two foot-lengths out, hip-width apart.', 'Cross your arms on your chest.'],
      move: ['Slide down until your knees are above your ankles and your thighs are about level.', 'Hold and breathe normally.', 'Slide back up before your legs give out. Add 5 s when it feels easy.'],
      feel: 'Front of the thighs.',
      cautions: [C('Stay higher on the wall if level thighs are too much.'), C('Do not hold your breath or push on your legs with your hands.'), C('Keep your lower back against the wall.', true)],
      demo: 'wall sit exercise proper form',
      easier: 'chair_squat', harder: 'bodyweight_squat',
    },
    hamstring_walkout: {
      name: 'Hamstring walkout', g: 'legs', s: 'ham', role: 'acc', lvl: 1, needs: [], style: 'calisthenics', avoid: [],
      muscle: 'Hamstrings and glutes', equip: 'Mat or soft floor',
      sets: 2, reps: [5, 8], start: null, rest: 60, tempo: [3, 1, 3], anim: A.hamstring_walkout,
      setup: ['Lie on your back, knees bent, feet hip-width apart.', 'Dig your heels in and lift your toes.', 'Lift your hips until your shoulders, hips and knees make a line.'],
      move: ['Walk your heels away from you in small steps, left then right.', 'Stop when your hips start to drop.', 'Walk the heels back in with the hips up. Out and back is one rep.'],
      feel: 'Back of the thighs, then the glutes.',
      cautions: [C('Go out only a step or two at first. The back of the thigh can cramp. If it does, lower down and stretch it gently.'), C('Ribs down. If you feel it in your lower back, take fewer steps.', true)],
      demo: 'hamstring walkout exercise form',
      easier: 'glute_bridge', harder: 'single_leg_bridge',
    },
    single_leg_bridge: {
      type: 'perSide', name: 'One-leg glute bridge', g: 'glutes', s: 'hinge', role: 'main', lvl: 2, needs: [], style: 'calisthenics', avoid: [],
      muscle: 'Glutes and hamstrings', equip: 'Mat or soft floor',
      sets: 3, reps: [8, 12], start: null, rest: 60, tempo: [2, 1, 3], anim: A.single_leg_bridge,
      setup: ['Lie on your back, knees bent, feet flat, arms by your sides.', 'Straighten one leg so both thighs stay side by side.', 'Ribs down, chin gently tucked.'],
      move: ['Push through the heel on the floor and lift your hips for 2 s.', 'Stop when shoulders, hips and knee make a line. Squeeze 1 s.', 'Lower for 3 s.', 'Do all reps on one leg, then switch.'],
      feel: 'Glute of the leg on the floor.',
      cautions: [C('Keep both hip bones level. If one side drops, go back to two feet.'), C('Do not arch your lower back to get higher.', true)],
      demo: 'single leg glute bridge proper form',
      easier: 'glute_bridge', harder: 'db_hip_thrust',
    },
    side_leg_raise: {
      name: 'Side-lying leg raise', g: 'glutes', s: 'abd', role: 'acc', lvl: 1, needs: [], style: 'calisthenics', type: 'perSide', avoid: [],
      muscle: 'Side of the glutes', equip: 'Mat or soft floor',
      sets: 2, reps: [12, 15], start: null, rest: 45, tempo: [2, 1, 3], anim: A.side_leg_raise,
      setup: ['Lie on your side in a straight line, hips stacked one above the other.', 'Rest your head on your lower arm, or prop it on your hand.', 'Put your top hand on the floor in front of you. Bend the lower knee if you wobble.'],
      move: ['Lift the top leg for 2 s, about 30 to 45 degrees. Lead with the heel.', 'Hold 1 s, toes pointing forward, not up.', 'Lower for 3 s without letting the leg rest. Do all reps, then turn over.'],
      feel: 'Side of the hip on the top leg.',
      cautions: [C('A small lift is right. If your hips roll back, you have gone too high.'), C('Keep your waist long and still.', true)],
      demo: 'side lying hip abduction leg raise form',
      easier: null, harder: 'band_side_step',
    },
    single_leg_calf_raise: {
      name: 'One-leg calf raise', g: 'legs', s: 'calf', role: 'acc', lvl: 2, needs: [], style: 'calisthenics', type: 'perSide', avoid: [],
      muscle: 'Calves', equip: 'Wall for balance',
      sets: 2, reps: [8, 12], start: null, rest: 45, tempo: [2, 1, 3], anim: A.single_leg_calf_raise,
      setup: ['Stand facing a wall with your fingertips on it.', 'Lift one foot behind you.', 'Standing knee straight but not locked, body tall.'],
      move: ['Rise onto the ball of your foot for 2 s.', 'Pause 1 s at the top.', 'Lower for 3 s until the heel is down. Do all reps, then switch feet.'],
      feel: 'Calf of the standing leg.',
      cautions: [C('Start with 2 sets. Calves get very sore when you do too many too soon.'), C('Keep your weight over the big toe side. Do not roll to the outside of the foot.'), C('Stop if you feel a sharp pull at the heel.')],
      demo: 'single leg calf raise standing form',
      easier: 'calf_raise', harder: null,
    },
    crunch: {
      name: 'Crunch', g: 'core', s: 'core', role: 'acc', lvl: 1, needs: [], style: 'calisthenics', avoid: ['neck'],
      muscle: 'Front of the belly', equip: 'Mat or soft floor',
      sets: 3, reps: [10, 15], start: null, rest: 45, tempo: [2, 1, 3], anim: A.crunch,
      setup: ['Lie on your back, knees bent, feet flat.', 'Fingertips lightly behind your ears, elbows wide.', 'Keep a fist of space between your chin and chest.'],
      move: ['Breathe out and curl your ribs toward your hips for 2 s.', 'Stop when your shoulder blades leave the floor. Squeeze 1 s.', 'Lower slowly for 3 s.'],
      feel: 'Front of the belly, not the neck.',
      cautions: [C('Do not pull on your head. If your neck gets tired, cross your arms on your chest.'), C('This is a short curl, not a full sit-up. The lower back stays on the floor.', true)],
      demo: 'crunch exercise proper form beginner',
      easier: 'dead_bug', harder: 'bicycle_crunch',
    },
    reverse_crunch: {
      name: 'Reverse crunch', g: 'core', s: 'core', role: 'acc', lvl: 1, needs: [], style: 'calisthenics', avoid: [],
      muscle: 'Belly, mostly the lower part', equip: 'Mat or soft floor',
      sets: 3, reps: [8, 12], start: null, rest: 45, tempo: [2, 1, 3], anim: A.reverse_crunch,
      setup: ['Lie on your back, arms by your sides, palms down.', 'Lift your feet so your knees are above your hips, bent about 90 degrees.', 'Head and shoulders stay relaxed on the floor.'],
      move: ['Breathe out and bring your knees toward your chest for 2 s.', 'Roll your tailbone a little way off the floor. Squeeze 1 s.', 'Lower your hips for 3 s until your knees are above them again.'],
      feel: 'Belly, lower down than in a crunch.',
      cautions: [C('No kicking or swinging. Your belly rolls the hips up.'), C('Do not let your feet drop past your hips, or your lower back will arch.', true)],
      demo: 'reverse crunch proper form',
      easier: 'dead_bug', harder: 'leg_raise',
    },
    leg_raise: {
      name: 'Lying leg raise', g: 'core', s: 'core', role: 'acc', lvl: 2, needs: [], style: 'calisthenics', lumbar: true, avoid: [],
      muscle: 'Belly and front of the hips', equip: 'Mat or soft floor',
      sets: 3, reps: [6, 10], start: null, rest: 60, tempo: [3, 0.5, 2], anim: A.leg_raise,
      setup: ['Lie on your back, arms by your sides, palms down.', 'Raise both legs above your hips, knees almost straight.', 'Press your lower back flat into the floor.'],
      move: ['Lower both legs together for 3 s.', 'Stop just before your lower back starts to lift.', 'Raise them back over your hips in 2 s, breathing out.'],
      feel: 'Belly working hard to keep your back flat.',
      cautions: [C('Lumbar alert: when your lower back lifts off the floor, the legs are too low. Shorten the range or bend your knees.', true), C('No swinging the legs up.')],
      demo: 'lying leg raise proper form lower back flat',
      easier: 'reverse_crunch', harder: 'hollow_hold',
    },
    bicycle_crunch: {
      name: 'Slow bicycle crunch', g: 'core', s: 'core', role: 'acc', lvl: 2, needs: [], style: 'calisthenics', type: 'perSide', avoid: ['neck'],
      muscle: 'Front and sides of the belly', equip: 'Mat or soft floor',
      sets: 3, reps: [8, 12], start: null, rest: 45, tempo: [2, 1, 2], anim: A.bicycle_crunch,
      setup: ['Lie on your back, fingertips lightly behind your ears.', 'Lift your shoulder blades and both feet off the floor.', 'Press your lower back down.'],
      move: ['Bring one knee in as you straighten the other leg, for 2 s.', 'Turn your ribs so the opposite elbow moves toward the bent knee. Hold 1 s.', 'Switch sides slowly. Breathe out on each turn.'],
      feel: 'Front and sides of the belly.',
      cautions: [C('Slow is the point. Fast reps only pull on your neck.'), C('Do not pull your head forward with your hands.'), C('If your lower back lifts, hold the long leg higher.', true)],
      demo: 'slow bicycle crunch proper form',
      easier: 'crunch', harder: 'hollow_hold',
    },
    hollow_hold: {
      name: 'Hollow hold', g: 'core', s: 'core', role: 'acc', lvl: 2, needs: [], style: 'calisthenics', type: 'time', lumbar: true, avoid: ['neck'],
      muscle: 'Whole front of the core', equip: 'Mat or soft floor',
      sets: 3, reps: [10, 20], start: null, rest: 60, anim: A.hollow_hold,
      setup: ['Lie on your back, legs together, arms reaching past your ears.', 'Press your lower back flat into the floor.', 'Tuck your chin a little.'],
      move: ['Lift your shoulder blades, arms and legs a little way off the floor.', 'Hold a long, shallow banana shape and keep breathing.', 'Too hard? Bend your knees or reach your arms forward.'],
      feel: 'The whole front of the belly.',
      cautions: [C('Lumbar alert: end the hold as soon as your lower back lifts off the floor.', true), C('Higher legs make it easier. Start high.'), C('Keep space between your chin and chest.')],
      demo: 'hollow body hold beginner progression',
      easier: 'dead_bug', harder: 'hanging_knee_raise',
    },
    mountain_climber: {
      name: 'Slow mountain climber', g: 'core', s: 'core', role: 'acc', lvl: 1, needs: [], style: 'calisthenics', type: 'perSide', avoid: ['wrists', 'shoulders'],
      muscle: 'Belly, hips and shoulders', equip: 'Floor space only',
      sets: 3, reps: [6, 10], start: null, rest: 45, tempo: [1, 0.5, 1], anim: A.mountain_climber,
      setup: ['Start at the top of a push-up: hands under your shoulders, arms straight.', 'Make one straight line from head to heels.', 'Brace your belly and press the floor away.'],
      move: ['Bring one knee toward your chest for 1 s without moving your hips.', 'Pause, then put the foot back.', 'Do the other leg. Keep it slow and quiet.'],
      feel: 'Belly, with the shoulders working to hold you up.',
      cautions: [C('Hips level with your shoulders. Do not let them pike up or sag.', true), C('Too hard? Put your hands on a sturdy table that is pushed against a wall.')],
      demo: 'slow mountain climber exercise form',
      easier: 'plank', harder: 'plank_shoulder_tap',
    },
    plank_shoulder_tap: {
      name: 'Plank shoulder tap', g: 'core', s: 'core', role: 'acc', lvl: 2, needs: [], style: 'calisthenics', type: 'perSide', avoid: ['wrists', 'shoulders'],
      muscle: 'Belly, sides and shoulders', equip: 'Floor space only',
      sets: 3, reps: [6, 10], start: null, rest: 45, tempo: [1, 0.5, 1], anim: A.plank_shoulder_tap,
      setup: ['Start at the top of a push-up: hands under your shoulders, arms straight.', 'Set your feet wider than your hips.', 'Brace your belly and squeeze your glutes.'],
      move: ['Lift one hand and tap the opposite shoulder.', 'Put it down softly. Your hips stay level.', 'Tap with the other hand. Go slowly.'],
      feel: 'Belly and sides fighting the twist, plus the shoulders.',
      cautions: [C('If your hips rock, set your feet wider or tap from your knees.'), C('End the set if your lower back sags.', true)],
      demo: 'plank shoulder taps proper form',
      easier: 'mountain_climber', harder: 'hollow_hold',
    },
    hanging_knee_raise: {
      name: 'Hanging knee raise', g: 'core', s: 'core', role: 'acc', lvl: 2, needs: [['pullup_bar']], style: 'calisthenics', avoid: ['shoulders'],
      muscle: 'Belly, front of the hips, grip', equip: 'Pull-up bar',
      sets: 3, reps: [6, 10], start: null, rest: 75, tempo: [2, 1, 3], anim: A.hanging_knee_raise,
      setup: ['Check that the bar is locked in place and takes your weight. Use a sturdy step to reach it.', 'Hold it a little wider than your shoulders, thumbs around the bar.', 'Pull your shoulders down away from your ears and hang still.'],
      move: ['Breathe out and lift both knees for 2 s until your thighs are at least level.', 'Curl your hips up a little. Squeeze 1 s.', 'Lower for 3 s until you hang still again.'],
      feel: 'Belly and the front of the hips.',
      cautions: [C('No swinging. Stop your body before each rep.'), C('Step down from the bar. Do not jump off.'), C('Do not arch your lower back at the bottom.', true)],
      demo: 'hanging knee raise proper form beginner',
      easier: 'reverse_crunch', harder: null,
    },
  };

  // ---------- three short cues per move ----------
  const CUES = {
    bodyweight_squat: ['Sit back and down.', 'Knees follow your toes.', 'Heels stay on the floor.'],
    chair_squat: ['Hips back to the seat.', 'Touch it, do not drop.', 'Lean forward to stand.'],
    reverse_lunge: ['Step straight back.', 'Back knee just above the floor.', 'Push through the front foot.'],
    step_up: ['Whole foot on the step.', 'Push with the top leg.', 'Step down slowly.'],
    bulgarian_split_squat: ['Front leg does the work.', 'Lower straight down.', 'Front heel stays down.'],
    single_leg_chair_squat: ['Arms forward for balance.', 'Slow all the way down.', 'Knee follows the toes.'],
    wall_sit: ['Whole back on the wall.', 'Knees above ankles.', 'Keep breathing.'],
    hamstring_walkout: ['Hips stay up.', 'Small heel steps.', 'Walk out, then back in.'],
    single_leg_bridge: ['Push through one heel.', 'Hips stay level.', 'Squeeze the glute at the top.'],
    side_leg_raise: ['Hips stacked, body long.', 'Toes point forward.', 'Small, slow lift.'],
    single_leg_calf_raise: ['Fingertips on the wall.', 'Pause at the top.', 'Lower for 3 seconds.'],
    crunch: ['Ribs toward hips.', 'Hands light, no pulling.', 'Shoulder blades up only.'],
    reverse_crunch: ['Knees toward your chest.', 'Tailbone rolls off the floor.', 'Lower slowly, no swing.'],
    leg_raise: ['Lower back pressed down.', 'Lower the legs slowly.', 'Stop before the back lifts.'],
    bicycle_crunch: ['Slow, not fast.', 'Turn from the ribs.', 'One leg in, one leg long.'],
    hollow_hold: ['Lower back flat.', 'Long arms and legs.', 'Legs higher if too hard.'],
    mountain_climber: ['Shoulders over hands.', 'One knee in, slowly.', 'Hips stay level.'],
    plank_shoulder_tap: ['Feet wide.', 'Tap the opposite shoulder.', 'Hips stay still.'],
    hanging_knee_raise: ['Shoulders down, hang still.', 'Knees up, curl the hips.', 'Lower slowly, no swing.'],
  };

  FP.exercises = Object.assign(FP.exercises || {}, X);
  FP.cues = Object.assign(FP.cues || {}, CUES);
})();
