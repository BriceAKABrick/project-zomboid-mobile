# Changelog

## 0.4.0 (2026-12-25)
Phase 4: the county opens up.
- **Main Street.** The road east now goes somewhere: gas station, market, hardware store, sheriff's station, clinic, diner, fire station and a wrecking yard. Every building can be entered and searched, and each holds what it should.
- **Cars.** 26 vehicles, 20 of which could run. Keys are in the ignition, in a drawer of the nearest building, or gone. Fuel, battery, engine, tires and windows each wear, break and can be fixed. Wrecks give parts. Driving is loud, hitting things hurts, and zombies break the windows if you sit still.
- **Power and water fail**, by default within two weeks. With them go lamps, stoves, taps, refrigerators, gas pumps and heating.
- **Generators** power houses within 5 m, drink gasoline and can be heard from 19 m. Fireplaces now burn wood.
- **Food spoils**, more slowly in the cold or a working refrigerator. Rotten food can make you ill and cannot be cooked.
- **Seasons.** Start in any of them. Temperature, day length, leaves and grass follow the calendar; snow falls, settles and melts. Hard frost slows the dead.
- **Farming.** Dig a plot, plant carrots, cabbages, tomatoes, corn or potatoes, water them, and beat the frost.
- **The county goes on without you:** radio broadcasts with a forecast, herds walking the road, distant gunfire, weeds through the asphalt, shops with less in them each week.
- A map that fills in where you have been. New skills: mechanics, electrical, farming. 25 new items.
- Each new game now shuffles what is in every container. Until now every game had the same loot.
- **Faster hordes.** Path-finding is limited to one search per frame. With 360 zombies on the build machine, the worst frame fell from about 170 ms to about 10 ms.
- Saves are now version 4. Saves from 0.1, 0.2 and 0.3 still open: the old block is as you left it, Main Street is new, and the power starts failing from today.

## 0.3.0 (2026-12-25)
Phase 3: survival depth.
- Ten occupations and 29 traits on a points budget. Each changes numbers the simulation reads, and some change rules: electricians cut house alarms, chefs are never sickened by food.
- 13 skills from 0 to 10 that grow only by doing the thing. Skill books multiply what you learn, up to level 5.
- 17 recipes: hot meals, a spear, a nailed bat, a stone axe, boiled bandages, a poultice, a rigged alarm clock.
- Cooking on a stove or a lit fire. Raw meat, eggs and wild mushrooms can make you ill.
- Foraging in the woods; a spot runs out for three days.
- Boards on doors and windows (up to four), prying them off, and sheets that block sight.
- Eight things to build: wall, door, low barrier, stakes, crate, rain barrel, campfire, bedroll. The dead can beat all of the solid ones down.
- Furniture can be moved, or taken apart for planks and nails. What was inside goes with it.
- Cold, wet, warmth from clothes and fires, morale, food poisoning, and cigarettes for smokers.
- Thrown stones, bottles and alarm clocks draw the dead away.
- World settings for zombie strength and senses, loot, learning speed, rain and starting supplies, with six presets.
- Creator tabs for look, job, traits and world. Skills and Make tabs in the bag.
- 34 new items with drawn icons, four new weapon models, flames, hammering.
- Fixed: footsteps were silent to zombies in 0.2, although the roadmap said otherwise. Running is now heard at about 9 m, walking at 3 m.
- Saves are now version 3. Saves from 0.1 and 0.2 still open; those survivors carry on as unemployed with average skills.

## 0.2.0 (2026-12-24)
Phase 2: the dead arrive.
- Zombies with sight, hearing and memory. They wander, gather, investigate noise, hunt, break doors and windows, climb through and drag you down in numbers.
- Melee, shoving, stomping, two firearms, stamina, weapon wear, stealth kills, aim steadiness.
- Injuries per body part, bleeding, festering, zombie infection, treatment.
- Hunger, thirst, tiredness, sleep, panic, pain, weight, status icons.
- 159 containers, 59 items with drawn icons, loot by furniture, searchable bodies and car trunks, items dropped in the world.
- Two-pane touch inventory, body screen, weapon hotbar, death summary, permanent death.
- World settings when creating a survivor.
- New animations: swing, chop, stab, shove, stomp, aim, fire, reload, eat, bandage, fall.
- Buttons were rearranged for combat, so custom button positions from 0.1 reset once.
- Saves are now version 2. Saves from 0.1 open and get a fresh population of zombies.
- Fixed during testing: opening a container no longer presses whatever appears under the thumb.

## 0.1.0 (2026-12-24)
First playable build.
- Custom WebGL2 pixel-art renderer: sun and moon shadows, lamp light confined to rooms, flashlight and line of sight blocked by walls, ambient occlusion, outlines, rain, puddles, fog, lightning.
- Orchard Lane: seven furnished houses from four data-driven floor plans, ten vehicles, playground, fences, power lines, roadblocks, tree line.
- Survivor creator and procedural full-body animation.
- Doors, locks, windows, switches, low-fence climbing.
- Touch, keyboard and mouse input; movable buttons.
- Clock, day and night, five weather states.
- Synthesised sound.
- IndexedDB saves in three slots with autosave; offline install.
- 135 headless world checks and 30 end-to-end touch checks.
