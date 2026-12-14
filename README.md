# Yahtzee — 3D dice poker

An atmospheric 3D Yahtzee ("Покер на костях" — dice poker) game for the browser, played on a vintage pub table with physically simulated dice.
by [O.Lopatnov](https://www.linkedin.com/in/lopatnov)

## About the game

Yahtzee is the classic dice game of five dice and thirteen scoring categories. Each turn you get up to three rolls: keep the dice you like, re-roll the rest, then commit the result to one of the free rows on the scorecard. Every row can be filled only once, so the whole game is a series of small gambles — chase the big combinations while making sure nothing goes to waste.

This implementation keeps the rules classical and puts the atmosphere first:

- **Vintage pub table.** A dark-wood table with emerald felt, warm hanging lamp light, a pub room around it and a slow, almost imperceptible breathing of the camera. No flat default background.
- **Real physics dice.** Rounded dice with procedurally generated pips are thrown by the [cannon-es](https://github.com/pmndrs/cannon-es) physics engine, bounce off the table and the rails, and settle on their own. A die that stalls on its edge is smoothly nudged onto the nearest stable face.
- **Dice cup throw.** The "Roll" button shakes the dice in a 3D cup before they tumble out onto the felt.
- **1–4 players, hot-seat.** Everyone plays on one screen, taking turns. Each slot can be a human or an AI bot, so you can play solo against bots, with friends, or any mix.
- **13 rounds.** Up to three rolls per turn; after the first and the second roll any dice can be held by clicking them.
- **Full scorecard.** Human-readable upper section (ones through sixes) with the automatic **+35 bonus at 63 points**, plus three of a kind, four of a kind, full house, small straight, large straight, Yahtzee (five of a kind) and chance. Empty rows of the active player show the score your current throw would give, and hovering a row highlights the dice that take part in the combination.
- **Four dice materials.** Ivory with gold pips, translucent amber, black obsidian and jade — each player picks their own set on the setup screen.
- **Built-in illustrated help.** A help panel explains every combination with its value and an example throw of five dice, with the participating dice highlighted.
- **Procedural audio.** Dice knocks scaled by collision speed, felt rustle, a chord on a Yahtzee, and several looping background melodies — all synthesized with the Web Audio API, no audio files.
- **Confetti finale.** The final screen ranks all players and celebrates the winner.
- **Localized UI.** English, Русский and Українська. The language is detected from the browser, can be switched on the setup screen, and the choice is remembered.

## Screenshots

![Setup screen](docs/screenshots/setup.png)

![Gameplay](docs/screenshots/gameplay.png)

![Combinations help](docs/screenshots/help.png)

## Getting started

### Prerequisites

- Node.js **>= 20.19**
- npm (ships with Node.js)

### Install

```bash
npm install
```

### Install and play (not ready yet, will publish little bit later)

Install the published package globally and run the game:

```bash
npm install --global @lopatnov/yahtzee
yahtzee
```

The command runs `@lopatnov/express-reverse-proxy` to serve the bundled game and opens it in your default browser. It uses port 8000 when available, otherwise it selects a free local port. To select a port or keep the browser closed:

```bash
yahtzee --port 8000
yahtzee --no-open
```

The command prints the local URL; press `Ctrl+C` to stop the server.

### Run in development

```bash
npm run dev
```

Vite starts a dev server and serves the game at [http://localhost:8000](http://localhost:8000). Add `?fast=1` to the URL to speed up physics and bot turns while testing.

### Build for production

```bash
npm run build
```

The static bundle is written to `dist/`.

### Preview the build

```bash
npm run preview
```

Serves the production build through Vite on port 8000.

### Serve `dist/` with a static server

```bash
npm run serve
```

Serves the production build locally using `@lopatnov/express-reverse-proxy` and `server-config.json` (port 8000, folder `./dist`).

## Testing

| Command | What it does |
| --- | --- |
| `npm test` | Runs [Vitest](https://vitest.dev). In a terminal it starts in watch mode and re-runs on change. |
| `npx vitest run` | A single, CI-style Vitest run without the watcher. |
| `npm run test:ui` | Opens the Vitest UI. |
| `npm run test:e2e` | Runs the [Playwright](https://playwright.dev) end-to-end suite for the `chromium` project. It builds the app and serves `dist/` automatically. |
| `npm run test:e2e:headed` | The same end-to-end suite with a visible browser window. |
| `npm run test:report` | Opens the HTML report of the last Playwright run. |

Unit tests cover the scoring rules and the localized strings; the Playwright specs drive the real game in a browser (dice settling, the cup throw, a full game flow).

## Project structure

```
src/
  index.html        page shell: canvas host, HUD, scorecard, help panel, setup and final screens
  main.js           entry point — boots the setup screen, builds the table, starts the game
  index.js          legacy entry point, kept for compatibility; re-exports main.js
  styles.scss       all UI styling (setup, HUD, scorecard, help panel, final screen)
  i18n.js           localization core: locales, language detection and switching, string lookup
  i18n-help.js      combination help texts for every locale
  game/
    Game.js         game state machine: turns, rolls, players, HUD and final screen
    rules.js        pure scoring rules: categories, scoring, bot heuristics
    rules.test.js   unit tests for the rules
  scene/
    DiceTable.js    three.js + cannon-es table and dice, throws, holding and highlighting
    pub.js          the pub room around the table: wood, bar, lamps, night window
    textures.js     procedurally generated wood, felt, dice face and bump textures
    audio.js        procedural sound effects (Web Audio API)
    music.js        procedural looping background melodies
  ui/
    setup.js        start screen: player count, per-slot name, human/bot, dice material
    scoreboard.js   scorecard rendering, tentative scores and hover highlighting
    help.js         combination help panel
    confetti.js     confetti canvas for the finale
tests/
  *.spec.js         Playwright end-to-end specs
```

## License

Licensed under the [Apache License 2.0](LICENSE).

## Copyright

© 2026 [O.Lopatnov](https://www.linkedin.com/in/lopatnov)
