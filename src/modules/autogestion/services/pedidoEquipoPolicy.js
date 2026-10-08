// Reglas puras de los pedidos de autogestión. Tests en
// __tests__/modules/autogestion/pedidoEquipoPolicy.test.js.

// Días que tiene el superior para responder (los recordatorios y la baja por
// falta de respuesta son la etapa 5).
export const DIAS_PARA_APROBAR = 7;

export const ESTADOS_SOLICITUD_ABIERTA = ['pendiente_infra', 'pendiente_rrhh', 'pendiente_compra', 'aprobada', 'remito_generado'];

/** Fecha límite de aprobación a partir de la creación del pedido. */
export function venceEn(desde, dias = DIAS_PARA_APROBAR) {
  return new Date(desde.getTime() + dias * 24 * 60 * 60 * 1000);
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
