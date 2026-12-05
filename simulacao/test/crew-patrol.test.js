import test from 'node:test';
import assert from 'node:assert/strict';
import { CrewTeam } from '../src/actors/crew.js';
import { crewAccounts, CREW_DUTIES } from '../src/domain/roster.js';
import { assignPeople, DRIVER_RANKS } from '../src/domain/people.js';

const collector = { flows: [], flow(code) { this.flows.push(code); }, event() {} };
const account = (duty) => ({ email: `${duty}@sim.srgop.local`, name: duty, rank: 'Cabo', role: 'Praça', duty });
const city = { _id: 'c1', name: 'Dom Pedro', latitude: -5, longitude: -44 };
const engine = { collector, endShiftEarly: async () => {}, state: { forgetOccurrence() {} }, watch: { noteDispatchReceived() {} } };

function team(duties = ['comandante', 'motorista', 'patrulheiro']) {
  const t = new CrewTeam({ engine, city, crewId: 'crew1', vehicleId: 'v1', team: 'A', accounts: duties.map(account), enterAt: 0 });
  t.members.forEach((officer, i) => { officer.user = { _id: `u${i}` }; });
  return t;
}

test('cada equipe da cidade tem comandante, motorista e patrulheiro', () => {
  const accounts = crewAccounts(city);
  assert.deepEqual(CREW_DUTIES, ['comandante', 'motorista', 'patrulheiro']);
  assert.equal(accounts.length, 9);
  for (const t of ['A', 'B', 'C'])
    assert.deepEqual(accounts.filter((a) => a.team === t).map((a) => a.duty), CREW_DUTIES);
  assert.equal(new Set(accounts.map((a) => a.email)).size, 9);
  assert.ok(accounts.find((a) => a.duty === 'patrulheiro').email.includes('.a.ptr@'));
});

test('patrulheiro recebe patente de praça (Soldado ou Cabo)', () => {
  const people = assignPeople([{ email: 'p@x', duty: 'patrulheiro' }], {}, () => 0.5);
  assert.ok(DRIVER_RANKS.includes(people['p@x'].rank));
});

test('comandante e patrulheiro ingressam depois do motorista', async () => {
  const t = team();
  const joins = [];
  t.commander.api.post = async (p, body) => joins.push(['cmt', p, body.driver]);
  t.patrol.api.post = async (p, body) => joins.push(['ptr', p, body.driver]);
  await t.crewJoins(0);
  assert.deepEqual(joins, [['cmt', '/crews/crew1/join', false], ['ptr', '/crews/crew1/join', false]]);
  assert.equal(t.phase, 'em-servico');
});

test('retomada: só ingressa quem ainda não está na guarnição', async () => {
  const t = team();
  const joins = [];
  t.commander.api.post = async () => joins.push('cmt');
  t.patrol.api.post = async () => joins.push('ptr');
  t.driver.api.get = async () => [{ _id: 'crew1', members: [{ _id: t.driver.id }, { _id: t.commander.id }] }];
  await t.waitForCrew(0);
  assert.equal(t.stage, 'ingresso');
  await t.crewJoins(0);
  assert.deepEqual(joins, ['ptr']);
});

test('retomada com os três já na guarnição volta direto ao serviço', async () => {
  const t = team();
  t.driver.api.get = async () => [{ _id: 'crew1', members: t.members.map((o) => ({ _id: o.id })) }];
  t.onDuty = async (_now, mode) => { t.resumed = mode; };
  await t.waitForCrew(0);
  assert.equal(t.resumed, 'retomado');
});

test('equipe antiga, só com comandante e motorista, continua funcionando', async () => {
  const t = team(['comandante', 'motorista']);
  assert.equal(t.patrol, null);
  assert.equal(t.members.length, 2);
  const joins = [];
  t.commander.api.post = async () => joins.push('cmt');
  await t.crewJoins(0);
  assert.deepEqual(joins, ['cmt']);
});

test('no fim do turno os três saem do sistema', async () => {
  const t = team();
  const out = [];
  t.commander.logout = async () => out.push('cmt');
  t.driver.logout = async () => out.push('mot');
  t.patrol.logout = async () => out.push('ptr');
  await t.shutdown();
  assert.deepEqual(out.sort(), ['cmt', 'mot', 'ptr']);
});
