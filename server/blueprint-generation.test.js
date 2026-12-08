import assert from 'node:assert/strict';
import test from 'node:test';
import { BlueprintGenerationWorkflow } from './blueprint-generation.js';

test('partial provider failure retains completed modules and reports only missing modules', async () => {
  let calls = 0;
  const progressUpdates = [];
  const workflow = new BlueprintGenerationWorkflow(async () => {
    calls++;
    if (calls === 2) throw new Error('simulated provider failure');
    return {
      projectName: 'Recovery check',
      blueprint: { architecture: 'A'.repeat(400) }
    };
  });

  const result = await workflow.generateBlueprint(
    'developer', 'Recovery check', 'Build a simple system', {}, ['architecture', 'backend'],
    { onProgress: update => progressUpdates.push(update) }
  );

  assert.equal(result.blueprint.architecture.length, 400);
  assert.deepEqual(result.incompleteSections, ['backend']);
  assert.match(result.generationWarnings[0], /backend/);
  assert.deepEqual(progressUpdates.at(-1).failed, ['backend']);
});

test('generation abort stops the active provider call', async () => {
  const controller = new AbortController();
  let started;
  const didStart = new Promise(resolve => { started = resolve; });
  const workflow = new BlueprintGenerationWorkflow((_prompt, signal) => new Promise((_resolve, reject) => {
    started();
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }));

  const generation = workflow.generateBlueprint(
    'developer', 'Cancel check', 'Build a simple system', {}, ['architecture'], { signal: controller.signal }
  );
  await didStart;
  controller.abort(new DOMException('Generation cancelled.', 'AbortError'));
  await assert.rejects(generation, /cancelled/i);
});
