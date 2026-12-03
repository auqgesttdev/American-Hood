'use strict';

const CONTRACT_ID = 'american-hood.qa';
const PROTOCOL_VERSION = 1;
const MAX_TESTS = 60;
const MAX_STEPS = 30;

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function getPath(root, path) {
  if (!path || typeof path !== 'string' || path.length > 180) return undefined;
  return path.split('.').reduce((value, key) => {
    if (!/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key) || ['__proto__', 'prototype', 'constructor'].includes(key) || value == null) return undefined;
    return value[key];
  }, root);
}

function discoverCapabilities(snapshot, controls = []) {
  const found = new Map();
  if (isPlainObject(snapshot)) {
    for (const [key, value] of Object.entries(snapshot)) {
      const type = Array.isArray(value) ? 'collection' : value === null ? 'nullable' : typeof value;
      found.set('state:' + key, { id: 'state:' + key, source: 'snapshot', type,
        count: Array.isArray(value) ? value.length : undefined });
    }
  }
  for (const control of controls) {
    const id = 'ui:' + (control.key || control.tag || 'control');
    if (!found.has(id)) found.set(id, { id, source: 'ui', type: control.tag || 'control' });
  }
  return Array.from(found.values()).sort((a, b) => a.id.localeCompare(b.id));
}

function validateTestDefinition(test) {
  if (!isPlainObject(test) || typeof test.id !== 'string' || !/^[a-zA-Z0-9._-]{1,80}$/.test(test.id)) {
    return { ok: false, error: 'Test must have a stable id' };
  }
  if (typeof test.title !== 'string' || !test.title.trim() || test.title.length > 160) {
    return { ok: false, error: 'Test must have a short title' };
  }
  if (!Array.isArray(test.steps) || test.steps.length > MAX_STEPS) {
    return { ok: false, error: 'Test steps must be an array of at most ' + MAX_STEPS + ' items' };
  }
  const allowed = new Set(['click', 'press', 'fill', 'wait']);
  for (const step of test.steps) {
    if (!isPlainObject(step) || !allowed.has(step.action)) return { ok: false, error: 'Unsupported test action' };
    if (step.selector !== undefined && (typeof step.selector !== 'string' || step.selector.length > 240)) {
      return { ok: false, error: 'Invalid selector' };
    }
    if (step.action === 'press' && (typeof step.key !== 'string' || step.key.length > 24)) {
      return { ok: false, error: 'Invalid key' };
    }
    if (step.action === 'fill' && (typeof step.value !== 'string' || step.value.length > 500)) {
      return { ok: false, error: 'Invalid fill value' };
    }
    if (step.action === 'wait' && (!Number.isFinite(step.ms) || step.ms < 0 || step.ms > 10000)) {
      return { ok: false, error: 'Wait must be between 0 and 10000 ms' };
    }
  }
  if (test.assertions !== undefined && (!Array.isArray(test.assertions) || test.assertions.length > 40)) {
    return { ok: false, error: 'Invalid assertions list' };
  }
  const assertionTypes = new Set(['visible', 'hidden', 'text', 'value', 'attribute', 'snapshot']);
  for (const assertion of test.assertions || []) {
    if (!isPlainObject(assertion) || !assertionTypes.has(assertion.type)) return { ok: false, error: 'Unsupported assertion' };
    if (assertion.type !== 'snapshot' && (typeof assertion.selector !== 'string' || assertion.selector.length > 240)) {
      return { ok: false, error: 'Assertion selector is required' };
    }
    if (assertion.type === 'snapshot' && typeof assertion.path !== 'string') return { ok: false, error: 'Snapshot path is required' };
    if (assertion.type === 'attribute' && (typeof assertion.name !== 'string' || assertion.name.length > 80)) return { ok: false, error: 'Attribute name is required' };
  }
  return { ok: true };
}

class GameAdapter {
  constructor(page) {
    this.page = page;
    this.lastInspection = null;
  }

  async readSnapshot() {
    if (!this.page || this.page.isClosed()) throw new Error('Browser page is not available');
    return this.page.evaluate(() => {
      const contract = window.__AH_QA_CONTRACT__;
      if (contract && typeof contract.getSnapshot === 'function') return contract.getSnapshot();
      if (typeof window.__AH_TEST_BRIDGE__ === 'function') return window.__AH_TEST_BRIDGE__();
      return null;
    });
  }

