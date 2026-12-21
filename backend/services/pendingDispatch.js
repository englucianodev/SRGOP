import { User, Notification, Occurrence } from '../models/index.js';
import { currentCpu } from './cpuShift.js';
import { deliverNotifications } from './realtime.js';
export async function queuePendingDispatch(occurrence, session, officerId, kind = 'pendente') {
  const cpu = officerId || (await currentCpu(session))?.officer?._id;
  let users = cpu
    ? await User.find({ _id: cpu, role: 'Oficial', active: true }).session(session || null)
    : [];
  if (!users.length)
    users = await User.find({ role: 'Administrativo', active: true }).session(session || null);
  const notifications = [];
  for (const user of users) {
    const filter = { user: user._id, occurrence: occurrence._id, kind };
    const result = await Notification.updateOne(
      filter,
      {
        $setOnInsert: {
          ...filter,
          title:
            kind === 'automatico'
              ? 'Atendimento iniciado automaticamente'
              : 'Ocorrência aguardando despacho',
          message:
            kind === 'automatico'
              ? `${occurrence.protocol}: a guarnição iniciou o atendimento sem despacho.`
              : `${occurrence.protocol}: providencie o despacho.${!cpu ? ' CPU do serviço ainda não definido.' : ''}`,
        },
      },
      { upsert: true, session },
    );
    if (result.upsertedCount)
      notifications.push(await Notification.findById(result.upsertedId).session(session || null));
  }
  return notifications;
}
/**
 * Tells whoever authorizes support (the CPU of the day, or every Administrativo when there is
 * no CPU) that a crew asked for support. Runs inside the request's transaction; the caller
 * delivers the returned rows after commit.
 */
export async function queueSupportRequestNotice(occurrence, targetCrewName, session) {
  const cpu = (await currentCpu(session))?.officer?._id;
  let users = cpu
    ? await User.find({ _id: cpu, role: 'Oficial', active: true }).session(session || null)
    : [];
  if (!users.length)
    users = await User.find({ role: 'Administrativo', active: true }).session(session || null);
  if (!users.length) return [];
  const crew = targetCrewName ? ` para ${targetCrewName}` : '';
  return Notification.create(
    users.map((user) => ({
      user: user._id,
      occurrence: occurrence._id,
      kind: 'pedido-apoio',
      title: 'Pedido de apoio',
      message: `${occurrence.protocol}: apoio solicitado${crew}; autorize ou recuse em Atendimento.${!cpu ? ' CPU do serviço ainda não definido.' : ''}`,
    })),
    { session, ordered: true },
  );
}
export async function notifyPendingForCpu(officerId) {
  const pending = await Occurrence.find({ deleted: false, status: 'Em aberto' })
    .sort({ createdAt: -1 })
    .limit(100);
  for (const occurrence of pending)
    deliverNotifications(await queuePendingDispatch(occurrence, null, officerId));
}
/** Post-commit re-notification after the CPU changed: the change already stands, so only log. */
export async function notifyPendingAfterCpuChange(officerId) {
  try {
    await notifyPendingForCpu(officerId);
  } catch (error) {
    console.error('CPU: falha ao reenviar ocorrências pendentes:', error.message);
  }
}
