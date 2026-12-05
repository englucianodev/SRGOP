import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/engine/simulation.js';

const MIN = 60000;

function simulation() {
  const events = [];
  const collector = { flow() {}, event: (e) => events.push(e), resetRecent() {} };
  const sim = new Simulation({ collector, state: { running: true }, world: { units: [] }, factory: null });
  const reconciled = [];
  sim.teams.set('c1', { phase: 'em-servico', reconcile: async (now) => reconciled.push(now) });
  return { sim, events, reconciled };
}

test('lacuna longa entre ciclos (notebook suspenso) reconcilia os atores e limpa os avisos pendentes', async () => {
  const { sim, events, reconciled } = simulation();
  let cleared = 0;
  sim.watch.clear = () => cleared++;
  await sim.checkSuspension(0);
  await sim.checkSuspension(10000);
  assert.equal(reconciled.length, 0, 'ciclo normal não reconcilia');
  await sim.checkSuspension(10000 + 184 * MIN);
  assert.equal(reconciled.length, 1);
  assert.equal(cleared, 1);
  assert.match(events.at(-1).message, /184 min/);
});
