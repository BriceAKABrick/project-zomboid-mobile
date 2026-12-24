# DEAD COUNTY

A hardcore isometric zombie survival sandbox for mobile browsers. Single-player, permanent consequences, no timers, no ads, no pay-to-win.

**Play: https://dead-county.vercel.app**

**Status: Phase 1 (playable foundation), v0.1.0.** You can explore one detailed neighborhood. There are no zombies, combat, loot or survival needs yet; those are Phase 2.

![Orchard Lane](docs/street.png)
![Inside at night](docs/night.png)

## Run it

```
npm install
npm run dev        # http://localhost:5173, rebuilds on save
npm run build      # production build in dist/
npm run typecheck
npm test           # headless world, collision and save checks
```

`tests/play.e2e.mjs` plays the production build with real touch input. It needs Playwright, which is not a listed dependency so that deploys stay small: `npm i --no-save playwright && npx playwright install chromium && node tests/play.e2e.mjs`.

## Deploy

Hosted on Vercel as the `dead-county` project. Every push to `main` deploys to https://dead-county.vercel.app. `vercel.json` sets the build command and output folder; no environment variables are needed.

## Controls

| | Touch | Keyboard |
|---|---|---|
| Move | Left thumb anywhere on the left side | WASD / arrows |
| Interact | Large yellow button, or tap the object | E (Q for the second action) |
| Sprint / sneak / flashlight | Round buttons | Shift / C / F |
| Zoom | Pinch | Mouse wheel |
| Menu | Top right | Esc |

Buttons can be moved and resized in Settings.

## Documentation

[Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md) · [Game design](GAME_DESIGN.md) · [Architecture](ARCHITECTURE.md) · [Known bugs](BUGS.md)

Fonts: Roboto Condensed and Anton, both under the SIL Open Font License (see `assets/`). All other art, sound and code is original to this project.
