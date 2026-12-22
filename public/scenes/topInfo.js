// Qué puesto, qué tipo de top y cuántos puntos tiene una persona (solo datos: se lee sin cargar nada de 3D)
const KINDS = {
  battle: { short: 'BATALLA', unit: 'PTS', title: (r) => (r === 1 ? 'MVP de la batalla' : 'de la batalla') },
  donors: { short: 'DONADORES', unit: 'MONEDAS', title: () => 'en donaciones' },
  taptap: { short: 'TAP TAP', unit: 'TAPS', title: () => 'en Tap Tap' },
  chat: { short: 'CHAT', unit: 'MSJS', title: () => 'del chat' }
};
export const topName = (kind) => KINDS[kind]?.short || 'EN VIVO';
export const digits = new Intl.NumberFormat('es-MX');

/** Datos del puesto, o null si la persona no viene de un top (subida de nivel). */
export function topInfo(p) {
  const rank = Math.round(Number(p?.rank) || 0);
  if (!p?.isRankingItem || rank < 1 || rank > 3) return null;
  const kind = KINDS[p.rankingCategory || p.category] || KINDS.battle, score = Math.max(0, Math.round(Number(p.score) || 0));
  return { rank, score, short: kind.short, unit: kind.unit, title: kind.title(rank), points: `${digits.format(score)} ${kind.unit}` };
}
