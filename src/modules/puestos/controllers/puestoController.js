// src/modules/puestos/controllers/puestoController.js
import puestoService from '../services/puestoService.js';
import { success, error } from '../../../shared/utils/response.js';
import logger from '../../../shared/utils/logger.js';

const contexto = (req) => ({ usuarioEmail: req.user?.email });

// Envuelve cada acción: respuesta estándar y status del error (400/404 del service, 500 si no)
const accion = (descripcion, fn) => async (req, res) => {
  try {
    const { data, mensaje, status } = await fn(req);
    return success(res, data, mensaje, status);
  } catch (err) {
    logger.error(`Error ${descripcion}:`, err);
    return error(res, err.message, err.statusCode || 500);
  }
};

class PuestoController {
  listar = accion('listando puestos', async (req) => ({
    data: await puestoService.listar({ incluirInactivos: req.query.incluir_inactivos === 'true' })
  }));

  arbol = accion('armando el árbol de puestos', async () => ({ data: await puestoService.arbol() }));

  lookupPersonal = accion('buscando personal para puestos', async (req) => ({
    data: await puestoService.lookupPersonal(req.query)
  }));

  lookupSedes = accion('listando sedes para puestos', async () => ({ data: await puestoService.lookupSedes() }));

  crear = accion('creando puesto', async (req) => ({
    data: await puestoService.crear(req.body, contexto(req)),
    mensaje: 'Puesto creado',
    status: 201
  }));

  actualizar = accion('actualizando puesto', async (req) => ({
    data: await puestoService.actualizar(req.params.id, req.body, contexto(req)),
    mensaje: 'Puesto actualizado'
  }));

  desactivar = accion('dando de baja puesto', async (req) => ({
    data: await puestoService.desactivar(req.params.id, contexto(req)),
    mensaje: 'Puesto dado de baja'
  }));

  asignarPersona = accion('asignando persona a puesto', async (req) => ({
    data: await puestoService.asignarPersona(req.params.personalId, req.body.puesto_id || null, contexto(req)),
    mensaje: req.body.puesto_id ? 'Persona asignada al puesto' : 'Persona quitada del puesto'
  }));
}

export default new PuestoController();
