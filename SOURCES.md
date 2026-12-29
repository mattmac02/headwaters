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

## Typeface (SIL OFL 1.1)
- `fonts/zilla-slab-600.woff2`, `fonts/zilla-slab-600i.woff2` — Zilla Slab
  SemiBold + Italic, Copyright 2017 The Mozilla Foundation.
  License: `fonts/ZillaSlab-OFL.txt`.

## Engine
- `three.min.js` — Three.js (MIT), bundled classic build.
