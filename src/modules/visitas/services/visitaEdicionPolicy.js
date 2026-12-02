// src/modules/visitas/services/visitaEdicionPolicy.js
// Qué se puede cambiar al editar una visita (PUT /visitas/:id). Función pura.
//   - Solo visitas pendientes: una realizada se corrige con su informe y una cancelada no vuelve.
//   - Solo los campos del formulario: estado, tokens, creador o fechas de sistema no se tocan por acá.
//   - Cambiar la fecha de una visita con recordatorio enviado la vuelve a 'programada'
//     (igual que reprogramar), así el recordatorio sale de nuevo para la fecha nueva.

export const ESTADOS_EDITABLES = ['programada', 'recordatorio_enviado'];
export const CAMPOS_EDITABLES = ['sede_id', 'tecnico_asignado_id', 'fecha', 'tipo', 'motivo', 'observaciones', 'casos_tickets'];
// La fecha no se propaga a la serie: todas las visitas quedarían el mismo día
export const CAMPOS_DE_SERIE = ['sede_id', 'tecnico_asignado_id', 'tipo', 'motivo', 'observaciones'];

export class ErrorDeEdicion extends Error {
    constructor(message) {
        super(message);
        this.status = 400;
    }
}

const elegir = (datos, campos) =>
    Object.fromEntries(campos.filter(c => datos[c] !== undefined).map(c => [c, datos[c]]));

/** Solo los campos del formulario (para auditar lo que se pidió cambiar). */
export const camposEditables = (datos = {}) => elegir(datos, CAMPOS_EDITABLES);

/**
 * @param {{ estado: string, fecha: string }} visita - estado actual
 * @param {Object} datos - cuerpo del pedido
 * @returns {{ cambios: Object, cambiosSerie: Object }}
 */
export function prepararEdicion(visita, datos = {}) {
    if (!ESTADOS_EDITABLES.includes(visita.estado)) {
        throw new ErrorDeEdicion(`No se puede editar una visita ${visita.estado}`);
    }
    const cambios = camposEditables(datos);
    if (cambios.fecha) cambios.fecha = String(cambios.fecha).slice(0, 10);
    if (cambios.fecha && cambios.fecha !== visita.fecha && visita.estado === 'recordatorio_enviado') {
        cambios.estado = 'programada';
    }
    return { cambios, cambiosSerie: elegir(datos, CAMPOS_DE_SERIE) };
}
