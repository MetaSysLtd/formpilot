/* FormPilot — all plan data in one structure.
   Edit exercises, days, warm-ups, animations and variations here; the app reads only window.FP.
   Animation coordinates: 300x300 box, y grows downward, ground at y=249.
   Angles: 0 = pointing down, 90 = forward (right), 180 = up, 270/-90 = backward (left). */
(function () {
  const G = 249; // ground
  const ground = { k: 'line', a: [10, G], b: [290, G], w: 2, o: 0.35 };

  // ---------- shared poses ----------
  const STAND = { hip: [150, 152], tr: 180, th: 0, sh: 0, th2: 0, sh2: 0 };
  const SEAT = { hip: [118, 200], tr: 180, th: 90, sh: 0, th2: 90, sh2: 0 };
  const seatProps = [
    { k: 'rect', x: 92, y: 205, w: 62, h: 8, r: 3 },
    { k: 'line', a: [123, 213], b: [123, G], w: 4, o: 0.5 },
  ];
  const backPad = { k: 'rect', x: 101, y: 108, w: 8, h: 96, r: 3 };

  // adjustable bench, seen from the side: backrest from the hip (a) to behind the head (b), flat seat from x, and its frame
  const inclineBench = (a, b, x) => {
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 4];
    return [
      { k: 'line', a: [m[0], G - 4], b: [x + 40, G - 4], w: 5, o: 0.5 },
      { k: 'line', a: m, b: [m[0], G - 4], w: 5, o: 0.5 }, { k: 'line', a: [x + 24, 212], b: [x + 24, G - 4], w: 5, o: 0.5 },
      { k: 'line', a, b, w: 9 }, { k: 'rect', x, y: 206, w: 52, h: 8, r: 4 },
    ];
  };

  // ---------- animations ----------
  const A = {
    chest_press: {
      side: {
        scene: [ground, ...seatProps, backPad, { k: 'line', a: [182, 40], b: [182, G], w: 6, o: 0.4 }, { k: 'lever', a: [182, 52], j: 'hand' }],
        frames: [
          { ...SEAT, hand: [128, 142], eb: -1 },
          { ...SEAT, hand: [184, 142], eb: -1 },
        ],
        labels: ['PUSH', 'SQUEEZE', 'RETURN', ''],
        hot: ['chest', 'triceps', 'delts'],
        guides: [{ t: 'spine', label: 'back flat on pad' }, { t: 'angle', j: 'elbow', target: 90, tol: 20, label: 'elbow ~90° at start' }, { t: 'path', j: 'hand', label: 'handle path' }],
      },
      front: {
        scene: [ground, { k: 'rect', x: 120, y: 200, w: 60, h: 8, r: 3 }],
        frames: [
          { py: 200, el: [30, 30], hd: [26, 2], kn: [16, 4], an: [18, 46] },
          { py: 200, el: [18, 12], hd: [2, 8], kn: [16, 4], an: [18, 46] },
        ],
        labels: ['PUSH', 'SQUEEZE', 'RETURN', ''],
        hot: ['chest'],
        guides: [{ t: 'fangle', j: 'shoulder', target: 45, tol: 15, label: 'elbows ~45° from body' }],
      },
    },

    db_bench: {
      side: {
        scene: [ground, { k: 'rect', x: 68, y: 186, w: 132, h: 9, r: 3 }, { k: 'line', a: [84, 195], b: [84, G], w: 4, o: 0.5 }, { k: 'line', a: [186, 195], b: [186, G], w: 4, o: 0.5 }, { k: 'db', j: 'hand' }],
        frames: [
          { hip: [175, 180], tr: 270, foot: [222, 246], foot2: [218, 246], kb: 1, kb2: 1, hand: [130, 160], eb: -1 },
          { hip: [175, 180], tr: 270, foot: [222, 246], foot2: [218, 246], kb: 1, kb2: 1, hand: [107, 110], eb: -1 },
        ],
        labels: ['PRESS', 'HOLD', 'LOWER', ''],
        hot: ['chest', 'triceps'],
        guides: [{ t: 'angle', j: 'elbow', target: 90, tol: 20, label: 'stop at ~90°' }, { t: 'path', j: 'hand', label: 'press over lower chest' }],
      },
    },

    incline_db: {
      side: {
        scene: [ground, ...inclineBench([164, 210], [74, 150], 158), { k: 'db', j: 'hand' }],
        frames: [
          { hip: [168, 196], tr: 236, foot: [226, 246], foot2: [222, 246], kb: 1, kb2: 1, hand: [126, 146], eb: -1 },
          { hip: [168, 196], tr: 236, foot: [226, 246], foot2: [222, 246], kb: 1, kb2: 1, hand: [112, 84], eb: -1 },
        ],
        labels: ['PRESS', 'HOLD', 'LOWER', ''],
        hot: ['chest', 'delts'],
        guides: [{ t: 'text', label: 'bench ~30°' }, { t: 'angle', j: 'elbow', target: 90, tol: 20 }],
      },
    },

    crossover: {
      front: {
        scene: [ground, { k: 'line', a: [30, 30], b: [30, G], w: 6, o: 0.4 }, { k: 'line', a: [270, 30], b: [270, G], w: 6, o: 0.4 }, { k: 'cable', a: [34, 40], j: 'hand2' }, { k: 'cable', a: [266, 40], j: 'hand' }],
        frames: [
          { py: 152, el: [42, -2], hd: [76, -14], kn: [6, 47], an: [12, 93] },
          { py: 152, el: [26, 30], hd: [-14, 56], kn: [6, 47], an: [12, 93] },
        ],
        labels: ['HUG', 'SQUEEZE', 'OPEN', ''],
        hot: ['chest'],
        guides: [{ t: 'text', at: [150, 22], label: 'soft elbows — like hugging a tree' }],
      },
      side: {
        scene: [ground, { k: 'line', a: [250, 30], b: [250, G], w: 6, o: 0.4 }, { k: 'cable', a: [246, 40], j: 'hand' }],
        frames: [
          { ...STAND, tr: 172, th: 12, sh: 4, th2: -14, sh2: -14, elbow: [150, 98], hand: [128, 96] },
          { ...STAND, tr: 172, th: 12, sh: 4, th2: -14, sh2: -14, elbow: [176, 124], hand: [200, 142] },
        ],
        labels: ['HUG', 'SQUEEZE', 'OPEN', ''],
        hot: ['chest'],
        guides: [{ t: 'spine', label: 'small forward lean, back neutral' }],
      },
    },

    shoulder_press: {
      front: {
        scene: [ground, { k: 'rect', x: 120, y: 200, w: 60, h: 8, r: 3 }, { k: 'db', j: 'hand' }, { k: 'db', j: 'hand2' }],
        frames: [
          { py: 200, el: [30, 22], hd: [30, -12], kn: [16, 4], an: [18, 46] },
          { py: 200, el: [16, -34], hd: [10, -68], kn: [16, 4], an: [18, 46] },
        ],
        labels: ['PRESS', 'HOLD', 'LOWER', ''],
        hot: ['delts', 'triceps'],
        guides: [{ t: 'fangle', j: 'elbow', target: 90, tol: 20, label: '~90° at bottom' }, { t: 'text', at: [150, 22], label: 'lower to ear level only' }],
      },
      side: {
        scene: [ground, ...seatProps, backPad, { k: 'db', j: 'hand' }],
        frames: [
          { ...SEAT, hand: [128, 118], eb: -1 },
          { ...SEAT, hand: [124, 62], eb: -1 },
        ],
        labels: ['PRESS', 'HOLD', 'LOWER', ''],
        hot: ['delts'],
        guides: [{ t: 'spine', label: 'ribs down, back on pad' }],
      },
    },

    pushdown: {
      side: {
        scene: [ground, { k: 'rect', x: 228, y: 30, w: 18, h: 219, r: 3, o: 0.5 }, { k: 'cable', a: [232, 40], j: 'hand' }, { k: 'rope', j: 'hand' }],
        frames: [
          { ...STAND, tr: 172, th: 5, sh: -3, th2: 5, sh2: -3, hand: [178, 104], eb: -1 },
          { ...STAND, tr: 172, th: 5, sh: -3, th2: 5, sh2: -3, hand: [170, 152], eb: -1 },
        ],
        labels: ['PUSH', 'SQUEEZE', 'RETURN', ''],
        hot: ['triceps'],
        guides: [{ t: 'angle', j: 'elbow', target: 170, tol: 15, label: 'straighten fully' }, { t: 'spine' }],
      },
    },

    overhead_ext: {
      side: {
        scene: [ground, { k: 'rect', x: 40, y: 30, w: 18, h: 219, r: 3, o: 0.5 }, { k: 'cable', a: [58, 236], j: 'hand' }, { k: 'rope', j: 'hand' }],
        frames: [
          { ...STAND, tr: 166, th: 16, sh: 10, th2: -12, sh2: -12, ua: 158, fa: -10 },
          { ...STAND, tr: 166, th: 16, sh: 10, th2: -12, sh2: -12, ua: 158, fa: 150 },
        ],
        labels: ['EXTEND', 'SQUEEZE', 'BEND', ''],
        hot: ['triceps'],
        guides: [{ t: 'angle', j: 'elbow', target: 160, tol: 20 }, { t: 'text', at: [150, 22], label: 'elbows by your ears, ribs down' }],
      },
    },

    lateral_raise: {
      front: {
        scene: [ground, { k: 'db', j: 'hand' }, { k: 'db', j: 'hand2' }],
        frames: [
          { py: 152, el: [6, 37], hd: [9, 70], kn: [3, 48], an: [5, 94] },
          { py: 152, el: [37, 6], hd: [68, 12], kn: [3, 48], an: [5, 94] },
        ],
        labels: ['RAISE', 'HOLD', 'LOWER', ''],
        hot: ['delts'],
        guides: [{ t: 'line', a: [40, 84], b: [260, 84], label: 'stop at shoulder height' }, { t: 'fangle', j: 'shoulder', target: 80, tol: 12 }],
      },
    },

    curl: {
      side: {
        scene: [ground, { k: 'db', j: 'hand' }],
        frames: [
          { ...STAND, hand: [153, 152], eb: -1 },
          { ...STAND, hand: [168, 100], eb: -1 },
        ],
        labels: ['CURL', 'SQUEEZE', 'LOWER', ''],
        hot: ['biceps'],
        guides: [{ t: 'angle', j: 'elbow' }, { t: 'text', at: [150, 22], label: 'elbows glued to your sides' }],
      },
    },

    hammer_curl: {
      side: {
        scene: [ground, { k: 'db', j: 'hand', v: true }],
        frames: [
          { ...STAND, hand: [153, 152], eb: -1 },
          { ...STAND, hand: [168, 100], eb: -1 },
        ],
        labels: ['CURL', 'SQUEEZE', 'LOWER', ''],
        hot: ['biceps', 'forearms'],
        guides: [{ t: 'angle', j: 'elbow' }, { t: 'text', at: [150, 22], label: 'thumbs up, elbows still' }],
      },
    },

    incline_curl: {
      side: {
        scene: [ground, ...inclineBench([121, 206], [74, 106], 116), { k: 'db', j: 'hand' }],
        frames: [
          { hip: [134, 196], tr: 206, th: 90, sh: 0, th2: 90, sh2: 0, hand: [104, 202], eb: 1 },
          { hip: [134, 196], tr: 206, th: 90, sh: 0, th2: 90, sh2: 0, hand: [118, 146], eb: 1 },
        ],
        labels: ['CURL', 'SQUEEZE', 'LOWER', ''],
        hot: ['biceps'],
        guides: [{ t: 'text', at: [150, 22], label: 'arms hang straight down, head on pad' }],
      },
    },

    pulldown: {
      front: {
        scene: [ground, { k: 'rect', x: 116, y: 200, w: 68, h: 8, r: 3 }, { k: 'bar2' }, { k: 'cable', a: [150, 10], j: 'mid' }],
        frames: [
          { py: 200, el: [32, -32], hd: [52, -64], kn: [16, 4], an: [18, 46] },
          { py: 200, el: [26, 32], hd: [40, 0], kn: [16, 4], an: [18, 46] },
        ],
        labels: ['PULL', 'SQUEEZE', 'RELEASE', ''],
        hot: ['lats'],
        guides: [{ t: 'text', at: [150, 24], label: 'elbows down to your back pockets' }],
      },
      side: {
        scene: [ground, ...seatProps, { k: 'rect', x: 150, y: 184, w: 22, h: 8, r: 4 }, { k: 'circle', c: [128, 60], r: 3 }],
        frames: [
          { ...SEAT, tr: 190, elbow: [123, 94], hand: [127, 60] },
          { ...SEAT, tr: 190, elbow: [124, 168], hand: [128, 132] },
        ],
        labels: ['PULL', 'SQUEEZE', 'RELEASE', ''],
        hot: ['lats', 'biceps'],
        guides: [{ t: 'spine', label: 'lean back ~10°, chest up' }, { t: 'path', j: 'hand', label: 'bar to upper chest' }],
      },
    },

    neutral_pulldown: {
      front: {
        scene: [ground, { k: 'rect', x: 116, y: 200, w: 68, h: 8, r: 3 }, { k: 'bar2' }, { k: 'cable', a: [150, 10], j: 'mid' }],
        frames: [
          { py: 200, el: [12, -34], hd: [12, -68], kn: [16, 4], an: [18, 46] },
          { py: 200, el: [16, 34], hd: [12, 2], kn: [16, 4], an: [18, 46] },
        ],
        labels: ['PULL', 'SQUEEZE', 'RELEASE', ''],
        hot: ['lats', 'biceps'],
        guides: [{ t: 'text', at: [150, 24], label: 'palms face each other' }],
      },
    },

    cable_row: {
      side: {
        scene: [ground, { k: 'rect', x: 70, y: 220, w: 84, h: 8, r: 3 }, { k: 'rect', x: 196, y: 186, w: 7, h: 52, r: 2 }, { k: 'cable', a: [204, 202], j: 'hand' }, { k: 'handle', j: 'hand' }],
        frames: [
          { hip: [108, 214], tr: 178, foot: [194, 214], foot2: [194, 210], kb: 1, kb2: 1, hand: [176, 164], eb: -1 },
          { hip: [108, 214], tr: 182, foot: [194, 214], foot2: [194, 210], kb: 1, kb2: 1, hand: [120, 172], eb: -1 },
        ],
        labels: ['PULL', 'SQUEEZE', 'RETURN', ''],
        hot: ['upperBack', 'lats'],
        guides: [{ t: 'spine', label: 'torso stays tall — no rocking' }, { t: 'angle', j: 'knee', label: 'soft knees' }],
      },
    },

    face_pull: {
      front: {
        scene: [ground, { k: 'rope2' }],
        frames: [
          { py: 152, el: [6, 4], hd: [4, 2], kn: [3, 48], an: [5, 94] },
          { py: 152, el: [40, -2], hd: [36, -40], kn: [3, 48], an: [5, 94] },
        ],
        labels: ['PULL', 'SQUEEZE', 'RETURN', ''],
        hot: ['rearDelts', 'upperBack'],
        guides: [{ t: 'line', a: [60, 84], b: [240, 84], label: 'elbows at shoulder height' }],
      },
      side: {
        scene: [ground, { k: 'rect', x: 238, y: 30, w: 18, h: 219, r: 3, o: 0.5 }, { k: 'cable', a: [238, 72], j: 'hand' }, { k: 'rope', j: 'hand' }],
        frames: [
          { ...STAND, hip: [140, 152], th: 6, sh: 0, th2: -6, sh2: -6, elbow: [176, 84], hand: [208, 78] },
          { ...STAND, hip: [140, 152], th: 6, sh: 0, th2: -6, sh2: -6, elbow: [122, 82], hand: [146, 60] },
        ],
        labels: ['PULL', 'SQUEEZE', 'RETURN', ''],
        hot: ['rearDelts'],
        guides: [{ t: 'spine', label: 'stand tall, chin tucked' }, { t: 'path', j: 'hand', label: 'rope to forehead' }],
      },
    },

    rower: {
      side: {
        scene: [ground, { k: 'line', a: [40, 230], b: [228, 230], w: 5, o: 0.45 }, { k: 'circle', c: [236, 196], r: 18 }, { k: 'rect', x: 200, y: 206, w: 8, h: 26, r: 2 }, { k: 'cable', a: [226, 192], j: 'hand' }, { k: 'handle', j: 'hand' }],
        frames: [
          { hip: [150, 222], tr: 166, foot: [204, 222], foot2: [204, 218], kb: 1, kb2: 1, hand: [196, 172], eb: -1 },
          { hip: [116, 222], tr: 176, foot: [204, 222], foot2: [204, 218], kb: 1, kb2: 1, hand: [168, 172], eb: -1 },
          { hip: [116, 222], tr: 192, foot: [204, 222], foot2: [204, 218], kb: 1, kb2: 1, hand: [124, 176], eb: -1 },
          { hip: [116, 222], tr: 168, foot: [204, 222], foot2: [204, 218], kb: 1, kb2: 1, hand: [176, 174], eb: -1 },
        ],
        seq: [[1, 0.7, 'LEGS'], [2, 0.5, 'LEAN, ARMS'], [2, 0.25, 'FINISH'], [3, 0.6, 'ARMS AWAY'], [0, 1.2, 'SLIDE']],
        hot: ['quads', 'upperBack', 'lats'],
        guides: [{ t: 'spine', label: 'hinge from hips, back flat' }],
      },
    },

    goblet_squat: {
      side: {
        scene: [ground, { k: 'db', j: 'hand', v: true, s: 1.3 }],
        frames: [
          { ...STAND, foot: [150, 246], foot2: [148, 246], kb: 1, kb2: 1, hand: [165, 106], eb: -1 },
          { hip: [122, 188], tr: 155, foot: [150, 246], foot2: [148, 246], kb: 1, kb2: 1, hand: [167, 148], eb: -1 },
        ],
        labels: ['SIT BACK', 'HOLD', 'STAND', ''],
        tempo: [3, 1, 2, 0.6],
        phaseOrder: 'down',
        hot: ['quads', 'glutes'],
        guides: [{ t: 'angle', j: 'knee', target: 90, tol: 15, label: 'knees ~90° max' }, { t: 'spine', label: 'chest up, spine neutral' }, { t: 'line', a: [165, 160], b: [165, 249], label: 'knees over toes' }],
      },
      front: {
        scene: [ground, { k: 'db', j: 'mid', v: true, s: 1.3 }],
        frames: [
          { py: 152, el: [4, 34], hd: [-18, 22], kn: [6, 47], an: [10, 93] },
          { py: 196, el: [6, 34], hd: [-18, 22], kn: [20, 26], an: [10, 49], ls: 1 },
        ],
        labels: ['SIT BACK', 'HOLD', 'STAND', ''],
        tempo: [3, 1, 2, 0.6],
        phaseOrder: 'down',
        hot: ['quads'],
        guides: [{ t: 'text', at: [150, 24], label: 'knees push out over toes — never cave in' }],
      },
    },

    split_squat: {
      side: {
        scene: [ground, { k: 'line', a: [236, 40], b: [236, G], w: 8, o: 0.4 }],
        frames: [
          { hip: [146, 160], tr: 180, foot: [186, 246], foot2: [104, 242], kb: 1, kb2: 1, ft2: 40, hand: [200, 128], eb: -1 },
          { hip: [144, 202], tr: 178, foot: [186, 246], foot2: [104, 242], kb: 1, kb2: 1, ft2: 40, hand: [204, 172], eb: -1 },
        ],
        labels: ['LOWER', 'HOLD', 'RISE', ''],
        tempo: [3, 1, 2, 0.6],
        phaseOrder: 'down',
        hot: ['quads', 'glutes'],
        guides: [{ t: 'angle', j: 'knee', target: 90, tol: 15 }, { t: 'spine', label: 'torso upright, hand on wall' }],
      },
    },

    lunge: {
      side: {
        scene: [ground],
        frames: [
          { ...STAND, foot: [150, 246], foot2: [150, 246], kb: 1, kb2: 1 },
          { hip: [146, 200], tr: 178, foot: [190, 246], foot2: [104, 242], kb: 1, kb2: 1, ft2: 40 },
          { hip: [154, 200], tr: 178, foot: [196, 242], foot2: [110, 246], kb: 1, kb2: 1, ft: 40 },
        ],
        seq: [[1, 1.4, 'STEP + LOWER'], [1, 0.5, 'HOLD'], [0, 1.2, 'STAND'], [2, 1.4, 'STEP + LOWER'], [2, 0.5, 'HOLD'], [0, 1.2, 'STAND']],
        hot: ['quads', 'glutes'],
        guides: [{ t: 'angle', j: 'knee', target: 90, tol: 15 }, { t: 'spine', label: 'tall torso, short steps' }],
      },
    },

    leg_press: {
      side: {
        scene: [ground, { k: 'line', a: [98, 206], b: [40, 150], w: 9, o: 0.55 }, { k: 'rect', x: 84, y: 204, w: 50, h: 8, r: 3 }, { k: 'line', a: [150, 214], b: [246, 118], w: 4, o: 0.35 }, { k: 'platform', j: 'ankle', ang: 42, len: 54 }],
        frames: [
          { hip: [110, 196], tr: 230, foot: [176, 136], foot2: [172, 132], kb: 1, kb2: 1, ft: 222, ft2: 222, hand: [118, 214], eb: 1 },
          { hip: [110, 196], tr: 230, foot: [156, 152], foot2: [152, 148], kb: 1, kb2: 1, ft: 222, ft2: 222, hand: [118, 214], eb: 1 },
        ],
        labels: ['LOWER', 'HOLD', 'PRESS', ''],
        tempo: [3, 1, 2, 0.6],
        phaseOrder: 'down',
        hot: ['quads', 'glutes'],
        guides: [{ t: 'angle', j: 'knee', target: 90, tol: 15, label: 'stop at ~90°' }, { t: 'spine', label: 'lower back stays on pad' }],
      },
    },

    leg_press_high: {
      side: {
        scene: [ground, { k: 'line', a: [98, 206], b: [40, 150], w: 9, o: 0.55 }, { k: 'rect', x: 84, y: 204, w: 50, h: 8, r: 3 }, { k: 'line', a: [150, 214], b: [246, 118], w: 4, o: 0.35 }, { k: 'platform', j: 'ankle', ang: 42, len: 54, shift: -14 }],
        frames: [
          { hip: [110, 196], tr: 230, foot: [168, 126], foot2: [164, 122], kb: 1, kb2: 1, ft: 222, ft2: 222, hand: [118, 214], eb: 1 },
          { hip: [110, 196], tr: 230, foot: [146, 144], foot2: [142, 140], kb: 1, kb2: 1, ft: 222, ft2: 222, hand: [118, 214], eb: 1 },
        ],
        labels: ['LOWER', 'HOLD', 'PRESS', ''],
        tempo: [3, 1, 2, 0.6],
        phaseOrder: 'down',
        hot: ['glutes', 'hams'],
        guides: [{ t: 'angle', j: 'knee', target: 90, tol: 15 }, { t: 'spine', label: 'hips stay down on seat' }],
      },
    },

    leg_ext: {
      side: {
        scene: [ground, { k: 'rect', x: 94, y: 196, w: 74, h: 8, r: 3 }, { k: 'line', a: [100, 196], b: [92, 110], w: 8, o: 0.55 }, { k: 'line', a: [130, 204], b: [130, G], w: 4, o: 0.5 }, { k: 'lever', a: [168, 190], j: 'ankle' }, { k: 'pad', j: 'ankle', side: 1 }],
        frames: [
          { hip: [118, 190], tr: 186, th: 90, sh: 0, th2: 90, sh2: 0, hand: [128, 200], eb: 1 },
          { hip: [118, 190], tr: 186, th: 90, sh: 84, th2: 90, sh2: 84, hand: [128, 200], eb: 1 },
        ],
        labels: ['EXTEND', 'SQUEEZE', 'LOWER', ''],
        hot: ['quads'],
        guides: [{ t: 'angle', j: 'knee', target: 170, tol: 12, label: 'nearly straight — no snap' }],
      },
    },

    leg_curl: {
      side: {
        scene: [ground, { k: 'rect', x: 84, y: 196, w: 160, h: 8, r: 3 }, { k: 'line', a: [110, 204], b: [110, G], w: 4, o: 0.5 }, { k: 'line', a: [220, 204], b: [220, G], w: 4, o: 0.5 }, { k: 'pad', j: 'ankle', side: -1 }],
        frames: [
          { hip: [132, 190], tr: 90, nk: 82, th: -90, sh: -92, th2: -90, sh2: -92, ft: -180, ft2: -180, ua: 10, fa: 80 },
          { hip: [132, 190], tr: 90, nk: 82, th: -90, sh: -172, th2: -90, sh2: -172, ft: -260, ft2: -260, ua: 10, fa: 80 },
        ],
        labels: ['CURL', 'SQUEEZE', 'LOWER', ''],
        hot: ['hams'],
        guides: [{ t: 'angle', j: 'knee', target: 90, tol: 20 }, { t: 'text', at: [150, 24], label: 'hips pressed into the pad' }],
      },
    },

    seated_leg_curl: {
      side: {
        scene: [ground, { k: 'rect', x: 92, y: 196, w: 78, h: 8, r: 3 }, { k: 'line', a: [98, 196], b: [90, 112], w: 8, o: 0.55 }, { k: 'rect', x: 130, y: 176, w: 34, h: 7, r: 3 }, { k: 'pad', j: 'ankle', side: -1 }],
        frames: [
          { hip: [118, 190], tr: 184, th: 90, sh: 78, th2: 90, sh2: 78, hand: [140, 176], eb: 1 },
          { hip: [118, 190], tr: 184, th: 90, sh: -14, th2: 90, sh2: -14, hand: [140, 176], eb: 1 },
        ],
        labels: ['CURL', 'SQUEEZE', 'RETURN', ''],
        hot: ['hams'],
        guides: [{ t: 'angle', j: 'knee' }, { t: 'spine', label: 'sit tall against the pad' }],
      },
    },

    calf_raise: {
      side: {
        scene: [ground, { k: 'line', a: [204, 40], b: [204, G], w: 8, o: 0.4 }],
        frames: [
          { ...STAND, hip: [150, 152], ft: 90, ft2: 90, hand: [198, 124], eb: -1 },
          { ...STAND, hip: [150, 140], ft: 52, ft2: 52, hand: [198, 116], eb: -1 },
        ],
        tempo: [2, 1, 2, 0.5],
        labels: ['RISE', 'HOLD', 'LOWER', ''],
        hot: ['calves'],
        guides: [{ t: 'text', at: [150, 24], label: 'light hand on wall for balance' }],
      },
    },

    hip_thrust: {
      side: {
        scene: [ground, { k: 'rect', x: 34, y: 192, w: 66, h: 9, r: 3 }, { k: 'line', a: [50, 201], b: [50, G], w: 4, o: 0.5 }, { k: 'line', a: [86, 201], b: [86, G], w: 4, o: 0.5 }, { k: 'db', j: 'hip', s: 1.3, dy: -8 }],
        frames: [
          { hip: [152, 228], tr: 233, nk: 250, foot: [214, 246], foot2: [210, 246], kb: 1, kb2: 1, hand: [148, 216], eb: 1 },
          { hip: [166, 186], tr: 270, nk: 290, foot: [214, 246], foot2: [210, 246], kb: 1, kb2: 1, hand: [162, 176], eb: 1 },
        ],
        labels: ['DRIVE UP', 'SQUEEZE', 'LOWER', ''],
        hot: ['glutes'],
        guides: [{ t: 'angle', j: 'knee', target: 90, tol: 15, label: 'shins vertical at top' }, { t: 'text', at: [150, 24], label: 'chin tucked, ribs down — no arching' }],
      },
    },

    plank: {
      side: {
        scene: [ground],
        frames: [
          { hip: [139, 220], tr: 104, nk: 100, th: -76, sh: -76, th2: -76, sh2: -76, ft: 4, ft2: 4, ua: 0, fa: 90 },
          { hip: [139, 218], tr: 105, nk: 101, th: -77, sh: -77, th2: -77, sh2: -77, ft: 4, ft2: 4, ua: 0, fa: 90 },
        ],
        seq: [[1, 2, 'BRACE'], [0, 2, 'BRACE']],
        hot: ['core'],
        guides: [{ t: 'spine', from: 'ankle', label: 'straight line head to heels' }, { t: 'angle', j: 'shoulder', target: 90, tol: 12, label: 'elbows under shoulders' }],
      },
    },

    push_up: {
      side: {
        scene: [ground],
        frames: [
          { hip: [143, 202], tr: 116, nk: 112, th: -64, sh: -64, th2: -64, sh2: -64, ft: 4, ft2: 4, hand: [204, 246], eb: -1 },
          { hip: [146, 225], tr: 101, nk: 98, th: -79, sh: -79, th2: -79, sh2: -79, ft: 4, ft2: 4, hand: [204, 246], eb: -1 },
        ],
        labels: ['LOWER', 'HOLD', 'PUSH', ''],
        tempo: [3, 0.5, 2, 0.6],
        phaseOrder: 'down',
        hot: ['chest', 'triceps', 'core'],
        guides: [{ t: 'spine', from: 'ankle', label: 'one straight line' }, { t: 'angle', j: 'elbow', target: 90, tol: 20 }],
      },
    },

    bird_dog: {
      side: {
        scene: [ground],
        frames: [
          { hip: [110, 196], tr: 105, nk: 100, th: 0, sh: -90, th2: 0, sh2: -90, ft: -180, ft2: -180, hand: [180, 246], hand2: [176, 246], eb: -1, eb2: -1 },
          { hip: [110, 196], tr: 105, nk: 100, th: 0, sh: -90, th2: -88, sh2: -88, ft: -180, ft2: -180, ua: 94, fa: 94, hand2: [176, 246], eb2: -1 },
          { hip: [110, 196], tr: 105, nk: 100, th: -88, sh: -88, th2: 0, sh2: -90, ft: -180, ft2: -180, hand: [180, 246], eb: -1, ua2: 94, fa2: 94 },
        ],
        seq: [[1, 2, 'REACH'], [1, 2, 'HOLD'], [0, 2, 'RETURN'], [2, 2, 'OTHER SIDE'], [2, 2, 'HOLD'], [0, 2, 'RETURN']],
        hot: ['core', 'glutes'],
        guides: [{ t: 'spine', label: 'hips level, back flat like a table' }],
      },
    },

    dead_bug: {
      side: {
        scene: [ground],
        frames: [
          { hip: [162, 238], tr: 270, nk: 270, ua: 180, fa: 180, th: 180, sh: 90, th2: 180, sh2: 90, ft: 180, ft2: 180 },
          { hip: [162, 238], tr: 270, nk: 270, ua: 252, fa: 252, ua2: 180, fa2: 180, th: 180, sh: 90, th2: 104, sh2: 104, ft: 180, ft2: 194 },
          { hip: [162, 238], tr: 270, nk: 270, ua: 180, fa: 180, ua2: 252, fa2: 252, th: 104, sh: 104, th2: 180, sh2: 90, ft: 194, ft2: 180 },
        ],
        seq: [[1, 3, 'REACH OUT'], [1, 1, 'HOLD'], [0, 2, 'RETURN'], [2, 3, 'OTHER SIDE'], [2, 1, 'HOLD'], [0, 2, 'RETURN']],
        hot: ['core'],
        guides: [{ t: 'line', a: [96, 246], b: [168, 246] }, { t: 'text', at: [150, 24], label: 'lower back stays pressed into the floor' }],
      },
    },

    farmer: {
      side: {
        scene: [ground, { k: 'db', j: 'hand', v: true, s: 1.3 }],
        frames: [
          { ...STAND, foot: [166, 246], foot2: [134, 246], kb: 1, kb2: 1, ua: 2, fa: 2 },
          { ...STAND, hip: [150, 150], foot: [150, 246], foot2: [150, 238], kb: 1, kb2: 1, ua: 2, fa: 2 },
          { ...STAND, foot: [134, 246], foot2: [166, 246], kb: 1, kb2: 1, ua: 2, fa: 2 },
          { ...STAND, hip: [150, 150], foot: [150, 238], foot2: [150, 246], kb: 1, kb2: 1, ua: 2, fa: 2 },
        ],
        seq: [[1, 0.35, 'WALK TALL'], [2, 0.35, 'WALK TALL'], [3, 0.35, 'WALK TALL'], [0, 0.35, 'WALK TALL']],
        hot: ['core', 'forearms'],
        guides: [{ t: 'spine', label: 'stand tall, shoulders back' }],
      },
    },

    bike: {
      side: {
        scene: [ground, { k: 'line', a: [118, 178], b: [152, 228], w: 6, o: 0.5 }, { k: 'line', a: [152, 228], b: [196, 128], w: 6, o: 0.5 }, { k: 'line', a: [104, 176], b: [132, 176], w: 6, o: 0.6 }, { k: 'line', a: [186, 124], b: [204, 120], w: 6, o: 0.6 }, { k: 'circle', c: [152, 228], r: 20 }, { k: 'line', a: [100, G], b: [210, G], w: 8, o: 0.45 }],
        frames: [{ hip: [120, 170], tr: 160, kb: 1, kb2: 1, hand: [196, 124], eb: -1 }],
        cycle: { period: 1.1, parts: [{ j: 'foot', c: [152, 228], rx: 18, ry: 18, ph: 0 }, { j: 'foot2', c: [152, 228], rx: 18, ry: 18, ph: 180 }] },
        label: 'SMOOTH',
        hot: ['quads'],
        guides: [{ t: 'spine', label: 'easy pace — you can still talk' }],
      },
    },

    elliptical: {
      side: {
        scene: [ground, { k: 'line', a: [100, 240], b: [220, 240], w: 6, o: 0.45 }, { k: 'line', a: [212, 240], b: [212, 100], w: 6, o: 0.45 }],
        frames: [{ ...STAND, hip: [150, 150], kb: 1, kb2: 1, eb: -1, eb2: -1 }],
        cycle: { period: 1.3, parts: [
          { j: 'foot', c: [150, 232], rx: 26, ry: 8, ph: 0 }, { j: 'foot2', c: [150, 232], rx: 26, ry: 8, ph: 180 },
          { j: 'hand', c: [188, 120], rx: 14, ry: 2, ph: 180 }, { j: 'hand2', c: [188, 120], rx: 14, ry: 2, ph: 0 },
        ] },
        label: 'STEADY',
        hot: ['quads', 'glutes'],
        guides: [{ t: 'spine', label: 'tall posture, light grip' }],
      },
    },

    walk: {
      side: {
        scene: [ground],
        frames: [{ ...STAND, kb: 1, kb2: 1, eb: -1, eb2: -1 }],
        cycle: { period: 1.0, parts: [
          { j: 'foot', c: [150, 240], rx: 24, ry: 9, ph: 0, flat: 246 }, { j: 'foot2', c: [150, 240], rx: 24, ry: 9, ph: 180, flat: 246 },
          { j: 'hand', c: [154, 150], rx: 14, ry: 3, ph: 180 }, { j: 'hand2', c: [154, 150], rx: 14, ry: 3, ph: 0 },
        ] },
        label: 'BRISK PACE',
        hot: ['quads'],
        guides: [{ t: 'spine', label: 'head up, eyes forward' }],
      },
    },
    single_arm_row: {
      side: {
        scene: [ground, { k: 'rect', x: 240, y: 30, w: 18, h: 219, r: 3, o: 0.5 }, { k: 'cable', a: [240, 104], j: 'hand' }, { k: 'handle', j: 'hand' }],
        frames: [
          { ...STAND, tr: 176, th: 14, sh: 6, th2: -12, sh2: -12, hand: [214, 104], eb: -1, hand2: [164, 150], eb2: -1 },
          { ...STAND, tr: 178, th: 14, sh: 6, th2: -12, sh2: -12, hand: [160, 112], eb: -1, hand2: [164, 150], eb2: -1 },
        ],
        labels: ['PULL', 'SQUEEZE', 'RETURN', ''],
        hot: ['upperBack', 'lats'],
        guides: [{ t: 'spine', label: 'hips and shoulders square — no twisting' }, { t: 'path', j: 'hand', label: 'elbow drives back to your hip' }],
      },
    },
    reverse_fly: {
      front: {
        scene: [ground, { k: 'line', a: [28, 30], b: [28, G], w: 6, o: 0.4 }, { k: 'line', a: [272, 30], b: [272, G], w: 6, o: 0.4 }, { k: 'cable', a: [32, 84], j: 'hand' }, { k: 'cable', a: [268, 84], j: 'hand2' }],
        frames: [
          { py: 152, el: [10, 18], hd: [-22, 22], kn: [3, 48], an: [5, 94] },
          { py: 152, el: [38, 0], hd: [72, 2], kn: [3, 48], an: [5, 94] },
        ],
        labels: ['OPEN', 'SQUEEZE', 'RETURN', ''],
        hot: ['rearDelts', 'upperBack'],
        guides: [{ t: 'line', a: [40, 84], b: [260, 84], label: 'arms at shoulder height' }],
      },
    },
    glute_bridge: {
      side: {
        scene: [ground],
        frames: [
          { hip: [150, 240], tr: 270, nk: 270, foot: [200, 246], foot2: [196, 246], kb: 1, kb2: 1, ua: 90, fa: 90 },
          { hip: [146, 214], tr: 291.5, nk: 284, foot: [200, 246], foot2: [196, 246], kb: 1, kb2: 1, ua: 84, fa: 90 },
        ],
        labels: ['DRIVE UP', 'SQUEEZE', 'LOWER', ''],
        hot: ['glutes'],
        guides: [{ t: 'text', at: [150, 24], label: 'tuck pelvis, ribs down — line from shoulders to knees' }],
      },
    },
    pallof: {
      side: {
        scene: [ground, { k: 'circle', c: [138, 112], r: 5 }, { k: 'line', a: [138, 112], b: [138, 30], w: 2, o: 0.3 }, { k: 'cable', a: [138, 112], j: 'hand' }],
        frames: [
          { ...STAND, th: 4, sh: -2, th2: -4, sh2: -2, hand: [168, 112], eb: -1 },
          { ...STAND, th: 4, sh: -2, th2: -4, sh2: -2, hand: [218, 110], eb: -1 },
        ],
        labels: ['PRESS OUT', 'HOLD, RESIST', 'BRING IN', ''],
        tempo: [2, 2, 2, 0.5],
        hot: ['core'],
        guides: [{ t: 'text', at: [150, 24], label: 'cable pulls you sideways — do not let it twist you' }, { t: 'spine' }],
      },
    },
    side_plank: {
      side: {
        scene: [ground],
        frames: [
          { hip: [142, 224], tr: 104, nk: 100, th: -74, sh: -74, th2: -73, sh2: -73, ft: 4, ft2: 4, elbow: [200, 242], hand: [208, 245], hand2: [150, 216], eb2: 1 },
          { hip: [142, 218], tr: 107, nk: 103, th: -72, sh: -72, th2: -71, sh2: -71, ft: 4, ft2: 4, elbow: [200, 242], hand: [208, 245], hand2: [148, 210], eb2: 1 },
        ],
        seq: [[1, 1.5, 'LIFT HIPS'], [1, 2, 'HOLD'], [0, 1.5, 'EASE DOWN']],
        hot: ['core'],
        guides: [{ t: 'spine', from: 'ankle', label: 'straight line, hips up' }, { t: 'angle', j: 'shoulder', target: 90, tol: 15, label: 'elbow under shoulder' }],
      },
    },
    cable_lateral: {
      front: {
        scene: [ground, { k: 'line', a: [40, 30], b: [40, G], w: 6, o: 0.4 }, { k: 'cable', a: [46, 238], j: 'hand' }, { k: 'handle', j: 'hand' }],
        frames: [
          { py: 152, el: [4, 37], hd: [-8, 68], el2: [22, 22], hd2: [46, 30], kn: [3, 48], an: [5, 94] },
          { py: 152, el: [37, 6], hd: [68, 12], el2: [22, 22], hd2: [46, 30], kn: [3, 48], an: [5, 94] },
        ],
        labels: ['RAISE', 'HOLD', 'LOWER', ''],
        hot: ['delts'],
        guides: [{ t: 'line', a: [150, 84], b: [270, 84], label: 'stop at shoulder height' }],
      },
    },
    rear_delt_fly: {
      front: {
        scene: [ground, { k: 'rect', x: 128, y: 120, w: 44, h: 76, r: 6, o: 0.35 }, { k: 'db', j: 'hand' }, { k: 'db', j: 'hand2' }],
        frames: [
          { py: 186, tl: 56, el: [2, 36], hd: [4, 70], kn: [6, 34], an: [10, 62] },
          { py: 186, tl: 56, el: [38, -2], hd: [72, 0], kn: [6, 34], an: [10, 62] },
        ],
        labels: ['OPEN', 'SQUEEZE', 'LOWER', ''],
        hot: ['rearDelts', 'upperBack'],
        guides: [{ t: 'text', at: [150, 24], label: 'chest stays on the pad, chin tucked' }],
      },
    },
    hip_abduction: {
      front: {
        scene: [ground, { k: 'line', a: [36, 30], b: [36, G], w: 6, o: 0.4 }, { k: 'cable', a: [42, 244], j: 'ankle' }],
        frames: [
          { py: 152, el: [16, 28], hd: [4, 30], el2: [26, 16], hd2: [60, 18], kn: [2, 48], an: [3, 94], kn2: [3, 48], an2: [5, 94] },
          { py: 152, el: [16, 28], hd: [4, 30], el2: [26, 16], hd2: [60, 18], kn: [16, 46], an: [32, 90], kn2: [3, 48], an2: [5, 94] },
        ],
        labels: ['LIFT OUT', 'HOLD', 'RETURN', ''],
        hot: ['glutes'],
        guides: [{ t: 'text', at: [150, 24], label: 'small range, body stays upright' }],
      },
    },
  };

  // ---------- exercises (text from Gym Plan v3) ----------
  const C = (t, back) => ({ t, back: !!back });
  const X = {
    chest_press_machine: {
      name: 'Chest press machine', muscle: 'Chest, shoulders, triceps', equip: 'Chest press machine',
      sets: 3, reps: [10, 12], start: 20, startNote: 'Light: find a weight you could lift 14 times', inc: 2.5, rest: 75, tempo: [2, 1, 3], anim: A.chest_press,
      setup: ['Seat so the handles sit level with the middle of your chest.', 'Whole back on the pad, feet flat hip-width.', 'Wrists straight over the handles, shoulders down and back.', 'Elbows about 45° from your body.'],
      move: ['Press out for 2 s, stopping just short of locking the elbows.', 'Squeeze 1 s.', 'Return for 3 s until you feel a mild chest stretch.', 'Breathe out as you push.'],
      feel: "Across the chest. If it's in the shoulders, the seat is too high.",
      cautions: [C('No bouncing at the bottom.'), C('Head stays on the pad (neutral neck).'), C('Never hold your breath.'), C('Keep the whole back on the pad — no arching to push more.', true)],
      demo: 'chest press machine proper form',
    },
    db_bench_press: {
      name: 'Dumbbell bench press', muscle: 'Chest, front shoulders', equip: 'Flat bench, dumbbells',
      sets: 3, reps: [10, 12], start: 8, each: true, inc: 1, rest: 90, tempo: [2, 1, 3], anim: A.db_bench,
      setup: ['Flat bench, feet flat and wide.', 'Back and head on the bench with only a natural small arch.', 'Dumbbells over the chest, palms forward, wrists stacked over elbows.'],
      move: ['Lower for 3 s until elbows are about 45° from the body, upper arms just below parallel.', 'Press up for 2 s and slightly inward.', 'Stop short of lockout.'],
      feel: 'Chest and front of the shoulder.',
      cautions: [C('Elbows flared to 90° stress the shoulder — keep them at 45°.'), C("Don't let the lower back arch off the bench.", true), C('Get the dumbbells up and down by sitting and using your thighs, not by lifting from lying.', true)],
      demo: 'dumbbell bench press form',
    },
    incline_db_press: {
      name: 'Incline dumbbell press', muscle: 'Upper chest, front shoulders', equip: 'Adjustable bench (30°), dumbbells',
      sets: 3, reps: [10, 12], start: 7, each: true, inc: 1, rest: 90, tempo: [2, 1, 3], anim: A.incline_db,
      setup: ['Bench at about 30° — steeper turns it into a shoulder press.', 'Back and head on the pad, feet flat.', 'Wrists stacked over elbows, elbows about 45° from the body.'],
      move: ['Lower for 3 s to just below parallel.', 'Press up for 2 s and slightly inward.', 'Stop short of lockout.'],
      feel: 'Upper chest, just under the collarbone.',
      cautions: [C('Keep your back on the pad; hips stay down.', true), C('Use the thighs to get the dumbbells into position.', true), C('Head stays on the pad (neutral neck).')],
      demo: 'incline dumbbell press 30 degree form',
    },
    cable_crossover: {
      name: 'Cable crossover', muscle: 'Inner chest', equip: 'Cable machine, two handles',
      sets: 3, reps: [12, 15], start: 5, startNote: 'Very light, form first', each: true, inc: 1.25, rest: 60, tempo: [2, 1, 3], anim: A.crossover,
      setup: ['Pulleys at the top. Stand centred, one foot forward.', 'Hinge about 15° from the hips.', 'Elbows softly bent and fixed.'],
      move: ['Sweep the handles down and together in an arc to meet at belly-button height.', 'Squeeze 1 s.', 'Return for 3 s until arms are about level with the shoulders.'],
      feel: 'Inner chest.',
      cautions: [C('Elbows must not bend more as you tire.'), C("Don't let the weight pull you forward — brace the core.", true)],
      demo: 'high to low cable crossover form',
    },
    db_shoulder_press: {
      name: 'Seated dumbbell shoulder press', muscle: 'Tops and sides of the shoulders', equip: 'Adjustable bench (upright), dumbbells',
      sets: 3, reps: [10, 12], start: 6, startNote: '6–8 kg each', each: true, inc: 1, rest: 90, tempo: [2, 1, 3], anim: A.shoulder_press,
      setup: ['Bench upright at 90°, back fully supported, no lower-back arch.', 'Dumbbells at shoulder height, elbows at 90°, wrists over elbows.', 'Chin slightly tucked.'],
      move: ['Press up for 2 s and slightly inward until the arms are almost straight.', 'Lower for 3 s to just below ear level.'],
      feel: 'Tops and sides of the shoulders.',
      cautions: [C("Don't shrug toward the ears."), C("Don't push the head forward as the weight rises (tech neck)."), C('Stop if the lower back arches.', true)],
      demo: 'seated dumbbell shoulder press form',
    },
    triceps_pushdown: {
      name: 'Triceps cable pushdown', muscle: 'Back of the upper arm', equip: 'Cable, rope or straight bar, high pulley',
      sets: 3, reps: [12, 12], start: 10, startNote: '10–15 kg', inc: 2.5, rest: 60, tempo: [2, 1, 3], anim: A.pushdown,
      setup: ['Rope or straight bar on a high pulley.', 'Stand close, feet hip-width, slight forward lean.', 'Elbows pinned to your ribs, wrists straight.'],
      move: ['Push down for 2 s until the arms are straight.', 'Squeeze 1 s.', 'Return for 3 s until the forearms are just past 90°.'],
      feel: 'Back of the upper arm.',
      cautions: [C('Elbows must not drift forward or flare.'), C("Don't lean over the bar to use bodyweight.", true)],
      demo: 'triceps rope pushdown form',
    },
    overhead_triceps_ext: {
      name: 'Overhead cable triceps extension', muscle: 'Long head of the triceps', equip: 'Cable with rope, low pulley',
      sets: 3, reps: [12, 12], start: 8, startNote: '8–12 kg', inc: 2.5, rest: 60, tempo: [2, 1, 3], anim: A.overhead_ext,
      setup: ['Rope on a low pulley, face away.', 'Staggered stance, slight forward lean.', 'Elbows by your ears, core braced so the ribs don’t flare.'],
      move: ['Extend the forearms forward and up for 2 s until the arms are straight.', 'Squeeze.', 'Return for 3 s for a deep triceps stretch.'],
      feel: 'Long head of the triceps, back of the arm.',
      cautions: [C('Elbows must not flare wide.'), C("Don't arch the lower back.", true)],
      demo: 'overhead cable triceps extension rope form',
    },
    plank: {
      name: 'Plank', muscle: 'Abs and glutes', equip: 'Mat', type: 'time',
      sets: 3, reps: [20, 30], start: null, rest: 45, anim: A.plank,
      setup: ['Forearms down, elbows under shoulders, feet hip-width.', 'One straight line from heels to head.', 'Look at the floor 30 cm ahead.', 'Brace as if about to be punched and squeeze the glutes.'],
      move: ['Hold and breathe normally.', 'Build toward 45 s over several weeks.'],
      feel: 'Abs and glutes — never the lower back.',
      cautions: [C('If hips sag or the lower back hurts, drop to the knees version.', true), C('End the set at the first form break.', true)],
      demo: 'forearm plank proper form',
    },
    lat_pulldown: {
      name: 'Lat pulldown', muscle: 'Lats (sides of the back)', equip: 'Lat pulldown, wide bar',
      sets: 3, reps: [10, 12], start: 25, startNote: 'Light–moderate', inc: 2.5, rest: 75, tempo: [2, 1, 3], anim: A.pulldown,
      setup: ['Wide bar, grip a little wider than the shoulders.', 'Thigh pad snug.', 'Lean back about 10°, chest up.'],
      move: ['Think of driving the elbows down into your back pockets.', 'Bar to the upper chest in 2 s, squeeze 1 s.', 'Return for 3 s to a full stretch, chest staying proud.'],
      feel: 'Lats, the sides of the back.',
      cautions: [C('Never pull behind the neck.'), C('No swinging.', true), C("Don't shrug; keep shoulders down.")],
      demo: 'lat pulldown proper form',
    },
    neutral_pulldown: {
      name: 'Neutral-grip pulldown', muscle: 'Lats, biceps', equip: 'Lat pulldown with V-bar or neutral handles',
      sets: 3, reps: [10, 12], start: 25, startNote: 'Light–moderate', inc: 2.5, rest: 75, tempo: [2, 1, 3], anim: A.neutral_pulldown,
      setup: ['V-bar or neutral handles; palms face each other.', 'Thigh pad snug, lean back about 10°, chest up.'],
      move: ['Drive the elbows down close to your sides, handle to upper chest in 2 s.', 'Squeeze 1 s.', 'Return for 3 s to a full stretch.'],
      feel: 'Lower lats and biceps.',
      cautions: [C('No swinging.', true), C("Don't shrug; keep shoulders down.")],
      demo: 'neutral grip lat pulldown form',
    },
    floor_cable_row: {
      name: 'Seated cable row (floor)', muscle: 'Mid-back', equip: 'Low pulley with V-bar, mat',
      sets: 3, reps: [12, 12], start: 20, startNote: 'Light–moderate', inc: 2.5, rest: 75, tempo: [2, 1, 3], lumbar: true, anim: A.cable_row,
      setup: ['Low pulley, V-bar.', 'Sit tall on a mat, knees slightly bent.', 'Spine long, core braced.'],
      move: ['Pull to the lower ribs for 2 s as you sit fully tall and pinch the shoulder blades.', 'Hold 1 s.', 'Return for 3 s, leaning slightly forward from the hips only.'],
      feel: 'Mid-back between the shoulder blades.',
      cautions: [C('Lumbar alert: if the lower back rounds or you yank with momentum, drop the weight.', true), C('Elbows travel along the sides.')],
      demo: 'seated cable row proper form neutral spine',
    },
    face_pull: {
      name: 'Cable face pull', muscle: 'Back of the shoulders, upper back', equip: 'Cable with rope at face height',
      sets: 3, reps: [15, 15], start: 7.5, startNote: 'Light', inc: 2.5, rest: 60, tempo: [2, 1, 3], anim: A.face_pull,
      setup: ['Rope on a pulley at face height or just above.', 'Step back for tension, grip with thumbs toward you.', 'Slight lean back, core braced.'],
      move: ['Pull the rope toward your face, splitting the ends to either side of your ears.', 'Keep the elbows high, at or above shoulder height.', 'Hold 1 s, return for 3 s.'],
      feel: 'Back of the shoulders and upper back.',
      cautions: [C('If your elbows drop, it becomes a row.'), C("Don't crane the neck forward."), C('Light weight on purpose — this is a posture exercise.')],
      demo: 'cable face pull proper form',
    },
    db_curl: {
      name: 'Dumbbell curl', muscle: 'Front of the upper arm', equip: 'Dumbbells',
      sets: 3, reps: [12, 12], start: 5, startNote: '5–6 kg each', each: true, inc: 1, rest: 60, tempo: [2, 1, 3], anim: A.curl,
      setup: ['Stand tall, soft knees, palms forward.', 'Elbows pinned to your sides, wrists straight.'],
      move: ['Curl up for 2 s.', 'Squeeze 1 s at the top.', 'Lower for 3 s to full extension.'],
      feel: 'Front of the upper arm.',
      cautions: [C('Elbows must not swing forward.'), C('No hip or back swing — if you need it, the weight is too heavy.', true)],
      demo: 'dumbbell bicep curl proper form',
    },
    hammer_curl: {
      name: 'Hammer curl', muscle: 'Upper arm and forearm', equip: 'Dumbbells',
      sets: 3, reps: [12, 12], start: 5, startNote: '5–6 kg each', each: true, inc: 1, rest: 60, tempo: [2, 1, 3], anim: A.hammer_curl,
      setup: ['Stand tall, palms facing each other.', 'Elbows pinned to the sides.'],
      move: ['Curl for 2 s keeping the thumbs up.', 'Squeeze 1 s.', 'Lower for 3 s.'],
      feel: 'Upper arm and forearm.',
      cautions: [C('No swing.', true), C('Wrists straight.')],
      demo: 'hammer curl proper form',
    },
    incline_curl: {
      name: 'Incline dumbbell curl', muscle: 'Biceps (stretched position)', equip: 'Adjustable bench (~60°), dumbbells',
      sets: 3, reps: [10, 12], start: 4, each: true, inc: 1, rest: 60, tempo: [2, 1, 3], anim: A.incline_curl,
      setup: ['Bench at about 60°; head and upper back on the pad.', 'Arms hang straight down, palms forward.'],
      move: ['Curl for 2 s; elbows stay pointing down.', 'Squeeze 1 s.', 'Lower for 3 s to a full stretch.'],
      feel: 'Biceps, especially at the bottom.',
      cautions: [C('Go lighter than normal curls.'), C('Head stays on the pad (neutral neck).')],
      demo: 'incline dumbbell curl form',
    },
    rowing_machine: {
      name: 'Rowing machine', muscle: 'Legs and back working together', equip: 'Rowing machine', type: 'cardio',
      minutes: 5, minutesWeeklyAdd: 2, minutesMax: 8, lumbar: true, anim: A.rower,
      setup: ['Moderate resistance, about 22–24 strokes per minute.', 'Straps over the mid-foot.', 'At the catch: shins vertical, arms long, tall spine, slight hinge from the hips.'],
      move: ['Always in this order: legs push, then lean back to about 11 o’clock, then arms pull to the lower ribs.', 'Return in reverse: arms, body, knees.', '5–8 min, adding 2 min a week.'],
      feel: 'Legs and back working together.',
      cautions: [C('Lumbar alert: pulling with the back first is the classic injury.', true), C('If you feel the lower back taking over, stop for the day.', true)],
      demo: 'rowing machine technique beginners',
    },
    bird_dog: {
      name: 'Bird dog', muscle: 'Core, glute on the extended side', equip: 'Mat', type: 'perSide',
      sets: 3, reps: [8, 8], start: null, rest: 45, anim: A.bird_dog,
      setup: ['On all fours: hands under shoulders, knees under hips.', 'Back flat like a table, eyes on the floor.'],
      move: ['Extend the right arm and left leg level with the torso.', 'Hold 3 s, return with control.', 'Alternate. Hips stay level.'],
      feel: 'Core and the glute on the extended side.',
      cautions: [C('No hip rotation and no arching. Picture a cup of water on your lower back.', true)],
      demo: 'bird dog exercise proper form',
    },
    goblet_squat: {
      name: 'Goblet squat', muscle: 'Thighs and glutes', equip: 'One dumbbell',
      sets: 3, reps: [12, 12], start: 8, startNote: '8–10 kg dumbbell', inc: 2, rest: 90, tempo: [3, 1, 2], lumbar: true, anim: A.goblet_squat,
      setup: ['Feet shoulder-width, toes out about 30°.', 'Hold one dumbbell vertically against the chest, elbows down.'],
      move: ['Sit hips back and down for 3 s, chest up, knees tracking over toes.', 'Go to parallel, or only as low as the lower back stays flat.', 'Drive up through the heels for 2 s and squeeze the glutes.'],
      feel: 'Thighs and glutes.',
      cautions: [C("If the lower back rounds at the bottom, you've gone too deep for now.", true), C('Knees must not cave in.')],
      demo: 'goblet squat proper form',
    },
    split_squat: {
      name: 'Static split squat (beside a wall)', muscle: 'Thighs and glutes', equip: 'Wall for balance',
      sets: 3, reps: [10, 10], start: 0, rest: 75, tempo: [3, 1, 2], type: 'perSide', lumbar: true, anim: A.split_squat,
      setup: ['Long stride stance beside a wall, fingertips on the wall.', 'Back heel up, tall torso.'],
      move: ['Lower straight down for 3 s, front shin near vertical.', 'Pause 1 s, drive through the front heel for 2 s.', 'Finish all reps, then switch legs.'],
      feel: 'Front thigh and glute.',
      cautions: [C("Don't lean forward or arch.", true), C('Front knee tracks over the toes.')],
      demo: 'static split squat form',
    },
    leg_press: {
      name: 'Leg press', muscle: 'Quads and glutes', equip: 'Leg press machine',
      sets: 3, reps: [12, 12], start: 20, startNote: '20–30 kg', inc: 2.5, rest: 90, tempo: [3, 1, 2], lumbar: true, cap: 'leg_press', anim: A.leg_press,
      setup: ['Back and hips flat on the pad.', 'Feet mid-platform, hip-width, toes out 15–20°.', 'Hands lightly on the side handles.'],
      move: ['Lower for 3 s to a 90° knee bend only.', 'Push through the heels for 2 s, stopping just short of lockout.'],
      feel: 'Quads and glutes.',
      cautions: [C("Lumbar alert: the moment your hips curl up off the pad, you've gone too deep. Reduce range.", true), C('Knees stay in line with the toes.'), C('Capped at 20–30 kg until you raise it in Settings.')],
      demo: 'leg press proper form lower back',
    },
    leg_press_high: {
      name: 'Leg press, feet high', muscle: 'Glutes and hamstrings', equip: 'Leg press machine',
      sets: 3, reps: [12, 12], start: 20, startNote: '20–30 kg', inc: 2.5, rest: 90, tempo: [3, 1, 2], lumbar: true, cap: 'leg_press', anim: A.leg_press_high,
      setup: ['Feet in the upper third of the platform, hip-width.', 'Back and hips flat on the pad.'],
      move: ['Lower for 3 s to a comfortable bend — no further than where the hips start to lift.', 'Drive through the heels for 2 s.'],
      feel: 'Glutes and hamstrings.',
      cautions: [C('Same lumbar rule: hips curling up means reduce the range.', true), C('Capped at 20–30 kg until you raise it in Settings.')],
      demo: 'leg press high foot placement glutes',
    },
    leg_extension: {
      name: 'Leg extension', muscle: 'Front of the thigh', equip: 'Leg extension machine',
      sets: 3, reps: [12, 15], start: 15, startNote: '15–20 kg', inc: 2.5, rest: 60, tempo: [2, 1, 3], cap: 'leg_extension', anim: A.leg_ext,
      setup: ['Knee joint lined up with the machine pivot.', 'Pad just above the ankles, back against the seat.'],
      move: ['Extend for 2 s to just short of lockout.', 'Squeeze 1 s.', 'Lower for 3 s.'],
      feel: 'Front of the thigh only.',
      cautions: [C('No kicking the weight up.'), C('Start light on purpose and add weight slowly.'), C('Capped at 15–20 kg until you raise it in Settings.')],
      demo: 'leg extension machine form',
    },
    leg_curl: {
      name: 'Leg curl (lying)', muscle: 'Back of the thigh', equip: 'Lying leg curl machine',
      sets: 3, reps: [12, 12], start: 25, startNote: '25–30 kg', inc: 2.5, rest: 60, tempo: [2, 1, 3], cap: 'leg_curl', anim: A.leg_curl,
      setup: ['Face down, hips flat on the pad.', 'Knees just off the edge, pad above the heels.'],
      move: ['Curl for 2 s until the hips want to lift.', 'Squeeze 1 s.', 'Lower slowly over 3 s.'],
      feel: 'Back of the thigh.',
      cautions: [C('Hips must not rise (that arches the lower back).', true), C('The lowering phase is where hamstrings get strained — control it.'), C("Don't jump the weight up."), C('Capped at 25–30 kg until you raise it in Settings.')],
      demo: 'lying leg curl machine form',
    },
    seated_leg_curl: {
      name: 'Leg curl (seated)', muscle: 'Back of the thigh', equip: 'Seated leg curl machine',
      sets: 3, reps: [12, 12], start: 25, startNote: '25–30 kg', inc: 2.5, rest: 60, tempo: [2, 1, 3], cap: 'leg_curl', anim: A.seated_leg_curl,
      setup: ['Knee joint lined up with the pivot, thigh pad snug.', 'Back against the pad, sit tall.'],
      move: ['Curl the heels down and back for 2 s.', 'Squeeze 1 s.', 'Return slowly over 3 s.'],
      feel: 'Back of the thigh.',
      cautions: [C('Sit tall; no slumping.', true), C('Control the return — that is where hamstrings strain.'), C('Capped at 25–30 kg until you raise it in Settings.')],
      demo: 'seated leg curl machine form',
    },
    calf_raise: {
      name: 'Standing calf raise', muscle: 'Calves', equip: 'Bodyweight, wall',
      sets: 2, reps: [15, 15], start: 0, rest: 45, tempo: [2, 1, 3], cap: 'calf_raise', fixedSets: true, anim: A.calf_raise,
      setup: ['Feet hip-width, toes straight.', 'Fingertips on a wall for balance.'],
      move: ['Rise for 2 s.', 'Pause 1 s at the top.', 'Lower for 3 s until the foot is flat.'],
      feel: 'Calves.',
      cautions: [C('Keep it at 2 × 15 to start. Calves get very sore when you do too many too soon.'), C('Bodyweight only until you raise it in Settings.')],
      demo: 'standing calf raise bodyweight form',
    },
    dead_bug: {
      name: 'Dead bug', muscle: 'Deep abdominals', equip: 'Mat', type: 'perSide',
      sets: 3, reps: [8, 8], start: null, rest: 45, anim: A.dead_bug,
      setup: ['On your back, arms up over the shoulders.', 'Knees bent 90°, shins parallel to the floor.', 'Press the lower back flat into the floor and keep it there.'],
      move: ['Lower the right arm back and left leg out over 3 s.', 'Hold 1 s, return in 2 s.', 'Alternate. Breathe out on the way out.'],
      feel: 'Deep abdominals bracing — nothing in the lower back.',
      cautions: [C('The moment your lower back lifts off the floor, shorten the range.', true)],
      demo: 'dead bug exercise proper form',
    },
    push_up: {
      name: 'Push-ups', muscle: 'Chest, shoulders, triceps', equip: 'Floor (knees if needed)',
      sets: 3, reps: [0, 0], amrap: true, start: null, rest: 60, tempo: [2, 0.5, 2], anim: A.push_up,
      setup: ['Hands slightly wider than the shoulders, fingers forward.', 'Straight line from heels to head.', 'Core braced, glutes squeezed.'],
      move: ['Lower for 2 s with elbows about 45° from the body, chest to just above the floor.', 'Press up for 2 s.', 'Stop each set 2 reps short of max.'],
      feel: 'Chest, shoulders, triceps.',
      cautions: [C('End the set when the hips sag or the lower back arches.', true), C('Warm the wrists up first.')],
      demo: 'push up proper form',
    },
    db_lateral_raise: {
      name: 'Dumbbell lateral raise', muscle: 'Sides of the shoulders', equip: 'Light dumbbells',
      sets: 3, reps: [15, 15], start: 2, startNote: '2–3 kg each', each: true, inc: 1, rest: 60, tempo: [2, 1, 3], anim: A.lateral_raise,
      setup: ['Stand tall, soft knees, dumbbells at your sides.', 'Slight forward lean of the elbows, core braced.'],
      move: ['Raise the arms out to the sides to shoulder height only, leading with the elbows, 2 s.', 'Lower for 3 s.'],
      feel: 'Sides of the shoulders.',
      cautions: [C("Don't shrug or swing.", true), C("Don't go above shoulder height."), C('Light weight is correct.')],
      demo: 'dumbbell lateral raise proper form',
    },
    db_hip_thrust: {
      name: 'Dumbbell hip thrust', muscle: 'Glutes', equip: 'Flat bench, one dumbbell, towel',
      sets: 3, reps: [12, 12], start: 0, startNote: 'Bodyweight in week 1, then 10–15 kg', week2Start: 10, inc: 2, rest: 75, tempo: [2, 1, 3], lumbar: true, anim: A.hip_thrust,
      setup: ['Upper back against the long edge of a bench.', 'Feet flat hip-width, knees about 90° at the top.', 'Dumbbell across the hips with a towel for padding. Chin tucked.'],
      move: ['Tuck the pelvis and drive the hips up for 2 s until shoulders, hips and knees form a line.', 'Squeeze the glutes hard for 1 s.', 'Lower for 3 s.'],
      feel: 'Glutes. Hamstrings only mildly.',
      cautions: [C("Don't over-arch the lower back at the top; ribs stay down.", true), C('Feet too far away means hamstrings take over.')],
      demo: 'dumbbell hip thrust form',
    },
    walking_lunge: {
      name: 'Walking lunges (bodyweight)', muscle: 'Glutes and thighs', equip: 'Open floor space',
      sets: 2, reps: [8, 8], start: 0, rest: 75, type: 'perSide', lumbar: true, fixedSets: true, tempo: [2, 0, 2], anim: A.lunge,
      setup: ['Tall torso, hands on hips.', 'Long step forward.'],
      move: ['Lower the back knee toward the floor over 2 s, front shin staying vertical.', 'Drive through the front heel to step through.', '8 steps per leg.'],
      feel: 'Glutes and thighs.',
      cautions: [C('If balance wobbles, switch to static split squats beside a wall.'), C('Front knee tracks over the toes.'), C("Don't lean forward.", true)],
      demo: 'walking lunge proper form',
    },
    farmers_walk: {
      name: "Farmer's walk", muscle: 'Grip, core, upper back', equip: 'Two equal dumbbells',
      sets: 3, reps: [30, 40], start: 10, startNote: '10–12 kg in each hand', each: true, inc: 2, rest: 60, type: 'time', lumbar: true, anim: A.farmer,
      setup: ['Stand tall, chin slightly tucked, shoulders down and back.', 'Ribs stacked over hips, core braced.'],
      move: ['3 rounds of 20–30 m or 30–40 s, 60 s rest.', 'Short controlled steps, weights still.'],
      feel: 'Grip, shoulders and whole core.',
      cautions: [C('No leaning back or arching the lower back.', true), C('No shrugging or pushing the head forward, no twisting.'), C('If the lower back tightens, stop and lower the weight.', true), C('Add 2 kg only after two sessions with perfect posture across all rounds.')],
      demo: 'farmers walk dumbbell form',
    },
    single_arm_row: {
      name: 'Single-arm cable row (standing)', muscle: 'Mid-back, lats', equip: 'Cable machine, single handle',
      sets: 3, reps: [12, 12], start: 7.5, startNote: 'Light', inc: 1.25, rest: 60, tempo: [2, 1, 3], type: 'perSide', anim: A.single_arm_row,
      setup: ['Pulley at chest height, single handle.', 'Split stance, opposite hand on your hip or the machine.', 'Stand tall, core braced, hips and shoulders square to the machine.'],
      move: ['Pull the handle to your lower ribs for 2 s, elbow sliding past your side.', 'Squeeze the shoulder blade 1 s.', 'Return for 3 s to a long arm without twisting.'],
      feel: 'Middle of the back on the working side.',
      cautions: [C('Do not twist your torso to finish the pull.', true), C('Chin tucked — do not poke the head forward.')],
      demo: 'standing single arm cable row form',
    },
    cable_reverse_fly: {
      name: 'Cable reverse fly', muscle: 'Back of the shoulders, upper back', equip: 'Cable machine, two pulleys (if available) or one at a time',
      sets: 2, reps: [15, 15], start: 2.5, startNote: 'Very light', each: true, inc: 1.25, rest: 60, tempo: [2, 1, 3], anim: A.reverse_fly,
      setup: ['Pulleys at shoulder height. Hold the left cable in the right hand and the right cable in the left (crossed).', 'Stand centred, soft knees, ribs down.', 'Soft, fixed bend in the elbows.'],
      move: ['Open the arms out to a T for 2 s.', 'Squeeze the shoulder blades 1 s.', 'Return for 3 s.'],
      feel: 'Back of the shoulders and between the shoulder blades.',
      cautions: [C('Do not lean back or arch to open the arms.', true), C('No shrugging; keep the neck long.')],
      demo: 'cable reverse fly standing form',
    },
    glute_bridge: {
      name: 'Glute bridge (floor)', muscle: 'Glutes', equip: 'Mat',
      sets: 2, reps: [12, 12], start: null, rest: 45, tempo: [2, 1, 3], anim: A.glute_bridge,
      setup: ['Lie on your back, knees bent, feet flat hip-width.', 'Arms by your sides, chin gently tucked.'],
      move: ['Tuck the pelvis slightly and drive the hips up for 2 s by squeezing the glutes.', 'Stop when shoulders, hips and knees form a line; hold 1 s.', 'Lower for 3 s.'],
      feel: 'Glutes.',
      cautions: [C("Don't arch the lower back at the top; ribs stay down.", true)],
      demo: 'glute bridge proper form',
    },
    pallof_press: {
      name: 'Pallof press', muscle: 'Core (anti-rotation)', equip: 'Cable machine, single handle',
      sets: 2, reps: [10, 10], start: 5, startNote: 'Light', inc: 1.25, rest: 45, tempo: [2, 2, 2], type: 'perSide', anim: A.pallof,
      setup: ['Pulley at chest height. Stand side-on to the machine, one big step away.', 'Hold the handle with both hands at your chest.', 'Feet hip-width, soft knees, core braced.'],
      move: ['Press the handle straight out for 2 s.', 'Hold 2 s — resist the cable trying to turn you.', 'Bring it back for 2 s. Do all reps, then face the other way.'],
      feel: 'Sides and front of the stomach.',
      cautions: [C('No twisting or leaning away from the cable.', true), C('Neck neutral; eyes forward.')],
      demo: 'pallof press cable form',
    },
    side_plank: {
      name: 'Side plank (from knees or feet)', muscle: 'Sides of the core', equip: 'Mat', type: 'time',
      sets: 2, reps: [15, 20], start: null, rest: 45, anim: A.side_plank,
      setup: ['Lie on your side, elbow under the shoulder, forearm on the mat.', 'Knees bent (easier) or legs straight and stacked.', 'Head in line with the spine.'],
      move: ['Lift the hips until the body is a straight line.', 'Hold, breathing normally, for the target time per side.'],
      feel: 'Side of the waist on the bottom side.',
      cautions: [C('If the hips sag or the lower back aches, use the knees version or stop.', true), C('Shoulder pain? Stop and skip this one.')],
      demo: 'side plank beginner form',
    },
    cable_lateral_raise: {
      name: 'Cable lateral raise', muscle: 'Sides of the shoulders', equip: 'Cable machine, low pulley, single handle',
      sets: 3, reps: [15, 15], start: 2.5, startNote: 'Very light', inc: 1.25, rest: 60, tempo: [2, 1, 3], type: 'perSide', anim: A.cable_lateral,
      setup: ['Low pulley. Stand side-on, the handle in the far hand across the front of your body.', 'Hold the machine with the near hand. Stand tall.'],
      move: ['Raise the arm out to the side to shoulder height for 2 s, leading with the elbow.', 'Hold 1 s.', 'Lower for 3 s. Finish the reps, then switch sides.'],
      feel: 'Side of the shoulder.',
      cautions: [C("Don't lean away or shrug.", true), C('Stop at shoulder height.')],
      demo: 'cable lateral raise form',
    },
    rear_delt_fly: {
      name: 'Chest-supported rear delt fly', muscle: 'Back of the shoulders', equip: 'Adjustable bench (~30°), light dumbbells',
      sets: 2, reps: [15, 15], start: 2, startNote: '2 kg each', each: true, inc: 1, rest: 60, tempo: [2, 1, 3], anim: A.rear_delt_fly,
      setup: ['Bench at about 30°. Lie face down with your chest on the pad, feet on the floor.', 'Arms hang straight down, palms facing each other.', 'Chin gently tucked, head in line with the spine.'],
      move: ['Raise the arms out wide for 2 s, slight bend in the elbows.', 'Squeeze 1 s at shoulder height.', 'Lower for 3 s.'],
      feel: 'Back of the shoulders and upper back.',
      cautions: [C('Chest stays on the pad, so your lower back is supported.', true), C("Don't lift your head to look forward.")],
      demo: 'chest supported rear delt fly incline bench',
    },
    cable_hip_abduction: {
      name: 'Cable hip abduction', muscle: 'Side of the glutes', equip: 'Low cable with ankle strap (if available)',
      sets: 2, reps: [12, 12], start: 2.5, startNote: 'Very light', inc: 1.25, rest: 45, tempo: [2, 1, 3], type: 'perSide', ifAvailable: true, anim: A.hip_abduction,
      setup: ['Ankle strap on the outside leg, stand side-on to a low pulley.', 'Hold the machine for balance, stand tall.'],
      move: ['Lift the leg out to the side for 2 s — a small range.', 'Hold 1 s.', 'Return for 3 s. Switch legs.'],
      feel: 'Side of the hip / upper glute.',
      cautions: [C('Body stays upright — no leaning to lift higher.', true)],
      demo: 'cable hip abduction ankle strap form',
    },
    bike: {
      name: 'Easy bike', muscle: 'Heart and lungs', equip: 'Stationary bike', type: 'cardio', minutes: 10, anim: A.bike,
      setup: ['Seat at hip height when standing beside it; slight knee bend at the bottom.', 'Sit upright.'],
      move: ['Level 5–6, easy and steady, after lifting.'],
      feel: 'Warm and lightly breathless — still able to talk.',
      cautions: [C("Sit upright — don't slump onto the handlebars.", true)],
      demo: 'stationary bike seat height setup',
    },
    easy_cardio: {
      name: 'Easy cardio — bike, elliptical or brisk walk', muscle: 'Heart and lungs', equip: 'Bike, elliptical or treadmill', type: 'cardio', minutes: 35, minutesMax: 40, anim: A.elliptical, altAnims: { Elliptical: A.elliptical, Bike: A.bike, Walk: A.walk },
      setup: ['Cycling at level 4–5, elliptical or a brisk walk.'],
      move: ['35–40 min before the core work.', 'Keep it conversational.'],
      feel: 'Warm and steady, able to talk.',
      cautions: [C('Stand or sit tall — no leaning on the handrails.', true)],
      demo: 'zone 2 cardio how to',
    },
  };

  // ---------- days ----------
  const it = (ex, extra) => Object.assign({ ex }, extra || {});
  const DAYS = {
    1: { name: 'Push', focus: 'Chest focus', mins: 60, warm: 'upper', cool: 'upper', finisher: false,
      items: [it('chest_press_machine', { slot: 'mon_chest' }), it('db_bench_press'), it('cable_crossover'), it('db_shoulder_press'), it('triceps_pushdown', { slot: 'mon_tri' }), it('plank')],
      cardio: it('bike', { minutes: 10, note: 'Level 5–6, after lifting.' }) },
    2: { name: 'Pull', focus: 'Back and biceps', mins: 60, warm: 'pull', cool: 'pull', finisher: false,
      items: [it('lat_pulldown', { slot: 'tue_pull' }), it('floor_cable_row'), it('face_pull'), it('db_curl', { slot: 'tue_curl' }), it('rowing_machine'), it('bird_dog')],
      cardio: it('bike', { minutes: 10, note: 'Level 5–6. Skip it if the rowing felt tiring.', optional: true }) },
    3: { name: 'Legs', focus: 'Quad focus', mins: 65, warm: 'lower', cool: 'lower', finisher: true,
      items: [it('goblet_squat', { slot: 'wed_squat' }), it('leg_press'), it('leg_extension'), it('leg_curl', { slot: 'wed_curl' }), it('calf_raise'), it('dead_bug')],
      cardio: it('bike', { minutes: 10, note: 'Level 4–5 only.' }) },
    4: { name: 'Cardio + Core', focus: 'Active recovery', mins: 55, warm: 'cardio', cool: 'cardio', finisher: true,
      items: [it('easy_cardio'), it('dead_bug'), it('bird_dog'), it('push_up'), it('plank')],
      note: 'Cardio first, then core. Complete all sets of one exercise before the next. Keep push-ups submax so Friday’s chest work is fresh.' },
    5: { name: 'Upper', focus: 'Second hit', mins: 60, warm: 'upper', cool: 'upper', finisher: false,
      items: [it('chest_press_machine', { slot: 'fri_chest', lighter: 0.9 }), it('floor_cable_row'), it('db_lateral_raise'), it('hammer_curl', { slot: 'fri_curl' }), it('overhead_triceps_ext', { slot: 'fri_tri' })],
      cardio: it('bike', { minutes: 10, note: 'Level 5–6.' }),
      note: 'Use about 10% less weight than Monday on the chest press and aim for slow, controlled reps.' },
    6: { name: 'Glutes + Hams', focus: 'Posterior chain', mins: 60, warm: 'glute', cool: 'lower', finisher: true,
      items: [it('db_hip_thrust'), it('leg_curl', { slot: 'sat_curl' }), it('leg_press_high'), it('walking_lunge'), it('dead_bug')],
      cardio: it('bike', { minutes: 15, minutesMax: 20, note: 'Level 5–6.' }) },
    0: { name: 'Full rest', focus: 'This is when adaptation happens', rest: true, items: [], cool: 'sunday',
      note: 'No lifting. A 20–30 minute easy walk is fine. Drink water, eat protein, sleep 7–8 hours.' },
  };

  // ---------- warm-ups & cool-downs ----------
  const w = (name, dose, secs, tip) => ({ name, dose, secs: secs || 0, tip: tip || '' });
  const doorway = w('Doorway chest opener', '30 s/side', 30, 'Forearm on a frame, elbow at shoulder height bent 90°. Step the opposite foot forward and turn away until the chest and front shoulder stretch. Ribs down; don’t arch the lower back.');
  const crossBody = w('Cross-body shoulder stretch', '20 s/side', 20, 'Arm straight across the chest at shoulder height, pull it in with the other forearm. Face forward, don’t twist.');
  const chinTucks = w('Chin tucks', '8 × 5 s', 40, 'Back to a wall, eyes level. Slide the chin straight back (double chin) without tilting the head. The key tech-neck drill.');
  const neckSide = w('Neck side stretch', '20 s/side', 20, 'Sit tall, drop the ear toward the shoulder, no rotation. Let gravity do the work. Gentle.');
  const hipFlexor = w('Kneeling hip flexor stretch', '30 s/side', 30, 'Pad under the knee, front shin vertical. Tuck the tailbone under, squeeze the back glute, shift forward slightly. Feel it at the front of the hip, not the lower back.');
  const catCow = w('Cat-cow', '10 slow reps', 0, 'On all fours, round up on the exhale, let the belly drop on the inhale, 2 s each.');
  const bwSquat = w('Bodyweight squats', '12', 0, 'Half depth, knees tracking over toes, chest up.');
  const calfStretch = w('Bent-knee calf stretch', '30 s/side', 30, 'Hands on wall, back foot behind, knee softly bent, heel flat, lean in. Every leg day, no skipping.');
  const quad = w('Standing quad stretch', '30 s/side', 30, 'Hold wall, heel to glute, knees together, stand tall.');
  const towelHam = w('Lying towel hamstring stretch', '30 s/side', 30, 'Towel round the ball of the foot, leg up with a soft knee, toes toward face.');
  const child = w('Child’s pose', '30 s', 30, 'Kneel, hips back toward heels, arms long on the floor, forehead down. Breathe slowly. Decompresses the spine.');
  const ramp = w('Ramp-up set', '10 reps', 0, 'First exercise: 10 reps at about half the working weight.');
  const WARM = {
    upper: { name: 'Upper warm-up', mins: 8, items: [w('Easy bike', '2 min', 120, 'Level 2–3, sit upright. You only want to feel warm.'), doorway, crossBody, chinTucks, w('Seated thoracic rotation', '10/side', 0, 'Sit tall, arms crossed on chest, hips still, rotate from the mid-back.'), ramp] },
    pull: { name: 'Pull warm-up', mins: 8, items: [w('Easy bike', '2 min', 120, 'Level 2–3.'), neckSide, chinTucks, w('Shoulder circles', '10 back + 10 forward', 0, 'Arms out at shoulder height, small circles growing larger.'), w('Scapular squeezes', '10 × 2 s', 0, 'Arms at sides, pinch shoulder blades together and down, shoulders away from ears.'), ramp] },
    lower: { name: 'Lower warm-up', mins: 8, items: [w('Easy bike', '3 min', 180, 'Level 2–3. Legs need longer to warm up.'), hipFlexor, catCow, bwSquat, calfStretch, ramp] },
    glute: { name: 'Glute warm-up', mins: 8, items: [w('Easy bike', '3 min', 180, 'Level 2–3. Legs need longer to warm up.'), hipFlexor, catCow, bwSquat, w('Glute bridge', '12', 0, 'Lie on back, knees bent, feet hip-width. Tuck the pelvis slightly and drive hips up by squeezing glutes until shoulders–hips–knees form a line. Don’t arch the lower back. Pause 1 s.'), ramp] },
    cardio: { name: 'Cardio-day warm-up', mins: 4, items: [w('Ankle circles', '10 each way', 0, 'Foot lifted, slow full circles.'), w('Kneeling hip flexor stretch', '20 s/side', 20, hipFlexor.tip), w('Cat-cow', '8 slow reps', 0, catCow.tip)] },
  };
  const COOL = {
    upper: { name: 'Upper cool-down', mins: 3, items: [doorway, neckSide, crossBody] },
    pull: { name: 'Pull cool-down', mins: 3, items: [child, w('Doorway chest opener', '30 s/side', 30, 'Counters the rounding from pulling.'), neckSide] },
    lower: { name: 'Lower cool-down', mins: 5, items: [quad, towelHam, calfStretch, w('Kneeling hip flexor stretch', '30 s/side', 30, 'Protects the lower back after leg work.'), child] },
    cardio: { name: 'Cool-down', mins: 3, items: [child, quad, doorway] },
    sunday: { name: 'Gentle Sunday stretch', mins: 5, items: [child, hipFlexor, calfStretch] },
    light: { name: 'Recovery stretch', mins: 6, items: [child, towelHam, hipFlexor, calfStretch, chinTucks] },
  };
  const DAILY = [
    { id: 'water', name: '3 L water' },
    { id: 'steps', name: '8–10k steps' },
    { id: 'sleep', name: '7–8 h sleep' },
  ];

  // ---------- variations (rotation every 4–6 weeks) ----------
  const CHAINS = [
    { ids: ['chest_press_machine', 'incline_db_press'], notes: {
      incline_db_press: 'Changes the angle to the upper chest and lets each arm move freely. Expect slightly lighter weights.',
      chest_press_machine: 'Back to the machine: a fixed path that is easy to load safely.' } },
    { ids: ['lat_pulldown', 'neutral_pulldown'], notes: {
      neutral_pulldown: 'Palms facing each other: elbows stay closer, a bit more lower-lat and biceps, often kinder on shoulders.',
      lat_pulldown: 'Wide grip again: a little more upper-back width focus.' } },
    { ids: ['db_curl', 'hammer_curl', 'incline_curl'], notes: {
      hammer_curl: 'Thumbs-up grip shares the work with the forearm muscles.',
      incline_curl: 'Arms behind the body put the biceps on stretch. Go lighter.',
      db_curl: 'Classic palms-up curl: most direct biceps work.' } },
    { ids: ['triceps_pushdown', 'overhead_triceps_ext'], notes: {
      overhead_triceps_ext: 'Arms overhead stretch the long head of the triceps.',
      triceps_pushdown: 'Arms by your sides: easiest to keep strict and heavy.' } },
    { ids: ['goblet_squat', 'split_squat'], notes: {
      split_squat: 'One leg at a time beside a wall: less total load on the spine and fixes left/right differences.',
      goblet_squat: 'Both legs together with the weight held at the chest.' } },
    { ids: ['leg_curl', 'seated_leg_curl'], notes: {
      seated_leg_curl: 'Seated puts the hamstrings on more stretch and keeps the hips from arching.',
      leg_curl: 'Lying version again: a different stretch position for variety.' } },
  ];

  // ---------- optional suggestions (never applied without the user's tap) ----------
  const SUGGEST = {
    1: [{ ex: 'db_lateral_raise', mode: 'add', sets: 2, after: 'triceps_pushdown', why: 'Side shoulders get only one session a week (Friday). Two light sets here give them a second hit without touching the lower back.' }],
    2: [
      { ex: 'single_arm_row', mode: 'swap', replaces: 'floor_cable_row', why: 'Standing, one arm at a time, so there is no floor position to round your lower back. Same back muscles; a safer option if the floor row ever bothers you.' },
      { ex: 'cable_reverse_fly', mode: 'add', after: 'face_pull', why: 'Extra rear-shoulder and upper-back work helps pull rounded shoulders back. Light and posture-focused.' },
    ],
    3: [{ ex: 'glute_bridge', mode: 'add', after: 'calf_raise', why: 'Leg day is quad-heavy. A bodyweight bridge wakes up the glutes, which support the lower back, with no load on the spine.' }],
    4: [
      { ex: 'pallof_press', mode: 'add', after: 'bird_dog', why: 'Trains the core to resist twisting — the kind of core strength that protects a back. Light cable, standing tall.' },
      { ex: 'side_plank', mode: 'swap', replaces: 'plank', why: 'Works the sides of the core, which the plan does not hit directly. Variety for the core, not a stronger exercise.' },
    ],
    5: [
      { ex: 'rear_delt_fly', mode: 'add', after: 'db_lateral_raise', why: 'Chest supported, so the lower back is fully rested. Extra rear-shoulder work for posture and shoulder balance.' },
      { ex: 'cable_lateral_raise', mode: 'swap', replaces: 'db_lateral_raise', why: 'A cable keeps tension at the bottom of the movement. A different feel for variety after a few weeks of dumbbells.' },
    ],
    6: [{ ex: 'cable_hip_abduction', mode: 'add', after: 'leg_press_high', why: 'Works the side glutes that steady your hips and knees, which the plan does not train directly. Label: if your gym has an ankle strap.' }],
  };
  const SUGGEST_NOTE = 'Suggestions are optional. Start light, keep 2 reps in reserve, and stop if you feel sharp pain, numbness or tingling. This is not medical advice.';

  // Three short form cues per exercise for the exercise screen (Dark_09); the full guide stays in setup/move/cautions.
  const CUES = {
    chest_press_machine: ['Handles at mid-chest.', 'Back flat on the pad.', 'Stop short of locking out.'],
    db_bench_press: ['Feet flat and wide.', 'Elbows about 45° out.', 'Stop short of lockout.'],
    incline_db_press: ['Bench at about 30°.', 'Wrists over elbows.', 'Stop short of lockout.'],
    cable_crossover: ['Elbows soft and fixed.', 'Hands meet at belly height.', 'Slow on the way back.'],
    db_shoulder_press: ['Back flat on the pad.', 'Wrists over elbows.', 'Lower to ear level.'],
    triceps_pushdown: ['Elbows pinned to your ribs.', 'Straighten the arms fully.', 'Wrists stay straight.'],
    overhead_triceps_ext: ['Elbows by your ears.', 'Ribs down, core braced.', 'Slow, deep stretch back.'],
    plank: ['Elbows under shoulders.', 'Straight line, heels to head.', 'Breathe normally.'],
    lat_pulldown: ['Chest up, lean back a little.', 'Elbows to your back pockets.', 'Bar to the upper chest.'],
    neutral_pulldown: ['Chest up, lean back a little.', 'Elbows close to your sides.', 'Full stretch at the top.'],
    floor_cable_row: ['Sit tall, spine long.', 'Pull to the lower ribs.', 'Pinch the shoulder blades.'],
    face_pull: ['Rope at face height.', 'Elbows high.', 'Split the rope past your ears.'],
    db_curl: ['Elbows pinned to your sides.', 'Squeeze at the top.', 'Lower all the way.'],
    hammer_curl: ['Thumbs up.', 'Elbows pinned to your sides.', 'Lower slowly.'],
    incline_curl: ['Head and back on the pad.', 'Elbows point down.', 'Lower to a full stretch.'],
    rowing_machine: ['Legs, body, then arms.', 'Back in reverse.', 'Tall spine.'],
    bird_dog: ['Back flat like a table.', 'Opposite arm and leg.', 'Hips stay level.'],
    goblet_squat: ['Chest tall, eyes forward.', 'Knees track over toes.', 'Breathe in down, out up.'],
    split_squat: ['Tall torso.', 'Lower straight down.', 'Front shin near vertical.'],
    leg_press: ['Back and hips flat on the pad.', 'Knees to 90° only.', 'Stop short of lockout.'],
    leg_press_high: ['Feet high on the platform.', 'Hips stay on the pad.', 'Drive through the heels.'],
    leg_extension: ['Knee lined up with the pivot.', 'Stop short of lockout.', 'Lower slowly.'],
    leg_curl: ['Hips flat on the pad.', 'Stop before the hips lift.', 'Lower slowly.'],
    seated_leg_curl: ['Knee lined up with the pivot.', 'Sit tall.', 'Return slowly.'],
    calf_raise: ['Fingertips on a wall.', 'Pause at the top.', 'Lower until the foot is flat.'],
    dead_bug: ['Lower back pressed down.', 'Opposite arm and leg.', 'Breathe out as you reach.'],
    push_up: ['Straight line, heels to head.', 'Elbows about 45° out.', 'Stop 2 reps short of max.'],
    db_lateral_raise: ['Stand tall, soft knees.', 'Lead with the elbows.', 'Shoulder height only.'],
    db_hip_thrust: ['Chin tucked.', 'Tuck the pelvis.', 'Squeeze the glutes at the top.'],
    walking_lunge: ['Tall torso.', 'Front shin vertical.', 'Drive through the front heel.'],
    farmers_walk: ['Stand tall, shoulders down.', 'Short, steady steps.', 'Core braced.'],
    single_arm_row: ['Hips and shoulders square.', 'Pull to your lower ribs.', 'No twisting.'],
    cable_reverse_fly: ['Cables crossed.', 'Open out to a T.', 'Squeeze the shoulder blades.'],
    glute_bridge: ['Chin gently tucked.', 'Tuck the pelvis.', 'Squeeze the glutes up.'],
    pallof_press: ['Side-on, core braced.', 'Press straight out.', "Don't let it turn you."],
    side_plank: ['Elbow under the shoulder.', 'Hips up, body straight.', 'Breathe normally.'],
    cable_lateral_raise: ['Stand tall.', 'Lead with the elbow.', 'Shoulder height only.'],
    rear_delt_fly: ['Chest on the pad.', 'Arms out wide.', 'Chin gently tucked.'],
    cable_hip_abduction: ['Stand tall, hold on.', 'Small range.', 'Slow on the way back.'],
    bike: ['Seat at hip height.', 'Sit upright.', 'Easy and steady.'],
    easy_cardio: ['Easy pace.', 'Keep it conversational.', 'Bike, elliptical or walk.'],
  };

  window.FP = {
    version: 1,
    exercises: X,
    cues: CUES,
    days: DAYS,
    warmups: WARM,
    cooldowns: COOL,
    daily: DAILY,
    finisherDays: [3, 4, 6],
    chains: CHAINS,
    suggestions: SUGGEST,
    suggestNote: SUGGEST_NOTE,
    caps: { leg_press: { min: 20, max: 30, label: 'Leg press' }, leg_extension: { min: 15, max: 20, label: 'Leg extension' }, leg_curl: { min: 25, max: 30, label: 'Leg curl' }, calf_raise: { min: 0, max: 0, label: 'Calf raise (0 = bodyweight)' } },
    finisher: 'farmers_walk',
    effort: [
      { v: 4, label: 'Easy', sub: '4+ reps left' },
      { v: 2, label: 'Just right', sub: '2–3 left' },
      { v: 1, label: 'Hard', sub: '1 left' },
      { v: 0, label: 'Failure', sub: 'could not do another' },
    ],
  };
})();
