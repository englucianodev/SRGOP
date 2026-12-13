import test from 'node:test';
import assert from 'node:assert/strict';
import { dismissShiftNotice } from '../src/actors/browser.js';

/** Minimal stand-in for a Playwright page holding at most one open dialog. */
function fakePage({ dialogText = null, clickFails = false } = {}) {
  const calls = [];
  const button = {
    click: async () => {
      calls.push('click');
      if (clickFails) throw new Error('Timeout');
    },
  };
  const dialog = {
    isVisible: async () => dialogText !== null,
    getByRole: (role, { name }) => (calls.push(`${role}:${name}`), button),
    waitFor: async ({ state }) => calls.push(`wait:${state}`),
  };
  const page = {
    locator: (selector) => {
      calls.push(selector);
      return {
        filter: ({ hasText }) => ({
          first: () => (dialogText?.includes(hasText) ? dialog : { ...dialog, isVisible: async () => false }),
        }),
      };
    },
  };
  return { page, calls };
}

test('fecha o aviso de turno do CPU clicando em "Depois"', async () => {
  const { page, calls } = fakePage({ dialogText: 'Turno do CPU encerrado' });
  assert.equal(await dismissShiftNotice(page), true);
  assert.deepEqual(calls, ['dialog[open]', 'button:Depois', 'click', 'wait:hidden']);
});

test('não faz nada quando não há janela aberta', async () => {
  const { page, calls } = fakePage();
  assert.equal(await dismissShiftNotice(page), false);
  assert.deepEqual(calls, ['dialog[open]']);
});

test('deixa outras janelas abertas para continuarem sendo registradas', async () => {
  const { page, calls } = fakePage({ dialogText: 'Sessão expirada' });
  assert.equal(await dismissShiftNotice(page), false);
  assert.ok(!calls.includes('click'));
});

test('propaga a falha do clique para virar um problema de interface', async () => {
  const { page } = fakePage({ dialogText: 'Turno do CPU encerrado', clickFails: true });
  await assert.rejects(dismissShiftNotice(page), /Timeout/);
});

test('fora de serviço o observador volta à tela antes do limite de inatividade', async () => {
  const { nextVisitDelayMs } = await import('../src/actors/browser.js');
  const offDuty = { onDuty: false, inactivityMinutes: 5, offDutyInactivityMinutes: 5, dutyEndsAt: null };
  assert.ok(nextVisitDelayMs(offDuty, 8 * 60000) < 5 * 60000);
  assert.ok(nextVisitDelayMs(null, 8 * 60000) < 5 * 60000, 'sem política conhecida, usa o limite padrão de 5 min');
});

test('em serviço o observador mantém o intervalo sorteado', async () => {
  const { nextVisitDelayMs } = await import('../src/actors/browser.js');
  const onDuty = { onDuty: true, inactivityMinutes: 360, offDutyInactivityMinutes: 5, dutyEndsAt: new Date(Date.now() + 3600000).toISOString() };
  assert.equal(nextVisitDelayMs(onDuty, 8 * 60000), 8 * 60000);
});

test('serviço já terminado volta ao limite de fora de serviço', async () => {
  const { nextVisitDelayMs } = await import('../src/actors/browser.js');
  const ended = { onDuty: true, inactivityMinutes: 360, offDutyInactivityMinutes: 5, dutyEndsAt: new Date(Date.now() - 1000).toISOString() };
  assert.ok(nextVisitDelayMs(ended, 8 * 60000) < 5 * 60000);
});
