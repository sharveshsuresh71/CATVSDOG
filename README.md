# Cat vs Dog - chubby racer kit

## Current browser game upgrades
- The game is a Three.js browser project (not a Godot project).
- The racers are loaded as 3D GLB meshes; track lighting, reflections, fog, and VSM soft shadows add depth to the scene.
- `public/models/racing/sedan-premium.glb` is the textured sedan with four separate wheel meshes for wheel animation. The original `sedan.glb` remains available as the loader fallback.
- `scripts/blender/sedan-premium.blend` is the editable Blender scene used to prepare the upgraded model.
- Track lighting includes palette-based environment reflections, fog, improved exposure, and VSM soft shadows.
- Run the browser game with `npm.cmd run dev -- --host 127.0.0.1 --port 4174`.

### Regenerate the premium sedan asset
From the project root, run Blender in background mode:

```powershell
blender --background --python scripts/blender/split-sedan-wheels.py
```

The script imports `public/models/racing/sedan.glb`, separates the four wheel assemblies, and writes `public/models/racing/sedan-premium.glb` plus the editable scene at `scripts/blender/sedan-premium.blend`. It leaves the source sedan unchanged.

The main game loads the premium GLB through `src/main.ts`; keep the exported wheel object names beginning with `wheel` so the game can animate them.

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

## Original chubby racer kit notes
The earlier chubby racer kit files remain in the project as separate assets. Their generation instructions above describe that kit and do not affect the premium sedan workflow.
