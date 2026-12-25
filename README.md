# DEAD COUNTY

A hardcore isometric zombie survival sandbox for mobile browsers. Single-player, permanent consequences, no timers, no ads, no pay-to-win.

**Play: https://dead-county.vercel.app**

**Status: Phase 4 (expanded world), v0.4.0.** Orchard Lane now joins Main Street: a gas station, market, hardware store, sheriff's station, clinic, diner and fire station, all enterable. Cars can be found, hotwired, fueled, repaired, driven and wrecked. Power and water fail. Food rots. Seasons turn, snow settles, crops grow and freeze, herds walk through and the radio runs out of people. All of it sits on top of zombies, combat, injuries, 16 skills, crafting, base building, cold and morale from earlier versions.

![Main Street](docs/town.png)
![Behind the wheel](docs/drive.png)
![January](docs/winter.png)
![A camp on Orchard Lane at dusk](docs/camp.png)
![A crowd on Orchard Lane](docs/horde.png)
![Orchard Lane](docs/street.png)
![Inside at night](docs/night.png)

## Run it

```
npm install
npm run dev        # http://localhost:5173, rebuilds on save
npm run build      # production build in dist/
npm run typecheck
npm test           # headless world, AI, combat, crafting, building, driving, power, farming and save checks
```

`tests/play.e2e.mjs` plays the production build with real touch input. It needs Playwright, which is not a listed dependency so that deploys stay small: `npm i --no-save playwright && npx playwright install chromium && node tests/play.e2e.mjs`.

## Deploy

Hosted on Vercel as the `dead-county` project. Every push to `main` deploys to https://dead-county.vercel.app. `vercel.json` sets the build command and output folder; no environment variables are needed.

## Controls

| | Touch | Keyboard and mouse |
|---|---|---|
| Move | Left thumb anywhere on the left side | WASD / arrows |
| Attack | Red button, hold to repeat | Left click or Space |
| Shove / aim / reload | Round buttons; an empty gun reloads itself on attack | V / right mouse / R |
| Interact | Yellow button, or tap the object | E (Q for the second action) |
| Weapons | Hotbar at the bottom | 1 to 4 |
| Build / rotate / cancel | Yellow button and the two beside it while placing | Left click / R / Esc |
| Bag, body, skills, making | Bag button; drag items between panes | Tab or I |
| Sprint / sneak / flashlight | Round buttons | Shift / C / F |
| Driving | Stick points where you want to go; pull back to brake and reverse; red button brakes | WASD, Space brakes, H horn |
| Map | Map button, top right | M |
| Zoom | Pinch | Mouse wheel |
| Menu | Top right | Esc |

Buttons can be moved and resized in Settings.

## Documentation

[Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md) · [Game design](GAME_DESIGN.md) · [Architecture](ARCHITECTURE.md) · [Known bugs](BUGS.md)

Fonts: Roboto Condensed and Anton, both under the SIL Open Font License (see `assets/`). All other art, sound and code is original to this project.
