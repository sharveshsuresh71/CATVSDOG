# CAT VS DOG — feature status and upgrade roadmap

## Already implemented

- [x] 3D arcade racing with Three.js and Rapier physics
- [x] 10 selectable cat/dog racers with different stat profiles
- [x] 5 kart classes and garage customization
- [x] 6 original spline-based courses with shortcuts, ramps, boost pads and a generated minimap
- [x] Quick Race, Championship, Time Trial, Cat vs Dog Battle, Elimination and Practice
- [x] 7 AI opponents, 3-lap races, checkpoints, standings and podium/results
- [x] 8 power-ups, drift charging, nitro, collisions and item effects
- [x] Keyboard, gamepad and mobile touch input
- [x] Local race stats, XP, achievements, personal bests and leaderboard; no currency economy
- [x] Ambient particles, drift sparks, skid marks, tire dust, boost flames, hit effects and finish confetti
- [x] Engine audio, music, power-up and collision sound effects
- [x] Locally served character models, fonts and favicon; custom CAT VS DOG branding

## Highest-value upgrades still missing

1. **Unique character models:** the ten roster entries currently reuse cat/dog base animated models with individual profiles/visual variations. Add ten bespoke models, facial expressions, unique driving poses and character-specific victory animations.
2. **Character voice identity:** add cat meows, dog barks, racer callouts and announcer voice lines.
3. **Time-trial ghost:** record the player's best lap path and replay a translucent ghost kart.
4. **More race depth:** add weather variants, dynamic track hazards, moving obstacles, shortcuts with risk/reward, and track-specific boss events.
5. **Multiplayer:** local split-screen or online rooms, matchmaking, private lobbies and friend invites are not implemented.
6. **Deeper customization:** kart body kits, wheel styles, paint finishes, decals, trails, horns and unlockable emotes.
7. **Progression depth:** add daily/weekly challenges, seasonal cups, missions and a clearer unlock roadmap.
8. **Accessibility and input remapping:** add a full key-binding screen, controller remapping, color-blind options and adjustable camera shake.
9. **Performance verification:** run typecheck, automated tests, production build and real browser playtesting on desktop and mobile after each major change.

## Control fixes in this update

- Input is sampled before fixed physics steps instead of after them.
- Escape / P and gamepad Start pause and resume consistently.
- Focus loss and tab hiding clear held keys/buttons so acceleration or steering cannot remain stuck.
- Added I / K throttle-brake aliases, J / L steering aliases, N nitro and F item-use aliases.
- The custom minimap and track geometry are generated from the game's own track spline data.


## Latest player-requested update
- [x] Currency economy and purchase logic removed from progression, UI and save schema; all pets, karts and tracks free
- [x] Expanded all tracks to grand-prix scale and renamed Pet City to Crown Coast Grand Prix
- [x] Free gold crown accessory added to every pet
- [x] Pet-specific opening sabotage abilities mapped to existing battle effects
- [x] Easy / Medium / Hard difficulty picker at the start of race setup; each level sets its own opponent set and skill (Easy default)
- [x] Joyride menu identity and victory crowd celebration
- [x] Free-roam Joyride: solo driving, no lap timing, AI rivals or race-finish logic
- [x] Unique active power per racer with cooldown HUD and a handling perk per kart class
- [x] Kart classes use Kenney car kit models (CC0) from `public/models/karts`, with the procedural kart as a fallback; rebuild with `scripts/blender/build-kart-kits.py`
- [ ] Bespoke power VFX per racer (currently shared ring and boost effects)
- [ ] Replace character models with higher-detail GLBs (needs a CellCog API key; not yet generated)
- [ ] Multiple equipable accessories (crowns, bows, glasses, capes) and audience character animations
- [ ] Full visual playtest and performance tuning on the enlarged tracks

## Fixes in this update
- Corrected the save test's expected default kart to `sports`, matching `defaultSave()` and every game default. All 58 tests pass.
- Typecheck and production build pass.
- Kart classes now load the Kenney car kit (speed: race, monster: suv, rocket: race-future, sports: sedan-sports, legendary: suv-luxury). Named wheels spin, front wheels steer, and drift sparks and exhaust flames are placed from the kit geometry.
- Custom garage paint replaces the kit body with a solid colour. Without custom paint, kits keep their original textures.
