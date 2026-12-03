'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { CONTRACT_ID, PROTOCOL_VERSION, discoverCapabilities, validateTestDefinition, getPath } = require('./game-adapter');

test('protocol identity is stable and versioned', () => {
  assert.equal(CONTRACT_ID, 'american-hood.qa');
  assert.equal(PROTOCOL_VERSION, 1);
});

test('new snapshot fields are discovered without editing the adapter', () => {
  const capabilities = discoverCapabilities({ player: {}, newGrapplingHook: { active: false }, pets: ['cat'] }, [
    { tag: 'button', key: 'new-feature-button' }
  ]);
  assert.ok(capabilities.some(item => item.id === 'state:newGrapplingHook'));
  assert.ok(capabilities.some(item => item.id === 'state:pets' && item.count === 1));
  assert.ok(capabilities.some(item => item.id === 'ui:new-feature-button'));
});

test('declarative game tests are validated without executable code', () => {
  assert.equal(validateTestDefinition({
    id: 'phone.open', title: 'Open phone',
    steps: [{ action: 'press', key: '5' }],
    assertions: [{ type: 'snapshot', path: 'phoneOpen', equals: true }]
  }).ok, true);
  assert.equal(validateTestDefinition({
    id: 'unsafe', title: 'Unsafe', steps: [{ action: 'evaluate', code: 'alert(1)' }]
  }).ok, false);
});

test('snapshot paths are read only and reject unsafe segments', () => {
  assert.equal(getPath({ player: { hp: 80 } }, 'player.hp'), 80);
  assert.equal(getPath({ player: {} }, 'player.constructor'), undefined);
});
