# Agent entry point — varde

`src/` contains session snapshots, continuity capsules and context recovery; `examples/demo.mjs` exercises the local workflow. Read [README.md](README.md) for project scope.

## Verify locally

Use Node.js 18+ from a clean checkout. Run only the fixture commands below; report the exact revision, results and any skips.

```sh
npm test
node examples/demo.mjs
```

## Boundaries

Use synthetic session state. A recovered context or readiness result does not authorize execution. Do not include private session snapshots or silently broaden memory scope.
