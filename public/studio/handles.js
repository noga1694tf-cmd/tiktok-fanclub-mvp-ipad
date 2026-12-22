// Clave estable de una persona para recordar su placa o su ascenso: su @usuario o, si no tiene, el id de la lista.
export const personKey = (p) => String(p?.username || '').trim().replace(/^@/, '').toLowerCase() || String(p?.id || '').trim().toLowerCase();
