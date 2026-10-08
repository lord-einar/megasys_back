// Reglas puras de los pedidos de autogestión. Tests en
// __tests__/modules/autogestion/pedidoEquipoPolicy.test.js.

// Días corridos que tiene el superior para responder. Mientras tanto se le
// recuerda a los 2, 4 y 6 días; al vencer, el pedido se da de baja.
export const DIAS_PARA_APROBAR = 7;
export const DIAS_RECORDATORIOS = [2, 4, 6];

const DIA_MS = 24 * 60 * 60 * 1000;

export const ESTADOS_SOLICITUD_ABIERTA = ['pendiente_infra', 'pendiente_rrhh', 'pendiente_compra', 'aprobada', 'remito_generado'];

/** Fecha límite de aprobación a partir de la creación del pedido. */
export function venceEn(desde, dias = DIAS_PARA_APROBAR) {
  return new Date(desde.getTime() + dias * DIA_MS);
}

/**
 * Qué le toca hoy a un pedido pendiente: 'vencer', 'recordar' o null.
 * Manda a lo sumo un recordatorio por vez y nunca dos con menos de un día
 * entre sí (si el proceso estuvo parado, no se acumulan).
 * @param {{estado, created_at, vence_en, recordatorios_enviados, ultimo_recordatorio_en}} pedido
 * @param {Date} ahora
 */
export function accionPendiente(pedido, ahora) {
  if (!estaPendiente(pedido)) return null;
  const creado = new Date(pedido.created_at);
  const vence = pedido.vence_en ? new Date(pedido.vence_en) : venceEn(creado);
  if (ahora >= vence) return 'vencer';

  const enviados = pedido.recordatorios_enviados || 0;
  const proximo = DIAS_RECORDATORIOS[enviados];
  if (proximo === undefined || ahora < venceEn(creado, proximo)) return null;
  const ultimo = pedido.ultimo_recordatorio_en ? new Date(pedido.ultimo_recordatorio_en) : null;
  if (ultimo && ahora - ultimo < DIA_MS) return null;
  return 'recordar';
}

export const estaPendiente = (pedido) => !!pedido && pedido.estado === 'pendiente_superior';

/** Solo quien pidió puede cancelar, y solo mientras espera aprobación. */
export const puedeCancelar = (pedido, personalId) =>
  estaPendiente(pedido) && pedido.solicitante_personal_id === personalId;

/** Solo el aprobador asignado decide, y solo mientras espera aprobación. */
export const puedeDecidir = (pedido, personalId) =>
  estaPendiente(pedido) && pedido.aprobador_personal_id === personalId;

/**
 * Motivo por el que no se puede pedir otro equipo del mismo tipo, o null.
 * @param {string} tipoEquipo
 * @param {Array<{tipo_equipo, estado}>} pedidos - pedidos de la persona
 * @param {Array<{tipo_equipo, estado}>} solicitudes - solicitudes donde es beneficiaria
 */
export function motivoDuplicado(tipoEquipo, pedidos, solicitudes) {
  if (pedidos.some(p => p.tipo_equipo === tipoEquipo && estaPendiente(p))) {
    return 'Ya tenés un pedido de ese tipo de equipo esperando aprobación.';
  }
  if (solicitudes.some(s => s.tipo_equipo === tipoEquipo && ESTADOS_SOLICITUD_ABIERTA.includes(s.estado))) {
    return 'Ya tenés una solicitud de ese tipo de equipo en curso.';
  }
  return null;
}
