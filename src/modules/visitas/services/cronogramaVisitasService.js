// src/modules/visitas/services/cronogramaVisitasService.js
// Cronograma de visitas programadas: propuesta (sin grabar) y generación.
// El reparto es de cronogramaVisitasPolicy; acá solo se juntan los datos y se graba.
import { Op } from 'sequelize';
import { Visita, AusenciaTecnico, VisitaSolicitudPrevia } from '../../../models/index.js';
import TransactionWrapper from '../../../shared/utils/transactionWrapper.js';
import logger from '../../../shared/utils/logger.js';
import sedeAsignacionService from '../../sedes/services/sedeAsignacionService.js';
import { generarCronograma, fechasDeAusencias, diasDeCampo, visitasALimpiar } from './cronogramaVisitasPolicy.js';
import { fechaArgentina } from '../../../shared/utils/fechas.js';
import grupoVisitaService from './grupoVisitaService.js';
import {
    DIAS_DE_CAMPO_POR_EMAIL,
    DIAS_DE_CAMPO_POR_DEFECTO,
    FERIADOS,
    UMBRAL_SEDE_ALEJADA_KM,
    MAX_SEDES_POR_DIA,
    MOTIVO_CRONOGRAMA,
    COORDENADAS_SEDES,
    DIAS_DE_CAMPO_EXTRA_POR_EMAIL
} from '../config/cronogramaConfig.js';

const ESTADOS_VIGENTES = ['programada', 'recordatorio_enviado', 'realizada'];

class CronogramaVisitasService {
    /** Técnicos responsables de sedes, con sus días de campo. */
    async listarTecnicos() {
        const responsables = await sedeAsignacionService.listarResponsables();
        return responsables.map(t => ({
            ...t,
            diasSemana: DIAS_DE_CAMPO_POR_EMAIL[t.email?.toLowerCase()] || DIAS_DE_CAMPO_POR_DEFECTO,
            diasExtra: (DIAS_DE_CAMPO_EXTRA_POR_EMAIL[t.email?.toLowerCase()] || []).flatMap(periodo => diasDeCampo(periodo))
        }));
    }

    /**
     * Propuesta de cronograma para el rango, sin grabar nada.
     * @returns {{ desde, hasta, feriados, tecnicos, visitas, avisos }}
     */
    async proponer(desde, hasta) {
        const tecnicos = await this.listarTecnicos();

        const ausencias = await AusenciaTecnico.findAll({
            where: { fecha_desde: { [Op.lte]: hasta }, fecha_hasta: { [Op.gte]: desde } },
            attributes: ['personal_id', 'fecha_desde', 'fecha_hasta'],
            raw: true
        });
        // Meses completos: una visita del mes anterior a `desde` también cuenta
        const inicioMes = `${desde.slice(0, 7)}-01`;
        const [anio, mes] = hasta.slice(0, 7).split('-').map(Number);
        const finMes = new Date(Date.UTC(anio, mes, 0)).toISOString().slice(0, 10);
        const existentes = await Visita.findAll({
            where: { fecha: { [Op.between]: [inicioMes, finMes] }, estado: { [Op.in]: ESTADOS_VIGENTES } },
            attributes: ['sede_id', 'fecha'],
            raw: true
        });

        const grupos = await grupoVisitaService.gruposParaCronograma();

        const entrada = tecnicos.map(t => ({
            id: t.id,
            nombre: `${t.nombre} ${t.apellido}`,
            diasSemana: t.diasSemana,
            diasExtra: t.diasExtra,
            ausencias: fechasDeAusencias(ausencias.filter(a => a.personal_id === t.id)),
            grupos,
            sedes: t.sedes.map(s => {
                const coordenadas = COORDENADAS_SEDES[s.nombre_sede];
                return { id: s.id, nombre: s.nombre_sede, lat: coordenadas?.[0], lng: coordenadas?.[1] };
            })
        }));

        const { visitas, avisos } = generarCronograma({
            tecnicos: entrada,
            desde,
            hasta,
            feriados: FERIADOS,
            existentes,
            umbralKm: UMBRAL_SEDE_ALEJADA_KM,
            maxPorDia: MAX_SEDES_POR_DIA
        });

        return {
            desde,
            hasta,
            limpiables: (await this.limpiables(desde, hasta)).length,
            feriados: FERIADOS.filter(f => f >= desde && f <= hasta),
            tecnicos: tecnicos.map(t => ({
                id: t.id, nombre: t.nombre, apellido: t.apellido, diasSemana: t.diasSemana,
                sedes: t.sedes.map(s => ({ id: s.id, nombre_sede: s.nombre_sede }))
            })),
            visitas,
            avisos
        };
    }

