import test from 'node:test';
import assert from 'node:assert/strict';
import { CrewTeam } from '../src/actors/crew.js';
import { CpuActor } from '../src/actors/cpu.js';

const MIN = 60000;
const collector = { flow() {}, event() {} };
const city = { _id: 'c1', name: 'Cidade', latitude: -5, longitude: -44 };
const accounts = [
  { duty: 'comandante', name: 'Cmt', team: 'A' },
  { duty: 'motorista', name: 'Mot', team: 'A' },
];

function crewTeam() {
  const engine = { collector, watch: { noteDispatchReceived() {} }, state: { data: { occurrences: {} } } };
  const team = new CrewTeam({ engine, city, crewId: 'crew1', vehicleId: 'v1', team: 'A', accounts, enterAt: 0 });
  team.phase = 'em-servico';
  return team;
}

test('guarnição reavalia um novo despacho da mesma ocorrência depois de rejeitá-la', async () => {
  const team = crewTeam();
  // Servidor: a ocorrência já voltou para a fila (rejeitada) quando o comandante olha.
  team.commander.api.get = async () => ({ _id: 'o1', protocol: '001', status: 'Em aberto' });
  team.dispatchSeen('o1', 'despacho', 'tempo-real');
  const [task] = team.takeDue(Infinity);
  await team.runTask(task, 0);
  // O CPU despacha de novo a mesma ocorrência para a mesma guarnição.
  team.dispatchSeen('o1', 'despacho', 'consulta');
  assert.equal(team.takeDue(Infinity).length, 1, 'o novo despacho precisa ser avaliado');
});

test('despacho visto enquanto a guarnição atende outra ocorrência é reavaliado depois', async () => {
  const team = crewTeam();
  team.attendance = { id: 'outra' };
  team.commander.api.get = async () => ({ _id: 'o2', protocol: '002', status: 'Despachada', crew: 'crew1' });
  team.dispatchSeen('o2', 'despacho', 'tempo-real');
  await team.runTask(team.takeDue(Infinity)[0], 0);
  team.attendance = null;
  team.dispatchSeen('o2', 'despacho', 'consulta');
  assert.equal(team.takeDue(Infinity).length, 1);
});

function cpuWith({ crews, open, teams }) {
  const engine = {
    collector,
    watch: { noteCpuNotice() {}, watchDispatch() {} },
    teamForCity: (id) => teams[id],
  };
  const cpu = new CpuActor({ engine, account: { duty: 'cpu', name: 'Oficial' }, enterAt: 0 });
  cpu.phase = 'em-servico';
  cpu.officer.api.get = async (path) => (path.startsWith('/crews') ? crews : { items: open });
  return cpu;
}

const openOccurrence = { _id: 'o1', protocol: '001', city: { _id: 'c1', name: 'Cidade' }, description: '[SIMULAÇÃO] x' };

test('CPU não despacha para guarnição que o servidor mostra ocupada, mesmo livre no simulador', async () => {
  const cpu = cpuWith({
    crews: [{ _id: 'crew1', status: 'Em atendimento', members: ['a', 'b'], currentOccurrence: 'x' }],
    open: [openOccurrence],
    teams: { c1: { crewId: 'crew1', available: true } },
  });
  await cpu.scanOpen(0);
  assert.equal(cpu.tasks.length, 0);
});

test('CPU despacha quando o servidor mostra a guarnição disponível', async () => {
  const cpu = cpuWith({
    crews: [{ _id: 'crew1', status: 'Disponível', members: ['a', 'b'], currentOccurrence: null }],
    open: [openOccurrence],
    teams: { c1: { crewId: 'crew1', available: true } },
  });
  await cpu.scanOpen(0);
  assert.equal(cpu.tasks.length, 1);
  assert.equal(cpu.tasks[0].crewId, 'crew1');
});

test('CPU espera antes de tentar de novo um despacho recusado pelo servidor (409)', async () => {
  const cpu = cpuWith({
    crews: [{ _id: 'crew1', status: 'Disponível', members: ['a', 'b'], currentOccurrence: null }],
    open: [openOccurrence],
    teams: { c1: { crewId: 'crew1', available: true } },
  });
  cpu.officer.api.post = async () => {
    throw Object.assign(new Error('Guarnição sem turno ativo'), { status: 409 });
  };
  await cpu.dispatch({ occurrenceId: 'o1', protocol: '001', crewId: 'crew1' }, 0);
  await cpu.scanOpen(20000);
  assert.equal(cpu.tasks.length, 0, 'não deve repetir em 20 s');
  await cpu.scanOpen(3 * MIN);
  assert.equal(cpu.tasks.length, 1, 'tenta de novo depois da espera');
});

test('a espera de redespacho não se confunde com a nova tentativa de assumir o CPU', async () => {
  const cpu = cpuWith({
    crews: [{ _id: 'crew1', status: 'Disponível', members: ['a', 'b'], currentOccurrence: null }],
    open: [openOccurrence],
    teams: { c1: { crewId: 'crew1', available: true } },
  });
  cpu.retryAt = 120000; // o que enter() grava ao assumir o CPU
  await cpu.scanOpen(0);
  assert.equal(cpu.tasks.length, 1);
});
