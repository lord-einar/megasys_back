import { Visita, VisitaInforme, VisitaProblemaResuelto, CategoriaProblema, Sede, Personal, sequelize } from '../../../models/index.js';
import { Op } from 'sequelize';
import logger from '../../../shared/utils/logger.js';
import visitaAlcanceService from './visitaAlcanceService.js';

class VisitaReportService {
    /**
     * Construir cláusula WHERE basada en filtros
     */
    _construirFiltros(filtros = {}) {
        const where = {};
        const hoy = new Date();
        hoy.setHours(23, 59, 59, 999); // Fin del día de hoy

        // Filtros de fecha
        if (filtros.fecha_desde && filtros.fecha_hasta) {
            where.fecha = {
                [Op.between]: [filtros.fecha_desde, filtros.fecha_hasta]
            };
        } else if (filtros.fecha_desde) {
            where.fecha = {
                [Op.gte]: filtros.fecha_desde,
                [Op.lte]: hoy // No incluir visitas futuras
            };
        } else if (filtros.fecha_hasta) {
            where.fecha = { [Op.lte]: filtros.fecha_hasta };
        } else {
            // Por defecto, excluir visitas programadas a futuro
            where.fecha = { [Op.lte]: hoy };
        }

        if (filtros.tecnico_ids && filtros.tecnico_ids.length > 0) {
            where.tecnico_asignado_id = { [Op.in]: filtros.tecnico_ids };
        }

        if (filtros.sede_ids && filtros.sede_ids.length > 0) {
            where.sede_id = { [Op.in]: filtros.sede_ids };
        }

        // Manejo de estado: si se especifica un estado, usarlo; sino excluir canceladas
        if (filtros.estado && filtros.estado.trim() !== '') {
            where.estado = filtros.estado;
        } else if (!filtros.incluir_canceladas) {
            // Por defecto, excluir visitas canceladas
            where.estado = { [Op.ne]: 'cancelada' };
        }

        if (filtros.tipo && filtros.tipo.trim() !== '') {
            where.tipo = filtros.tipo;
        }

        // Sedes asignadas del usuario (visitaAlcancePolicy)
        return visitaAlcanceService.aplicarAWhere(where, filtros.alcance);
    }

    /**
     * Obtener estadísticas generales
     */
    async obtenerEstadisticasGenerales(filtros = {}) {
        try {
            const where = this._construirFiltros(filtros);

            // Include común para excluir sedes de prueba
            const includeSede = [{
                model: Sede,
                as: 'sedePrincipal',
                where: { es_prueba: false },
                attributes: [],
                required: true
            }];

            // Total de visitas (excluir sedes de prueba)
            const totalVisitas = await Visita.count({
                where,
                include: includeSede
            });

            // Visitas realizadas (excluir sedes de prueba)
            const visitasRealizadas = await Visita.count({
                where: { ...where, estado: 'realizada' },
                include: includeSede
            });

            // Total de problemas resueltos (excluir sedes de prueba)
            const problemasResueltos = await VisitaProblemaResuelto.count({
                include: [{
                    model: VisitaInforme,
                    as: 'informe',
                    required: true,
                    include: [{
                        model: Visita,
                        as: 'visita',
                        where,
                        required: true,
                        include: [{
                            model: Sede,
                            as: 'sedePrincipal',
                            where: { es_prueba: false },
                            attributes: [],
                            required: true
                        }]
                    }]
                }]
            });

            // Total de casos cerrados: misma fuente y filtros que la lista detallada
            // (antes contaba informes con al menos un caso escrito a mano, sin
            // filtros de técnico/sede y sin los casos cerrados desde el CRM).
            const totalCasos = (await this.obtenerListaCasosCerrados(filtros)).length;

            // Promedio de problemas por visita
            const promedioProblemas = visitasRealizadas > 0
                ? (problemasResueltos / visitasRealizadas).toFixed(2)
                : 0;

            // Visitas con comentarios de sede (excluir sedes de prueba)
            const visitasConComentarios = await VisitaInforme.count({
                where: {
                    comentarios_responsable_sede: { [Op.ne]: null }
                },
                include: [{
                    model: Visita,
                    as: 'visita',
                    where,
                    required: true,
                    include: [{
                        model: Sede,
                        as: 'sedePrincipal',
                        where: { es_prueba: false },
                        attributes: [],
                        required: true
                    }]
                }]
            });

            return {
                totalVisitas,
                visitasRealizadas,
                problemasResueltos,
                totalCasos,
                promedioProblemas: parseFloat(promedioProblemas),
                visitasConComentarios,
                tasaComentarios: visitasRealizadas > 0
                    ? ((visitasConComentarios / visitasRealizadas) * 100).toFixed(1)
                    : 0
            };
        } catch (error) {
            logger.error('Error obteniendo estadísticas generales:', error);
            throw error;
        }
    }

