# System Design Flow

Interactive, **state-driven diagrams** — change a value, watch the whole picture redraw itself.

**[Try the live demo](https://vuquangkhtn.github.io/system-design-draw/)** — nothing to install, opens right in your browser.

![The diagram rebuilding itself as users grow](docs/screenshots/demo.gif)

## The idea in 30 seconds

A diagram here isn't a picture — it's alive. Every scenario comes with its own controls: sliders, switches, dropdowns. Turn a knob and the diagram rebuilds itself, step by step, showing how the system changes as things grow. Little notes pop up along the way to explain why.

## The good stuff

- **States** — sliders, switches and dropdowns that drive the diagram. Some run on a log scale with milestone ticks, so going from "small" to "huge" is one smooth drag.
- **Scenarios** — each one is a self-contained lesson: a system, its controls, and its notes. The repo ships with one to learn from, and new ones are easy to add.
- **Diagrams that explain themselves** — notes are attached to states, so each one lights up exactly when it becomes relevant.
- **Edit anything** — tap or drag boxes in, group them, connect them, rename everything you see. Your edits sit on top of the scenario, so one **Reset** always brings the original back.
- **Make your own rules** — create new controls on the fly and decide which parts of the diagram appear because of them.

## Why not just read an article?

Static diagrams make you memorise the destination. This one walks you through the journey — and lets you poke everything along the way.

## Run it yourself

Everything here is open source (MIT). Grab the repo, install dependencies with pnpm, and start it with pnpm dev — or just use the [live demo](https://vuquangkhtn.github.io/system-design-draw/).
