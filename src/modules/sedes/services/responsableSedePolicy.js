// src/modules/sedes/services/responsableSedePolicy.js
// Quién puede ser técnico responsable de una sede (sede_asignaciones, ADR 0011).
// Espejada en megasys_front/src/utils/responsableSedePolicy.js.

// Roles (puesto en Personal) de los técnicos que visitan sedes.
export const ROLES_TECNICOS = ['Tecnico sede', 'Sistemas', 'Soporte Técnico'];

const normalizar = (texto) => (texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

/** true si el rol es de técnico (sin distinguir mayúsculas ni tildes). */
export function esRolTecnico(nombreRol) {
    const rol = normalizar(nombreRol);
    return rol !== '' && ROLES_TECNICOS.some(r => normalizar(r) === rol);
}