    /**
     * Obtener distribución de visitas por sede (incluye sedes con 0 visitas)
     * Usa LEFT JOIN desde sedes para mostrar todas, aunque no tengan visitas.
     * Los filtros van en la cláusula ON del JOIN para que las sedes sin visitas
     * matching sigan apareciendo con count=0.
     */
    async obtenerDistribucionPorSede(filtros = {}) {
        try {
            const hoy = new Date();
            hoy.setHours(23, 59, 59, 999);

            const joinConditions = ['v.sede_id = s.id', 'v.fecha <= :hoy'];
            const replacements = { hoy };

            if (filtros.fecha_desde) {
                joinConditions.push('v.fecha >= :fecha_desde');
                replacements.fecha_desde = filtros.fecha_desde;
            }
            if (filtros.fecha_hasta) {
                joinConditions.push('v.fecha <= :fecha_hasta');
                replacements.fecha_hasta = filtros.fecha_hasta;
            }
            if (filtros.tecnico_ids) {
                joinConditions.push('v.tecnico_asignado_id::text = :tecnico_id');
                replacements.tecnico_id = Array.isArray(filtros.tecnico_ids)
                    ? filtros.tecnico_ids[0] : filtros.tecnico_ids;
            }
            if (filtros.tipo) {
                joinConditions.push('v.tipo = :tipo');
                replacements.tipo = filtros.tipo;
            }
            if (filtros.estado) {
                joinConditions.push('v.estado = :estado');
                replacements.estado = filtros.estado;
            } else {
                joinConditions.push("v.estado != 'cancelada'");
            }

            const whereConditions = [
                's.es_prueba = false',
                // Excluir sedes no cubiertas por el equipo técnico local
                "s.provincia NOT IN ('Córdoba', 'Neuquén')",
                "s.localidad NOT IN ('Rosario')",
                "s.pais != 'Uruguay'",
                "s.nombre_sede NOT IN ('Central', 'Depósito')"
            ];
            // Alcance por sedes asignadas: sus sedes (aunque tengan 0 visitas) más
            // las sedes ajenas donde tiene visitas asignadas a su nombre.
            if (filtros.alcance) {
                const sedesPropias = filtros.alcance.sedeIds.length > 0 ? 's.id IN (:alcance_sedes)' : 'FALSE';
                const visitasPropias = filtros.alcance.sedeIds.length > 0
                    ? '(v.sede_id IN (:alcance_sedes) OR v.tecnico_asignado_id = :alcance_tecnico)'
                    : 'v.tecnico_asignado_id = :alcance_tecnico';
                joinConditions.push(visitasPropias);
                whereConditions.push(`(${sedesPropias} OR v.id IS NOT NULL)`);
                replacements.alcance_sedes = filtros.alcance.sedeIds;
                replacements.alcance_tecnico = filtros.alcance.tecnicoId;
            }
            if (filtros.sede_ids) {
                whereConditions.push('s.id::text = :sede_id_filter');
                replacements.sede_id_filter = Array.isArray(filtros.sede_ids)
                    ? filtros.sede_ids[0] : filtros.sede_ids;
            }

            const sql = `
                SELECT
                    s.id   AS sede_id,
                    s.nombre_sede,
                    COUNT(v.id) AS count
                FROM sedes s
                LEFT JOIN visitas v ON (${joinConditions.join(' AND ')})
                WHERE ${whereConditions.join(' AND ')}
                GROUP BY s.id, s.nombre_sede
                ORDER BY COUNT(v.id) DESC, s.nombre_sede ASC
            `;

            const resultado = await sequelize.query(sql, {
                replacements,
                type: sequelize.QueryTypes.SELECT
            });

            return resultado.map(r => ({
                name: r.nombre_sede,
                value: parseInt(r.count),
                sede_id: r.sede_id
            }));
        } catch (error) {
            logger.error('Error obteniendo distribución por sede:', error);
            throw error;
        }
    }

