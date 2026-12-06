import test from 'node:test';
import assert from 'node:assert/strict';
import { startSupport, progressSupport, supportPosition, supportTravelMs, distanceKm, supportBusy } from '../src/actors/support.js';

const MIN = 60000;
const base = { latitude: -5.0, longitude: -44.0 };
const scene = { latitude: -5.3, longitude: -44.3 };

function fakeTeam(statusOf) {
  const flows = [];
  return {
    flows,
    city: { name: 'Origem', ...base },
    position: { ...base },
    support: null,
    commander: { context: {}, api: { get: async () => ({ status: statusOf() }) } },
    collector: { flow: (kind, message) => flows.push({ kind, message }), event() {} },
  };
}

const occurrence = { _id: 'o1', protocol: '001', status: 'Em atendimento', city: { name: 'Destino' }, ...scene };

test('tempo de deslocamento do apoio cresce com a distância e fica entre 1 e 2 min', () => {
  const near = supportTravelMs(base, { latitude: -5.01, longitude: -44.01 });
  const far = supportTravelMs(base, scene);
  assert.equal(near, MIN);
  assert.ok(far > near && far <= 2 * MIN);
  assert.ok(distanceKm(base, scene) > 40 && distanceKm(base, scene) < 50);
});

test('guarnição de apoio se desloca até o local da ocorrência da outra cidade', () => {
  const team = fakeTeam(() => 'Em atendimento');
  startSupport(team, occurrence, 0);
  assert.equal(team.support.phase, 'deslocamento');
  assert.ok(supportBusy(team));
  const middle = supportPosition(team.support, team.support.arriveAt / 2);
  assert.ok(middle.latitude < base.latitude && middle.latitude > scene.latitude, 'a meio caminho');
  assert.deepEqual(supportPosition(team.support, team.support.arriveAt), scene);
  assert.match(team.flows[0].message, /Destino/);
});

test('ao fim do apoio a guarnição retorna à área de origem e volta a ficar livre', async () => {
  let status = 'Em atendimento';
  const team = fakeTeam(() => status);
  startSupport(team, occurrence, 0);
  await progressSupport(team, team.support.arriveAt);
  assert.equal(team.support.phase, 'no-local');
  status = 'Encerrada';
  const ended = team.support.arriveAt + MIN;
  await progressSupport(team, ended);
  assert.equal(team.support.phase, 'retorno');
  assert.ok(!supportBusy(team), 'retornando já pode receber despacho na própria cidade');
  assert.deepEqual(supportPosition(team.support, ended), scene, 'parte do local da ocorrência');
  await progressSupport(team, team.support.arriveAt);
  assert.equal(team.support, null);
  assert.deepEqual(team.position, base);
  assert.ok(team.flows.some((f) => f.kind === 'apoio.base'));
});

test('apoio encerrado antes da chegada faz a guarnição voltar de onde está', async () => {
  const team = fakeTeam(() => 'Encerrada');
  startSupport(team, occurrence, 0);
  const half = team.support.arriveAt / 2;
  await progressSupport(team, half);
  assert.equal(team.support.phase, 'retorno');
  const from = supportPosition(team.support, half);
  assert.ok(from.latitude < base.latitude && from.latitude > scene.latitude);
});

test('aviso de apoio para ocorrência já encerrada não tira a guarnição da cidade', () => {
  const team = fakeTeam(() => 'Encerrada');
  startSupport(team, { ...occurrence, status: 'Encerrada' }, 0);
  assert.equal(team.support, null);
});
