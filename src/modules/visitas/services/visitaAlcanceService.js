// src/modules/visitas/services/visitaAlcanceService.js
import { Op } from 'sequelize';
import { Visita } from '../../../models/index.js';
import sedeAsignacionService from '../../sedes/services/sedeAsignacionService.js';
import { resolverAlcance, visitaDentroDeAlcance } from './visitaAlcancePolicy.js';

/**
 * Resuelve el alcance de visitas del usuario a partir de sus sedes asignadas
 * y lo traduce a condiciones de consulta. La regla vive en visitaAlcancePolicy.
 */
class VisitaAlcanceService {
    async _sedesAsignadas(personalId) {
        const asignaciones = await sedeAsignacionService.obtenerSedesAsignadas(personalId);
        return asignaciones.map(a => a.sede).filter(Boolean);
    }

    async obtenerAlcance(user, { soloMisSedes = false } = {}) {
        const sedes = await this._sedesAsignadas(user.id);
        return resolverAlcance({
            rol: user.role,
            personalId: user.id,
            sedeIds: sedes.map(s => s.id),
            soloMisSedes
        });
    }

    /** Lo que el front necesita para armar filtros y el interruptor "Solo mis sedes". */
    async obtenerMiAlcance(user) {
        const sedes = await this._sedesAsignadas(user.id);
        const alcance = resolverAlcance({ rol: user.role, personalId: user.id, sedeIds: sedes.map(s => s.id) });
        return {
            sedes: sedes
                .map(s => ({ id: s.id, nombre_sede: s.nombre_sede }))
                .sort((a, b) => a.nombre_sede.localeCompare(b.nombre_sede)),
            forzado: !!alcance?.forzado,
            puede_filtrar: !alcance && user.role === 'super_admin' && sedes.length > 0
        };
    }

    /** Condición Sequelize sobre la tabla visitas, o null si no hay restricción. */
    condicionWhere(alcance) {
        if (!alcance) return null;
        return {
            [Op.or]: [
                { sede_id: { [Op.in]: alcance.sedeIds } },
                { tecnico_asignado_id: alcance.tecnicoId }
            ]
        };
    }

    /** Agrega el alcance a un where existente sin pisar sus condiciones. */
    aplicarAWhere(where, alcance) {
        const condicion = this.condicionWhere(alcance);
        if (!condicion) return where;
        return { ...where, [Op.and]: [...(where[Op.and] || []), condicion] };
    }

    /** null si la visita no existe (que responda el flujo normal con 404). */
    async visitaEnAlcance(alcance, visitaId) {
        if (!alcance) return true;
        const visita = await Visita.findByPk(visitaId, { attributes: ['id', 'sede_id', 'tecnico_asignado_id'] });
        if (!visita) return null;
        return visitaDentroDeAlcance(alcance, visita);
    }
}

export default new VisitaAlcanceService();
