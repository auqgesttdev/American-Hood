# Live Tester adapter contract

Live Tester is deliberately split into two layers:

- The **generic adapter** is maintained in `live-test/game-adapter.js`. It discovers the game state shape, visible controls, canvases and feature surfaces automatically.
- The **game contract** is owned by the game. A new mechanic can publish its capabilities and declarative QA scenarios without adding mechanic-specific code to Live Tester.

## Compatibility

The stable protocol identifier is `american-hood.qa`, version `1`.

The adapter currently supports:
- Native contract v1.
- The existing `window.__AH_TEST_BRIDGE__()` as a legacy compatibility bridge.

The legacy bridge remains a fallback during migration. Keep the protocol identifier and major version stable when adding optional fields. Do not remove the legacy bridge until a deployed adapter release has confirmed native compatibility.

## Optional contract exposed by the game

The game may expose this object before the first gameplay screen:

```js
window.__AH_QA_CONTRACT__ = {
  id: 'american-hood.qa',
  version: 1,
  gameBuild: 'optional-build-id',
  getSnapshot: () => window.__AH_TEST_BRIDGE__(),
  capabilities: [
    { id: 'new-mechanic', title: 'New mechanic', version: 1 }
  ],
  tests: [
    {
      id: 'new-mechanic.opens-panel',
      title: 'Open the new mechanic panel',
      feature: 'new-mechanic',
      steps: [
        { action: 'click', selector: '[data-testid="new-mechanic-open"]' },
        { action: 'wait', ms: 150 }
      ],
      assertions: [
        { type: 'visible', selector: '[data-testid="new-mechanic-panel"]' },
        { type: 'snapshot', path: 'newMechanic.open', equals: true }
      ]
    }
  ]
};
```

This is a declarative contract: it contains data, not executable test functions. The adapter runs only the supported actions and assertions below. It rejects unknown action types and unsafe snapshot path segments.

### Supported actions

- `click`: click the first element matching `selector`.
- `press`: press a keyboard `key`.
- `fill`: fill a form element matching `selector` with `value`.
- `wait`: wait for `ms` milliseconds (maximum 10 seconds per step).

### Supported assertions

- `visible` / `hidden`: verify selector visibility.
- `text`: verify that the element text contains `contains`.
- `value`: verify input value equals `equals`.
- `attribute`: verify attribute `name` equals `equals`.
- `snapshot`: read a dot-separated path from the game snapshot and verify `equals` or `exists`.

Limits: 60 test definitions, 30 steps per test, 40 assertions per test. Selectors and values are length-limited. Tests are executed only for a compatible native contract.

## Automatic discovery without a contract

Even if the game only exposes the legacy bridge, the adapter automatically detects:
- every top-level snapshot field (including new fields added by future mechanics);
- visible buttons, inputs, selects, textareas, role buttons and elements marked with `data-action` or `data-testid`;
- canvas count, dimensions and visibility.

The adapter exposes this inventory through the authenticated `GET /api/adapter` endpoint and includes the discovered capability list in every structured QA report. A newly added snapshot field or UI control therefore appears in diagnostics without changing the tester.

## Integration checks

The Live Tester CI workflow runs:
1. Unit tests for protocol validation, safe snapshot paths and automatic capability discovery.
2. A real Chromium container startup.
3. MJPEG stream header and frame verification.
4. Authenticated manual-control and autonomous QA endpoint checks.
5. The full isolated Playwright QA suite.
6. Render health verification against the exact game build and adapter protocol.

No production game save is used: the browser uses its isolated test profile.
