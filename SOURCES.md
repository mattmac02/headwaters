# Headwaters asset provenance (R1)

All third-party assets are CC0 (audio, textures, models) or SIL OFL 1.1
(typeface). Files were carried over from the Rainworks build, where each
source and license was verified before download; credit is kept here and in
the in-game credits line.

## Recorded audio (CC0)
- `audio/stream.mp3`: water loop from "40 CC0 water / splash / slime SFX"
  by rubberduck, https://opengameart.org/node/86789 (CC0).
- `audio/rain-a.mp3`: "Rain (loopable)" by Ylmir,
  https://opengameart.org/content/rain-loopable (CC0).
- `audio/birds.mp3`: "Forest_Birds (loop) 02" by VKProduktion,
  https://freesound.org/people/VKProduktion/sounds/231537/ (CC0).

## Textures and environment (Poly Haven, CC0)
Source: https://polyhaven.com
- `tex/forest_ground_04_diff.jpg`, `tex/forest_ground_04_nor.jpg`: Forest Ground 04
- `tex/mossy_rock_diff.jpg`, `tex/mossy_rock_nor.jpg`: Mossy Rock
- `tex/bark_brown_01_diff.jpg`, `tex/bark_brown_01_nor.jpg`: Bark Brown 01
- `tex/wood_plank_wall_diff.jpg`: Wood Plank Wall
- `tex/misty_pines.jpg`: Misty Pines HDRI, tonemapped equirect, PBR environment

## Models (Quaternius, CC0)
Ultimate Nature Pack by Quaternius,
https://quaternius.com/packs/ultimatenature.html: pack License.txt verified
CC0 1.0 Universal. OBJ models converted to compact JSON geometry.
- `models/quat-pine.json`: PineTree_1
- `models/quat-rock.json`: Rock_Moss_4
- `models/quat-bush.json`: Bush_1
- `models/quat-log.json`: WoodLog_Moss

## Typeface (SIL OFL 1.1)
- `fonts/zilla-slab-600.woff2`, `fonts/zilla-slab-600i.woff2`: Zilla Slab
  SemiBold + Italic, Copyright 2017 The Mozilla Foundation.
  License: `fonts/ZillaSlab-OFL.txt`.

## Engine
- `three.min.js`: Three.js (MIT), bundled classic build.

## R3 Three Thirsts models (Blender-generated, original)
Generated headless in Blender 4.2.9 on the Muse VM for this project,
stylized-clean PBR, GLB export, instanced where repeated:
- `models/burrow.glb` (about 8k tris, door tinted per household)
- `models/carrot.glb`, `models/pumpkin.glb`, `models/wheat.glb`
  (instanced crop rows, growth and wilt posed per instance)
- `models/basket.glb`, `models/sandbag.glb` (instanced sandbag arcs)
- `models/rabbit.glb`, `models/beaver.glb`, `models/mouse.glb`
  (peek, sandbag and roof-evacuation states, ear droop pivots)

## Deploy packaging (GitHub Pages)
The game itself is unchanged from the R3 build. Because the GitHub
connector only pushes UTF-8 text, binary assets ship packaged for Pages:
textures, audio and the typeface are inlined as base64 data URIs in the
files that reference them, and the Blender GLB models are converted to
text glTF with embedded buffers at the same assets/models/*.glb paths.
