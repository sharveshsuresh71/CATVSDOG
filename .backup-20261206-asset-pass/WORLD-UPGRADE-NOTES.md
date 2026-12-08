# CAT VS DOG — World Upgrade

This update expands the racing circuit and adds more environment detail.

## Changes
- Increased the track layout scale from 1.55x to 1.85x, expanding the actual driving route and moving its feature anchors with it.
- Expanded the terrain bounds so the larger course remains surrounded by generated terrain.
- Increased off-road scenery coverage for city and park themes.
- Added deterministic, instanced low-poly rock formations and grass clusters across all biomes to make the world feel less empty without adding hundreds of individual draw calls.
- Kept the existing game modes, controls, physics, and track-selection structure intact.

## Environment and character models (Kenney, CC0)

- **Nature kit** (`public/models/nature/`, 40 GLBs from Kenney Nature Kit): trees, bushes, flowers, mushrooms, stumps, logs and rocks are placed per circuit by `buildNatureKit` in `src/game/scenery.ts`. Pet City, Dog Park, Cat Kingdom, Jungle Chaos and Volcano Rush get their own mix. Candy Island keeps its candy flora. Props stay beyond the barrier line (road distance 8+) and out of lakes.
- **Cube Pets** (`public/models/pets/`, 13 GLBs): the tiger racer rides the cube tiger, the other cat racers ride the cube cat, and the dog racers ride the cube dog. Each racer keeps its own fur tint and kart. `USE_DRIVER_GLBS` in `src/game/animated-rider.ts` switches back to the procedural critters.
- **Crowd:** the grandstands are filled with cube animals (`setCrowdKit` in `src/game/audience.ts`). Each seat gets one species and bobs with the excitement wave.
- **Shared kit code:** `src/game/kit.ts` normalises each GLB to unit size and draws it with one `InstancedMesh` per part, so a theme costs a few draw calls.
- Manifest: `assets.lock.json` has sha256 entries for every new GLB. The Kenney licences are in `public/models/nature/LICENSE-kenney.txt` and `public/models/pets/LICENSE-kenney.txt`.
- Portraits on the selection cards use the same driver model as the race.

### Known gaps
- Cube Pets are blockier than the old rigs (about 400–800 triangles, against about 4,900 for the Tripo rigs). Racers of the same group now look alike apart from tint, so the "unique character models" roadmap item is partly traded away.
- The cube pets' victory dance is the procedural one (the pack has no victory clip).
- The model front-facing direction (`rotation.y = PI` for racers, `PET_FACING` for the crowd) was not checked visually.

## Validation
- Checked the source archive before editing and verified the output archive integrity.
- TypeScript syntax was checked for every modified file. A typecheck with a stub `three` module found no unused or undefined names in the changed code.
- A full dependency-backed build, the test suite and a visual check could not be run here: the npm registry is unreachable from this environment and three.js is not installed.

## Monster-sized karts, mount-pet drivers, trees and racing signage (Kenney, Fanix, Stylized Trees)

- **Monster-sized karts:** the five kit karts are scaled up per profile in `KIT_SCALE` (`src/game/kartModel.ts`): speed and sports 1.45, rocket 1.55, legendary 1.6, monster 1.9. The shadow and underglow scale with them. The physics ball radius and ride height are scaled by the same factor in `racer.ts`, so the collision matches the visible kart.
- **Drivers:** the cat and dog racers now ride the Cartoon Mount Pets models (`public/models/drivers/mount-cat.glb`, `mount-dog.glb`). The tiger racer rides the cat model, tinted. A seated pet uses its idle clip, so its legs stay still.
- **Seating:** `seatRiderOnKart` (`src/game/animated-rider.ts`) sits the rider in the kart. Its feet go 35% of the way up the body from the floor, centred over the body, so the lower half is hidden inside the kart and the head and shoulders show above the roof. The procedural driver is hidden only when the rider is placed. The victory dance animates an inner group, so it never moves the seat.
- **Stylized trees:** 11 FBX trees (`public/models/trees/`) load at runtime with `FBXLoader` (`loadStylizedTrees` in `src/game/kit.ts`). Each species gets its own leaf and trunk texture, because the FBX files point at a texture that is not in the pack. They are scattered on Pet City, Dog Park, Cat Kingdom and Jungle Chaos.
- **Racing kit:** pylons, checkered flags, light posts, banner towers and a billboard line both sides of every circuit, just beyond the barriers (`buildRacingDressing` in `src/game/scenery.ts`).
- **Portraits:** the selection cards show the same mount pet as the race.
- **Manifest:** `assets.lock.json` has checksums for all new files.

