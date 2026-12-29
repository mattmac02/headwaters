# Headwaters asset provenance

Every visible asset in the game is generated in Blender, headless in
Blender 4.2.9 on the Muse VM, stylized-clean PBR, GLB export,
instanced where repeated. The generator scripts ship in the repo at
`assets-src/gen_assets.py` (models) and `assets-src/gen_textures.py`
(baked textures and environment). What stays code by nature: the
water surface and simulation, the deforming terrain heightfield mesh,
sky, lighting, particles (spray, rain, smoke, mist), and the HUD DOM.

## Blender models: households (R3)
- `models/burrow.glb` (door tinted per household)
- `models/carrot.glb`, `models/pumpkin.glb`, `models/wheat.glb`
  (instanced crop rows, growth and wilt posed per instance)
- `models/basket.glb`, `models/sandbag.glb` (instanced sandbag arcs)
- `models/rabbit.glb`, `models/beaver.glb`, `models/mouse.glb`
  (peek, sandbag and roof-evacuation states, ear droop pivots,
  suitcase included)

## Blender models: valley dressing (all-Blender round, Dec 29 2026)
Remade in Blender, replacing the sourced Quaternius nature pack and
procedural primitive stand-ins:
- `models/pine.glb` (400 tris, tiered lathe foliage, instanced)
- `models/rock.glb` (160 tris, moss cap; scatter, spring ring, and
  the placeable boulder tool)
- `models/bush.glb` (360 tris, berry bush, instanced)
- `models/log.glb` (220 tris, moss and mushrooms; scatter and the
  log dam tool)
- `models/grass.glb` (66 tris, blade tuft geometry, instanced, sway)
- `models/flower.glb`, `models/reed.glb`, `models/stump.glb`
  (instanced valley and shoreline dressing)
- `models/ridge.glb`, `models/apron.glb` (distant hills and meadow)
- `models/soil.glb` (furrow geometry, moisture tint in code)
- `models/sign-carrots.glb`, `models/sign-pumpkins.glb`,
  `models/sign-wheat.glb` (post, board, and Blender 3D text letters)

## Blender models: mill and reservoir (R4)
- `models/mill.glb` (timber-framed mill house, glowing windows),
  `models/wheel.glb` (undershot waterwheel, pivot at the hub, spin
  driven by sim velocity and depth in its race),
  `models/flume.glb` (mill race trough), `models/sack.glb`,
  `models/barrel.glb`, `models/gauge.glb` (reservoir staff gauge
  with painted target band), `models/gauge-float.glb` (bobbing
  level float). Preview lineup rendered and inspected before
  integration (`assets-src/preview_r45.py`).

## Blender models: seasons (R5)
- `models/pea.glb` (trellis vines with pods), `models/tomato.glb`
  (staked bush, red fruit), `models/cabbage.glb` (layered heads),
  `models/sign-peas.glb`, `models/sign-tomatoes.glb`,
  `models/sign-cabbage.glb` (Blender 3D text signposts),
  `models/snowdrift.glb` and `models/leafpile.glb` (instanced
  seasonal dressing). Four seasons reassign crops, thirst bands,
  spring flow, light and dressing; winter keeps the stream running
  open and teal, no ice sheet.

## Ground and grass (R4.5 quality pass, landed with R4)
- `tex/blender_ground_diff.jpg`, `tex/blender_ground_nor.jpg`,
  `tex/blender_ground_rough.jpg`: multi-layer meadow PBR authored
  as Blender procedural shaders and baked with Cycles at 1024
  (`assets-src/gen_ground.py`), seamless wrap-blended. Slope,
  height and sim-moisture masking in the terrain shader reads
  rocky steep faces, wet mud banks, sand shore and worn paths.
- `models/grass.glb`: 17-blade Blender clumps, instanced in the
  thousands with per-instance tint, moisture colour, path
  flattening, distance fade and a shared wind gust field that
  also drives reeds, flowers, canopies, crops and smoke.

## Blender textures and environment (baked/rendered in Blender)
Procedural shaders baked with Cycles in `assets-src/gen_textures.py`,
replacing the sourced Poly Haven textures and HDRI:
- `tex/blender_ground_diff.jpg`, `tex/blender_ground_nor.jpg`
  (forest floor diffuse and normal, terrain detail)
- `tex/blender_wood.jpg` (HUD carved wood plank diffuse)
- `tex/blender_env.jpg` (equirect environment rendered from a Blender
  scene of the generated pines and ridges at golden hour)

## Recorded audio (CC0, unchanged)
- `audio/stream.mp3` — water loop from "40 CC0 water / splash / slime SFX"
  by rubberduck, https://opengameart.org/node/86789 (CC0).
- `audio/rain-a.mp3` — "Rain (loopable)" by Ylmir,
  https://opengameart.org/content/rain-loopable (CC0).
- `audio/birds.mp3` — "Forest_Birds (loop) 02" by VKProduktion,
  https://freesound.org/people/VKProduktion/sounds/231537/ (CC0).
- Mill creak and harvest/harmony chimes are layered WebAudio
  synthesis in code, not recordings.

## Typeface (SIL OFL 1.1)
- `fonts/zilla-slab-600.woff2`, `fonts/zilla-slab-600i.woff2` — Zilla Slab
  SemiBold + Italic, Copyright 2017 The Mozilla Foundation.
  License: `fonts/ZillaSlab-OFL.txt`.

## Engine
- `three.min.js` — Three.js (MIT), bundled classic build.
