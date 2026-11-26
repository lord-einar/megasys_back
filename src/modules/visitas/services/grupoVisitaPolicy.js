// src/modules/visitas/services/grupoVisitaPolicy.js
// Reglas de los grupos de sedes del cronograma (ADR 0012). Funciones puras.

/**
 * Valida un grupo antes de grabarlo.
 * @param {Object} p
 * @param {string[]} p.sedeIds - sedes del grupo
 * @param {number} p.maxPorDia - máximo de sedes por día de visita
 * @param {Object<string, string|null>} p.responsablePorSede - sedeId → id del técnico responsable (null si no tiene)
 * @param {Object<string, string>} p.grupoActualPorSede - sedeId → nombre del grupo en el que ya está (sin contar el que se edita)
 * @param {Object<string, string>} p.nombrePorSede - sedeId → nombre, para los mensajes
 * @returns {string[]} errores (vacío si es válido)
 */
export function validarGrupo({ sedeIds, maxPorDia, responsablePorSede = {}, grupoActualPorSede = {}, nombrePorSede = {} }) {
    const errores = [];
    const ids = [...new Set(sedeIds || [])];
    const nombre = (id) => nombrePorSede[id] || id;

    if (ids.length < 2) errores.push('Un grupo necesita al menos 2 sedes');
    if (ids.length > maxPorDia) errores.push(`Un grupo puede tener hasta ${maxPorDia} sedes (las que se visitan en un día)`);

    const inexistentes = ids.filter(id => !(id in responsablePorSede));
    if (inexistentes.length > 0) errores.push(`Sedes inexistentes: ${inexistentes.join(', ')}`);

    const sinResponsable = ids.filter(id => id in responsablePorSede && !responsablePorSede[id]);
    if (sinResponsable.length > 0) errores.push(`Sin técnico responsable: ${sinResponsable.map(nombre).join(', ')}`);

    const tecnicos = new Set(ids.map(id => responsablePorSede[id]).filter(Boolean));
    if (tecnicos.size > 1) errores.push('Las sedes de un grupo tienen que ser del mismo técnico');

    const enOtro = ids.filter(id => grupoActualPorSede[id]);
    if (enOtro.length > 0) {
        errores.push(`Ya están en otro grupo: ${enOtro.map(id => `${nombre(id)} (${grupoActualPorSede[id]})`).join(', ')}`);
    }
    return errores;
}

/** Nombre por defecto de un grupo: sus sedes separadas por " + ". */
export function nombrePorDefecto(nombresSedes) {
    return [...nombresSedes].sort((a, b) => a.localeCompare(b)).join(' + ');
}
