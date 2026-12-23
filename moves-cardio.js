/* FormPilot: cardio and mobility moves, plus warm-ups and cool-downs that need no gym.
   Loads after data.js and adds to window.FP. Same shapes as data.js: see the notes at the top of that file.
   Animation coordinates: ground at y=249, angles 0 = down, 90 = forward (right), 180 = up, -90 = backward (left).
   iv (interval cardio) is in seconds: warm, then work + rest repeated, then cool. minutes is the whole length. */
(function () {
  const FP = window.FP;
  if (!FP) return;
  const G = 249;
  const ground = { k: 'line', a: [10, G], b: [290, G], w: 2, o: 0.35 };
  const STAND = { hip: [150, 152], tr: 180, th: 0, sh: 0, th2: 0, sh2: 0 };
  const C = (t, back) => ({ t, back: !!back });
  const iv = (work, rest, workLabel, restLabel, warm, cool) => ({ work, rest, workLabel, restLabel, warm, cool });
  // a short label beside the body (a top label would cover the face of a standing figure)
  const tag = (label, y, x) => ({ t: 'line', a: [x || 292, y || 70], b: [x || 292, y || 70], label });
  // a loop drawn with short lines (the jump rope seen from the front)
  const loop = (cx, cy, rx, ry, o) => Array.from({ length: 32 }, (_, i) => {
    const p = (n) => [Math.round((cx + Math.cos((n / 32) * 2 * Math.PI) * rx) * 10) / 10, Math.round((cy + Math.sin((n / 32) * 2 * Math.PI) * ry) * 10) / 10];
    return { k: 'line', a: p(i), b: p(i + 1), w: 3, o };
  });

  // one stride as a smooth cycle: feet travel back along the ground and swing forward through the air
  const stride = (o) => ({
    side: {
      scene: [ground],
      frames: [{ ...STAND, hip: o.hip, tr: o.tr, kb: 1, kb2: 1, eb: -1, eb2: -1 }],
      cycle: { period: o.period, parts: [
        { j: 'foot', c: o.foot, rx: o.rx, ry: o.ry, ph: 0, flat: 245 }, { j: 'foot2', c: o.foot, rx: o.rx, ry: o.ry, ph: 180, flat: 245 },
        { j: 'hand', c: o.hand, rx: o.hx, ry: o.hy, ph: 180 }, { j: 'hand2', c: o.hand, rx: o.hx, ry: o.hy, ph: 0 },
      ] },
      label: o.label, hot: o.hot || ['quads', 'calves'],
      guides: [{ t: 'spine' }, tag(o.guide)],
    },
  });

  // on-the-spot stepping: stand, one side, stand, other side
  const DOWN = { ua: 6, fa: 24, ua2: 6, fa2: 24 };
  const spot = (up, d, label, guide, hot, opt) => {
    const o = opt || {};
    const near = { ...STAND, hip: [150, o.y || 152], th: up, sh: up - 80, ua: -30, fa: 50, ua2: 34, fa2: 122 };
    const far = { ...STAND, hip: [150, o.y || 152], th2: up, sh2: up - 80, ua: 34, fa: 122, ua2: -30, fa2: 50 };
    return { side: {
      scene: [ground], frames: [{ ...STAND, ...DOWN }, near, far],
      seq: [[1, d, label], [0, d, label], [2, d, label], [0, d, label]], hot, guides: [{ t: 'spine' }, tag(guide)],
    } };
  };

  const FEET = { kn: [3, 48], an: [5, 94] };

  // ---------- animations ----------
  const A = {
    brisk_walk: stride({ hip: [150, 155], tr: 178, period: 1.0, foot: [150, 246], rx: 25, ry: 14, hand: [166, 126], hx: 20, hy: 7, label: 'BRISK PACE', guide: 'tall, eyes ahead' }),
    easy_run: stride({ hip: [150, 152], tr: 174, period: 0.74, foot: [146, 230], rx: 34, ry: 24, hand: [170, 118], hx: 20, hy: 9, label: 'EASY PACE', guide: 'tall, light steps' }),
    walk_run_run: stride({ hip: [150, 153], tr: 175, period: 0.82, foot: [147, 233], rx: 29, ry: 20, hand: [170, 120], hx: 17, hy: 7, label: 'SLOW RUN', guide: 'slow enough to talk' }),
    walk_run_walk: stride({ hip: [150, 154], tr: 179, period: 1.15, foot: [150, 246], rx: 21, ry: 11, hand: [160, 142], hx: 17, hy: 4, label: 'EASY WALK', guide: 'breath settles' }),
    run_fast: stride({ hip: [148, 151], tr: 170, period: 0.56, foot: [146, 224], rx: 42, ry: 32, hand: [174, 112], hx: 26, hy: 15, label: 'FAST BUT SMOOTH', guide: 'not a sprint', hot: ['quads', 'glutes', 'calves'] }),
    run_easy_walk: stride({ hip: [150, 154], tr: 179, period: 1.1, foot: [150, 246], rx: 22, ry: 12, hand: [162, 138], hx: 17, hy: 5, label: 'WALK OR SLOW JOG', guide: 'get your breath back' }),

    bike_intervals: {
      side: {
        scene: [ground, { k: 'line', a: [118, 178], b: [152, 228], w: 6, o: 0.5 }, { k: 'line', a: [152, 228], b: [200, 140], w: 6, o: 0.5 }, { k: 'line', a: [102, 177], b: [134, 177], w: 7, o: 0.7 }, { k: 'line', a: [192, 138], b: [212, 134], w: 6, o: 0.7 }, { k: 'circle', c: [152, 228], r: 20 }, { k: 'line', a: [100, G], b: [212, G], w: 8, o: 0.45 }],
        frames: [{ hip: [120, 168], tr: 146, nk: 152, kb: 1, kb2: 1, hand: [204, 134], eb: -1 }],
        cycle: { period: 0.62, parts: [{ j: 'foot', c: [152, 228], rx: 17, ry: 17, ph: 0 }, { j: 'foot2', c: [152, 228], rx: 17, ry: 17, ph: 180 }] },
        label: 'FAST LEGS', hot: ['quads', 'glutes'],
        guides: [{ t: 'spine', label: 'hips still, back long' }],
      },
    },

    row_intervals: {
      side: {
        scene: [ground, { k: 'line', a: [40, 232], b: [228, 232], w: 5, o: 0.45 }, { k: 'circle', c: [240, 196], r: 18 }, { k: 'line', a: [204, 206], b: [216, 232], w: 6, o: 0.6 }, { k: 'cable', a: [230, 188], j: 'hand' }, { k: 'handle', j: 'hand' }],
        frames: [
          { hip: [148, 220], tr: 164, foot: [202, 221], foot2: [202, 217], kb: 1, kb2: 1, hand: [204, 168], eb: -1 },
          { hip: [116, 220], tr: 170, foot: [202, 221], foot2: [202, 217], kb: 1, kb2: 1, hand: [184, 170], eb: -1 },
          { hip: [114, 220], tr: 192, foot: [202, 221], foot2: [202, 217], kb: 1, kb2: 1, hand: [122, 176], eb: -1 },
          { hip: [116, 220], tr: 166, foot: [202, 221], foot2: [202, 217], kb: 1, kb2: 1, hand: [190, 172], eb: -1 },
        ],
        seq: [[1, 0.5, 'PUSH THE LEGS'], [2, 0.45, 'LEAN, THEN PULL'], [3, 0.5, 'ARMS AWAY'], [0, 0.9, 'SLIDE IN SLOWLY']],
        hot: ['quads', 'upperBack', 'lats'],
        guides: [{ t: 'spine', label: 'back long the whole time' }],
      },
    },

    jump_rope: {
      front: {
        scene: [ground, ...loop(150, 144, 60, 107, 1), { k: 'handle', j: 'hand' }, { k: 'handle', j: 'hand2' }],
        frames: [
          { py: 157, el: [15, 35], hd: [33, 58], kn: [8, 45], an: [3, 89] },
          { py: 142, el: [15, 38], hd: [33, 65], kn: [3, 48], an: [1, 94] },
        ],
        seq: [[1, 0.26, 'SMALL HOP'], [0, 0.26, 'SOFT LANDING']],
        hot: ['quads'],
        guides: [tag('small hops')],
      },
      side: {
        scene: [ground, { k: 'circle', c: [152, 144], r: 107, o: 1 }, { k: 'handle', j: 'hand' }],
        frames: [
          { hip: [148, 159], tr: 177, foot: [150, 246], foot2: [146, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, hand: [174, 140], eb: -1 },
          { hip: [150, 142], tr: 180, foot: [150, 235], foot2: [146, 235], kb: 1, kb2: 1, ft: 48, ft2: 48, hand: [175, 126], eb: -1 },
        ],
        seq: [[1, 0.26, 'SMALL HOP'], [0, 0.26, 'SOFT LANDING']],
        hot: ['calves', 'quads'],
        guides: [tag('rope path', 150, 84)],
      },
    },

    indoor_march: spot(78, 0.36, 'MARCH ON THE SPOT', 'tall, swing the arms', ['quads', 'core']),
    high_knees: spot(92, 0.17, 'QUICK KNEES', 'land softly', ['quads', 'core', 'calves'], { y: 149 }),
    circuit_march: spot(64, 0.38, 'STEADY MARCH', 'easy pace', ['quads']),

    side_step: {
      front: {
        scene: [ground],
        frames: [
          { py: 152, el: [10, 36], hd: [-6, 58], kn: [3, 48], an: [4, 94], kn2: [3, 48], an2: [4, 94] },
          { py: 157, el: [34, 14], hd: [62, 0], kn: [18, 42], an: [36, 86], kn2: [5, 47], an2: [4, 89] },
          { py: 157, el: [34, 14], hd: [62, 0], kn: [5, 47], an: [4, 89], kn2: [18, 42], an2: [36, 86] },
        ],
        seq: [[1, 0.5, 'STEP OUT'], [0, 0.5, 'FEET TOGETHER'], [2, 0.5, 'OTHER SIDE'], [0, 0.5, 'FEET TOGETHER']],
        hot: ['quads', 'glutes'],
        guides: [tag('one foot stays down', 66)],
      },
    },
    heel_tap: {
      side: {
        scene: [ground],
        frames: [
          { ...STAND, ...DOWN, foot: [150, 245.5], foot2: [146, 245.5], kb: 1, kb2: 1, ft: 90, ft2: 90 },
          { ...STAND, hip: [148, 156], tr: 180, foot: [187, 240], kb: 1, ft: 132, foot2: [148, 246], kb2: 1, ft2: 90, ua: 62, fa: 84, ua2: 58, fa2: 82 },
          { ...STAND, hip: [148, 156], tr: 180, foot2: [187, 240], kb2: 1, ft2: 132, foot: [148, 246], kb: 1, ft: 90, ua: 62, fa: 84, ua2: 58, fa2: 82 },
        ],
        seq: [[1, 0.5, 'HEEL FORWARD'], [0, 0.5, 'BACK TO STAND'], [2, 0.5, 'OTHER HEEL'], [0, 0.5, 'BACK TO STAND']],
        hot: ['quads', 'hams'],
        guides: [{ t: 'spine' }, tag('heel down, toes up')],
      },
    },
    step_back: {
      side: {
        scene: [ground],
        frames: [
          { ...STAND, ...DOWN, foot: [150, 245.5], foot2: [146, 245.5], kb: 1, kb2: 1, ft: 90, ft2: 90 },
          { ...STAND, hip: [152, 159], tr: 170, foot: [160, 246], kb: 1, ft: 90, foot2: [104, 236], kb2: 1, ft2: 42, ua: 72, fa: 88, ua2: 68, fa2: 86 },
          { ...STAND, hip: [152, 159], tr: 170, foot2: [160, 246], kb2: 1, ft2: 90, foot: [104, 236], kb: 1, ft: 42, ua: 72, fa: 88, ua2: 68, fa2: 86 },
        ],
        seq: [[1, 0.6, 'STEP BACK, REACH'], [0, 0.6, 'STAND TALL'], [2, 0.6, 'OTHER LEG'], [0, 0.6, 'STAND TALL']],
        hot: ['glutes', 'quads'],
        guides: [{ t: 'spine' }, tag('front heel down')],
      },
    },

    jab_cross: {
      side: {
        scene: [ground],
        frames: [
          { hip: [148, 159], tr: 175, foot: [122, 241], kb: 1, ft: 58, foot2: [180, 246], kb2: 1, ft2: 90, hand: [178, 80], eb: -1, hand2: [186, 76], eb2: -1 },
          { hip: [151, 159], tr: 172, foot: [122, 241], kb: 1, ft: 58, foot2: [180, 246], kb2: 1, ft2: 90, hand: [180, 80], eb: -1, hand2: [231, 84], eb2: -1 },
          { hip: [158, 160], tr: 168, foot: [128, 237], kb: 1, ft: 42, foot2: [180, 246], kb2: 1, ft2: 90, hand: [242, 84], eb: -1, hand2: [194, 78], eb2: -1 },
        ],
        seq: [[1, 0.28, 'JAB'], [0, 0.28, 'HANDS BACK UP'], [2, 0.32, 'CROSS'], [0, 0.6, 'HANDS BACK UP']],
        hot: ['delts', 'core'],
        guides: [{ t: 'spine' }, tag('hands back to chin')],
      },
    },
    body_punch: {
      side: {
        scene: [ground],
        frames: [
          { hip: [148, 159], tr: 175, foot: [122, 241], kb: 1, ft: 58, foot2: [180, 246], kb2: 1, ft2: 90, hand: [178, 80], eb: -1, hand2: [186, 76], eb2: -1 },
          { hip: [150, 180], tr: 163, foot: [122, 241], kb: 1, ft: 58, foot2: [180, 246], kb2: 1, ft2: 90, hand: [238, 120], eb: -1, hand2: [196, 102], eb2: -1 },
        ],
        seq: [[1, 0.55, 'BEND THE KNEES, PUNCH LOW'], [0, 0.6, 'STAND, HANDS UP']],
        hot: ['quads', 'core', 'delts'],
        guides: [{ t: 'spine' }, tag('bend the knees')],
      },
    },
    duck: {
      side: {
        scene: [ground],
        frames: [
          { hip: [148, 159], tr: 175, nk: 175, foot: [122, 241], kb: 1, ft: 58, foot2: [180, 246], kb2: 1, ft2: 90, hand: [178, 80], eb: -1, hand2: [186, 76], eb2: -1 },
          { hip: [142, 182], tr: 162, nk: 168, foot: [122, 241], kb: 1, ft: 58, foot2: [180, 246], kb2: 1, ft2: 90, hand: [188, 106], eb: -1, hand2: [195, 102], eb2: -1 },
        ],
        seq: [[1, 0.6, 'DUCK DOWN'], [0, 0.6, 'BACK UP']],
        hot: ['quads', 'glutes'],
        guides: [{ t: 'spine' }, tag('chest up, eyes ahead')],
      },
    },

    fast_squat: {
      side: {
        scene: [ground],
        frames: [
          { ...STAND, foot: [150, 246], foot2: [146, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, ua: -8, fa: 6, ua2: -8, fa2: 6 },
          { hip: [116, 194], tr: 150, foot: [150, 246], foot2: [146, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, ua: 84, fa: 92, ua2: 84, fa2: 92 },
        ],
        seq: [[1, 0.6, 'SIT BACK'], [0, 0.5, 'STAND UP FAST']],
        hot: ['quads', 'glutes'],
        guides: [{ t: 'spine' }, tag('heels down, chest up')],
      },
    },
    jumping_jack: {
      front: {
        scene: [ground],
        frames: [
          { py: 153, el: [12, 36], hd: [18, 69], kn: [4, 47], an: [3, 93] },
          { py: 146, el: [38, 0], hd: [71, -4], kn: [12, 46], an: [20, 91] },
          { py: 161, el: [22, -31], hd: [6, -62], kn: [23, 40], an: [40, 85] },
        ],
        seq: [[1, 0.17, 'JUMP OUT'], [2, 0.17, 'JUMP OUT'], [1, 0.17, 'JUMP IN'], [0, 0.17, 'JUMP IN']],
        hot: ['quads', 'delts'],
        guides: [tag('land softly', 185)],
      },
    },
    climber: {
      side: {
        scene: [ground],
        frames: [
          { hip: [143, 192], tr: 105, nk: 100, foot: [60, 234], ft: 32, foot2: [142, 232], ft2: 10, kb: 1, kb2: 1, hand: [210, 246], hand2: [206, 246], eb: -1, eb2: -1 },
          { hip: [143, 192], tr: 105, nk: 100, foot: [142, 232], ft: 10, foot2: [60, 234], ft2: 32, kb: 1, kb2: 1, hand: [210, 246], hand2: [206, 246], eb: -1, eb2: -1 },
          { hip: [143, 190], tr: 104, nk: 99, foot: [101, 226], ft: 10, foot2: [101, 226], ft2: 10, kb: 1, kb2: 1, hand: [210, 246], hand2: [206, 246], eb: -1, eb2: -1 },
        ],
        seq: [[2, 0.17, 'SWITCH FEET'], [1, 0.17, 'KNEE IN'], [2, 0.17, 'SWITCH FEET'], [0, 0.17, 'KNEE IN']],
        hot: ['core', 'quads', 'delts'],
        guides: [{ t: 'text', label: 'hips level with the shoulders' }],
      },
    },

    // bend curves the drawn back (plus = rounded up, minus = belly down); an engine without it draws a straight trunk
    cat_cow: {
      side: {
        scene: [ground],
        frames: [
          { hip: [112, 194], tr: 102, nk: 134, bend: -12, th: 2, sh: -90, th2: 0, sh2: -90, ft: -90, ft2: -90, hand: [184, 246], hand2: [180, 246], eb: -1, eb2: -1 },
          { hip: [114, 196], tr: 107, nk: 58, bend: 15, th: -1, sh: -90, th2: -3, sh2: -90, ft: -90, ft2: -90, hand: [184, 246], hand2: [180, 246], eb: -1, eb2: -1 },
        ],
        labels: ['ROUND UP, BREATHE OUT', 'PAUSE', 'BELLY DOWN, BREATHE IN', ''],
        tempo: [2.5, 0.5, 2.5, 0.5],
        hot: ['core', 'upperBack'],
        guides: [{ t: 'text', label: 'move slowly with the breath' }],
      },
    },
    childs_pose: {
      side: {
        scene: [ground],
        frames: [
          { hip: [107, 201], tr: 92, nk: 92, foot: [84, 241], foot2: [82, 241], kb: 1, kb2: 1, ft: -90, ft2: -90, hand: [226, 245], hand2: [222, 245], eb: -1, eb2: -1 },
          { hip: [88, 221], tr: 86, nk: 74, foot: [84, 241], foot2: [82, 241], kb: 1, kb2: 1, ft: -90, ft2: -90, hand: [226, 245], hand2: [222, 245], eb: -1, eb2: -1 },
        ],
        seq: [[1, 2, 'HIPS BACK TO HEELS'], [1, 5, 'HOLD, BREATHE SLOWLY'], [0, 2, 'COME BACK UP']],
        hot: ['lats', 'glutes'],
        guides: [{ t: 'text', label: 'forehead down, arms long' }],
      },
    },
    thoracic_rotation: {
      side: { // seen from above, lying on the side
        scene: [{ k: 'rect', x: 40, y: 22, w: 196, h: 224, r: 10, o: 0.55 }, { k: 'rect', x: 106, y: 40, w: 52, h: 46, r: 8, o: 1 }],
        frames: [
          { hip: [130, 164], tr: 180, nk: 180, th: 90, sh: 2, th2: 86, sh2: 2, elbow: [168, 98], hand: [202, 98], elbow2: [167, 103], hand2: [201, 104] },
          { hip: [130, 164], tr: 180, nk: 184, th: 90, sh: 2, th2: 86, sh2: 2, elbow: [94, 88], hand: [62, 80], elbow2: [167, 103], hand2: [201, 104] },
        ],
        labels: ['OPEN THE ARM OVER', 'PAUSE, BREATHE OUT', 'CLOSE SLOWLY', ''],
        tempo: [2.5, 1.5, 2.5, 0.5],
        hot: ['upperBack', 'chest'],
        guides: [tag('seen from above', 146)],
      },
    },
    hip_flexor_stretch: {
      side: {
        scene: [ground, { k: 'rect', x: 116, y: 245, w: 34, h: 5, r: 2, o: 0.9 }],
        frames: [
          { hip: [136, 195], tr: 180, foot: [188, 246], kb: 1, ft: 90, th2: 3, sh2: -88, ft2: -90, hand: [162, 178], eb: -1 },
          { hip: [154, 199], tr: 180, foot: [188, 246], kb: 1, ft: 90, th2: -20, sh2: -88, ft2: -90, hand: [180, 180], eb: -1 },
        ],
        seq: [[1, 2, 'TUCK AND SHIFT FORWARD'], [1, 5, 'HOLD, BREATHE'], [0, 2, 'EASE BACK']],
        hot: ['core', 'quads'],
        guides: [{ t: 'spine' }, tag('tailbone tucked')],
      },
    },
    hamstring_stretch: {
      side: {
        scene: [ground],
        frames: [
          { hip: [152, 238], tr: 270, nk: 272, th: 192, sh: 112, ft: 200, foot2: [208, 246], kb2: 1, ft2: 90, hand: [140, 208], eb: 1, hand2: [138, 210], eb2: 1 },
          { hip: [152, 238], tr: 270, nk: 272, th: 194, sh: 178, ft: 262, foot2: [208, 246], kb2: 1, ft2: 90, hand: [138, 208], eb: 1, hand2: [136, 210], eb2: 1 },
        ],
        seq: [[1, 2.5, 'STRAIGHTEN THE KNEE'], [1, 5, 'HOLD, BREATHE'], [0, 2, 'BEND AND REST']],
        hot: ['hams'],
        guides: [{ t: 'text', label: 'hands behind the thigh, hips heavy' }],
      },
    },
    hip_switch: {
      front: {
        scene: [ground],
        frames: [
          { py: 233, tl: 66, el: [19, 34], hd: [28, 72], kn: [20, -34], an: [34, 10], kn2: [20, -34], an2: [34, 10] },
          { py: 233, tl: 66, el: [19, 34], hd: [28, 72], kn: [46, 2], an: [34, 12], kn2: [-13, -8], an2: [32, 11] },
          { py: 233, tl: 66, el: [19, 34], hd: [28, 72], kn: [-13, -8], an: [32, 11], kn2: [46, 2], an2: [34, 12] },
        ],
        seq: [[1, 1.4, 'KNEES TO ONE SIDE'], [1, 0.8, 'PAUSE'], [0, 1.2, 'KNEES UP'], [2, 1.4, 'KNEES TO THE OTHER SIDE'], [2, 0.8, 'PAUSE'], [0, 1.2, 'KNEES UP']],
        hot: ['glutes'],
        guides: [{ t: 'text', label: 'feet wide, heels stay down' }],
      },
    },
    deep_squat_hold: {
      side: {
        scene: [ground],
        frames: [
          { ...STAND, foot: [150, 246], foot2: [146, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, hand: [178, 104], eb: -1 },
          { hip: [116, 218], tr: 152, foot: [150, 246], foot2: [146, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, hand: [178, 176], eb: -1 },
        ],
        seq: [[1, 2.5, 'SIT DOWN SLOWLY'], [1, 5, 'HOLD, BREATHE'], [0, 2, 'STAND UP']],
        hot: ['glutes', 'quads'],
        guides: [{ t: 'spine' }, tag('heels down, chest up')],
      },
      front: {
        scene: [ground],
        frames: [
          { py: 152, tl: 70, el: [8, 36], hd: [-20, 30], kn: [10, 47], an: [18, 93] },
          { py: 218, tl: 62, el: [4, 36], hd: [-20, 20], kn: [38, -8], an: [22, 28] },
        ],
        seq: [[1, 2.5, 'SIT DOWN SLOWLY'], [1, 5, 'HOLD, BREATHE'], [0, 2, 'STAND UP']],
        hot: ['glutes'],
        guides: [tag('elbows inside knees')],
      },
    },
    down_dog: {
      side: {
        scene: [ground],
        frames: [
          { hip: [134, 170], tr: 60, nk: 52, foot: [85, 237], foot2: [81, 237], kb: 1, kb2: 1, ft: 52, ft2: 52, hand: [249, 246], hand2: [245, 246], eb: -1, eb2: -1 },
          { hip: [134, 163], tr: 55, nk: 48, foot: [86, 243], foot2: [82, 243], kb: 1, kb2: 1, ft: 78, ft2: 78, hand: [249, 246], hand2: [245, 246], eb: -1, eb2: -1 },
        ],
        seq: [[1, 2.5, 'HIPS UP, HEELS DOWN'], [1, 5, 'HOLD, BREATHE'], [0, 2, 'SOFTEN THE KNEES']],
        hot: ['hams', 'calves', 'lats'],
        guides: [{ t: 'text', label: 'push the floor away, hips high' }],
      },
    },
    wall_angel: {
      front: {
        scene: [{ k: 'rect', x: 56, y: 6, w: 188, h: 243, r: 2, o: 0.45 }, ground],
        frames: [
          { py: 156, el: [33, 18], hd: [38, -16], ...FEET, an: [5, 90] },
          { py: 156, el: [25, -28], hd: [20, -62], ...FEET, an: [5, 90] },
        ],
        labels: ['SLIDE UP', 'PAUSE', 'SLIDE DOWN', ''],
        hot: ['delts', 'upperBack'],
        guides: [tag('ribs down', 190)],
      },
      side: {
        scene: [ground, { k: 'rect', x: 118, y: 6, w: 10, h: 243, r: 2, o: 0.8 }],
        frames: [
          { hip: [140, 154], tr: 180, foot: [156, 246], foot2: [152, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, elbow: [136, 104], hand: [135, 70], elbow2: [138, 104], hand2: [137, 70] },
          { hip: [140, 154], tr: 180, foot: [156, 246], foot2: [152, 246], kb: 1, kb2: 1, ft: 90, ft2: 90, elbow: [137, 56], hand: [136, 22], elbow2: [139, 56], hand2: [138, 22] },
        ],
        labels: ['SLIDE UP', 'PAUSE', 'SLIDE DOWN', ''],
        hot: ['upperBack'],
        guides: [tag('back on the wall', 130)],
      },
    },
    doorway_stretch: {
      side: {
        scene: [ground, { k: 'rect', x: 140, y: 14, w: 11, h: 235, r: 1, o: 0.9 }],
        frames: [
          { hip: [148, 155], tr: 180, foot: [172, 246], kb: 1, ft: 90, foot2: [128, 245], kb2: 1, ft2: 80, elbow: [146, 88], hand: [146, 54], ua2: 4, fa2: 10 },
          { hip: [164, 157], tr: 180, foot: [178, 246], kb: 1, ft: 90, foot2: [128, 239], kb2: 1, ft2: 56, elbow: [146, 90], hand: [146, 56], ua2: 4, fa2: 10 },
        ],
        seq: [[1, 2, 'STEP THROUGH'], [1, 5, 'HOLD, BREATHE'], [0, 2, 'EASE BACK']],
        hot: ['chest', 'delts'],
        guides: [{ t: 'spine' }, tag('ribs down')],
      },
      front: {
        scene: [ground, { k: 'rect', x: 210, y: 10, w: 12, h: 239, r: 1, o: 0.9 }, { k: 'rect', x: 78, y: 10, w: 12, h: 239, r: 1, o: 0.6 }, { k: 'rect', x: 78, y: 4, w: 144, h: 9, r: 1, o: 0.6 }],
        frames: [
          { py: 152, el: [36, 2], hd: [38, -32], el2: [8, 37], hd2: [10, 70], kn: [3, 48], an: [5, 94] },
          { py: 154, el: [37, 2], hd: [38, -32], el2: [8, 37], hd2: [10, 70], kn: [4, 45], an: [5, 92] },
        ],
        seq: [[1, 2, 'STEP THROUGH'], [1, 5, 'HOLD, BREATHE'], [0, 2, 'EASE BACK']],
        hot: ['chest'],
        guides: [tag('elbow shoulder-high', 150)],
      },
    },
    ankle_rock: {
      side: {
        scene: [ground, { k: 'rect', x: 214, y: 10, w: 10, h: 239, r: 1, o: 0.8 }],
        frames: [
          { hip: [150, 159], tr: 176, foot: [186, 246], kb: 1, ft: 90, foot2: [116, 244], kb2: 1, ft2: 80, hand: [211, 104], eb: -1, hand2: [211, 108], eb2: -1 },
          { hip: [166, 164], tr: 178, foot: [186, 246], kb: 1, ft: 90, foot2: [120, 236], kb2: 1, ft2: 46, hand: [211, 104], eb: -1, hand2: [211, 108], eb2: -1 },
        ],
        labels: ['KNEE TO THE WALL', 'PAUSE', 'ROCK BACK', ''],
        tempo: [2, 1, 2, 0.4],
        hot: ['calves'],
        guides: [tag('front heel stays down', 138, 20)],
      },
    },
    single_leg_balance: {
      side: {
        scene: [ground, { k: 'line', a: [204, 138], b: [204, G], w: 5, o: 0.7 }, { k: 'line', a: [204, 192], b: [244, 192], w: 6, o: 0.7 }, { k: 'line', a: [240, 192], b: [240, G], w: 5, o: 0.7 }],
        frames: [
          { ...STAND, ft: 90, hand: [198, 132], eb: -1, ua2: 4, fa2: 10 },
          { ...STAND, th: 48, sh: -46, ft: 40, hand: [198, 132], eb: -1, ua2: 4, fa2: 10 },
        ],
        seq: [[1, 1.4, 'LIFT ONE FOOT'], [1, 5, 'HOLD, BREATHE'], [0, 1.4, 'FOOT DOWN']],
        hot: ['glutes', 'calves'],
        guides: [{ t: 'spine' }, tag('eyes on one spot')],
      },
      front: {
        scene: [ground],
        frames: [
          { py: 152, el: [14, 35], hd: [28, 66], ...FEET, kn2: [3, 48], an2: [5, 94] },
          { py: 152, el: [28, 26], hd: [56, 44], kn: [8, 20], an: [5, 58], kn2: [1, 48], an2: [-4, 94] },
        ],
        seq: [[1, 1.4, 'LIFT ONE FOOT'], [1, 5, 'HOLD, BREATHE'], [0, 1.4, 'FOOT DOWN']],
        hot: ['glutes'],
        guides: [tag('hips level', 180)],
      },
    },
  };

  // ---------- exercises ----------
  const cardio = { g: 'cardio', role: 'main', style: 'cardio', type: 'cardio' };
  const mob = { g: 'mobility', role: 'acc', style: 'mobility', start: null };
  const OUT = [['outdoors'], ['treadmill']];
  const HEART = 'Stop if you feel chest pain, faint or unusually short of breath, and get medical help.';
  const X = {
    brisk_walk: {
      ...cardio, name: 'Brisk walk', s: 'steady', lvl: 1, needs: OUT, avoid: [],
      muscle: 'Heart, lungs and legs', equip: 'Comfortable shoes and a safe route, or a treadmill', minutes: 20, minutesMax: 30, anim: A.brisk_walk,
      setup: ['Wear comfortable shoes that hold your heel.', 'Pick a flat, well-lit route. On a treadmill, clip on the safety key and start slow.', 'Stand tall, shoulders loose, eyes ahead.'],
      move: ['Start easy for 3 minutes, then pick up the pace.', 'Take quick, short steps and swing the arms from the shoulders.', 'Slow down for the last 3 minutes.'],
      feel: 'Warm and a little breathless. You can still speak in short sentences.',
      cautions: [C('Long steps jar the legs. For more speed, take quicker steps.'), C("Don't hang on to the treadmill rails."), C('Stand tall. Leaning over from the waist tires the back.', true)],
      demo: 'brisk walking technique for beginners', easier: 'indoor_march', harder: 'walk_run',
    },
    walk_run: {
      ...cardio, name: 'Walk and run', s: 'interval', lvl: 1, needs: OUT, avoid: ['knees'],
      muscle: 'Heart, lungs and legs', equip: 'Running shoes and a safe route, or a treadmill', minutes: 25, minutesMax: 30, iv: iv(60, 90, 'Run slowly', 'Walk', 300, 300),
      anim: A.walk_run_run, altAnims: { Run: A.walk_run_run, Walk: A.walk_run_walk },
      setup: ['Wear running shoes, not flat fashion shoes.', 'Pick a flat, even route away from traffic.', 'Walk for the first 5 minutes.'],
      move: ['Run slowly for 1 minute, slow enough to talk.', 'Walk for 90 seconds until your breath settles, then repeat.', 'Walk the last 5 minutes.'],
      feel: 'Breathing harder on the runs, then settling on every walk.',
      cautions: [C('Most people start too fast. Slower is right.'), C('Leave a day between runs at first so your legs can adapt.'), C('A sharp or growing pain in a joint or shin means walk home, not push on.'), C(HEART)],
      demo: 'couch to 5k run walk method beginner', easier: 'brisk_walk', harder: 'easy_run',
    },
    easy_run: {
      ...cardio, name: 'Easy run', s: 'steady', lvl: 2, needs: OUT, avoid: ['knees'],
      muscle: 'Heart, lungs and legs', equip: 'Running shoes and a safe route, or a treadmill', minutes: 20, minutesMax: 30, anim: A.easy_run,
      setup: ['Wear running shoes in good condition.', 'Pick a flat, even route, or set the treadmill to an easy jog.', 'Walk briskly for 3 minutes before you run.'],
      move: ['Run at a pace where you can talk in full sentences.', 'Land softly with the foot close to under your body.', 'Walk the last 3 minutes.'],
      feel: 'Steady breathing and warm legs. You finish feeling you could do more.',
      cautions: [C("If you can't talk, slow down or walk for a minute."), C('Add only a few minutes a week.'), C('Run tall. No bending forward at the waist.', true), C(HEART)],
      demo: 'easy run pace and running form for beginners', easier: 'walk_run', harder: 'run_intervals',
    },
    run_intervals: {
      ...cardio, name: 'Run intervals', s: 'interval', lvl: 3, needs: OUT, avoid: ['knees', 'back'],
      muscle: 'Heart, lungs and legs', equip: 'Running shoes and a safe route, or a treadmill', minutes: 25, minutesMax: 28, iv: iv(60, 120, 'Run fast', 'Walk or jog', 360, 240),
      anim: A.run_fast, altAnims: { 'Fast run': A.run_fast, 'Easy part': A.run_easy_walk },
      setup: ['Pick a flat, clear stretch with no roads to cross.', 'Jog easily for the first 6 minutes.', 'On a treadmill, learn the speed buttons and clip on the safety key first.'],
      move: ['Run fast but smooth for 1 minute, about 8 out of 10 effort.', 'Walk or jog for 2 minutes until you can talk again.', 'Repeat, then jog and walk the last 4 minutes.'],
      feel: 'Hard breathing on the fast parts, and legs working but under control.',
      cautions: [C('Not a sprint. The last fast minute should look like the first.'), C('Once or twice a week is plenty, never two days in a row.'), C('Stop for the day if a muscle suddenly grabs or pulls.'), C(HEART)],
      demo: 'interval running workout for beginners', easier: 'easy_run', harder: null,
    },
    bike_intervals: {
      ...cardio, name: 'Bike intervals', s: 'interval', lvl: 2, needs: [['bike']], avoid: [],
      muscle: 'Heart, lungs and thighs', equip: 'Exercise bike', minutes: 20, minutesMax: 24, iv: iv(30, 90, 'Ride fast', 'Easy spin', 300, 180), anim: A.bike_intervals,
      setup: ['Set the seat at hip height when you stand beside it.', 'At the bottom of the pedal circle the knee stays slightly bent.', 'Ride easily for the first 5 minutes.'],
      move: ['Turn the resistance up a little and ride fast for 30 seconds.', 'Turn it down and spin easily for 90 seconds.', 'Repeat, then ride easily for the last 3 minutes.'],
      feel: 'Thighs working and hard breathing, then calm again before the next fast part.',
      cautions: [C('If you bounce on the seat, add a little resistance.'), C('If the knees ache, raise the seat a little and lower the resistance.'), C('Lean from the hips with a long back, no slumping.', true), C(HEART)],
      demo: 'stationary bike interval workout beginner', easier: 'bike', harder: null,
    },
    row_intervals: {
      ...cardio, name: 'Rowing intervals', s: 'interval', lvl: 2, needs: [['rower']], lumbar: true, avoid: [],
      muscle: 'Legs, back, heart and lungs', equip: 'Rowing machine', minutes: 16, minutesMax: 20, iv: iv(60, 60, 'Row strong', 'Row easy', 300, 180), anim: A.row_intervals,
      setup: ['Straps across the widest part of the foot, resistance in the middle.', 'Sit tall with long arms and lean slightly forward from the hips.', 'Row easily for the first 5 minutes.'],
      move: ['Push hard with the legs, then lean back a little, then pull to the lower ribs.', 'Go back in reverse: arms, body, then knees.', 'Row strong for 1 minute, then easy for 1 minute.', 'Row easily for the last 3 minutes.'],
      feel: 'Mostly the legs, then the middle of the back.',
      cautions: [C('Lumbar alert: pulling with a rounded back is the classic rowing injury. Push with the legs first.', true), C('Stronger means a harder push, not a faster slide forward.'), C('If your back starts to tire or round, go easy or stop for the day.', true), C(HEART)],
      demo: 'rowing machine interval workout technique beginner', easier: 'rowing_machine', harder: null,
    },
    jump_rope: {
      ...cardio, name: 'Jump rope rounds', s: 'interval', lvl: 2, needs: [['rope']], avoid: ['knees', 'back'],
      muscle: 'Calves, heart and lungs', equip: 'Skipping rope, trainers and clear space', minutes: 12, minutesMax: 17, iv: iv(30, 45, 'Skip', 'March slowly', 150, 120), anim: A.jump_rope,
      setup: ['Stand on the middle of the rope. The handles should reach about your armpits.', 'Use a wooden floor, mat or flat ground, and check the ceiling and lights above you.', 'Wear trainers. Elbows close to your sides.'],
      move: ['Turn the rope from the wrists, not the arms.', 'Hop just high enough to clear the rope and land softly on the front of the feet.', 'Skip for 30 seconds, then march slowly for 45.', 'If you trip, just start again.'],
      feel: 'Calves, and quick breathing.',
      cautions: [C('Calves get sore fast. Two short sessions a week is enough at first.'), C('Land with soft knees, never on straight legs.'), C('No rope skill yet? Do the same small hops without the rope.'), C(HEART)],
      demo: 'jump rope for beginners basic bounce', easier: 'low_impact_circuit', harder: null,
    },
    indoor_march: {
      ...cardio, name: 'Indoor march', s: 'steady', lvl: 1, needs: [], avoid: [],
      muscle: 'Heart, lungs and legs', equip: 'Nothing, just a little floor space', minutes: 10, minutesMax: 15, anim: A.indoor_march,
      setup: ['Clear a space about two steps wide.', 'Stand tall with feet hip-width apart. Shoes on a hard floor, no loose rugs.', 'Keep a wall or chair in reach if your balance is unsure.'],
      move: ['March on the spot and swing the opposite arm.', 'Lift each knee as high as is comfortable, up to hip height.', 'Start slowly, then find a pace you can keep.'],
      feel: 'Warm all over and a little breathless.',
      cautions: [C('Put the feet down softly. No stamping.'), C("Don't lean back to lift the knees higher.", true), C('Lower knees are fine. A steady pace matters more.')],
      demo: 'march in place indoor walking workout beginner', easier: null, harder: 'low_impact_circuit',
    },
    low_impact_circuit: {
      ...cardio, name: 'Low-impact cardio rounds', s: 'interval', lvl: 1, needs: [], avoid: [],
      muscle: 'Heart, lungs and legs', equip: 'Nothing, just a little floor space', minutes: 14, minutesMax: 19, iv: iv(30, 30, 'Move', 'Easy march', 120, 120),
      moves: ['Side steps', 'Heel taps in front', 'Step back and reach', 'Standing knee lifts', 'March on the spot'],
      anim: A.side_step, altAnims: { 'Side step': A.side_step, 'Heel tap': A.heel_tap, 'Step back': A.step_back, March: A.circuit_march },
      setup: ['Clear a space about two steps wide with no loose rugs.', 'Wear shoes, or go barefoot on a floor with good grip.', 'March slowly for the first 2 minutes.'],
      move: ['Do one move from the list for 30 seconds.', 'March easily for 30 seconds, then take the next move.', 'One foot stays on the floor all the time, so there is no jumping.'],
      feel: 'Warm and breathing faster, still able to talk.',
      cautions: [C('Go for smooth, not fast.'), C('Hold a wall or chair if a step feels wobbly.'), C('Stand tall and keep each step small.', true)],
      demo: 'low impact cardio no jumping beginner', easier: 'indoor_march', harder: 'hiit_circuit',
    },
    shadow_boxing: {
      ...cardio, name: 'Shadow boxing rounds', s: 'interval', lvl: 1, needs: [], avoid: ['shoulders', 'knees'],
      muscle: 'Heart, lungs, shoulders and core', equip: 'Nothing, just an arm’s length of clear space all round', minutes: 14, minutesMax: 20, iv: iv(60, 60, 'Box', 'Easy march', 120, 120),
      moves: ['Jab and cross', 'Body punches', 'Duck and stand', 'Jab with a small step', 'Light, quick punches'],
      anim: A.jab_cross, altAnims: { 'Jab, cross': A.jab_cross, 'Body punch': A.body_punch, Duck: A.duck },
      setup: ['Clear space all round you: lamps, shelves, people and pets.', 'One foot forward, feet hip-width apart, knees soft.', 'Loose fists by your chin, elbows close to the ribs.'],
      move: ['Jab with the front hand, cross with the back hand, and bring each hand back to your chin.', 'Let the hips and back foot turn with the cross.', 'Box for 1 minute, march easily for 1 minute, and change the move each round.'],
      feel: 'Shoulders and waist working, breathing faster.',
      cautions: [C('Stop each punch just before the elbow locks straight.'), C('Light and quick beats hard. There is nothing to hit.'), C('Turn from the hips and feet, not by twisting the lower back.', true), C(HEART)],
      demo: 'shadow boxing for beginners jab cross', easier: 'low_impact_circuit', harder: null,
    },
    hiit_circuit: {
      ...cardio, name: 'Fast bodyweight rounds', s: 'interval', lvl: 3, needs: [], avoid: ['knees', 'wrists', 'shoulders', 'back'],
      muscle: 'Whole body, heart and lungs', equip: 'Nothing, a mat if the floor is hard', minutes: 15, minutesMax: 20, iv: iv(30, 30, 'Go fast', 'Walk around', 180, 120),
      moves: ['Fast squats', 'Jumping jacks', 'Mountain climbers', 'High knees', 'Push-ups, on the knees if needed'],
      anim: A.jumping_jack, altAnims: { Jacks: A.jumping_jack, Squats: A.fast_squat, Climbers: A.climber, Knees: A.high_knees },
      setup: ['Clear a space the size of a mat plus a step all round.', 'Wear trainers and use a floor that does not slip.', 'Spend the first 3 minutes marching and doing slow squats.'],
      move: ['Do one move from the list for 30 seconds, as fast as you can keep it clean.', 'Walk around for 30 seconds, then take the next move.', 'Slow down for the last 2 minutes.'],
      feel: 'Hard breathing and whole body working. You can say only a few words in the fast parts.',
      cautions: [C('Clean first, fast second. Slow down when your form slips.'), C('Land softly with bent knees.'), C('Keep the hips level and stomach tight in climbers and push-ups.', true), C('Twice a week is plenty. Take a longer rest whenever you need one.'), C(HEART)],
      demo: 'bodyweight hiit workout proper form', easier: 'low_impact_circuit', harder: null,
    },

    cat_cow: {
      ...mob, name: 'Cat-cow', s: 'spine', lvl: 1, needs: [], avoid: ['wrists', 'knees'],
      muscle: 'Whole back and neck', equip: 'Mat or carpet', sets: 2, reps: [8, 10], rest: 20, tempo: [2.5, 0.5, 2.5], anim: A.cat_cow,
      setup: ['On all fours, hands under the shoulders and knees under the hips.', 'Spread the fingers and keep the elbows soft.', 'Fold a towel under the knees if the floor is hard.'],
      move: ['Breathe out and round your back up toward the ceiling, chin toward the chest.', 'Breathe in, let the belly sink and lift the chest and tailbone.', 'Move slowly from one to the other.'],
      feel: 'A gentle bend along the whole back.',
      cautions: [C('Stay in a range that feels easy. This is not a deep stretch.', true), C('Move the neck gently with the back. No throwing the head back.')],
      demo: 'cat cow stretch proper form', easier: null, harder: null,
    },
    childs_pose: {
      ...mob, name: "Child's pose", s: 'spine', lvl: 1, needs: [], type: 'time', avoid: ['knees'],
      muscle: 'Back, hips and sides', equip: 'Mat or carpet', sets: 2, reps: [30, 45], rest: 15, anim: A.childs_pose,
      setup: ['Kneel on a mat with the big toes close together.', 'Knees together or apart, whichever is comfortable.', 'Keep a cushion near for under the hips or head.'],
      move: ['Sit the hips back toward the heels.', 'Reach the arms long on the floor and rest the forehead down.', 'Breathe slowly into the back and sides.'],
      feel: 'A light stretch down the back and the sides of the body.',
      cautions: [C('Hips do not reach the heels? Put a cushion between them.'), C('Ease out if it pinches in the knees, hips or back.', true)],
      demo: "child's pose stretch for beginners", easier: null, harder: 'down_dog',
    },
    thoracic_rotation: {
      ...mob, name: 'Upper-back rotation', s: 'spine', lvl: 1, needs: [], type: 'perSide', avoid: [],
      muscle: 'Upper back and chest', equip: 'Mat or carpet, a pillow for the head', sets: 2, reps: [6, 8], rest: 20, tempo: [2.5, 1.5, 2.5], anim: A.thoracic_rotation,
      setup: ['Lie on your side with a pillow under the head.', 'Bend the hips and knees to about 90 degrees, knees stacked.', 'Both arms straight out in front, palms together.'],
      move: ['Lift the top arm and open it over to the other side. Let the chest and eyes follow.', 'Pause and breathe out while the knees stay together on the floor.', 'Close slowly. Do all reps, then roll to the other side.'],
      feel: 'The upper back turning and the front of the chest opening.',
      cautions: [C('If the knees lift apart, you are turning from the lower back. Open less.', true), C('The hand does not need to touch the floor.')],
      demo: 'open book stretch thoracic rotation side lying', easier: null, harder: null,
    },
    hip_flexor_stretch: {
      ...mob, name: 'Kneeling hip flexor stretch', s: 'hips', lvl: 1, needs: [], type: 'time', avoid: ['knees'], sides: true,
      muscle: 'Front of the hip', equip: 'Mat or cushion for the knee', sets: 2, reps: [20, 30], rest: 15, anim: A.hip_flexor_stretch,
      setup: ['Kneel on one knee on a cushion, other foot flat in front.', 'Front shin upright, body tall, hands on the front thigh.', 'Stay beside a wall if you wobble.'],
      move: ['Tuck the tailbone under and squeeze the glute of the back leg.', 'Shift the whole body forward a little and hold.', 'Breathe normally, then change sides.'],
      feel: 'The front of the hip on the kneeling side.',
      cautions: [C('Arching the lower back hides the stretch. Tuck first, then shift.', true), C('A small shift is enough.')],
      demo: 'half kneeling hip flexor stretch proper form', easier: null, harder: null,
    },
    hamstring_stretch: {
      ...mob, name: 'Lying hamstring stretch', s: 'hips', lvl: 1, needs: [], type: 'time', avoid: [], sides: true,
      muscle: 'Back of the thigh', equip: 'Mat or carpet, a towel if you cannot reach', sets: 2, reps: [20, 30], rest: 15, anim: A.hamstring_stretch,
      setup: ['Lie on your back with both knees bent and feet flat.', 'Lift one leg and hold it behind the thigh with both hands.', "Can't reach? Loop a towel behind the thigh."],
      move: ['Slowly straighten the raised knee until you feel a mild stretch.', 'Hold there with a soft knee and relaxed shoulders.', 'Bend the knee, lower the leg, then change sides.'],
      feel: 'The back of the raised thigh.',
      cautions: [C('Tingling or a pull behind the knee means bend it a little more.'), C('Hips and lower back stay heavy on the floor.', true), C('No bouncing.')],
      demo: 'lying hamstring stretch supine hands behind thigh', easier: null, harder: null,
    },
    hip_switch: {
      ...mob, name: 'Seated hip switch', s: 'hips', lvl: 1, needs: [], type: 'perSide', avoid: ['knees'],
      muscle: 'Deep hip muscles', equip: 'Mat or carpet', sets: 2, reps: [6, 8], rest: 20, tempo: [1.4, 0.8, 1.2], anim: A.hip_switch,
      setup: ['Sit on the floor with knees bent and feet wider than the hips.', 'Hands on the floor behind you, chest lifted.', 'Sit on a folded blanket if the hips feel stiff.'],
      move: ['Let both knees fall slowly to one side.', 'Pause, then bring them back up through the middle.', 'Go to the other side. Heels stay on the floor.'],
      feel: 'The hips turning, one inward and one outward.',
      cautions: [C('Only go as low as is comfortable. The knees need not touch the floor.'), C('Stay tall and lean on your hands. No slumping.', true)],
      demo: '90 90 hip switch with hands behind beginner', easier: null, harder: null,
    },
    deep_squat_hold: {
      ...mob, name: 'Deep squat hold', s: 'hips', lvl: 2, needs: [], type: 'time', avoid: ['knees'],
      muscle: 'Hips, ankles and inner thighs', equip: 'Nothing, or a heavy table to hold', sets: 2, reps: [20, 30], rest: 30, anim: A.deep_squat_hold,
      setup: ['Feet a little wider than the hips, toes turned out slightly.', 'Palms together in front of the chest.', 'New to this? Hold a heavy table that cannot move or tip.'],
      move: ['Sit down slowly between the feet, as low as you can with heels down.', 'Rest the elbows inside the knees, lift the chest and breathe.', 'Push through the feet to stand up.'],
      feel: 'Hips, inner thighs and ankles.',
      cautions: [C('Heels lifting? Put a folded towel under them or stay higher.'), C('Stay higher if the lower back rounds hard or aches.', true), C('Come up slowly so you do not feel dizzy.')],
      demo: 'deep squat hold mobility beginner', easier: null, harder: null,
    },
    down_dog: {
      ...mob, name: 'Downward dog', s: 'whole', lvl: 1, needs: [], type: 'time', avoid: ['wrists', 'shoulders', 'neck'],
      muscle: 'Back of the legs, calves and shoulders', equip: 'Mat that does not slip', sets: 2, reps: [20, 30], rest: 30, anim: A.down_dog,
      setup: ['Start on all fours with the hands a little in front of the shoulders.', 'Spread the fingers and press the whole hand down.', 'Tuck the toes under.'],
      move: ['Lift the hips up and back to make an upside-down V.', 'Keep the knees bent at first and push the floor away.', 'Let the heels sink toward the floor. They need not touch.', 'Breathe, then lower the knees to rest.'],
      feel: 'Calves, back of the thighs and shoulders.',
      cautions: [C('A long back matters more than straight legs. Bend the knees as much as you need.', true), C('Let the head hang between the arms.'), C('Come down if you feel dizzy, or if you have high blood pressure and feel pressure in the head.')],
      demo: 'downward dog for beginners bent knees', easier: 'childs_pose', harder: null,
    },
    wall_angel: {
      ...mob, name: 'Wall angel', s: 'shoulders', lvl: 1, needs: [], avoid: [],
      muscle: 'Upper back and shoulders', equip: 'A clear wall', sets: 2, reps: [8, 10], rest: 30, tempo: [2, 1, 2], anim: A.wall_angel,
      setup: ['Stand with your back to a wall, feet a small step in front.', 'Hips, upper back and head on the wall if that is comfortable.', 'Raise the arms with elbows bent, like a goalpost.'],
      move: ['Slide the arms up the wall as far as is easy.', 'Pause, then slide back down and draw the shoulder blades together.', 'Keep the ribs down the whole time.'],
      feel: 'Between the shoulder blades, and a light stretch across the chest.',
      cautions: [C("Don't arch the lower back to get the arms higher.", true), C('Arms need not touch the wall. Stay in a range that does not pinch.')],
      demo: 'wall angels exercise proper form', easier: null, harder: null,
    },
    doorway_stretch: {
      ...mob, name: 'Doorway chest stretch', s: 'shoulders', lvl: 1, needs: [], type: 'time', avoid: ['shoulders'], sides: true,
      muscle: 'Chest and front of the shoulder', equip: 'An open doorway', sets: 2, reps: [20, 30], rest: 15, anim: A.doorway_stretch,
      setup: ['Stand in an open doorway. Wedge the door so it cannot swing.', 'Rest one forearm on the frame, elbow at shoulder height.', 'Stand tall with one foot forward.'],
      move: ['Shift your weight forward through the doorway until the chest stretches gently.', 'Hold and breathe, shoulder low.', 'Ease back, then change sides.'],
      feel: 'Across the front of the chest.',
      cautions: [C('Pinching in the front of the shoulder? Lower the elbow or lean less.'), C("Keep the ribs down. Don't arch the lower back.", true)],
      demo: 'doorway chest stretch one arm proper form', easier: 'wall_angel', harder: null,
    },
    ankle_rock: {
      ...mob, name: 'Ankle rock', s: 'ankles', lvl: 1, needs: [], type: 'perSide', avoid: [],
      muscle: 'Ankles and calves', equip: 'A wall', sets: 2, reps: [8, 10], rest: 15, tempo: [2, 1, 2], anim: A.ankle_rock,
      setup: ['Face a wall with both hands on it.', 'One foot forward, toes a few centimetres from the wall.', 'Other foot a comfortable step behind.'],
      move: ['Bend the front knee toward the wall, in line with the toes.', 'Pause with the front heel flat, then rock back.', 'Do all reps, then change sides.'],
      feel: 'The front ankle and low in the calf.',
      cautions: [C('If the front heel lifts, move the foot closer to the wall.'), C("Don't let the knee fall inward.")],
      demo: 'knee to wall ankle mobility exercise', easier: null, harder: null,
    },
    single_leg_balance: {
      ...mob, name: 'One-leg balance', s: 'balance', lvl: 1, needs: [], type: 'time', avoid: [], sides: true,
      muscle: 'Ankles, hips and balance', equip: 'A wall or heavy chair to hold', sets: 2, reps: [20, 30], rest: 15, anim: A.single_leg_balance,
      setup: ['Stand beside a wall or behind a heavy chair that cannot slide.', 'Fingertips on it, feet hip-width apart.', 'Look at one spot ahead.'],
      move: ['Lift one foot off the floor, any height you like.', 'Stand tall and hold with a soft knee.', 'Change sides. When it feels easy, let go with your fingers.'],
      feel: 'The standing foot, ankle and side of the hip.',
      cautions: [C('Keep the support in reach the whole time.'), C("Hips stay level. Don't lean to the side.", true)],
      demo: 'single leg balance exercise for beginners', easier: null, harder: null,
    },
  };

  const CUES = {
    brisk_walk: ['Stand tall, eyes ahead.', 'Quick, short steps.', 'Swing the arms.'],
    walk_run: ['Run slow enough to talk.', 'Walk before you are worn out.', 'Land softly.'],
    easy_run: ['Talk in full sentences.', 'Feet land under you.', 'Shoulders loose.'],
    run_intervals: ['Fast but smooth.', 'Same speed each round.', 'Walk until you can talk.'],
    bike_intervals: ['Hips still on the seat.', 'Fast legs, long back.', 'Truly easy in between.'],
    row_intervals: ['Legs, body, then arms.', 'Back in reverse.', 'Back stays long.'],
    jump_rope: ['Turn from the wrists.', 'Small, low hops.', 'Land with soft knees.'],
    indoor_march: ['Stand tall.', 'Swing the opposite arm.', 'Soft feet.'],
    low_impact_circuit: ['One foot stays down.', 'Small, smooth steps.', 'Keep breathing.'],
    shadow_boxing: ['Hands back to your chin.', 'Turn the hips.', 'Never lock the elbow.'],
    hiit_circuit: ['Clean first, then fast.', 'Land softly.', 'Use the full rest.'],
    cat_cow: ['Breathe out, round up.', 'Breathe in, belly down.', 'Slow and easy.'],
    childs_pose: ['Hips toward the heels.', 'Arms long, forehead down.', 'Breathe slowly.'],
    thoracic_rotation: ['Knees stay together.', 'Chest follows the arm.', 'Breathe out as you open.'],
    hip_flexor_stretch: ['Tuck the tailbone.', 'Squeeze the back glute.', 'Small shift forward.'],
    hamstring_stretch: ['Hold behind the thigh.', 'Straighten the knee slowly.', 'Hips stay heavy.'],
    hip_switch: ['Feet wide, heels down.', 'Both knees together.', 'Chest lifted.'],
    deep_squat_hold: ['Heels stay down.', 'Elbows inside the knees.', 'Chest up, breathe.'],
    down_dog: ['Push the floor away.', 'Hips up and back.', 'Bend the knees if tight.'],
    wall_angel: ['Ribs down.', 'Slide up, then down.', 'Squeeze the shoulder blades.'],
    doorway_stretch: ['Elbow at shoulder height.', 'Shift gently forward.', 'Ribs down.'],
    ankle_rock: ['Heel stays flat.', 'Knee over the toes.', 'Slow both ways.'],
    single_leg_balance: ['Eyes on one spot.', 'Stand tall, hips level.', 'Support in reach.'],
  };

  // ---------- warm-ups and cool-downs for anywhere (no bike, no gym, nothing to buy) ----------
  const w = (name, dose, secs, tip) => ({ name, dose, secs: secs || 0, tip: tip || '' });
  const march = (dose, secs) => w('March on the spot', dose, secs, 'Start slowly and swing the arms. You only want to feel warm.');
  const swings = w('Arm swings', '10 across + 10 up and down', 0, 'Swing both arms across the chest and open again, then forward and up. Loose and easy, never forced.');
  const circles = w('Shoulder circles', '10 back + 10 forward', 0, 'Roll the shoulders in slow, full circles with the arms relaxed.');
  const squeeze = w('Shoulder blade squeezes', '10 × 2 s', 0, 'Arms at your sides, draw the shoulder blades back and down, away from the ears.');
  const hinge = w('Hip hinges', '10', 0, 'Hands on hips, soft knees. Push the hips back with a long back, then stand tall.');
  const halfSquat = w('Half squats', '10', 0, 'Go halfway down and up, heels flat, knees in line with the toes. Hold a chair if you like.');
  const turns = w('Standing upper-back turns', '8/side', 0, 'Arms crossed on the chest, hips facing forward. Turn the chest slowly from side to side.');
  const ankles = w('Ankle circles', '10 each way', 0, 'Hold a wall, lift one foot and draw slow circles. Do both feet.');
  const legSwing = w('Gentle leg swings', '8/side', 0, 'Hold a wall and swing one leg forward and back, low and relaxed. Stand tall.');
  const easier = (tip) => w('Easier first move', '8 slow reps', 0, tip);
  const WARM = {
    home_upper: { name: 'Home upper warm-up', mins: 5, items: [march('1 min', 60), swings, circles, turns, easier('Do your first exercise in its easiest version: push-ups against a wall, or the same move with very light weights.')] },
    home_pull: { name: 'Home pull warm-up', mins: 5, items: [march('1 min', 60), circles, squeeze, hinge, easier('Do your first exercise in its easiest version: a very light weight or band, slow and in a small range.')] },
    home_lower: { name: 'Home lower warm-up', mins: 5, items: [march('90 s', 90), ankles, legSwing, hinge, halfSquat, easier('Do your first exercise in its easiest version: no weight, a smaller range, and a hand on a wall or chair.')] },
    home_full: { name: 'Home full-body warm-up', mins: 6, items: [march('90 s', 90), swings, hinge, halfSquat, turns, easier('Do your first exercise in its easiest version: no weight or very light, slow and in a small range.')] },
    home_cardio: { name: 'Cardio warm-up, no kit', mins: 4, items: [march('1 min', 60), ankles, legSwing, swings, w('Your cardio, very easy', '1 min', 60, 'Start the first minute at half speed. You should be able to talk easily.')] },
    // under half an hour: three minutes, and still the right joints first
    short_upper: { name: 'Short upper warm-up', mins: 3, items: [march('1 min', 60), swings, circles, easier('Do your first exercise in its easiest version: very light, slow and in a small range.')] },
    short_lower: { name: 'Short leg warm-up', mins: 3, items: [march('1 min', 60), hinge, halfSquat, easier('Do your first exercise in its easiest version: no weight, a smaller range, and a hand on a wall or chair.')] },
    mobility: { name: 'Gentle start', mins: 3, items: [march('1 min', 60), circles, w('Slow belly breaths', '5 breaths', 30, 'One hand on the belly. In through the nose, longer out through the mouth.'), turns] },
  };
  const COOL = {
    mobility: { name: 'Quiet finish', mins: 3, items: [w('Lie down and breathe', '1 min', 60, 'On your back, knees bent or a pillow under them. Breathe in for 4, out for 6.'), w('Knees to chest', '30 s', 30, 'Lying down, hold behind the thighs and draw both knees gently toward you. Relax the shoulders.'), w('Slow full-body stretch', '20 s', 20, 'Reach the arms and legs long, then let go. Roll to one side before you sit up.')] },
  };

  FP.exercises = Object.assign(FP.exercises || {}, X);
  FP.cues = Object.assign(FP.cues || {}, CUES);
  FP.warmups = Object.assign(FP.warmups || {}, WARM);
  FP.cooldowns = Object.assign(FP.cooldowns || {}, COOL);
})();
