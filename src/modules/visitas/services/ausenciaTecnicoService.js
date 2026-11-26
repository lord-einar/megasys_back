// src/modules/visitas/services/ausenciaTecnicoService.js
// Ausencias de técnicos (vacaciones, licencias). Cargar una cancela las visitas
// que el técnico tenía esos días; el cronograma ya no programa en esas fechas.
import { Op } from 'sequelize';
import { AusenciaTecnico, Visita, Personal } from '../../../models/index.js';
import logger from '../../../shared/utils/logger.js';
import visitaService from './visitaService.js';

const ESTADOS_CANCELABLES = ['programada', 'recordatorio_enviado'];

class AusenciaTecnicoService {
    async listar({ desde } = {}) {
        const where = desde ? { fecha_hasta: { [Op.gte]: desde } } : {};
        return AusenciaTecnico.findAll({
            where,
            include: [{ model: Personal, as: 'personal', attributes: ['id', 'nombre', 'apellido'] }],
            order: [['fecha_desde', 'ASC']]
        });
    }

    /**
     * Registra la ausencia y cancela las visitas del técnico en ese rango.
     * La cancelación avisa por mail al responsable de cada sede.
     */
    async crear({ personal_id, fecha_desde, fecha_hasta, motivo }, usuarioId) {
        if (fecha_hasta < fecha_desde) throw new Error('La fecha hasta no puede ser anterior a la fecha desde');
        const tecnico = await Personal.findByPk(personal_id);
        if (!tecnico) throw new Error('El técnico no existe');

        const ausencia = await AusenciaTecnico.create({
            personal_id,
            fecha_desde,
            fecha_hasta,
            motivo: motivo?.trim() || 'Vacaciones',
            creado_por_id: usuarioId
        });

        const visitas = await Visita.findAll({
            where: {
                tecnico_asignado_id: personal_id,
                fecha: { [Op.between]: [fecha_desde, fecha_hasta] },
                estado: { [Op.in]: ESTADOS_CANCELABLES }
            },
            attributes: ['id']
        });

        const canceladas = [];
        for (const { id } of visitas) {
            try {
                await visitaService.cancelar(id, `${ausencia.motivo} del técnico (${fecha_desde} al ${fecha_hasta})`, usuarioId);
                canceladas.push(id);
            } catch (err) {
                logger.error(`No se pudo cancelar la visita ${id} por ausencia:`, err);
            }
        }

        logger.info(`Ausencia ${ausencia.id} de ${personal_id}: ${canceladas.length} visitas canceladas`);
        return { ausencia, visitasCanceladas: canceladas.length };
    }

    /** Borra la ausencia. Las visitas canceladas no se restauran solas. */
    async eliminar(id) {
        const ausencia = await AusenciaTecnico.findByPk(id);
        if (!ausencia) throw new Error('Ausencia no encontrada');
        await ausencia.destroy();
    }
}

export default new AusenciaTecnicoService();
