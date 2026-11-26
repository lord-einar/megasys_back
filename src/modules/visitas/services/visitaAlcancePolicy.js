// src/modules/visitas/services/visitaAlcancePolicy.js
/**
 * Qué visitas puede ver y operar cada usuario según las sedes de las que es
 * responsable (tabla sede_asignaciones). Funciones puras, sin Express ni Sequelize.
 *
 * Alcance = null (sin restricción) o { sedeIds, tecnicoId, forzado }:
 * el usuario ve las visitas de sus sedes más las asignadas a su nombre en otras
 * sedes (coberturas).
 *
 * - super_admin: ve todo. Si tiene sedes asignadas puede pedir "solo mis sedes".
 * - helpdesk sin sedes asignadas: ve todo.
 * - cualquier otro caso (support, o cualquiera con sedes asignadas): restringido.
 */

export function resolverAlcance({ rol, personalId, sedeIds = [], soloMisSedes = false }) {
    const sedes = [...new Set(sedeIds)];

    if (rol === 'super_admin') {
        if (soloMisSedes && sedes.length > 0) {
            return { sedeIds: sedes, tecnicoId: personalId, forzado: false };
        }
        return null;
    }

    if (rol === 'helpdesk' && sedes.length === 0) return null;

    return { sedeIds: sedes, tecnicoId: personalId, forzado: true };
}

/** La visita cae dentro del alcance: es de una sede propia o está asignada al usuario. */
export function visitaDentroDeAlcance(alcance, { sede_id, tecnico_asignado_id }) {
    if (!alcance) return true;
    return alcance.sedeIds.includes(sede_id) || tecnico_asignado_id === alcance.tecnicoId;
}

/** Crear una visita o moverla a otra sede: solo en sedes propias. */
export function puedeOperarEnSede(alcance, sedeId) {
    if (!alcance) return true;
    return alcance.sedeIds.includes(sedeId);
}
