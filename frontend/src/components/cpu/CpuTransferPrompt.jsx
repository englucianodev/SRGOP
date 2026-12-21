import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useData } from '../../hooks/useData';
import { api } from '../../services/api';
import { Button, Modal } from '../UI';

/** Recipient of a pending CPU transfer accepts or refuses it. */
export default function CpuTransferPrompt() {
  const app = useApp();
  const { data: cpu } = useData('/cpu');
  const [dismissed, setDismissed] = useState(null);
  const transfer = cpu?.transfer;
  const forMe =
    Boolean(transfer) && String(transfer.to) === String(app.user._id) && dismissed !== transfer._id;
  // The recipient decides knowing what he would take over (M17): the live handover totals.
  const { data: handover } = useData(forMe ? '/cpu/handover' : null);
  if (!forMe) return null;
  const answer = async (accept) => {
    const done = await app.run(
      () => api.post('/cpu/transfer/answer', { accept }),
      accept ? 'Você assumiu o CPU.' : 'Passagem recusada.',
    );
    if (done) setDismissed(transfer._id);
  };
  return (
    <Modal title="Passagem de serviço do CPU" onClose={() => setDismissed(transfer._id)}>
      <p>
        <b>{cpu.officer?.name || 'O CPU atual'}</b> quer passar o serviço do CPU para você.
      </p>
      {transfer.reason && <p>Motivo: {transfer.reason}</p>}
      <TransferPendencies totals={handover?.summary?.totals} />
      <div className="form-actions">
        <Button variant="secondary" onClick={() => answer(false)}>
          Recusar
        </Button>
        <Button onClick={() => answer(true)}>Aceitar</Button>
      </div>
    </Modal>
  );
}

const PENDENCIES = [
  ['open', 'Em aberto'],
  ['dispatched', 'Despachadas'],
  ['attendances', 'Em atendimento'],
  ['supportRequests', 'Apoios'],
  ['emergencies', 'Urgências UU'],
  ['vehicleChecklists', 'Checklists'],
];
/** Summary of the service the recipient would take over, shown inside the transfer request. */
function TransferPendencies({ totals }) {
  if (!totals) return null;
  return (
    <div aria-label="Resumo da passagem">
      <p className="muted">Pendências do serviço que você vai receber:</p>
      <div className="results-strip">
        {PENDENCIES.map(([key, label]) => (
          <span key={key}>
            {label}: <b>{totals[key] ?? 0}</b>
          </span>
        ))}
      </div>
    </div>
  );
}