    /**
     * Obtener distribución de visitas por técnico (excluir sedes de prueba)
     */
    async obtenerDistribucionPorTecnico(filtros = {}) {
        try {
            const where = this._construirFiltros(filtros);

            const resultado = await Visita.findAll({
                attributes: [
                    [sequelize.fn('COUNT', sequelize.col('Visita.id')), 'count']
                ],
                where,
                include: [
                    {
                        model: Personal,
                        as: 'tecnicoAsignado',
                        attributes: ['id', 'nombre', 'apellido']
                    },
                    {
                        model: Sede,
                        as: 'sedePrincipal',
                        attributes: [],
                        where: { es_prueba: false },
                        required: true
                    }
                ],
                group: ['tecnicoAsignado.id', 'tecnicoAsignado.nombre', 'tecnicoAsignado.apellido'],
                order: [[sequelize.fn('COUNT', sequelize.col('Visita.id')), 'DESC']],
                raw: true
            });

            return resultado.map(r => ({
                name: `${r['tecnicoAsignado.nombre']} ${r['tecnicoAsignado.apellido']}`,
                value: parseInt(r.count),
                tecnico_id: r['tecnicoAsignado.id']
            }));
        } catch (error) {
            logger.error('Error obteniendo distribución por técnico:', error);
            throw error;
        }
    }

    /**
     * Obtener distribución de problemas por categoría (excluir sedes de prueba)
     */
    async obtenerProblemasPorCategoria(filtros = {}) {
        try {
            const where = this._construirFiltros(filtros);

            const resultado = await VisitaProblemaResuelto.findAll({
                attributes: [
                    'categoria_id',
                    [sequelize.fn('COUNT', sequelize.col('VisitaProblemaResuelto.id')), 'count']
                ],
                include: [
                    {
                        model: CategoriaProblema,
                        as: 'categoriaProblema',
                        attributes: ['id', 'nombre', 'codigo', 'color']
                    },
                    {
                        model: VisitaInforme,
                        as: 'informe',
                        attributes: [],
                        required: true,
                        include: [{
                            model: Visita,
                            as: 'visita',
                            attributes: [],
                            where,
                            required: true,
                            include: [{
                                model: Sede,
                                as: 'sedePrincipal',
                                attributes: [],
                                where: { es_prueba: false },
                                required: true
                            }]
                        }]
                    }
                ],
                group: ['categoria_id', 'categoriaProblema.id', 'categoriaProblema.nombre', 'categoriaProblema.codigo', 'categoriaProblema.color'],
                order: [[sequelize.fn('COUNT', sequelize.col('VisitaProblemaResuelto.id')), 'DESC']],
                raw: true
            });

            return resultado.map(r => ({
                name: r['categoriaProblema.nombre'] || 'Sin categoría',
                value: parseInt(r.count),
                categoria_id: r.categoria_id,
                codigo: r['categoriaProblema.codigo'],
                color: r['categoriaProblema.color']
            }));
        } catch (error) {
            logger.error('Error obteniendo problemas por categoría:', error);
            throw error;
        }
    }

