# 3D exercise demos

A 3D athlete posed by code, so every joint angle, stop point and tempo is set on purpose. No video AI and no credits.

    pip install bpy scipy opencv-python-headless numpy          (Blender as a Python module, plus ffmpeg on the computer)
    git clone --depth 1 https://github.com/makehumancommunity/mpfb2
    export MPFB_DATA=$PWD/mpfb2/src/mpfb/data
    cd tools/demo3d
    python3 run.py lat_pulldown still 0,0.5,1                    (test pictures in out/lat_pulldown/)
    python3 run.py lat_pulldown film                             (72 frames, 10 to 15 minutes on 2 processor cores)
    python3 cut.py lat_pulldown                                  (writes demos/lat_pulldown.mp4 and .jpg)

- `ex.py` one class per exercise: equipment, camera, working muscles, tempo and `pose(t)` from 0 (start) to 1 (end of the lift).
- `rigx.py` skeleton, two-bone arms and legs, skin. `ath.py` body, muscle areas, shorts, shoes. `scene.py` gym, lights, equipment parts.
- The tools and the mesh are never sent to visitors. The body mesh, its shape targets and weights come from MakeHuman and are CC0.

After a new clip: add it to `videos.js` and to `POSTERS` in `sw.js`, raise `CACHE`, and update the counts in `welcome.html` and `llms.txt`.
