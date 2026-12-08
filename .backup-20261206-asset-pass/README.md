# Cat vs Dog - chubby racer kit

## What is in this zip
- generate_chubby_racers.py : Blender script that builds the ten chubby racers and exports racer-<id>.glb
- src/game/kartModel.ts      : medium kart sizes (KIT_SCALE)
- src/game/scenery.ts        : three extra MegaKit nature pieces

## 1. Generate the racers (Blender 4.x or 5.x)
Option A - inside Blender: Scripting tab > Open > generate_chubby_racers.py > Run Script.
Option B - terminal:
  blender -b --python generate_chubby_racers.py -- "C:\Users\<you>\Downloads\CAT-VS-DOG\public\models\racers"

The script overwrites racer-*.glb in that folder. Back up the old files first if you want them.

## 2. Apply the code changes
Unzip the src folder over your project's src folder (this replaces the two files listed above).

## 3. Test
  npm install
  npm run typecheck
  npm run build
  npm run dev        (then play one race)

## Not included / known limits
- The game does not load the new racer GLBs yet. Wiring them into src/game/animated-rider.ts is the next step.
- Unique kart designs and the environment merge are not in this zip.
- The code changes and the racers have not been run in the browser.
