# Contributing

## Requirements

- [Bun 1.4.4](https://bun.sh/), the version pinned in `package.json`.
- [Node.js](https://nodejs.org/) 22.22.2 or later on 22, 24.15 or later on 24, or 26. It runs the site, the build and the tests. The published package itself runs on Node 20.9 or later.

## Setup

```bash
bun install
bun run dev
```

The site runs at `http://localhost:4517`. In both local development and the static site build, the live overlay marks each Properties example as its override appears on scroll. You can hide the demo's arrows with the toolbar's dots switch; they return when you reload.

The site also hosts the setup prompt: every dev or build run writes `apps/site/public/setup.md`, which installs `retouche-dev` from npm. In dev the origin is `http://localhost:4517`; a build takes it from `SITE_URL` and fails without it.

For agents and crawlers, a build also writes `/robots.txt` (every crawler allowed, with Content Signals `search=yes, ai-input=yes, ai-train=yes`), `/sitemap.xml`, and each page as markdown at its `index.md`, converted from the prerendered `<main>` without its navigation, its buttons and anything `aria-hidden`. Every dev or build run also writes `/404.html`, which Vercel serves at any address with nothing behind it. On Vercel, `vercel.json` serves the home page's markdown at `/` to requests whose `Accept` includes `text/markdown`, and points to it from the page with a `Link` header.

## Commands

| Command | Purpose |
| --- | --- |
| `bun run dev` | Build the package and run the site with the overlay, rebuilding the package on every change. A change to the overlay reloads the page; a change to the dev route's server code restarts the site's dev server |
| `bun run build` | Build `packages/retouche/dist` |
| `SITE_URL=<origin> bun run build:site` | Build the package, then prerender the site to `apps/site/dist/client` with `/setup.md`, `/robots.txt`, `/404.html`, `/sitemap.xml` and an `index.md` for each page |
| `bun run pack` | Build and pack `packages/retouche/retouche.tgz` |
| `bun run check:package` | Install that tarball in an app outside the workspace with the oldest React and Vite it accepts, import every entry in Node, run the CLI, and compare the bundled code with `THIRD-PARTY-NOTICES.md` |
| `bun run prompt` | Pack, then print the setup prompt installing that tarball |
| `bun run test` | Run the Vitest suites of the package (jsdom, real React rendering) and of the desktop app |
| `bun run dev:desktop` | Run the [desktop app](#the-desktop-app) from its source, beside the installed one, to [work on it by pointing at it](#work-on-the-desktop-app-by-pointing-at-it) |
| `bun run check:desktop` | Check everything in the desktop app: rustfmt, Clippy, types, and the tests in Rust and TypeScript. It needs a Mac |
| `bun run types:desktop` | Write `apps/desktop/src/app/contract.gen.ts`, the types and commands the UI gets from Rust, after a change to either. A test fails when it is out of date |
| `bun run build:desktop` | Build the package, then the desktop app in `apps/desktop/target/release/bundle/macos` |
| `bun run install:desktop` | Build the desktop app and put it in `/Applications` as Retouche Desktop, reopening it if it was open. It stops without changing anything while Retouche records |
| `bun run typecheck` | Type-check the root config files and every workspace |
| `bun run check` | Lint with oxlint, check formatting with oxfmt, then check folder sizes, file names, the package manifest and the site's breakpoints |
| `bun run fix` | Apply oxlint fixes, then format with oxfmt |

## The desktop app

`apps/desktop` is the app users are told to build. It is made with Tauri 2, so that it can later run on Windows and Linux too. It only runs on macOS 26 or later today. `apps/mac` is its prototype, in Swift: change it no more.

It needs Xcode 26 and [Rust](https://rustup.rs/), whose version `apps/desktop/rust-toolchain.toml` sets.

The installed copy and the dev one share the recordings and the Mistral key, so record with one at a time. Each has its own settings.

To bring it to another system, write what `crates/mac` does for that system: hear, see, and show the bar. `crates/core` already has everything else, and its tests run on Linux and Windows in CI.

## Work on the desktop app by pointing at it

An app never records itself, so it takes two copies: the installed one records, and the one you work on is pointed at.

1. Run `bun run install:desktop` once, and open Retouche Desktop.
2. Run `bun run dev:desktop`. Its bar and its icon in the menu bar say **Dev**. If one bar covers the other, drag it aside.
3. Click Record on the installed one, point at the other, and say what to change. Your agent gets the folder of this clone with each element.
4. Leave the recording on. A change to the UI shows at once, and a change to the Rust restarts the dev copy alone.
5. Once you like the result, stop the recording and run `bun run install:desktop` again.

If the dev copy asks for a permission, you can ignore it until you record with it. The outline and the captions let the pointer through, so they can't be pointed at.

## Releasing

The package is published to npm as `retouche-dev` from the maintainer's machine, never from CI:

1. Bump `version` in `packages/retouche/package.json`, run check, typecheck, test, pack and check:package, commit `chore(release): <version>` and push it to `main`.
2. From `packages/retouche`, run `NPM_CONFIG_USERCONFIG=~/.config/retouche/npmrc npm publish`. That file holds a granular token that can publish `retouche-dev` only; `npm whoami` with it prints `damien-schneider`. The build runs first.
3. Tag the commit `v<version>`, push the tag, and run `gh release create v<version>` with the changes users will notice.

Never commit an npm token or a repository `.npmrc`. CI runs `bun run check:package` on Node 20.9, the oldest version the package supports.

## Repository layout

| Path | Responsibility |
| --- | --- |
| `packages/retouche/src/rules` | Config schema, class and style grouping, allow matching, override detection, property diff, corner fit |
| `packages/retouche/src/client/fiber` | Fiber scan, call-site grouping, override stripping and measurement |
| `packages/retouche/src/client/dots` | Dot placement in document space, viewport windowing, the dots, the element outline |
| `packages/retouche/src/client/surface` | The one surface that is the bar, the panel or the narrow-screen sheet: dock geometry, pin, toolbar, the resize handle on the seam, and in `gestures/` snap drag, resize and the sheet's handle |
| `packages/retouche/src/client/panel` | Panel head and stepper, property lenses, overrides list, config issues |
| `packages/retouche/src/client/inspector` | Property diff, hold to compare, code trace, fix and allow prompts |
| `packages/retouche/src/client/picker` | Pick mode: the capture layer, keyboard aiming, drag-to-pick by area, the picked element's typography and code trace, the note card, markers, tray and the markdown copied for agents |
| `packages/retouche/src/client/corners` | Nested corner fit: the painted pairs measured near the viewport, their dots, rows, inspector block and prompts |
| `packages/retouche/src/client/renders` | Render highlights: the commit walk, the counts and what changed in `record/`, the flashes in `flashes/`, the switch and the list of components that rendered at the panel's foot in `footer/`, and the facts the panel and notes show |
| `packages/retouche/src/client/voice` | Voice sessions: the recorder, speech, pointing and screenshots in `record/`, the session kept in sync with the dev route and the agent runs in `session/`, the panel view in `view/` with past sessions in `view/history/`, the cards and annotated screenshots in `feedback/`, the outline on the page in `page/`, in `follow/` the prompt that hands the session to your coding agent and what it reported on each card, and in `edits/` edit mode: the agent that edits, its live steps, approvals and Stop on the card |
| `packages/retouche/src/client/stylesheets` | Typography properties the page's stylesheets give each class |
| `packages/retouche/src/client/code` | Source excerpt with marked classes, edge expanders that reveal the rest of the file on their side, editor links |
| `packages/retouche/src/client/route` | Dev route client and its availability state |
| `packages/retouche/src/client/shell` | Shadow-DOM portal, icons, hover targets, stored preferences, widget events |
| `packages/retouche/src/client/motion` | How overlay parts enter, leave and morph |
| `packages/retouche/src/client/release` | The notice that a newer version is on npm |
| `packages/retouche/src/client/theme` | The app's light or dark theme read from the page, the choice that overrides it, and its switch |
| `packages/retouche/src/client/styles` | Overlay CSS as strings, injected into the shadow root |
| `packages/retouche/src/server` | Dev route handler, in `source/` the source reader, in `editor/` the choice and opening of the editor, in `guard/` the checks on who may call the route, in `adapters/` the Vite plugin, the Next.js route and the Bun routes, and in `voice/` the voice sessions kept in the user's data folder and their history route, the writers behind one backend (the Claude Code, Codex and Mastra Code CLIs, ACP agents and OpenAI-compatible endpoints), the speech-to-text keys, in `voice/follow/` the feed `retouche next` and `retouche mcp` serve to a following agent, and in `voice/apply/` edit mode: `retouche apply` running the agent on each card, the permissions it passes to the page, and the route that starts, streams and stops it |
| `packages/retouche/src/server/screen` | `retouche look`: reads what the desktop app records in `recording/`, matches words with elements and writes the answer in `seen/`, and waits for what comes next. `seen/agent-view.ts` also runs inside the desktop app, so its transcript shows what the agent gets |
| `packages/retouche/src/protocol.ts` | The client and server wire contract |
| `packages/retouche/src/voice`, `src/host` and `src/source` | Pure code that both the client and the server import |
| `packages/retouche/PROMPT.md` | The setup prompt handed to agents |
| `packages/retouche/templates` | Starter config |
| `apps/mac` | The prototype of the desktop app, in Swift: `Sources/RetoucheKit` hears, sees and writes recordings, `Sources/Retouche` is the bar, which opens into the transcript, the captions and the outline. The transcript reads a recording with the code of `retouche look`, which `scripts/build-look.ts` bundles as `look.js`. It never runs an agent: it writes files that `retouche look` reads. Both sides test the format against `packages/retouche/src/server/screen/__tests__/recording.jsonl` |
| `apps/desktop` | The desktop app, in Rust and React: `crates/core` is what a recording is on every system, `crates/mac` hears, sees and draws the glass on macOS, and `crates/app` is the Tauri app that joins them. `src` is the React UI: the bar, the transcript and the captions, each in its own window. Rust decides and React draws what it is told |
| `apps/site` | TanStack Start site: the promotional page, the legal page at `/legal` and, in dev, the overlay's test bed |
