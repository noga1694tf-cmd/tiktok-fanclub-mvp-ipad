// Diferencias entre los sitios donde puede funcionar la página: Render, Railway o una PC.

// Railway pone estas variables en todos sus servicios
export const onRailway = (env = process.env) => Boolean(env.RAILWAY_ENVIRONMENT_NAME || env.RAILWAY_PROJECT_ID);

// ¿Está en internet? Render y Railway cobran o limitan el tráfico; una PC no
export const isHosted = (env = process.env) => Boolean(env.RENDER) || onRailway(env);

// Dirección real de quien visita, para contar intentos por persona.
// Railway la entrega en x-real-ip; Render la agrega al FINAL de x-forwarded-for (lo de antes lo puede inventar el visitante)
export function clientIp(headers = {}, fallback = '', env = process.env) {
  const real = String(headers['x-real-ip'] || '').trim();
  if (real && onRailway(env)) return real;
  const list = String(headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  return list.length ? list[list.length - 1] : String(fallback || 'desconocida');
}
