import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { createApp } from '../app.js';
import { User, City, Occurrence, AuditLog, SystemSetting } from '../models/index.js';

// Cobre as duas lacunas da matriz de permissões: cancelar ocorrência (Administrativo e Oficial,
// só "Em aberto", com motivo) e consultar a auditoria (só o Administrativo).
let mongo, app, city, admin, officer, soldier;
const origin = 'http://localhost:5173',
  password = 'Seguranca!2026';
const post = (agent, route, body = {}) =>
  agent.post(`/api${route}`).set('Origin', origin).send(body);

async function person(name, role) {
  const user = await User.create({
    name,
    email: `${name.toLowerCase()}@cancel.local`,
    password: await bcrypt.hash(password, 4),
    city: city._id,
    role,
    active: true,
  });
  const agent = request.agent(app);
  assert.equal((await post(agent, '/auth/login', { email: user.email, password })).status, 200);
  return { user, agent };
}

async function openOccurrence() {
  const r = await post(admin.agent, '/occurrences', {
    city: String(city._id),
    occurredAt: new Date(Date.now() - 3600000).toISOString(),
    crimeType: 'Furto',
    address: 'Rua do cancelamento',
    description: 'Ocorrência criada para verificar o cancelamento com motivo.',
    priority: 'Baixa',
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.status, 'Em aberto');
  return r.body;
}

const cancel = (who, occurrence, reason) =>
  post(who.agent, `/occurrences/${occurrence._id}/cancel`, { reason });

before(async () => {
  process.env.JWT_SECRET = 'chave_aleatoria_de_teste_para_cancelamento_123456';
  process.env.CLIENT_URL = origin;
  mongo = await MongoMemoryReplSet.create({
    instanceOpts: [{ launchTimeout: 60000 }],
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await mongoose.connect(mongo.getUri('occurrence_cancel_audit'));
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  app = createApp();
  city = await City.create({ name: 'Cidade do cancelamento', latitude: -5.2, longitude: -44.4 });
  await SystemSetting.create({ key: 'general' });
  admin = await person('Admin', 'Administrativo');
  officer = await person('Oficial', 'Oficial');
  soldier = await person('Soldado', 'Praça');
});

after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

test('Oficial cancela ocorrência em aberto com motivo, registrado no histórico e na auditoria', async () => {
  const occurrence = await openOccurrence();
  const reason = 'Comunicante desistiu do registro.';

  const r = await cancel(officer, occurrence, reason);

  assert.equal(r.status, 200, JSON.stringify(r.body));
  const saved = await Occurrence.findById(occurrence._id);
  assert.equal(saved.status, 'Cancelada');
  const entry = saved.history.at(-1);
  assert.equal(entry.action, 'Cancelamento');
  assert.equal(entry.detail, reason);
  assert.equal(String(entry.actor), String(officer.user._id));
  const log = await AuditLog.findOne({ action: 'Cancelamento', entityId: String(occurrence._id) });
  assert.ok(log, 'o cancelamento deve ficar na auditoria');
  assert.equal(String(log.actor), String(officer.user._id));
});

test('Administrativo também pode cancelar ocorrência em aberto', async () => {
  const occurrence = await openOccurrence();

  const r = await cancel(admin, occurrence, 'Registro duplicado por engano.');

  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await Occurrence.findById(occurrence._id)).status, 'Cancelada');
});

test('Praça não cancela ocorrência e nada é gravado', async () => {
  const occurrence = await openOccurrence();

  const r = await cancel(soldier, occurrence, 'Tentativa de cancelamento sem permissão.');

  assert.equal(r.status, 403);
  const saved = await Occurrence.findById(occurrence._id);
  assert.equal(saved.status, 'Em aberto');
  assert.equal(saved.history.some((h) => h.action === 'Cancelamento'), false);
  assert.equal(await AuditLog.exists({ action: 'Cancelamento', entityId: String(occurrence._id) }), null);
});

test('cancelamento exige motivo e só vale para ocorrência em aberto', async () => {
  const occurrence = await openOccurrence();

  assert.equal((await cancel(officer, occurrence, 'ok')).status, 422);
  assert.equal((await Occurrence.findById(occurrence._id)).status, 'Em aberto');

  assert.equal((await cancel(officer, occurrence, 'Primeiro cancelamento válido.')).status, 200);
  const again = await cancel(officer, occurrence, 'Segundo cancelamento da mesma ocorrência.');
  assert.equal(again.status, 409);
  assert.match(again.body.message, /em aberto/i);
  const saved = await Occurrence.findById(occurrence._id);
  assert.equal(saved.history.filter((h) => h.action === 'Cancelamento').length, 1);
});

test('só o Administrativo consulta a auditoria; Oficial e Praça são recusados', async () => {
  for (const who of [officer, soldier]) {
    const r = await who.agent.get('/api/audit-logs');
    assert.equal(r.status, 403, `${who.user.role} não deveria ver a auditoria`);
    assert.equal(Array.isArray(r.body), false);
  }

  const ok = await admin.agent.get('/api/audit-logs');
  assert.equal(ok.status, 200);
  assert.ok(Array.isArray(ok.body));
});
