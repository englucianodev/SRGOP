import { minutes } from '../lib/random.js';

/**
 * Movement of a crew sent to support another city: it drives to the occurrence, stays on
 * scene while the requesting crew attends and, once the server releases it (the attendance
 * was closed), drives back to its own city. Time is compressed like the attendances (≤ 5 min).
 */
const EARTH_KM = 6371;
const KM_PER_MIN = 30; // compressed: ~45 km between neighbouring cities take ~1.5 min
const TRAVEL_MIN_MS = minutes(1);
const TRAVEL_MAX_MS = minutes(2);
const CHECK_MS = 30000;

const rad = (deg) => (deg * Math.PI) / 180;
const point = ({ latitude, longitude }) => ({ latitude, longitude });

export function distanceKm(a, b) {
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h));
}

export const supportTravelMs = (from, to) =>
  Math.round(Math.min(TRAVEL_MAX_MS, Math.max(TRAVEL_MIN_MS, minutes(distanceKm(from, to) / KM_PER_MIN))));

/** Where the crew is now: on the road (linear), on scene, or back at its base. */
export function supportPosition(support, now) {
  if (support.phase === 'no-local') return support.to;
  const span = support.arriveAt - support.departAt;
  const done = span > 0 ? Math.min(1, Math.max(0, (now - support.departAt) / span)) : 1;
  return {
    latitude: Number((support.from.latitude + (support.to.latitude - support.from.latitude) * done).toFixed(6)),
    longitude: Number((support.from.longitude + (support.to.longitude - support.from.longitude) * done).toFixed(6)),
  };
}

/** Going to or on scene: not free for its own city's dispatches (the server holds it too). */
export const supportBusy = (team) => Boolean(team.support && team.support.phase !== 'retorno');

const leg = (from, to, now) => ({ from: point(from), to: point(to), departAt: now, arriveAt: now + supportTravelMs(from, to) });

export function startSupport(team, occurrence, now) {
  if (occurrence.status !== 'Em atendimento' || team.support) return;
  const scene = Number.isFinite(occurrence.latitude) ? occurrence : (occurrence.city ?? team.city);
  const cityName = occurrence.city?.name ?? 'outra cidade';
  team.support = { id: String(occurrence._id), protocol: occurrence.protocol, cityName, phase: 'deslocamento', checkAt: now + CHECK_MS, ...leg(team.position, scene, now) };
  const km = Math.round(distanceKm(team.position, scene));
  team.collector.flow('apoio.deslocamento', `Deslocando-se de ${team.city.name} para ${cityName} (${km} km) em apoio a ${occurrence.protocol}.`, team.commander.context, { protocol: occurrence.protocol, km });
}

function beginReturn(team, now) {
  const support = team.support;
  const here = supportPosition(support, now);
  team.support = { ...support, phase: 'retorno', ...leg(here, team.city, now) };
  team.collector.flow('apoio.retorno', `Apoio em ${support.cityName} encerrado (${support.protocol}); retornando para ${team.city.name}.`, team.commander.context, { protocol: support.protocol });
}

/** The support ends when the requesting crew closes the attendance (the server frees this crew). */
async function supportEnded(team, now) {
  if (now < team.support.checkAt) return false;
  team.support = { ...team.support, checkAt: now + CHECK_MS };
  const occurrence = await team.commander.api.get(`/occurrences/${team.support.id}`);
  return occurrence?.status !== 'Em atendimento';
}

export async function progressSupport(team, now) {
  const support = team.support;
  if (!support) return;
  if (support.phase === 'retorno') {
    if (now < support.arriveAt) return;
    team.position = point(team.city);
    team.support = null;
    team.collector.flow('apoio.base', `Retornou à área de origem (${team.city.name}) após o apoio em ${support.cityName}.`, team.commander.context, { protocol: support.protocol });
    return;
  }
  if (support.phase === 'deslocamento' && now >= support.arriveAt) {
    team.support = { ...support, phase: 'no-local' };
    team.collector.flow('apoio.chegada', `Chegou ao local do apoio em ${support.cityName} (${support.protocol}).`, team.commander.context, { protocol: support.protocol });
  }
  if (await supportEnded(team, now)) beginReturn(team, now);
}