    /**
     * Obtener detalle de problemas causados por usuario (fecha, sede, descripcion)
     */
    async obtenerProblemasUsuarioDetalle(filtros = {}) {
        try {
            const where = this._construirFiltros(filtros);

            const visitas = await Visita.findAll({
                where,
                attributes: ['id', 'fecha'],
                include: [
                    {
                        model: VisitaInforme,
                        as: 'informe',
                        required: true,
                        attributes: ['id'],
                        include: [{
                            model: VisitaProblemaResuelto,
                            as: 'problemasResueltos',
                            required: true,
                            where: { causado_por_usuario: true },
                            attributes: ['descripcion']
                        }]
                    },
                    {
                        model: Sede,
                        as: 'sedePrincipal',
                        where: { es_prueba: false },
                        attributes: ['nombre_sede'],
                        required: true
                    },
                    {
                        model: Personal,
                        as: 'tecnicoAsignado',
                        attributes: ['nombre', 'apellido']
                    }
                ],
                order: [['fecha', 'DESC']]
            });

            const resultado = [];
            visitas.forEach(v => {
                const plain = v.toJSON();
                (plain.informe?.problemasResueltos || []).forEach(p => {
                    resultado.push({
                        descripcion: p.descripcion,
                        fecha: plain.fecha,
                        sede: plain.sedePrincipal?.nombre_sede || 'Sin sede',
                        tecnico: plain.tecnicoAsignado
                            ? `${plain.tecnicoAsignado.nombre} ${plain.tecnicoAsignado.apellido}`
                            : 'No asignado'
                    });
                });
            });
            return resultado;
        } catch (error) {
            logger.error('Error obteniendo detalle de problemas de usuario:', error);
            throw error;
        }
    }

    /**
     * Obtener distribución de problemas causados por usuario (excluir sedes de prueba)
     */
    async obtenerProblemasUsuario(filtros = {}) {
        try {
            const where = this._construirFiltros(filtros);

            const resultado = await VisitaProblemaResuelto.findAll({
                attributes: [
                    'causado_por_usuario',
                    [sequelize.fn('COUNT', sequelize.col('VisitaProblemaResuelto.id')), 'count']
                ],
                include: [{
                    model: VisitaInforme,
                    as: 'informe',
                    attributes: [],
                    required: true,
                    include: [{
                        model: Visita,
                        as: 'visita',
                        attributes: [],
                        where,
                        required: true,
                        include: [{
                            model: Sede,
                            as: 'sedePrincipal',
                            attributes: [],
                            where: { es_prueba: false },
                            required: true
                        }]
                    }]
                }],
                group: ['causado_por_usuario'],
                raw: true
            });

            return resultado.map(r => ({
                name: r.causado_por_usuario ? 'Causado por Usuario' : 'Otros',
                value: parseInt(r.count),
                causado_por_usuario: r.causado_por_usuario
            }));
        } catch (error) {
            logger.error('Error obteniendo problemas de usuario:', error);
            throw error;
        }
    }

    /**
     * Obtener distribución por estado (excluir sedes de prueba)
     */
    async obtenerDistribucionEstados(filtros = {}) {
        try {
            const where = this._construirFiltros(filtros);

            const resultado = await Visita.findAll({
                attributes: [
                    'estado',
                    [sequelize.fn('COUNT', sequelize.col('Visita.id')), 'count']
                ],
                where,
                include: [{
                    model: Sede,
                    as: 'sedePrincipal',
                    attributes: [],
                    where: { es_prueba: false },
                    required: true
                }],
                group: ['estado'],
                order: [[sequelize.fn('COUNT', sequelize.col('Visita.id')), 'DESC']],
                raw: true
            });

            const estadoLabels = {
                'programada': 'Programada',
                'realizada': 'Realizada',
                'cancelada': 'Cancelada'
            };

            return resultado.map(r => ({
                name: estadoLabels[r.estado] || r.estado,
                value: parseInt(r.count),
                estado: r.estado
            }));
        } catch (error) {
            logger.error('Error obteniendo distribución de estados:', error);
            throw error;
        }
    }