  async inspect() {
    if (!this.page || this.page.isClosed()) throw new Error('Browser page is not available');
    const pageData = await this.page.evaluate(() => {
      const raw = window.__AH_QA_CONTRACT__;
      let snapshot = null;
      try {
        snapshot = raw && typeof raw.getSnapshot === 'function' ? raw.getSnapshot() :
          typeof window.__AH_TEST_BRIDGE__ === 'function' ? window.__AH_TEST_BRIDGE__() : null;
      } catch (error) { return { inspectError: String(error && error.message || error) }; }
      const controls = Array.from(document.querySelectorAll('button, input, select, textarea, [role="button"], [data-action], [data-testid]'))
        .filter(el => {
          const style = getComputedStyle(el), rect = el.getBoundingClientRect();
          return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
        }).slice(0, 250).map(el => ({
          tag: el.tagName.toLowerCase(),
          key: el.id || el.getAttribute('data-testid') || el.getAttribute('data-action') ||
            el.getAttribute('aria-label') || (el.innerText || el.value || '').trim().slice(0, 60),
          label: (el.getAttribute('aria-label') || el.innerText || el.value || el.getAttribute('title') || '').trim().slice(0, 100),
          disabled: !!el.disabled
        }));
      const testList = raw && Array.isArray(raw.tests) ? raw.tests.slice(0, 60) : [];
      return {
        snapshot,
        contract: raw ? { id: raw.id || raw.protocol || null, version: Number(raw.version) || 0,
          gameBuild: raw.gameBuild || null, capabilities: Array.isArray(raw.capabilities) ? raw.capabilities : [],
          tests: testList } : null,
        legacyBridge: typeof window.__AH_TEST_BRIDGE__ === 'function',
        pageTitle: document.title,
        controls,
        canvases: Array.from(document.querySelectorAll('canvas')).map((el, index) => ({
          id: el.id || 'canvas-' + index, width: el.width, height: el.height,
          visible: el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0
        }))
      };
    });
    const contract = pageData.contract;
    const nativeCompatible = !!contract && contract.id === CONTRACT_ID &&
      Number.isInteger(contract.version) && contract.version >= 1 && contract.version <= PROTOCOL_VERSION;
    const legacyCompatible = pageData.legacyBridge;
    const result = {
      protocol: { id: CONTRACT_ID, supportedVersion: PROTOCOL_VERSION },
      compatibility: nativeCompatible ? 'native' : legacyCompatible ? 'legacy-adapted' : 'unsupported',
      compatible: nativeCompatible || legacyCompatible,
      gameContract: contract ? { id: contract.id, version: contract.version, gameBuild: contract.gameBuild } : null,
      snapshotKeys: pageData.snapshot && typeof pageData.snapshot === 'object' ? Object.keys(pageData.snapshot).sort() : [],
      capabilities: discoverCapabilities(pageData.snapshot, pageData.controls),
      controls: pageData.controls,
      canvases: pageData.canvases,
      pageTitle: pageData.pageTitle,
      declaredTests: (contract?.tests || []).length,
      invalidTests: [],
      inspectError: pageData.inspectError || null
    };
    result.invalidTests = (contract?.tests || []).filter(test => !validateTestDefinition(test).ok)
      .map(test => ({ id: test?.id || null, error: validateTestDefinition(test).error }));
    this.lastInspection = result;
    return result;
  }

  async runDeclaredTests() {
    const inspection = await this.inspect();
    const tests = inspection.compatibility === 'native' ? await this.page.evaluate(() => {
      const list = window.__AH_QA_CONTRACT__ && window.__AH_QA_CONTRACT__.tests;
      return Array.isArray(list) ? list.slice(0, 60) : [];
    }) : [];
    const results = [];
    for (const test of tests) {
      const validation = validateTestDefinition(test);
      if (!validation.ok) {
        results.push({ id: test?.id || 'invalid-test', title: test?.title || 'Invalid test', status: 'fail', detail: validation.error });
        continue;
      }
      try {
        for (const step of test.steps) {
          if (step.action === 'wait') await this.page.waitForTimeout(step.ms);
          else if (step.action === 'press') await this.page.keyboard.press(step.key);
          else if (step.action === 'click') await this.page.locator(step.selector).first().click({ timeout: 5000 });
          else if (step.action === 'fill') await this.page.locator(step.selector).first().fill(step.value, { timeout: 5000 });
        }
        const assertions = [];
        for (const assertion of test.assertions || []) {
          let ok = false, actual = null;
          if (assertion.type === 'snapshot') {
            const snapshot = await this.readSnapshot();
            actual = getPath(snapshot, assertion.path);
            ok = assertion.equals !== undefined ? actual === assertion.equals :
              assertion.exists === false ? actual === undefined || actual === null : actual !== undefined && actual !== null;
          } else {
            const locator = this.page.locator(assertion.selector).first();
            if (assertion.type === 'visible') ok = await locator.isVisible().catch(() => false);
            else if (assertion.type === 'hidden') ok = !(await locator.isVisible().catch(() => false));
            else if (assertion.type === 'text') {
              actual = await locator.innerText().catch(() => '');
              ok = String(actual).includes(String(assertion.contains || ''));
            } else if (assertion.type === 'value') {
              actual = await locator.inputValue().catch(() => null);
              ok = actual === assertion.equals;
            } else if (assertion.type === 'attribute') {
              actual = await locator.getAttribute(assertion.name).catch(() => null);
              ok = actual === assertion.equals;
            }
          }
          assertions.push({ type: assertion.type, ok, actual });
        }
        const failed = assertions.some(item => !item.ok);
        results.push({ id: test.id, title: test.title, feature: test.feature || null,
          status: failed ? 'fail' : 'pass', detail: failed ? 'One or more declared assertions failed' : 'All declared assertions passed', assertions });
      } catch (error) {
        results.push({ id: test.id, title: test.title, feature: test.feature || null,
          status: 'fail', detail: error.message });
      }
    }
    return { compatibility: inspection.compatibility, declared: tests.length, results };
  }
}

module.exports = { CONTRACT_ID, PROTOCOL_VERSION, GameAdapter, discoverCapabilities, validateTestDefinition, getPath };
