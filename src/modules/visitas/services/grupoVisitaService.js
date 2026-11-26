// src/modules/visitas/services/grupoVisitaService.js
// Grupos de sedes que el cronograma visita siempre el mismo día (ADR 0012).
import { Op } from 'sequelize';
import { GrupoVisita, GrupoVisitaSede, Sede, sequelize } from '../../../models/index.js';
import sedeAsignacionService from '../../sedes/services/sedeAsignacionService.js';
import { validarGrupo, nombrePorDefecto } from './grupoVisitaPolicy.js';
import { distanciaKm } from './cronogramaVisitasPolicy.js';
import { MAX_SEDES_POR_DIA, COORDENADAS_SEDES } from '../config/cronogramaConfig.js';

class ErrorDeGrupo extends Error {
    constructor(errores) {
        super(errores.join('. '));
        this.status = 400;
    }
}

/** Mayor distancia entre dos sedes del grupo (km), si todas tienen ubicación. */
function distanciaMaxima(nombres) {
    const puntos = nombres.map(n => COORDENADAS_SEDES[n]);
    if (puntos.some(p => !p)) return null;
    let max = 0;
    for (const a of puntos) {
        for (const b of puntos) max = Math.max(max, distanciaKm({ lat: a[0], lng: a[1] }, { lat: b[0], lng: b[1] }));
    }
    return Math.round(max * 10) / 10;
}

class GrupoVisitaService {
    /** Grupos con sus sedes, su técnico responsable y la distancia máxima entre ellas. */
    async listar() {
        const grupos = await GrupoVisita.findAll({
            include: [{ model: Sede, as: 'sedes', attributes: ['id', 'nombre_sede'], through: { attributes: [] } }],
            order: [['created_at', 'ASC']]
        });
        const responsables = await sedeAsignacionService.responsablesDeSedes(grupos.flatMap(g => g.sedes.map(s => s.id)));
        return grupos.map(g => ({
            id: g.id,
            nombre: g.nombre,
            tecnico_id: responsables[g.sedes[0]?.id] || null,
            distancia_km: distanciaMaxima(g.sedes.map(s => s.nombre_sede)),
            sedes: g.sedes.map(s => ({ id: s.id, nombre_sede: s.nombre_sede })).sort((a, b) => a.nombre_sede.localeCompare(b.nombre_sede))
        }));
    }

    /** Ids de sede por grupo, para el cronograma: [[sedeId, ...], ...] */
    async gruposParaCronograma() {
        const integrantes = await GrupoVisitaSede.findAll({ attributes: ['grupo_id', 'sede_id'], raw: true });
        const porGrupo = {};
        for (const { grupo_id, sede_id } of integrantes) (porGrupo[grupo_id] ??= []).push(sede_id);
        return Object.values(porGrupo);
    }

    async _validar(sedeIds, grupoId = null) {
        const ids = [...new Set(sedeIds)];
        const [responsablePorSede, sedes, ocupadas] = await Promise.all([
            sedeAsignacionService.responsablesDeSedes(ids),
            Sede.findAll({ where: { id: ids }, attributes: ['id', 'nombre_sede'] }),
            GrupoVisitaSede.findAll({
                where: { sede_id: ids, ...(grupoId ? { grupo_id: { [Op.ne]: grupoId } } : {}) },
                include: [{ model: GrupoVisita, as: 'grupo', attributes: ['nombre'] }]
            })
        ]);
        const nombrePorSede = Object.fromEntries(sedes.map(s => [s.id, s.nombre_sede]));
        const grupoActualPorSede = Object.fromEntries(ocupadas.map(o => [o.sede_id, o.grupo?.nombre || 'otro grupo']));
        const errores = validarGrupo({ sedeIds: ids, maxPorDia: MAX_SEDES_POR_DIA, responsablePorSede, grupoActualPorSede, nombrePorSede });
        if (errores.length > 0) throw new ErrorDeGrupo(errores);
        return { ids, nombrePorSede };
    }

    async crear({ sede_ids, nombre }, usuarioId) {
        const { ids, nombrePorSede } = await this._validar(sede_ids);
        const grupo = await sequelize.transaction(async (transaction) => {
            const g = await GrupoVisita.create({
                nombre: nombre?.trim() || nombrePorDefecto(ids.map(id => nombrePorSede[id])),
                creado_por_id: usuarioId
            }, { transaction });
            await GrupoVisitaSede.bulkCreate(ids.map(sede_id => ({ grupo_id: g.id, sede_id })), { transaction });
            return g;
        });
        return grupo;
    }

    async actualizar(id, { sede_ids, nombre }) {
        const grupo = await GrupoVisita.findByPk(id);
        if (!grupo) throw Object.assign(new Error('Grupo no encontrado'), { status: 404 });
        const { ids, nombrePorSede } = await this._validar(sede_ids, id);
        await sequelize.transaction(async (transaction) => {
            await GrupoVisitaSede.destroy({ where: { grupo_id: id }, transaction });
            await GrupoVisitaSede.bulkCreate(ids.map(sede_id => ({ grupo_id: id, sede_id })), { transaction });
            await grupo.update({ nombre: nombre?.trim() || nombrePorDefecto(ids.map(i => nombrePorSede[i])) }, { transaction });
        });
        return grupo;
    }

    async eliminar(id) {
        const borrados = await GrupoVisita.destroy({ where: { id } });
        if (!borrados) throw Object.assign(new Error('Grupo no encontrado'), { status: 404 });
    }
}

export default new GrupoVisitaService();
