/* FormPilot moves: calisthenics push and pull (see docs/ANYWHERE-SPEC.md, section 2).
   Loads after data.js and adds to window.FP. Drawing rules are the same as in data.js:
   300x300 box, y grows downward, ground at y=249, angles 0 = down, 90 = right, 180 = up. */
(function () {
  const FP = typeof window !== 'undefined' && window.FP;
  if (!FP || !FP.exercises) return;

  const G = 249;
  const ground = { k: 'line', a: [10, G], b: [290, G], w: 2, o: 0.35 };
  const C = (t, back) => ({ t, back: !!back });

  // ---------- drawing helpers ----------
  const R = Math.PI / 180;
  const r1 = (n) => Math.round(n * 10) / 10;
  // Straight body on the toes: ankle point, and how many degrees the body rises toward the head.
  const onToes = (ankle, up, more) => ({
    hip: [r1(ankle[0] + 94 * Math.cos(up * R)), r1(ankle[1] - 94 * Math.sin(up * R))],
    tr: 90 + up, nk: 86 + up, th: up - 90, sh: up - 90, th2: up - 90, sh2: up - 90, ft: 10, ft2: 10, eb: -1, ...more,
  });
  // Straight body on the knees: knee point, and how many degrees the body rises toward the head.
  const onKnees = (knee, up, more) => ({
    hip: [r1(knee[0] + 48 * Math.cos(up * R)), r1(knee[1] - 48 * Math.sin(up * R))],
    tr: 90 + up, nk: 86 + up, th: up - 90, sh: -95, th2: up - 90, sh2: -95, ft: -95, ft2: -95, eb: -1, ...more,
  });
  // Pull-up bar seen from the end (side view, on wall brackets) and from the front (between two posts).
  const BAR = 28;
  const barSide = [ground, { k: 'line', a: [226, 14], b: [226, G], w: 6, o: 0.4 }, { k: 'line', a: [150, BAR], b: [226, BAR], w: 4, o: 0.7 }, { k: 'circle', c: [150, BAR], r: 3, o: 0.95 }];
  const barFront = [ground, { k: 'line', a: [72, BAR], b: [72, G], w: 6, o: 0.4 }, { k: 'line', a: [228, BAR], b: [228, G], w: 6, o: 0.4 }, { k: 'line', a: [72, BAR], b: [228, BAR], w: 5, o: 0.95 }];
  // Hanging: knees softly bent so the feet stay clear of the floor.
  const HANG = { hip: [147, 169], tr: 180, nk: 178, th: 4, sh: -86, th2: 0, sh2: -90, ft: 0, ft2: -4 };
  const TOP = { hip: [146, 108], tr: 188, nk: 180, th: 10, sh: -62, th2: 6, sh2: -66, ft: 10, ft2: 6 };
  const hangLegs = { kn: [1, 45], an: [-4, 60] };
  // Hands at the front of a push-up, seen head-on.
  const headOn = { tl: 16, kn: [-3, 18], an: [-5, 34] };
  // A short note low in the picture, so it never covers the face or the hands (y is the line it sits on).
  const note = (label, x, y) => ({ t: 'line', a: [x || 150, (y || 250) + 10], b: [x || 150, (y || 250) + 10], label });

  // ---------- animations ----------
  const A = {
    incline_push_up: {
      side: {
        scene: [ground, { k: 'rect', x: 211, y: 167, w: 72, h: 7, r: 2, o: 0.95 }, { k: 'line', a: [219, 176], b: [219, G], w: 5, o: 0.75 }, { k: 'line', a: [274, 176], b: [274, G], w: 5, o: 0.75 }, { k: 'line', a: [286, 60], b: [286, G], w: 6, o: 0.4 }],
        frames: [
          onToes([56, 231], 47, { hand: [217, 162] }),
          onToes([56, 231], 38, { hand: [217, 162] }),
        ],
        labels: ['LOWER', 'HOLD', 'PUSH', ''],
        tempo: [2, 0.5, 2, 0.6],
        phaseOrder: 'down',
        hot: ['chest', 'triceps'],
        guides: [{ t: 'spine', from: 'ankle' }, { t: 'text', label: 'one straight line' }, { t: 'angle', j: 'elbow', target: 90, tol: 25 }],
      },
    },

    knee_push_up: {
      side: {
        scene: [ground],
        frames: [
          onKnees([98, 242], 35, { hand: [200, 245] }),
          onKnees([98, 242], 12, { hand: [200, 245] }),
        ],
        labels: ['LOWER', 'HOLD', 'PUSH', ''],
        tempo: [2, 0.5, 2, 0.6],
        phaseOrder: 'down',
        hot: ['chest', 'triceps'],
        guides: [{ t: 'spine' }, { t: 'text', label: 'straight from knees to head' }],
      },
    },

    wide_push_up: {
      side: {
        scene: [ground],
        frames: [
          onToes([50, 231], 16, { elbow: [203, 214], hand: [199, 245] }),
          onToes([50, 231], 5, { elbow: [196, 220], hand: [199, 245] }),
        ],
        labels: ['LOWER', 'HOLD', 'PUSH', ''],
        tempo: [2, 0.5, 2, 0.6],
        phaseOrder: 'down',
        hot: ['chest'],
        guides: [{ t: 'spine', from: 'ankle' }, { t: 'text', label: 'one straight line' }],
      },
      front: {
        scene: [ground],
        frames: [
          { ...headOn, py: 200, el: [22, 28], hd: [38, 61] },
          { ...headOn, py: 226, tl: 12, kn: [2, 8], an: [4, 16], el: [35, 4], hd: [38, 31] },
        ],
        labels: ['LOWER', 'HOLD', 'PUSH', ''],
        tempo: [2, 0.5, 2, 0.6],
        phaseOrder: 'down',
        hot: ['chest'],
        guides: [{ t: 'text', at: [150, 24], label: 'hands wider than shoulders' }],
      },
    },

    decline_push_up: {
      side: {
        scene: [ground, { k: 'rect', x: 22, y: 200, w: 48, h: 7, r: 2, o: 0.95 }, { k: 'line', a: [28, 209], b: [28, G], w: 4, o: 0.75 }, { k: 'line', a: [64, 209], b: [64, G], w: 4, o: 0.75 }, { k: 'line', a: [24, 146], b: [24, 200], w: 5, o: 0.75 }, { k: 'line', a: [12, 60], b: [12, G], w: 6, o: 0.4 }],
        frames: [
          onToes([50, 181], 2.6, { elbow: [213, 211], hand: [214, 245], nk: 94 }),
          onToes([50, 181], -12, { elbow: [195, 225], hand: [214, 245], nk: 88 }),
        ],
        labels: ['LOWER', 'HOLD', 'PUSH', ''],
        tempo: [2, 0.5, 2, 0.6],
        phaseOrder: 'down',
        hot: ['chest', 'delts'],
        guides: [{ t: 'spine', from: 'ankle' }, { t: 'text', label: 'hips level, no sag' }, { t: 'angle', j: 'elbow', target: 90, tol: 25 }],
      },
    },

    diamond_push_up: {
      side: {
        scene: [ground],
        frames: [
          onToes([50, 231], 19.5, { hand: [196, 245] }),
          onToes([50, 231], 6, { hand: [196, 245] }),
        ],
        labels: ['LOWER', 'HOLD', 'PUSH', ''],
        tempo: [2, 0.5, 2, 0.6],
        phaseOrder: 'down',
        hot: ['triceps', 'chest'],
        guides: [{ t: 'spine', from: 'ankle' }, { t: 'text', label: 'one straight line' }],
      },
      front: {
        scene: [ground],
        frames: [
          { ...headOn, py: 196, el: [-3, 34], hd: [-19, 65] },
          { ...headOn, py: 224, tl: 12, kn: [2, 8], an: [4, 16], el: [14, 16], hd: [-19, 33] },
        ],
        labels: ['LOWER', 'HOLD', 'PUSH', ''],
        tempo: [2, 0.5, 2, 0.6],
        phaseOrder: 'down',
        hot: ['triceps'],
        guides: [{ t: 'text', at: [150, 24], label: 'thumbs and first fingers touch' }],
      },
    },

    pike_push_up: {
      side: {
        scene: [ground],
        frames: [
          { hip: [132, 146], tr: 46, nk: 40, foot: [92, 231], foot2: [90, 231], kb: 1, kb2: 1, ft: 10, ft2: 10, elbow: [207.6, 221.3], hand: [230, 245] },
          { hip: [159, 166], tr: 50, nk: 56, foot: [92, 231], foot2: [90, 231], kb: 1, kb2: 1, ft: 10, ft2: 10, elbow: [204, 226], hand: [230, 245] },
        ],
        labels: ['LOWER', 'HOLD', 'PUSH', ''],
        tempo: [3, 0.5, 2, 0.6],
        phaseOrder: 'down',
        hot: ['delts', 'triceps'],
        guides: [{ t: 'angle', j: 'hip', label: 'hips stay high' }, { t: 'path', j: 'head', label: 'head toward the floor, just in front of the hands' }],
      },
    },

    wall_shoulder_tap: {
      side: {
        scene: [ground, { k: 'line', a: [226, 30], b: [226, G], w: 8, o: 0.45 }],
        frames: [
          { hip: [126.1, 156.7], tr: 160, nk: 162, th: -20, sh: -20, th2: -20, sh2: -20, ft: 90, ft2: 90, elbow: [184, 96], hand: [218, 96], elbow2: [184, 92], hand2: [218, 91] },
          { hip: [126.1, 156.7], tr: 160, nk: 162, th: -20, sh: -20, th2: -20, sh2: -20, ft: 90, ft2: 90, elbow: [178, 116], hand: [159, 95], elbow2: [184, 92], hand2: [218, 91] },
          { hip: [126.1, 156.7], tr: 160, nk: 162, th: -20, sh: -20, th2: -20, sh2: -20, ft: 90, ft2: 90, elbow: [184, 96], hand: [218, 96], elbow2: [180, 116], hand2: [164, 98] },
        ],
        seq: [[1, 0.8, 'TAP'], [1, 0.5, 'HOLD'], [0, 0.8, 'RETURN'], [2, 0.8, 'OTHER SIDE'], [2, 0.5, 'HOLD'], [0, 0.8, 'RETURN']],
        hot: ['delts', 'core'],
        guides: [{ t: 'spine', from: 'ankle' }, note('hips still', 180, 200)],
      },
      front: {
        scene: [ground],
        frames: [
          { py: 149, el: [8, 5], hd: [6, 2], el2: [8, 5], hd2: [6, 2], kn: [4, 47], an: [8, 94] },
          { py: 149, el: [-8, 28], hd: [-44, 3], el2: [8, 5], hd2: [6, 2], kn: [4, 47], an: [8, 94] },
          { py: 149, el: [8, 5], hd: [6, 2], el2: [-8, 28], hd2: [-44, 3], kn: [4, 47], an: [8, 94] },
        ],
        seq: [[1, 0.8, 'TAP'], [1, 0.5, 'HOLD'], [0, 0.8, 'RETURN'], [2, 0.8, 'OTHER SIDE'], [2, 0.5, 'HOLD'], [0, 0.8, 'RETURN']],
        hot: ['delts'],
        guides: [note('seen from the wall', 240, 205)],
      },
    },

    bar_dip: {
      side: {
        scene: [ground, { k: 'line', a: [90, 137], b: [214, 137], w: 6, o: 0.95 }, { k: 'line', a: [98, 142], b: [98, G], w: 6, o: 0.6 }, { k: 'line', a: [206, 142], b: [206, G], w: 6, o: 0.6 }],
        frames: [
          { hip: [142, 129], tr: 172, nk: 174, th: 0, sh: -70, th2: -4, sh2: -74, ft: 4, ft2: 0, hand: [150, 132], eb: -1 },
          { hip: [147, 156], tr: 156, nk: 160, th: -8, sh: -78, th2: -12, sh2: -82, ft: -4, ft2: -8, hand: [150, 132], eb: -1 },
        ],
        labels: ['LOWER', 'HOLD', 'PUSH', ''],
        tempo: [3, 0.5, 2, 0.6],
        phaseOrder: 'down',
        hot: ['chest', 'triceps'],
        guides: [{ t: 'angle', j: 'elbow', target: 90, tol: 20, label: 'elbows to about 90°, no deeper' }, { t: 'spine' }, note('lean forward a little')],
      },
    },

    dip_support: {
      side: {
        scene: [ground, { k: 'line', a: [90, 137], b: [214, 137], w: 6, o: 0.95 }, { k: 'line', a: [98, 142], b: [98, G], w: 6, o: 0.6 }, { k: 'line', a: [206, 142], b: [206, G], w: 6, o: 0.6 }],
        frames: [
          { hip: [149, 131.4], tr: 179, nk: 180, th: 2, sh: 0, th2: 0, sh2: -2, ft: 40, ft2: 40, hand: [150, 132], eb: -1 },
          { hip: [149, 130.4], tr: 179, nk: 180, th: 4, sh: 2, th2: 2, sh2: 0, ft: 40, ft2: 40, hand: [150, 132], eb: -1 },
        ],
        seq: [[1, 2, 'PUSH TALL'], [0, 2, 'HOLD AND BREATHE']],
        hot: ['triceps', 'delts'],
        guides: [{ t: 'spine' }, note('push tall')],
      },
    },

    dead_hang: {
      side: {
        scene: barSide,
        frames: [
          { ...HANG, elbow: [148.5, 63.5], hand: [150, BAR] },
          { ...HANG, hip: [148, 168.4], th: 7, sh: -83, th2: 3, sh2: -87, elbow: [149, 63], hand: [150, BAR] },
        ],
        seq: [[1, 2, 'HANG AND BREATHE'], [0, 2, 'HANG AND BREATHE']],
        hot: ['forearms', 'lats'],
        guides: [{ t: 'spine' }, note('long and still')],
      },
      front: {
        scene: barFront,
        frames: [
          { py: 169, el: [4, -36], hd: [6, -71], ...hangLegs },
          { py: 168, el: [4, -36], hd: [6, -70], ...hangLegs },
        ],
        seq: [[1, 2, 'HANG AND BREATHE'], [0, 2, 'HANG AND BREATHE']],
        hot: ['lats'],
        guides: [note('hands shoulder-width')],
      },
    },

    scap_pull_up: {
      side: {
        scene: barSide,
        frames: [
          { ...HANG, elbow: [148.5, 63.5], hand: [150, BAR] },
          { ...HANG, hip: [152, 157], tr: 189, nk: 186, th: 8, sh: -82, th2: 4, sh2: -86, elbow: [145.5, 58], hand: [150, BAR] },
        ],
        labels: ['PULL SHOULDERS DOWN', 'SQUEEZE', 'EASE BACK', ''],
        hot: ['upperBack', 'lats'],
        guides: [note('arms stay straight')],
      },
      front: {
        scene: barFront,
        frames: [
          { py: 169, el: [4, -36], hd: [8, -71], ...hangLegs },
          { py: 157, el: [6, -30], hd: [8, -59], ...hangLegs },
        ],
        labels: ['PULL SHOULDERS DOWN', 'SQUEEZE', 'EASE BACK', ''],
        hot: ['upperBack', 'lats'],
        guides: [note('small move, elbows stay straight')],
      },
    },

    negative_pull_up: {
      side: {
        scene: [...barSide, { k: 'rect', x: 163, y: 206, w: 46, h: 6, r: 2, o: 0.95 }, { k: 'line', a: [168, 214], b: [168, G], w: 4, o: 0.75 }, { k: 'line', a: [204, 214], b: [204, G], w: 4, o: 0.75 }, { k: 'line', a: [207, 156], b: [207, 204], w: 4, o: 0.75 }],
        frames: [
          { hip: [146, 108], tr: 188, nk: 180, foot: [170, 198], foot2: [174, 198], kb: 1, kb2: 1, ft: 90, ft2: 90, elbow: [149, 61], hand: [150, BAR] },
          { hip: [146, 108], tr: 188, nk: 180, foot: [106, 170], foot2: [103, 166], kb: 1, kb2: 1, ft: 10, ft2: 6, elbow: [149, 61], hand: [150, BAR] },
          { hip: [146, 169], tr: 180, nk: 178, foot: [103, 215], foot2: [100, 212], kb: 1, kb2: 1, ft: 0, ft2: -4, elbow: [148, 63.5], hand: [150, BAR] },
        ],
        seq: [[1, 0.8, 'LIFT YOUR FEET'], [2, 5, 'LOWER SLOWLY'], [2, 0.6, 'HANG'], [0, 1.8, 'STEP BACK UP']],
        hot: ['lats', 'biceps'],
        guides: [note('only the way down, as slow as you can')],
      },
      front: {
        scene: barFront,
        frames: [
          { py: 108, el: [16, 26], hd: [14, -10], ...hangLegs },
          { py: 169, el: [8, -35], hd: [14, -71], ...hangLegs },
        ],
        labels: ['LOWER SLOWLY', 'HANG', 'STEP BACK UP', ''],
        tempo: [5, 0.6, 1.8, 0.6],
        phaseOrder: 'down',
        hot: ['lats', 'biceps'],
        guides: [note('take 5 seconds on the way down')],
      },
    },

    chin_up: {
      side: {
        scene: barSide,
        frames: [
          { ...HANG, hand: [150, BAR], eb: -1 },
          { ...TOP, hand: [150, BAR], eb: -1 },
        ],
        labels: ['PULL', 'SQUEEZE', 'LOWER', ''],
        hot: ['biceps', 'lats'],
        guides: [{ t: 'path', j: 'head', label: 'chin over the bar' }, note('chin over the bar')],
      },
      front: {
        scene: barFront,
        frames: [
          { py: 169, el: [-1, -36], hd: [-2, -71], ...hangLegs },
          { py: 108, el: [5, 25], hd: [-2, -10], ...hangLegs },
        ],
        labels: ['PULL', 'SQUEEZE', 'LOWER', ''],
        hot: ['biceps', 'lats'],
        guides: [note('palms face you, hands shoulder-width')],
      },
    },

    pull_up: {
      side: {
        scene: barSide,
        frames: [
          { ...HANG, elbow: [148.5, 63.5], hand: [150, BAR] },
          { ...TOP, elbow: [149, 61], hand: [150, BAR] },
        ],
        labels: ['PULL', 'SQUEEZE', 'LOWER', ''],
        hot: ['lats', 'upperBack'],
        guides: [{ t: 'path', j: 'head', label: 'chin over the bar' }, note('chin over the bar')],
      },
      front: {
        scene: barFront,
        frames: [
          { py: 168, el: [14, -33], hd: [26, -70], ...hangLegs },
          { py: 108, el: [28, 23], hd: [26, -10], ...hangLegs },
        ],
        labels: ['PULL', 'SQUEEZE', 'LOWER', ''],
        hot: ['lats'],
        guides: [note('palms face away, hands a little wide')],
      },
    },

    inverted_row: {
      side: {
        scene: [ground, { k: 'line', a: [58, 137], b: [178, 137], w: 6, o: 0.95 }, { k: 'line', a: [64, 142], b: [64, G], w: 6, o: 0.6 }, { k: 'line', a: [172, 142], b: [172, G], w: 6, o: 0.6 }],
        frames: [
          { hip: [164.7, 223.4], tr: 259.2, nk: 259, th: 79.2, sh: 79.2, th2: 79.2, sh2: 79.2, ft: 172, ft2: 172, elbow: [104.4, 173.7], hand: [112, 141] },
          { hip: [174, 196.9], tr: 242, nk: 242, th: 62, sh: 62, th2: 62, sh2: 62, ft: 160, ft2: 160, elbow: [126, 172], hand: [112, 141] },
        ],
        labels: ['PULL', 'SQUEEZE', 'LOWER', ''],
        hot: ['upperBack', 'lats'],
        guides: [{ t: 'spine', from: 'ankle' }, { t: 'text', label: 'straight from heels to head' }],
      },
    },

    towel_row: {
      side: {
        scene: [ground, { k: 'platform', ang: 210.3, len: 62, shift: -37.2 }],
        frames: [
          { hip: [98, 238], tr: 177, foot: [190, 241], foot2: [190, 239], kb: 1, kb2: 1, ft: 176, ft2: 176, hand: [162, 185], eb: -1 },
          { hip: [98, 238], tr: 184, foot: [152, 241], foot2: [152, 239], kb: 1, kb2: 1, ft: 176, ft2: 176, hand: [124, 185], eb: -1 },
        ],
        labels: ['PULL', 'SQUEEZE', 'RETURN', ''],
        hot: ['upperBack', 'lats', 'biceps'],
        guides: [{ t: 'spine' }, note('sit tall', 200, 130)],
      },
    },

    prone_y_raise: {
      side: {
        scene: [ground],
        frames: [
          { hip: [122, 237], tr: 91, nk: 90, th: -88, sh: -89, th2: -88, sh2: -89, ft: -84, ft2: -84, elbow: [224, 241], hand: [252, 245], elbow2: [226, 240], hand2: [255, 245] },
          { hip: [122, 237], tr: 92, nk: 91, th: -88, sh: -89, th2: -88, sh2: -89, ft: -84, ft2: -84, elbow: [224, 228], hand: [252, 219], elbow2: [226, 226], hand2: [255, 216] },
        ],
        labels: ['LIFT', 'HOLD', 'LOWER', ''],
        hot: ['upperBack', 'rearDelts'],
        guides: [{ t: 'text', at: [150, 24], label: 'arms in a wide Y, thumbs up' }],
      },
    },

    reverse_snow_angel: {
      side: {
        scene: [ground],
        frames: [
          { hip: [122, 237], tr: 92, nk: 91, th: -88, sh: -89, th2: -88, sh2: -89, ft: -84, ft2: -84, elbow: [156, 228], hand: [124, 224], elbow2: [158, 226], hand2: [128, 222] },
          { hip: [122, 237], tr: 92, nk: 91, th: -88, sh: -89, th2: -88, sh2: -89, ft: -84, ft2: -84, elbow: [191, 230], hand: [191, 227], elbow2: [191, 228], hand2: [191, 225] },
          { hip: [122, 237], tr: 92, nk: 91, th: -88, sh: -89, th2: -88, sh2: -89, ft: -84, ft2: -84, elbow: [225, 227], hand: [255, 222], elbow2: [227, 225], hand2: [258, 219] },
        ],
        seq: [[1, 1.5, 'SWEEP WIDE'], [2, 1.5, 'REACH OVERHEAD'], [2, 0.5, 'HOLD'], [1, 1.5, 'SWEEP BACK'], [0, 1.5, 'HANDS TO HIPS']],
        hot: ['upperBack', 'rearDelts'],
        guides: [{ t: 'text', at: [150, 24], label: 'sweep wide, hands off the floor' }],
      },
    },
  };

  // ---------- exercises ----------
  const move = (row) => ({ style: 'calisthenics', start: null, ...row });
  const X = {
    incline_push_up: move({
      name: 'Incline push-up (hands on a table)', g: 'chest', s: 'press', role: 'main', lvl: 1, needs: [], avoid: ['wrists'],
      muscle: 'Chest, shoulders, triceps', equip: 'A sturdy table or kitchen counter',
      sets: 3, reps: [8, 12], rest: 60, tempo: [2, 0.5, 2], anim: A.incline_push_up,
      setup: ['Push the table against a wall and lean on it hard first. It must not slide or tip.', 'Hands on the edge, slightly wider than the shoulders.', 'Walk the feet back until your body is one straight line, on the balls of the feet.', 'Belly and glutes tight.'],
      move: ['Lower your chest to the edge for 2 s, elbows about 45° from the body.', 'Press away for 2 s until the arms are straight.', 'Too hard? Use something higher, like a counter or a wall. Too easy? Use something lower.'],
      feel: 'Chest, front of the shoulders and back of the arms.',
      cautions: [C('Only use furniture that cannot slide, tip or roll. No glass tables.'), C('Wear shoes or go barefoot so the feet do not slip.'), C('End the set when the hips sag.', true)],
      demo: 'incline push up on table proper form beginner',
      easier: null, harder: 'knee_push_up',
    }),
    knee_push_up: move({
      name: 'Knee push-up', g: 'chest', s: 'press', role: 'main', lvl: 1, needs: [], avoid: ['shoulders', 'wrists', 'knees'],
      muscle: 'Chest, shoulders, triceps', equip: 'Floor, mat or folded towel under the knees',
      sets: 3, reps: [8, 12], rest: 60, tempo: [2, 0.5, 2], anim: A.knee_push_up,
      setup: ['Knees on a mat or folded towel, hands slightly wider than the shoulders.', 'Move the knees back until you are straight from knees to head.', 'Tuck the hips a little and tighten the belly.'],
      move: ['Lower for 2 s until your chest is just above the floor, elbows about 45° from the body.', 'Press up for 2 s.', 'Hips and chest move together.'],
      feel: 'Chest, front of the shoulders and back of the arms.',
      cautions: [C('Rest on the soft part just above the kneecaps, not on the kneecaps.'), C('Do not leave the hips behind or let them sag.', true), C('Keep the neck long and look at the floor.')],
      demo: 'knee push up proper form',
      easier: 'incline_push_up', harder: 'push_up',
    }),
    wide_push_up: move({
      name: 'Wide push-up', g: 'chest', s: 'press', role: 'main', lvl: 2, needs: [], avoid: ['shoulders', 'wrists'],
      muscle: 'Chest, front shoulders', equip: 'Floor',
      sets: 3, reps: [8, 12], rest: 75, tempo: [2, 0.5, 2], anim: A.wide_push_up,
      setup: ['Hands about one hand-length wider than the shoulders on each side.', 'Fingers forward or turned out a little.', 'Straight line from heels to head, belly and glutes tight.'],
      move: ['Lower for 2 s until your chest is just above the floor.', 'Let the elbows go out, but keep them below shoulder height.', 'Press up for 2 s.'],
      feel: 'Mostly the chest, with some shoulder.',
      cautions: [C('If the front of the shoulder pinches, bring the hands closer.'), C('End the set when the hips sag.', true)],
      demo: 'wide push up proper form',
      easier: 'push_up', harder: 'decline_push_up',
    }),
    decline_push_up: move({
      name: 'Decline push-up (feet raised)', g: 'chest', s: 'press', role: 'main', lvl: 3, needs: [], avoid: ['shoulders', 'wrists', 'neck'],
      muscle: 'Upper chest, front shoulders', equip: 'Floor and a chair or step that cannot slide',
      sets: 3, reps: [6, 12], rest: 90, tempo: [2, 0.5, 2], anim: A.decline_push_up,
      setup: ['Push the chair back against a wall so it cannot slide.', 'Hands on the floor first, slightly wider than the shoulders. Then place one foot at a time on the seat.', 'Straight line from heels to head, belly and glutes tight.'],
      move: ['Lower for 2 s until your face is just above the floor, elbows about 45° from the body.', 'Press up for 2 s.', 'To finish, step one foot down at a time.'],
      feel: 'Upper chest and front of the shoulders.',
      cautions: [C('Start with a low step. A higher one is harder.'), C('Do not let the lower back sag.', true), C('Look at the floor just ahead of your hands, not at your feet.')],
      demo: 'decline push up feet elevated proper form',
      easier: 'wide_push_up', harder: null,
    }),
    diamond_push_up: move({
      name: 'Diamond push-up', g: 'arms', s: 'triceps', role: 'acc', lvl: 2, needs: [], avoid: ['shoulders', 'wrists'],
      muscle: 'Back of the upper arm, inner chest', equip: 'Floor',
      sets: 3, reps: [6, 10], rest: 75, tempo: [2, 0.5, 2], anim: A.diamond_push_up,
      setup: ['Hands together under the middle of your chest, thumbs and first fingers touching.', 'Straight line from heels to head.', 'Belly and glutes tight.'],
      move: ['Lower for 2 s with the elbows brushing past your ribs.', 'Go until the chest almost touches your hands.', 'Press up for 2 s. Drop to the knees if your form slips.'],
      feel: 'Back of the upper arms, then the chest.',
      cautions: [C('If the wrists feel squeezed, move the hands a few centimetres apart.'), C('End the set when the hips sag.', true)],
      demo: 'diamond push up proper form',
      easier: 'push_up', harder: null,
    }),
    pike_push_up: move({
      name: 'Pike push-up', g: 'shoulders', s: 'press', role: 'main', lvl: 2, needs: [], avoid: ['shoulders', 'wrists', 'neck'],
      muscle: 'Front and sides of the shoulders, triceps', equip: 'Floor, somewhere you will not slip',
      sets: 3, reps: [6, 10], rest: 90, tempo: [3, 0.5, 2], anim: A.pike_push_up,
      setup: ['Start in a push-up position and walk the feet in until your hips are high, like an upside-down V.', 'Hands shoulder-width, fingers forward.', 'Head between the arms, eyes on your feet. Bend the knees a little if the backs of the legs are tight.'],
      move: ['Bend the elbows for 3 s and lower the top of your head toward the floor, just in front of your hands.', 'Stop just above the floor.', 'Push the floor away for 2 s until the arms are straight.'],
      feel: 'Tops and fronts of the shoulders.',
      cautions: [C('Your head must never carry weight. Stop above the floor.'), C('Keep the hips high, or it turns into a normal push-up.'), C('Come up slowly if you feel light-headed.')],
      demo: 'pike push up proper form beginner',
      easier: 'wall_shoulder_tap', harder: null,
    }),
    wall_shoulder_tap: move({
      name: 'Wall shoulder tap', g: 'shoulders', s: 'press', role: 'acc', lvl: 1, needs: [], type: 'perSide', avoid: ['wrists'],
      muscle: 'Shoulders and core', equip: 'A clear wall',
      sets: 3, reps: [8, 12], rest: 45, anim: A.wall_shoulder_tap,
      setup: ['Stand an arm and a half from a wall, hands flat on it at shoulder height.', 'Lean in with your body in one straight line, feet hip-width.', 'Push the wall away so your shoulder blades sit flat.'],
      move: ['Lift one hand and tap the opposite shoulder.', 'Put it back slowly, then do the other side.', 'Keep the hips and chest facing the wall. Step further back to make it harder.'],
      feel: 'The shoulder of the arm that stays on the wall, and the belly.',
      cautions: [C('Use a dry, solid wall and shoes that grip.'), C('No twisting or swaying. Slow taps beat fast ones.')],
      demo: 'wall plank shoulder taps standing',
      easier: null, harder: 'pike_push_up',
    }),
    bar_dip: move({
      name: 'Dip (parallel bars)', g: 'chest', s: 'press', role: 'main', lvl: 3, needs: [['dip_bars']], avoid: ['shoulders', 'wrists'],
      muscle: 'Lower chest, triceps, front shoulders', equip: 'Two fixed parallel bars',
      sets: 3, reps: [5, 10], rest: 120, tempo: [3, 0.5, 2], anim: A.bar_dip,
      setup: ['Check that the bars are fixed and dry.', 'Step or hop up with straight arms, one hand on each bar.', 'Shoulders down away from the ears, chest leaning forward a little, knees bent behind you.'],
      move: ['Bend the elbows for 3 s, letting them go back, not out wide.', 'Stop when the upper arms are level with the floor. Go no deeper.', 'Press up for 2 s until the arms are straight.'],
      feel: 'Lower chest and back of the upper arms.',
      cautions: [C('Going too deep strains the front of the shoulder. Stop at level.'), C('No bouncing or swinging.'), C('Step down to the floor or a box, never drop.')],
      demo: 'parallel bar dip proper form chest',
      easier: 'dip_support', harder: null,
    }),
    dip_support: move({
      name: 'Dip bar support hold', g: 'arms', s: 'triceps', role: 'acc', lvl: 2, needs: [['dip_bars']], type: 'time', avoid: ['shoulders', 'wrists'],
      muscle: 'Triceps, shoulders, chest', equip: 'Two fixed parallel bars',
      sets: 3, reps: [10, 20], rest: 60, anim: A.dip_support,
      setup: ['Check that the bars are fixed and dry.', 'One hand on each bar, step or hop up until the arms are straight.', 'Body tall, legs together, wrists straight.'],
      move: ['Push down into the bars so your shoulders move away from your ears.', 'Hold still and breathe. Add a few seconds each week.', 'Too hard? Keep your toes on a box and take part of your weight.'],
      feel: 'Back of the upper arms and around the shoulders.',
      cautions: [C('Come down when the shoulders creep up or the elbows bend.'), C('Step down, never drop.')],
      demo: 'dip bar support hold beginner',
      easier: null, harder: 'bar_dip',
    }),
    dead_hang: move({
      name: 'Dead hang', g: 'back', s: 'vertical', role: 'acc', lvl: 1, needs: [['pullup_bar']], type: 'time', avoid: ['shoulders'],
      muscle: 'Grip, forearms, lats', equip: 'Pull-up bar, and a sturdy step to reach it',
      sets: 3, reps: [15, 30], rest: 60, anim: A.dead_hang,
      setup: ['Pull down on the bar first to check that it is locked in place.', 'Step up and take the bar with both hands, shoulder-width, thumbs wrapped around.', 'Take your feet off the step slowly. Bend the knees if the bar is low.'],
      move: ['Hang with straight arms and breathe slowly.', 'Keep a little tension around the shoulders so you do not sink into the joints.', 'Too hard? Keep your toes on the step and take part of your weight.'],
      feel: 'Forearms and hands, with a stretch down the sides of the back.',
      cautions: [C('Come down before your grip gives way. Step down, never drop.'), C('Stop if a hand goes numb or a shoulder feels loose.')],
      demo: 'dead hang proper form beginner',
      easier: null, harder: 'scap_pull_up',
    }),
    scap_pull_up: move({
      name: 'Shoulder-blade pull-up', g: 'back', s: 'vertical', role: 'acc', lvl: 1, needs: [['pullup_bar']], avoid: ['shoulders'],
      muscle: 'Lower traps and lats, the start of a pull-up', equip: 'Pull-up bar, and a sturdy step to reach it',
      sets: 3, reps: [6, 10], rest: 60, tempo: [1, 1, 2], anim: A.scap_pull_up,
      setup: ['Check that the bar is locked, then step up and hang with straight arms.', 'Hands shoulder-width, palms facing away.', 'Knees bent or toes lightly on a step.'],
      move: ['Keep the elbows straight. Pull your shoulder blades down and together so your body rises a few centimetres.', 'Squeeze for 1 s, chest up.', 'Ease back to the hang over 2 s.'],
      feel: 'Between and below the shoulder blades.',
      cautions: [C('It is a small move. If the elbows bend, you have gone too far.'), C('No swinging.')],
      demo: 'scapular pull up proper form',
      easier: 'dead_hang', harder: 'negative_pull_up',
    }),
    negative_pull_up: move({
      name: 'Slow lowering pull-up', g: 'back', s: 'vertical', role: 'main', lvl: 2, needs: [['pullup_bar']], avoid: ['shoulders'],
      muscle: 'Lats, biceps, upper back', equip: 'Pull-up bar and a sturdy chair or box',
      sets: 3, reps: [3, 5], rest: 120, tempo: [5, 0.5, 2], anim: A.negative_pull_up,
      setup: ['Check that the bar is locked. Put a sturdy chair by the bar, against a wall so it cannot slide.', 'Stand on the chair and hold the bar a little wider than the shoulders.', 'Start at the top: chin over the bar, chest close to it.'],
      move: ['Lift your feet off the chair and hold for a moment.', 'Lower yourself for about 5 s until the arms are straight.', 'Step back up on the chair for the next one. Do not pull yourself up.'],
      feel: 'Sides of the back and the front of the upper arms.',
      cautions: [C('End the set when you can no longer slow the way down.'), C('Look for the chair before you step, never jump for it.'), C('This one leaves you sore. Start with 3 in a set.')],
      demo: 'negative pull up beginner chair',
      easier: 'scap_pull_up', harder: 'chin_up',
    }),
    chin_up: move({
      name: 'Chin-up', g: 'back', s: 'vertical', role: 'main', lvl: 3, needs: [['pullup_bar']], avoid: ['shoulders'],
      muscle: 'Lats and biceps', equip: 'Pull-up bar',
      sets: 3, reps: [3, 8], rest: 120, tempo: [2, 1, 3], anim: A.chin_up,
      setup: ['Check that the bar is locked in place.', 'Hold the bar shoulder-width with your palms facing you.', 'Hang with straight arms, belly tight, knees bent if you need the space.'],
      move: ['Pull the shoulder blades down, then drive the elbows down in front of your ribs.', 'Pull for 2 s until your chin is over the bar.', 'Lower for 3 s until the arms are straight.'],
      feel: 'Sides of the back and the front of the upper arms.',
      cautions: [C('Do not swing or kick to get up.', true), C('Do not stretch the neck to reach the bar. Bring the chest up.'), C('Lower all the way with control, no dropping.')],
      demo: 'chin up proper form',
      easier: 'negative_pull_up', harder: 'pull_up',
    }),
    pull_up: move({
      name: 'Pull-up', g: 'back', s: 'vertical', role: 'main', lvl: 3, needs: [['pullup_bar']], avoid: ['shoulders', 'neck'],
      muscle: 'Lats (sides of the back), upper back, arms', equip: 'Pull-up bar',
      sets: 3, reps: [3, 8], rest: 120, tempo: [2, 1, 3], anim: A.pull_up,
      setup: ['Check that the bar is locked in place.', 'Hold the bar a little wider than the shoulders with your palms facing away.', 'Hang with straight arms, belly tight, knees bent if you need the space.'],
      move: ['Pull the shoulder blades down, then drive the elbows down toward your sides.', 'Pull for 2 s until your chin is over the bar.', 'Lower for 3 s until the arms are straight.'],
      feel: 'Sides of the back, then the arms.',
      cautions: [C('Never pull the bar behind your neck.'), C('Do not swing or kick to get up.', true), C('Stop the set when you cannot finish a clean one.')],
      demo: 'pull up proper form',
      easier: 'chin_up', harder: null,
    }),
    inverted_row: move({
      name: 'Inverted row (under low bars)', g: 'back', s: 'horizontal', role: 'main', lvl: 2, needs: [['dip_bars']], avoid: [],
      muscle: 'Upper back, lats, biceps', equip: 'Two fixed parallel bars, about waist height',
      sets: 3, reps: [6, 12], rest: 90, tempo: [2, 1, 3], anim: A.inverted_row,
      setup: ['Push and pull on the bars first. They must not tip or slide.', 'Sit between the bars, hold one in each hand and slide the hips forward until you hang under them.', 'Heels on the floor, body straight from heels to head.', 'To make it easier, bend the knees and put the feet flat.'],
      move: ['Pull your chest up between the bars for 2 s, elbows close to your sides.', 'Squeeze the shoulder blades together for 1 s.', 'Lower for 3 s until the arms are straight.'],
      feel: 'Between the shoulder blades and the sides of the back.',
      cautions: [C('Keep the hips up in line with the body. No sagging.', true), C('Do not poke the chin forward.'), C('Sit the hips down on the floor before you let go.')],
      demo: 'inverted row parallel bars proper form',
      easier: 'towel_row', harder: null,
    }),
    towel_row: move({
      name: 'Seated towel row', g: 'back', s: 'horizontal', role: 'main', lvl: 1, needs: [], avoid: [],
      muscle: 'Upper back, lats, biceps', equip: 'A strong bath towel, socks on a smooth floor or a mat',
      sets: 3, reps: [10, 15], rest: 60, tempo: [3, 1, 3], anim: A.towel_row,
      setup: ['Sit on the floor with your legs out in front, knees a little bent.', 'Loop the towel around the middle of both feet and hold one end in each hand.', 'Sit tall with a long back. Sit on a folded towel if your back rounds.'],
      move: ['Pull the towel to your ribs for 3 s while your feet push back against it. Let the knees bend slowly.', 'Squeeze the shoulder blades together for 1 s.', 'Push the legs out again for 3 s while your arms keep pulling.', 'Your legs set the effort. Push harder with the feet to make it harder.'],
      feel: 'Between the shoulder blades and the sides of the back.',
      cautions: [C('Keep the towel around the middle of the feet so it cannot slip off the toes.'), C('Sit tall. No rounding or rocking.', true), C('Use a towel with no tears, and never let go under tension.')],
      demo: 'seated towel row at home bodyweight back exercise',
      easier: null, harder: 'inverted_row',
    }),
    prone_y_raise: move({
      name: 'Face-down Y raise', g: 'back', s: 'upper', role: 'acc', lvl: 1, needs: [], avoid: ['shoulders', 'neck'],
      muscle: 'Lower traps, backs of the shoulders', equip: 'Mat, small folded towel for the forehead',
      sets: 3, reps: [8, 12], rest: 45, tempo: [2, 2, 2], anim: A.prone_y_raise,
      setup: ['Lie face down with your forehead on a small folded towel.', 'Arms overhead and out in a wide Y, thumbs pointing up.', 'Squeeze the glutes lightly and keep the feet on the floor.'],
      move: ['Slide the shoulder blades down, then lift both arms for 2 s.', 'Hold for 2 s. A few centimetres is enough.', 'Lower for 2 s.'],
      feel: 'Between and below the shoulder blades.',
      cautions: [C('Only the arms lift. Head, chest and belly stay down.', true), C('Do not shrug toward the ears.')],
      demo: 'prone Y raise proper form',
      easier: null, harder: 'reverse_snow_angel',
    }),
    reverse_snow_angel: move({
      name: 'Reverse snow angel', g: 'back', s: 'upper', role: 'acc', lvl: 1, needs: [], avoid: ['shoulders', 'neck'],
      muscle: 'Upper back, backs of the shoulders', equip: 'Mat, small folded towel for the forehead',
      sets: 3, reps: [6, 10], rest: 45, anim: A.reverse_snow_angel,
      setup: ['Lie face down with your forehead on a small folded towel.', 'Arms by your sides, palms down, legs straight.', 'Lift the hands a few centimetres off the floor.'],
      move: ['Sweep both arms out to the sides and up overhead, like drawing an angel in snow.', 'Take about 3 s each way and keep the hands off the floor.', 'Sweep back to your hips. That is one rep.'],
      feel: 'Across the upper back and the backs of the shoulders.',
      cautions: [C('Keep the chest and belly down. No arching.', true), C('Go only as far overhead as the arms move freely.'), C('Rest your hands on the floor between reps if you need to.')],
      demo: 'reverse snow angel exercise proper form',
      easier: 'prone_y_raise', harder: null,
    }),
  };

  const CUES = {
    incline_push_up: ['Table against a wall.', 'Chest to the edge.', 'Straight line, heels to head.'],
    knee_push_up: ['Straight line, knees to head.', 'Elbows about 45° out.', 'Chest just above the floor.'],
    wide_push_up: ['Hands well outside the shoulders.', 'Elbows below shoulder height.', 'Hips level.'],
    decline_push_up: ['Chair against a wall.', 'No sag in the middle.', 'Elbows about 45° out.'],
    diamond_push_up: ['Hands together under the chest.', 'Elbows brush the ribs.', 'Hips level.'],
    pike_push_up: ['Hips high.', 'Head goes in front of the hands.', 'Stop above the floor.'],
    wall_shoulder_tap: ['Push the wall away.', 'Tap the opposite shoulder.', 'Hips stay still.'],
    bar_dip: ['Lean forward a little.', 'Elbows go back.', 'Stop at level.'],
    dip_support: ['Arms straight.', 'Shoulders away from the ears.', 'Breathe normally.'],
    dead_hang: ['Thumbs around the bar.', 'Breathe slowly.', 'Step down, never drop.'],
    scap_pull_up: ['Elbows stay straight.', 'Shoulder blades down.', 'Small move, no swing.'],
    negative_pull_up: ['Start with chin over the bar.', 'Lower for 5 seconds.', 'Step back up on the chair.'],
    chin_up: ['Palms face you.', 'Elbows down to the ribs.', 'Lower all the way.'],
    pull_up: ['Palms face away.', 'Shoulder blades down first.', 'Chin over the bar.'],
    inverted_row: ['Body straight as a board.', 'Chest up between the bars.', 'Squeeze the shoulder blades.'],
    towel_row: ['Sit tall.', 'Feet push, hands pull.', 'Squeeze the shoulder blades.'],
    prone_y_raise: ['Forehead on a towel.', 'Thumbs up, wide Y.', 'Only the arms lift.'],
    reverse_snow_angel: ['Hands off the floor.', 'Slow, wide sweep.', 'Chest stays down.'],
  };

  // ---------- skills: easiest step first, the skill itself last ----------
  const reps = (ex, sets, n, side) => ({ ex, goal: `${sets} sets of ${n}${side ? ' each side' : ''}`, test: { sets, reps: n } });
  const secs = (ex, sets, n) => ({ ex, goal: `${sets} holds of ${n} seconds`, test: { sets, secs: n } });
  const SKILLS = {
    push_up: {
      label: 'Push-up', why: 'Lower your hands step by step until you can do full push-ups on the floor.',
      ladder: [reps('incline_push_up', 3, 12), reps('knee_push_up', 3, 12), reps('push_up', 3, 10)],
    },
    pull_up: {
      label: 'Pull-up', why: 'Build your grip, then your shoulder blades, then the way down, then the way up.',
      ladder: [secs('dead_hang', 3, 30), reps('scap_pull_up', 3, 10), reps('negative_pull_up', 3, 5), reps('chin_up', 3, 5), reps('pull_up', 3, 5)],
    },
    dip: {
      label: 'Dip', why: 'Get strong at push-ups, learn to hold yourself on the bars, then add the dip.',
      ladder: [reps('incline_push_up', 3, 12), reps('push_up', 3, 10), secs('dip_support', 3, 20), reps('bar_dip', 3, 5)],
    },
    one_leg_squat: {
      label: 'One-leg squat', why: 'Move your weight onto one leg a step at a time, with a chair to sit back to.',
      ladder: [reps('chair_squat', 3, 12), reps('reverse_lunge', 3, 10, true), reps('bulgarian_split_squat', 3, 10, true), reps('single_leg_chair_squat', 3, 8, true)],
    },
  };

  Object.assign(FP.exercises, X);
  FP.cues = Object.assign(FP.cues || {}, CUES);
  FP.skills = Object.assign(FP.skills || {}, SKILLS);
})();
