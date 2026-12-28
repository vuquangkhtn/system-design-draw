# Testing

Developer-facing testing guide. (The README stays a non-technical page — this is where the technical instructions live.)

## Commands

| Command            | What it runs                                                                 |
| ------------------ | ---------------------------------------------------------------------------- |
| `pnpm test`        | Unit & component tests (Vitest + React Testing Library, jsdom DOM environment) |
| `pnpm test:watch`  | Same, in watch mode                                                          |
| `pnpm test:e2e`    | Builds (`pnpm build`) then runs Playwright headless across all three projects |
| `pnpm typecheck`   | TypeScript over the app (`src/`) and the e2e suite (`e2e/`)                   |
| `pnpm build`       | Typecheck + production build (`dist/`)                                        |

First e2e run needs browsers once:

```sh
pnpm exec playwright install chromium webkit
```

## Unit & component tests (`src/**/*.test.{ts,tsx}`)

- Vitest, DOM environment via jsdom, configured in `vite.config.ts`.
- React Testing Library + user-event for components; global DOM cleanup is wired in `src/test/setup.ts`.
- Pure logic lives in `src/lib/` and is tested directly; panels are tested through accessibility queries (`getByRole`, `getByLabel`, …).

## End-to-end tests (`e2e/`)

`e2e/playwright.config.ts` defines three projects:

| Project       | Engine  | Viewport    | Touch   | Purpose                                  |
| ------------- | ------- | ----------- | ------- | ---------------------------------------- |
| `chromium`    | Chromium | 1280×720   | no      | Desktop Chromium, fastest feedback, a11y baseline host |
| `webkit`      | WebKit  | 1280×720    | no      | Desktop Safari (macOS)                    |
| `webkit-ipad` | WebKit  | 820×1180 (iPad portrait, 2× scale) | yes | Closest automation to iPadOS Safari |

The suite serves the *built* app (`vite preview` on port 4173) — `pnpm test:e2e` builds first, matching CI. Run a single project with `--project=<name>`.

### Stylus and multi-touch input

Playwright cannot emulate an Apple Pencil (`pointerType: "pen"`, pressure/tilt) or two simultaneous fingers. The e2e helpers dispatch synthetic `PointerEvent`s in page context instead — see the documented convention at the top of [e2e/helpers/pointer.ts](../e2e/helpers/pointer.ts):

```ts
import { centerOf, dispatchStylusTap, dispatchStylusDrag, dispatchMultiTouchTap, dispatchMultiTouchDrag } from './helpers/pointer'

const box = await page.locator('.react-flow__node', { hasText: 'Client' }).first().boundingBox()
await dispatchStylusTap(page, centerOf(box))
```

Helpers hit-test with `document.elementFromPoint`, bubble the events, stub `setPointerCapture` for the duration, and derive the compatibility events the browser generates from trusted input (Pointer Events spec §11): pen gestures yield `mousedown`/`mousemove`/`mouseup` + `click` (d3-drag listens to the legacy mouse events, not PointerEvents), touch gestures yield `touchstart`/`touchmove`/`touchend`. Multi-contact gestures derive no mouse events. Touch reactions (d3-zoom pinch) bind only in touch-enabled contexts — run multi-touch gestures on the `webkit-ipad` project. See the header of [e2e/helpers/pointer.ts](../e2e/helpers/pointer.ts) for the full engine notes.

### Accessibility baseline

`e2e/a11y.spec.ts` runs axe-core (tags: WCAG 2.0/2.1/2.2 A+AA) on the main views — initial, a Component selected, Note editor open — on the chromium project, and compares each violation (rule id **and** element count) against the committed [e2e/a11y-baseline.json](../e2e/a11y-baseline.json). A new rule id, or a known rule failing on more elements than recorded, fails; the failure message names the rule, its impact and the element counts. (Per-element targets are recorded for documentation but not asserted — axe's generated selectors drift between runs on a React/Tailwind canvas.)

To shrink the baseline (fix the violations first), re-record:

```sh
cd e2e && A11Y_RECORD=1 pnpm exec playwright test a11y.spec.ts --project=chromium
```

## CI (`.github/workflows/ci.yml`)

On every PR: install (frozen lockfile) → typecheck (app + e2e) → build → unit tests → Playwright browser install (`--with-deps webkit chromium`) → e2e across all three projects. A failing run uploads the Playwright HTML report as an artifact.
