# System Design Flow

Interactive, **state-driven architecture diagrams** for developers learning system design — built with [React Flow](https://reactflow.dev) + [dagre](https://github.com/dagrejs/dagre).

The chart is not a static picture: it is **derived from state**. Drag the *Users* slider from 100 to 1M and the URL-shortener architecture evolves through real scale milestones (Load Balancer → Redis Cache → API Gateway / Rate Limiter / Replicas → sharded DB, cache cluster, Kafka). Tick *Custom Alias* and a Key Generation Service appears.

## Features

- **State controls** — number sliders (log scale with threshold ticks), checkboxes, selects. Chart re-renders and re-layouts (dagre) on every state change.
- **Custom state variables** — "+ Add variable" form creates new sliders/checkboxes/selects usable immediately in conditions.
- **Conditions** — every node/edge can have a visibility condition (`[Show when] [Users] [>=] [10000]`, AND-composable). Structured objects, never eval'd strings.
- **Editing** — drag components from the palette onto the canvas, hover an edge and press **+** to insert a component mid-flow, edit label/type/count in the properties panel, connect handles to add edges.
- **Overlay model** — user edits live in a separate layer on top of the scenario; the graph is always a pure derivation `buildGraph(definition, overlay, state)`. Reset clears the overlay without touching the scenario.
- **Learning notes** — each scale milestone explains *why* the architecture changes.

## Run locally

```bash
pnpm install
pnpm dev
```

## Architecture

```
state (controls)     overlay (user edits)
        └────────────┬────────────┘
                     ▼
   buildGraph(definition, overlay, state)   ← pure
   1. merge states, filter components by showIf
   2. filter edges (both endpoints must be visible)
   3. apply overlay updates / deletions
                     ▼
   dagre layout (TB)  →  <ReactFlow> render
```

Scenario definitions are plain data in `src/scenarios/` — add a new system design scenario by exporting a `DiagramDefinition`.

## License

MIT
