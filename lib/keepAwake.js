// Mantiene despierto el servicio en Render.
// El plan gratis de Render apaga el servidor tras 15 minutos sin visitas, y la primera visita tarda ~1 minuto
// en despertarlo (mientras tanto no se detecta el LIVE ni se guarda el historial). Mientras el servidor está
// prendido se visita a sí mismo por su dirección pública cada 10 minutos, así nunca llega a dormirse.
// Render entrega esa dirección en RENDER_EXTERNAL_URL; fuera de Render (en la PC o en Railway) no hace nada.
// Se apaga con KEEP_AWAKE=0.

export const KEEP_AWAKE_INTERVAL_MS = 10 * 60 * 1000;
const RETRY_MS = 60 * 1000;
const TIMEOUT_MS = 30 * 1000;

export function startKeepAwake({
  url = process.env.RENDER_EXTERNAL_URL,
  enabled = String(process.env.KEEP_AWAKE ?? '1').trim() !== '0',
  intervalMs = KEEP_AWAKE_INTERVAL_MS,
  firstDelayMs = RETRY_MS,
  retryMs = RETRY_MS,
  log = console
} = {}) {
  const base = String(url || '').trim().replace(/\/+$/, '');
  if (!enabled || !/^https?:\/\/[^/]+/i.test(base)) return null;

  const target = `${base}/api/version?keepAwake=1`;
  let failures = 0;
  let announced = false;
  let retryTimer = null;
  let stopped = false;

  const ping = async () => {
    if (stopped) return;
    try {
      const res = await fetch(target, {
        headers: { 'user-agent': 'fanclub-keep-awake', 'cache-control': 'no-cache' },
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
      await res.arrayBuffer().catch(() => {});
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (!announced || failures > 0) {
        log.log(`[despierto] El servidor se visita solo cada ${Math.round(intervalMs / 60000)} min para que Render no lo duerma.`);
        announced = true;
      }
      failures = 0;
    } catch (err) {
      failures++;
      if (failures <= 3 || failures % 10 === 0) {
        log.warn(`[despierto] No se pudo visitar ${base} (${failures}): ${err?.message || err}`);
      }
      // Un reintento pronto, sin esperar la próxima vuelta (nunca más de uno pendiente)
      if (!retryTimer && !stopped) {
        retryTimer = setTimeout(() => {
          retryTimer = null;
          ping();
        }, retryMs);
        retryTimer.unref?.();
      }
    }
  };

  const first = setTimeout(ping, firstDelayMs);
  first.unref?.();
  const timer = setInterval(ping, intervalMs);
  timer.unref?.();

  return {
    target,
    ping,
    stop() {
      stopped = true;
      clearTimeout(first);
      clearInterval(timer);
      if (retryTimer) clearTimeout(retryTimer);
    }
  };
}
