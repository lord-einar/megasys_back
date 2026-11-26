// src/modules/visitas/middleware/alcanceVisitas.js
import visitaAlcanceService from '../services/visitaAlcanceService.js';
import { puedeOperarEnSede } from '../services/visitaAlcancePolicy.js';
import { error } from '../../../shared/utils/response.js';
import logger from '../../../shared/utils/logger.js';

/**
 * Carga req.alcanceVisitas. Va después de requireRole (que deja req.user.role).
 * Con { permitirFiltro: true } respeta ?solo_mis_sedes=true (lecturas de listado);
 * sin él solo aplica la restricción obligatoria (detalle y acciones).
 */
export const cargarAlcanceVisitas = ({ permitirFiltro = false } = {}) => async (req, res, next) => {
    try {
        req.alcanceVisitas = await visitaAlcanceService.obtenerAlcance(req.user, {
            soloMisSedes: permitirFiltro && req.query.solo_mis_sedes === 'true'
        });
        next();
    } catch (err) {
        logger.error('Error resolviendo alcance de visitas:', err);
        return error(res, 'Error al verificar las sedes asignadas', 500);
    }
};

/** La visita de :id tiene que ser de una sede propia o estar asignada al usuario. */
export const exigirVisitaEnAlcance = async (req, res, next) => {
    try {
        const enAlcance = await visitaAlcanceService.visitaEnAlcance(req.alcanceVisitas, req.params.id);
        if (enAlcance === false) {
            return error(res, 'La visita no corresponde a tus sedes asignadas', 403);
        }
        next();
    } catch (err) {
        logger.error('Error verificando alcance de la visita:', err);
        return error(res, 'Error al verificar las sedes asignadas', 500);
    }
};

/** Si el body trae sede_id (crear o mover una visita), tiene que ser una sede propia. */
export const exigirSedeEnAlcance = (req, res, next) => {
    const { sede_id } = req.body;
    if (sede_id && !puedeOperarEnSede(req.alcanceVisitas, sede_id)) {
        return error(res, 'Solo podés programar visitas en tus sedes asignadas', 403);
    }
    next();
};
