# teashop-ui-ts

UI v2 (TypeScript, Vite + Svelte 5). Reads `persistent://teashop/orders/events-v2`
through the Pulsar WebSocket API (reader endpoint: no durable subscription, see
`teashop-infra`) and shows one row per order with its last transition
(`paid → packed`), counts per status and revenue.

Types and Fory serializers come from the npm package `teashop-orders` (release
asset of teashop-orders, `import … from "teashop-orders/v2"`).

## Setup

```bash
npm install   # also installs the git hooks
```

## Run

```bash
npm run dev                 # http://localhost:5173, Pulsar at ws://<host>:8080
npm run build               # dist/, static files with relative paths
```

Another Pulsar: `?pulsar=ws://host:8080`.

## Checks

|                                     | Local hook | CI  |
| ----------------------------------- | ---------- | --- |
| prettier, eslint                    | pre-commit | yes |
| svelte-check, tsc (`npm run check`) | pre-push   | yes |
| vitest (`src/**/*.test.ts`)         | pre-push   | yes |
| vite build                          |            | yes |

## Notes

- `@apache-fory/core` 1.7.8 is CommonJS; Vite converts it (dev and build).
- The production build keeps function names (`build.rolldownOptions.output.keepNames`):
  Fory registers helpers for its generated serializers by function name, and
  minified names collide ("f has been registered").