### Known gaps
- The Kenney race cars were not used in round 2. Round 4 uses them (see below).
- The Cartoon Mount Pets licence allows use in games, including commercial ones, but not redistribution of the asset files on their own. Credit is appreciated: "Pets by Fanix Studio".
- The Stylized Trees pack came without a licence file. Check its terms before publishing.
- The FBX trees load at runtime through `FBXLoader`. The first load is slower than the GLB props, and the loader logs a missing-texture warning for each tree because the FBX names a file that isn't in the pack. The override textures replace it.
- Neither the rider seating nor the tree textures were checked in a real browser. The seat was checked numerically on all five kit karts and with the software renderer on the monster kart.

### Validation
- Syntax check on every changed file passes. The typecheck runs against a stub `three` module, so it reports errors that come from the stub, not the project: missing addon exports (`EffectComposer`, `mergeGeometries`, and similar), and generic types such as `CurvePath<T>` (`scenery.ts` line 980) that the stub types as untyped. No unused or undefined names were reported in the changed code. Re-run the typecheck against the real three.js types before shipping.
- Unit test in `tests/animated-rider.test.ts`: the rider sits centred on an offset block, with its feet above the floor and its head above the roof.
- Not run: the full build, the vitest suite, and any browser render. The npm registry and the CDN are unreachable from this environment.

## Stylized Nature MegaKit, unique pet skins and seating (round 3)

- **Nature:** 36 models from the Stylized Nature MegaKit (CC0, Quaternius) are in `public/models/nature-mega/` (glTF with external `.bin` and textures). Textures are downscaled to 512 px to keep the download near 11 MB. They load as `mega-<name>` (`MEGA_MODELS` in `src/game/kit.ts`, loaded in `src/main.ts`) and are scattered on every circuit that has nature props. Pet City and Dog Park get common trees, Cat Kingdom gets pines, Jungle Chaos gets twisted trees and ferns, and Volcano Rush gets dead trees and rocks.
- **Pet skins:** each cat and dog racer now has its own skin. The model's own texture is multiplied by the racer's fur colour, then its markings are painted on top (stripes, spots, patches, a face mask, tabby bands or a pale belly, per racer). The markings use the racer's own colours from `characters.ts`. The skin is built on a canvas in the browser; outside the browser (tests) the old tint is used.
- **Seating:** a seated pet uses its idle clip, not the walk clip, so its legs do not move in the air.
- **Cozy Cars sprites:** the pack is 2D top-down and isometric sprites, not 3D models, so it is not used on the 3D karts. It could go on a selection-screen or minimap later.
- **Licence:** the Stylized Nature MegaKit licence (`public/models/nature-mega/LICENSE-quaternius.txt`) is CC0. Credit Quaternius if you wish.
- **Manifest:** `assets.lock.json` has checksums for every new nature-mega file.

### Known gaps
- The skin markings are painted in texture space, so they follow the model's UV layout rather than its body parts. They should read as stylised patterns; check them in the game.
- The rider is still 1.15 units tall, and the kit karts are 1.4 to 1.9 units long, so the pets look large next to the karts. Making the karts much bigger than the pets would change the physics and track layout, so it is not done here.
- The mega trees and rocks were not checked in a browser.

### Validation
- Syntax check on every changed file passes. The stub typecheck reports only the two stub artifacts from earlier (`mergeGeometries` and the untyped `CurvePath` generic).
- Seat numbers were checked for all five kit karts. The software renderer shows the monster kart with the pet's head above the roof and its legs inside.
- The skin patterns were previewed for all ten racers on the real mount-cat texture.
- Not run: the full build, the vitest suite and a browser render.

## Podium replay, MVP, race cars (round 4)

- **Podium and MVP fix:** the old podium gave the tallest step to second place and hopped the second-place kart, and the karts sat on top of their steps. Place 1 now stands on the tallest centre step, 2 on the left, 3 on the right. Each place has a character on its step and its own kart parked on the ground in front (`buildPodium` in `src/game/game.ts`).
- **Chibi podium characters:** `src/game/chibi.ts` builds a humanoid chibi body with round limbs and a big head. Cat racers get a cat head with pointed ears, whiskers and a pink nose; dog racers get a dog head with floppy ears and a black nose. Any racer outside the cat or dog groups gets the cat head.
- **MVP replay:** if the player wins, the winner's chibi does the MVP dance: a big hop, a slow spin, both arms up, with confetti. Places 2 and 3 do a smaller cheer. The camera still pushes in on the podium.
- **Race cars:** speed, sports, rocket and legendary now use the Kenney race cars (red, white, orange and green) from `public/models/racing/`. They keep their own livery, with glossy clearcoat paint, tinted glass and matte tyres. The monster profile keeps its truck kit. The four old kit karts were removed from `public/models/karts/`.
- **Wheels:** the kit builder now recognises `wheelFrontLeft`-style names, so the race cars' front wheels steer.
- **Manifest:** `assets.lock.json` has the four race car GLBs and no longer lists the four removed kart kits.