    /**
     * Obtener distribución por tipo (excluir sedes de prueba)
     */
    async obtenerDistribucionTipos(filtros = {}) {
        try {
            const where = this._construirFiltros(filtros);

            const resultado = await Visita.findAll({
                attributes: [
                    'tipo',
                    [sequelize.fn('COUNT', sequelize.col('Visita.id')), 'count']
                ],
                where,
                include: [{
                    model: Sede,
                    as: 'sedePrincipal',
                    attributes: [],
                    where: { es_prueba: false },
                    required: true
                }],
                group: ['tipo'],
                order: [[sequelize.fn('COUNT', sequelize.col('Visita.id')), 'DESC']],
                raw: true
            });

            return resultado.map(r => ({
                name: r.tipo.charAt(0).toUpperCase() + r.tipo.slice(1),
                value: parseInt(r.count),
                tipo: r.tipo
            }));
        } catch (error) {
            logger.error('Error obteniendo distribución de tipos:', error);
            throw error;
        }
    }

    /**
     * Obtener lista detallada de casos cerrados (excluir sedes de prueba)
     */
    async obtenerListaCasosCerrados(filtros = {}) {
        try {
            const where = this._construirFiltros(filtros);

            const limite = parseInt(filtros.limit) || 2000;
            const visitas = await Visita.findAll({
                where,
                limit: limite,
                include: [
                    {
                        model: VisitaInforme,
                        as: 'informe',
                        required: true,
                        // Casos escritos a mano o tareas del CRM marcadas como realizadas
                        where: sequelize.literal(
                            `(jsonb_array_length(COALESCE("informe"."casos_resueltos", '[]'::jsonb)) > 0
                              OR COALESCE("informe"."casos_crm_estado", '[]'::jsonb) @> '[{"estado": "realizado"}]'::jsonb)`
                        )
                    },
                    {
                        model: Personal,
                        as: 'tecnicoAsignado',
                        attributes: ['id', 'nombre', 'apellido']
                    },
                    {
                        model: Sede,
                        as: 'sedePrincipal',
                        attributes: ['id', 'nombre_sede'],
                        where: { es_prueba: false },
                        required: true
                    }
                ],
                order: [['fecha', 'DESC']]
            });

            // Aplanar los casos de cada visita. Un caso cuenta una vez por visita
            // aunque esté escrito a mano y también cerrado desde el CRM, o tenga
            // varias tareas realizadas.
            const casos = [];
            visitas.forEach(visita => {
                const porCaso = new Map();
                for (const caso of visita.informe?.casos_resueltos || []) {
                    const clave = String(caso).trim().toUpperCase();
                    if (clave && !porCaso.has(clave)) porCaso.set(clave, { caso: String(caso).trim(), origen: 'manual' });
                }
                for (const tarea of visita.informe?.casos_crm_estado || []) {
                    if (tarea?.estado !== 'realizado' || !tarea.numeroCaso) continue;
                    const clave = String(tarea.numeroCaso).trim().toUpperCase();
                    const previo = porCaso.get(clave);
                    if (previo) previo.origen = 'crm';
                    else porCaso.set(clave, { caso: String(tarea.numeroCaso).trim(), origen: 'crm', titulo: tarea.titulo || null });
                }
                porCaso.forEach(({ caso, origen, titulo }) => {
                    casos.push({
                        caso,
                        origen,
                        titulo: titulo || null,
                        fecha_visita: visita.fecha,
                        tecnico: visita.tecnicoAsignado ?
                            `${visita.tecnicoAsignado.nombre} ${visita.tecnicoAsignado.apellido}` :
                            'No asignado',
                        tecnico_id: visita.tecnicoAsignado?.id,
                        sede: visita.sedePrincipal?.nombre_sede || 'Sin sede',
                        sede_id: visita.sedePrincipal?.id,
                        visita_id: visita.id
                    });
                });
            });

            return casos;
        } catch (error) {
            logger.error('Error obteniendo lista de casos cerrados:', error);
            throw error;
        }
    }

