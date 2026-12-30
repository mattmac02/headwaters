# Headwaters

A cozy water-physics browser game. A spring feeds a little golden-hour
valley, and you dig channels, raise earth, and dam the flow with boulders
and logs to route the water where it is needed.

Play: https://mattmac02.github.io/headwaters/

## Chapter One: Three Thirsts

Three animal households share the one spring, and each crop thirsts
differently:

- **Rabbits, low in the valley, grow carrots.** They want frequent shallow
  watering, are easy to reach, and flood first.
- **Beavers, mid-slope, grow pumpkins.** They want a deep soaking, then
  dry spells. Dam and sluice rhythm works best.
- **Mice, high above the stream, grow wheat.** They want barely a trickle,
  but getting water up there takes a pooled, patient bleed across.

Crops wilt pale when thirsty, perk up in their moisture band, and droop
yellow when waterlogged. Soil darkens as it saturates, harvest baskets
fill while a patch stays in band, and water at a doorstep brings sandbags.
A real flood sends the household to the roof until it drains. Each
household earns stars for time in band with a dry doorstep. Click a
household tag to fly the camera there.

## The mill, the reservoir, and valley harmony

Below the beavers, on the east bank, stands the mill. Its wheel
reads the real stream: starve the race and it barely creaks, feed
it well and it turns steady, flood it and the paddles slap spray.
The basin pond is the reservoir, with a carved staff gauge at its
edge and a fill band to settle into. Light all four goals on the
Valley Harmony tag, crops in band, mill turning steady, reservoir
settled, doorsteps dry, and hold them together for a few seconds.
There is no fail state. Keep playing after.

## Seasons

The year turns. Autumn opens with carrots, pumpkins and wheat and
rain on the ridge. Winter is the quiet rest: a low spring, resting
fields, snowdrifts, and the stream still running open in its
channel. Spring brings meltwater and peas. Summer is drought, with
tomatoes thirsty and every drop worth minding. Each season
reassigns every household its crop and thirst, and the light turns
with it. Reach valley harmony in a season and the season tag glows,
ready to turn when you are. You can turn the season any time.

## Chapters, requests, tools and weather (R6-R8)

Four season chapters, each with one gentle problem: Spring Melt
(meltwater pulses, keep burrows dry), Summer Drought (split one thin
spring three ways, mill still turning), Autumn Storm (prepare
channels before the forecast storm), Winter Store (fill the
reservoir before the freeze). Neighbours pin requests under the
chapter sign, a full basket, a flour order, a trickle for the mice,
and stars unlock new tools: the sandbag wall at 2 stars, the sluice
gate at 5 (click it to close, open, half), and the wooden aqueduct
at 9, carrying water along its trough even a little uphill. Every
tool acts on the simulation and can be lifted back out. Weather is
forecast on the signpost and ribbon ahead of time: rain, storm
gusts, drought, melt pulses, mist, and a rainbow after rain. No
fail state, no punishing timers; free play is always one tap away.

The mill wheel sound tracks the wheel itself: one splash per paddle
pass, creak and churn following discharge and depth, drips when
starved, spatialised by camera distance and bearing. A Free look
tag in the bottom bar flies the valley at meadow height.

## How to play

1. Pick a tool from the carved tags along the bottom.
2. Drag on the valley to dig a channel or raise earth. Watch the spring
   find your channel, pool behind your dam, and spill at the lowest point.
   Leaks erode, so a small breach can widen if you ignore it.
3. Split the flow between the three patches. Water that helps one
   household can drown another, so mind the flood.
4. Use the sluice to set spring flow, and call a rain burst when you want
   to test your banks.

## Controls

- **1 to 8:** Look, Dig, Raise, Rock, Log, Gate, Sand, Aqua (last three unlock with stars)
- **F:** Free look camera (WASD wander, Q/E sink and rise, Shift hurries, F returns)
- **X:** lift out the placed tool nearest the cursor
- **Drag:** use the selected tool on the valley
- **Right-drag:** orbit the camera
- **Scroll:** zoom
- **W A S D or arrow keys:** pan
- **Space:** rain burst
- **[ and ]:** brush size
- **Sliders:** spring flow and brush size
- **Sound tag:** recorded stream, rain, and birdsong, layered by flow
- **Reset tag:** restore the valley as the spring found it
- **Household tags:** fly the camera to that burrow
- **Mill, reservoir and harmony tags:** fly to the mill, the basin, or the whole valley
- **Season tag:** turn the year to the next season

## The water

A 128 by 128 shallow-water grid simulation with momentum runs under a
smooth Three.js surface: screen-space refraction, depth-based colour,
fresnel, flow-advected detail and foam, shear whitewater, caustics, sun
glints, rain rings, spray, and bubbles. Pooling, spillover, and erosion
all come out of the simulation, not scripts.

## Build

BUILD R8: chapters and neighbour requests, unlockable sluice gate, sandbag wall and aqueduct, forecast weather with rainbow, free look camera, wheel-locked spatial mill sound, on seasons, mill, reservoir, valley harmony, all-Blender assets and the R5.1 meadow. Static site, no build step. Open
`index.html` from any static host, or serve the folder locally. Every
visible asset is generated in Blender; the generator scripts are in
`assets-src/` and provenance is in `SOURCES.md`. Binary assets are
packaged as data URIs and text glTF for GitHub Pages.