### Known gaps
- "Replay" was taken to mean the post-race podium in round 4. Round 5 adds a race replay as well (see below).
- Nature is still the stylised Quaternius and Kenney packs. A realistic nature look needs a realistic model pack, which cannot be downloaded in this environment.
- The map: I could not find a specific fault from the code. If parts of the track still look wrong, send a screenshot.
- The race cars are about 1.35 units long before scaling. The riders are still 1.15 units tall, so the pets look large beside the cars.

### Validation
- Syntax check on every changed file passes. The stub typecheck reports only the known stub artifact.
- New tests in `tests/chibi.test.ts`: each chibi's feet are on the ground and its head is above the body, and the MVP pose raises both arms.
- Not run: the full build, the vitest suite and a browser render.

## Race replay, pet scale (round 5)

- **Race replay:** the race is recorded at 30 Hz from the start of the countdown's end until the results appear (`recordReplay` in `src/game/game.ts`). The results screen has a **Watch replay** button (not shown for practice runs). The replay plays every racer's recorded pose, with the camera following the player from behind. Confirm or Item returns to the results screen. The buffer stops growing when the results show.
- **Pet scale:** riders shrink with the kart (`seatRiderOnKart` in `src/game/animated-rider.ts`), so a race car no longer carries a giant pet. The physics is unchanged.
- **Strings:** `menu.replay` and `toast.replay` in English and Chinese.

### Known gaps
- The replay is a visual replay. It does not show items, dust or sparks, and the trails are not drawn.
- The map and nature items are not changed in this round. Both need a screenshot or a realistic pack before I can make a targeted change.

### Validation
- Syntax check on every changed file passes. The stub typecheck reports only the known stub artifact.
- Not run: the full build, the vitest suite and a browser render.

## Nature on every map (round 6)

- **Density:** every circuit scatters 60% more nature props (`count` × 1.6 in `NATURE_SETS`, `src/game/scenery.ts`), and props reach out to road distance 150.
- **Ground cover:** all five themed circuits gain grass, clover, ferns, flower groups and small rocks from the Stylized Nature MegaKit.
- **Candy Island:** it had no kit props before. It now has flower, grass, clover and mushroom groups. Its candy flora is unchanged.
- **Variety:** each prop's size varies more (0.8× to 1.25× its range), and each prop leans slightly (up to about 3°), so repeats look less stamped.

### Known gaps
- The packs are stylised. A realistic look needs a realistic model or texture pack, which cannot be downloaded in this environment. Send one and I will wire it in.
- No map-specific terrain or lighting changes were made in this round.

### Validation
- Syntax check passes. All model names in the scatter tables resolve to loaded files.
- Not run: the full build, the vitest suite and a browser render.

## Chibi riders and bigger race cars (round 7)

- **Chibi riders:** every racer now sits in the kart as a humanoid chibi with its species' head: cat heads for cat racers, dog heads for dog racers, in its own fur colours. The chibi is sized to the rider height and posed sitting at the wheel (`makeChibiRider` in `src/game/animated-rider.ts`). The portraits show the same chibi. The mount-pet GLBs are still in the project but are no longer used for riders.
- **Bigger vehicles:** the kit scales went up. Speed 2.3, sports 2.3, rocket 2.45, legendary 2.5, monster 2.9 (was 1.45 to 1.9). A race car is now about as long as a standard kart.
- **Physics change:** the kart's collision ball and ride height scale with the vehicle, as before. Bigger vehicles mean a bigger collision ball, so walls, rivals and item hits may feel different. Check the balance on each track, and tell me if the karts feel too wide or too heavy.
- **Riders scale with the car:** a rider shrinks on a smaller car (`seatRiderOnKart`), so it fits the car body.

### Known gaps
- The chibi's sitting pose is static. Its arms and legs do not move while driving.
- The chibi uses a generic cat head for racers outside the cat and dog groups.

### Validation
- Syntax check passes. The stub typecheck reports only the known stub artifact.
- New test in `tests/chibi.test.ts`: the chibi rider is RIDER_HEIGHT tall and its lowest point is on the kart floor.
- Not run: the full build, the vitest suite and a browser render.