    /**
     * Obtener lista de visitas con detalles (excluir sedes de prueba)
     */
    async obtenerListaVisitas(filtros = {}) {
        try {
            const where = this._construirFiltros(filtros);

            const limite = parseInt(filtros.limit) || 2000;
            const visitas = await Visita.findAll({
                where,
                limit: limite,
                include: [
                    {
                        model: Sede,
                        as: 'sedePrincipal',
                        attributes: ['id', 'nombre_sede'],
                        where: { es_prueba: false },
                        required: true
                    },
                    {
                        model: Personal,
                        as: 'tecnicoAsignado',
                        attributes: ['id', 'nombre', 'apellido']
                    },
                    {
                        model: VisitaInforme,
                        as: 'informe',
                        attributes: ['id', 'fecha_realizacion']
                    }
                ],
                order: [['fecha', 'DESC']]
            });

            return visitas.map(v => ({
                id: v.id,
                fecha: v.fecha,
                tipo: v.tipo,
                estado: v.estado,
                sede: v.sedePrincipal?.nombre_sede || 'Sin sede',
                sede_id: v.sedePrincipal?.id,
                tecnico: v.tecnicoAsignado
                    ? `${v.tecnicoAsignado.nombre} ${v.tecnicoAsignado.apellido}`
                    : 'No asignado',
                tecnico_id: v.tecnicoAsignado?.id,
                tiene_informe: !!v.informe,
                fecha_informe: v.informe?.fecha_realizacion
            }));
        } catch (error) {
            logger.error('Error obteniendo lista de visitas:', error);
            throw error;
        }
    }

    /**
     * Obtener todas las estadísticas para el dashboard
     */
    async obtenerDashboard(filtros = {}) {
        try {
            const [
                estadisticasGenerales,
                distribucionSedes,
                distribucionTecnicos,
                problemasCategorias,
                problemasUsuario,
                problemasUsuarioDetalle,
                distribucionEstados,
                distribucionTipos,
                listaCasos,
                listaVisitas
            ] = await Promise.all([
                this.obtenerEstadisticasGenerales(filtros),
                this.obtenerDistribucionPorSede(filtros),
                this.obtenerDistribucionPorTecnico(filtros),
                this.obtenerProblemasPorCategoria(filtros),
                this.obtenerProblemasUsuario(filtros),
                this.obtenerProblemasUsuarioDetalle(filtros),
                this.obtenerDistribucionEstados(filtros),
                this.obtenerDistribucionTipos(filtros),
                this.obtenerListaCasosCerrados(filtros),
                this.obtenerListaVisitas(filtros)
            ]);

            // Agregar casos cerrados por sede a partir de la lista ya filtrada
            const casosPorSedeMap = {};
            listaCasos.forEach(caso => {
                const nombre = caso.sede || 'Sin sede';
                casosPorSedeMap[nombre] = (casosPorSedeMap[nombre] || 0) + 1;
            });
            const casosPorSede = Object.entries(casosPorSedeMap)
                .map(([name, value]) => ({ name, value }))
                .sort((a, b) => b.value - a.value);

            return {
                metricas: estadisticasGenerales,
                graficos: {
                    sedes: distribucionSedes,
                    tecnicos: distribucionTecnicos,
                    categorias: problemasCategorias,
                    problemasUsuario,
                    problemasUsuarioDetalle,
                    estados: distribucionEstados,
                    tipos: distribucionTipos,
                    casosPorSede
                },
                casos: listaCasos,
                visitas: listaVisitas
            };
        } catch (error) {
            logger.error('Error obteniendo dashboard completo:', error);
            throw error;
        }
    }
}

export default new VisitaReportService();
