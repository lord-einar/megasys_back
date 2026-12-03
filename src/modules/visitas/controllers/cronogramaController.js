// src/modules/visitas/controllers/cronogramaController.js
import cronogramaVisitasService from '../services/cronogramaVisitasService.js';
import ausenciaTecnicoService from '../services/ausenciaTecnicoService.js';
import grupoVisitaService from '../services/grupoVisitaService.js';
import { success, error } from '../../../shared/utils/response.js';
import logger from '../../../shared/utils/logger.js';

const ERRORES_DE_DATOS = ['inválido', 'anterior', 'no existe', 'no encontrada'];
const status = (err) => err.status || (ERRORES_DE_DATOS.some(t => err.message?.includes(t)) ? 400 : 500);

class CronogramaController {
    async proponer(req, res) {
        try {
            const { desde, hasta } = req.query;
            return success(res, await cronogramaVisitasService.proponer(desde, hasta));
        } catch (err) {
            logger.error('Error armando el cronograma de visitas:', err);
            return error(res, err.message || 'Error al armar el cronograma', status(err));
        }
    }

    async generar(req, res) {
        try {
            const { desde, hasta } = req.body;
            const resultado = await cronogramaVisitasService.generar(desde, hasta, req.user.id, {
                usuarioEmail: req.user.email,
                ipAddress: req.ip,
                userAgent: req.get('user-agent')
            });
            return success(res, resultado, 'Cronograma generado', 201);
        } catch (err) {
            logger.error('Error generando el cronograma de visitas:', err);
            return error(res, err.message || 'Error al generar el cronograma', status(err));
        }
    }

    async limpiar(req, res) {
        try {
            const { desde, hasta } = req.query;
            const resultado = await cronogramaVisitasService.limpiar(desde, hasta, req.user.id, {
                usuarioEmail: req.user.email,
                ipAddress: req.ip,
                userAgent: req.get('user-agent')
            });
            return success(res, resultado, 'Cronograma limpiado');
        } catch (err) {
            logger.error('Error limpiando el cronograma de visitas:', err);
            return error(res, err.message || 'Error al limpiar el cronograma', status(err));
        }
    }

    async listarAusencias(req, res) {
        try {
            return success(res, await ausenciaTecnicoService.listar({ desde: req.query.desde }));
        } catch (err) {
            logger.error('Error listando ausencias:', err);
            return error(res, 'Error al listar las ausencias', 500);
        }
    }

    async crearAusencia(req, res) {
        try {
            const resultado = await ausenciaTecnicoService.crear(req.body, req.user.id);
            return success(res, resultado, 'Ausencia registrada', 201);
        } catch (err) {
            logger.error('Error registrando ausencia:', err);
            return error(res, err.message || 'Error al registrar la ausencia', status(err));
        }
    }

    async eliminarAusencia(req, res) {
        try {
            await ausenciaTecnicoService.eliminar(req.params.id);
            return success(res, null, 'Ausencia eliminada');
        } catch (err) {
            logger.error('Error eliminando ausencia:', err);
            return error(res, err.message || 'Error al eliminar la ausencia', status(err));
        }
    }

    async listarGrupos(req, res) {
        try {
            return success(res, await grupoVisitaService.listar());
        } catch (err) {
            logger.error('Error listando grupos de visita:', err);
            return error(res, 'Error al listar los grupos', 500);
        }
    }

    async crearGrupo(req, res) {
        try {
            const grupo = await grupoVisitaService.crear(req.body, req.user.id);
            return success(res, grupo, 'Grupo creado', 201);
        } catch (err) {
            logger.error('Error creando grupo de visita:', err);
            return error(res, err.message || 'Error al crear el grupo', status(err));
        }
    }

    async actualizarGrupo(req, res) {
        try {
            return success(res, await grupoVisitaService.actualizar(req.params.id, req.body), 'Grupo actualizado');
        } catch (err) {
            logger.error('Error actualizando grupo de visita:', err);
            return error(res, err.message || 'Error al actualizar el grupo', status(err));
        }
    }

    async eliminarGrupo(req, res) {
        try {
            await grupoVisitaService.eliminar(req.params.id);
            return success(res, null, 'Grupo eliminado');
        } catch (err) {
            logger.error('Error eliminando grupo de visita:', err);
            return error(res, err.message || 'Error al eliminar el grupo', status(err));
        }
    }
}

export default new CronogramaController();