    /**
     * Graba como visitas programadas la propuesta del rango. Se recalcula acá
     * (no se confía en lo que mande el front) y no repite sedes ya visitadas.
     */
    async generar(desde, hasta, usuarioId, options = {}) {
        const { usuarioEmail = null, ipAddress = null, userAgent = null } = options;
        const { visitas, avisos } = await this.proponer(desde, hasta);

        const result = await TransactionWrapper.execute({
            operation: async (transaction) => {
                if (visitas.length === 0) return 0;
                await Visita.bulkCreate(visitas.map(v => ({
                    sede_id: v.sede_id,
                    tecnico_asignado_id: v.tecnico_id,
                    fecha: v.fecha,
                    tipo: 'programada',
                    estado: 'programada',
                    motivo: MOTIVO_CRONOGRAMA,
                    es_recurrente: false,
                    creado_por_id: usuarioId
                })), { transaction, individualHooks: true });
                return visitas.length;
            },
            usuarioEmail: usuarioEmail || 'sistema@megatlon.com.ar',
            usuarioId,
            modulo: 'visitas',
            accion: 'generar_cronograma',
            recurso: 'Visita',
            descripcion: `Generó el cronograma de visitas del ${desde} al ${hasta}: ${visitas.length} visitas`,
            ipAddress,
            userAgent
        });

        logger.info(`Cronograma de visitas ${desde} → ${hasta}: ${visitas.length} visitas creadas por ${usuarioId}`);
        return { creadas: result.data, avisos };
    }

    /** Visitas del cronograma del rango que se pueden borrar (ver visitasALimpiar). */
    async limpiables(desde, hasta) {
        const visitas = await Visita.findAll({
            where: { fecha: { [Op.between]: [desde, hasta] }, motivo: MOTIVO_CRONOGRAMA, estado: 'programada' },
            attributes: ['id', 'fecha', 'tipo', 'estado', 'motivo', 'es_recurrente'],
            raw: true
        });
        const candidatas = visitasALimpiar(visitas, { desde, hasta, hoy: fechaArgentina(), motivo: MOTIVO_CRONOGRAMA });
        // Si la sede ya cargó pedidos para la visita, se queda (borrarla los borraría en cascada)
        const conPedidos = new Set((await VisitaSolicitudPrevia.findAll({
            where: { visita_id: { [Op.in]: candidatas.map(v => v.id) } },
            attributes: ['visita_id'],
            raw: true
        })).map(p => p.visita_id));
        return candidatas.filter(v => !conPedidos.has(v.id));
    }

    /**
     * Borra las visitas generadas por el cronograma en el rango que todavía no
     * avisaron a la sede, para poder volver a generarlo. No manda mails.
     */
    async limpiar(desde, hasta, usuarioId, options = {}) {
        const { usuarioEmail = null, ipAddress = null, userAgent = null } = options;
        const ids = (await this.limpiables(desde, hasta)).map(v => v.id);

        const result = await TransactionWrapper.execute({
            operation: async (transaction) => {
                if (ids.length === 0) return 0;
                return Visita.destroy({ where: { id: { [Op.in]: ids }, estado: 'programada' }, transaction });
            },
            usuarioEmail: usuarioEmail || 'sistema@megatlon.com.ar',
            usuarioId,
            modulo: 'visitas',
            accion: 'limpiar_cronograma',
            recurso: 'Visita',
            descripcion: `Borró las visitas del cronograma del ${desde} al ${hasta}: ${ids.length} visitas`,
            ipAddress,
            userAgent
        });

        logger.info(`Cronograma de visitas ${desde} → ${hasta}: ${result.data} visitas borradas por ${usuarioId}`);
        return { borradas: result.data };
    }
}

export default new CronogramaVisitasService();
