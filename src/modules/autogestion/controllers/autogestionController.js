// src/modules/autogestion/controllers/autogestionController.js
import autogestionAuthService from '../services/autogestionAuthService.js';
import { urlAutogestion } from '../services/urls.js';
import authResponseFormatter from '../../auth/services/authResponseFormatter.js';
import puestoService from '../../puestos/services/puestoService.js';
import asignacionInventarioService from '../../asignaciones/services/asignacionInventarioService.js';
import { Personal, Puesto, Sede } from '../../../models/index.js';
import { success, error } from '../../../shared/utils/response.js';
import logger from '../../../shared/utils/logger.js';


const redirigir = (res, url, mensaje) =>
  res.send(authResponseFormatter.generateRedirectHtml('Autogestión de equipos', url, mensaje));

class AutogestionController {
  login = async (req, res) => {
    try {
      return success(res, { authUrl: await autogestionAuthService.generarUrlLogin() });
    } catch (err) {
      logger.error('Error generando URL de login de autogestión:', err);
      return error(res, 'No se pudo iniciar el ingreso con Microsoft', 500);
    }
  };

  /**
   * Vuelta de Microsoft (llega por /api/auth/callback con state=autogestion).
   * El token viaja en el fragmento (#), que el navegador no manda a ningún servidor.
   */
  callback = async (req, res) => {
    const { code, error: authError, error_description: descripcion } = req.query;
    const base = urlAutogestion();
    const conError = (codigo, texto) =>
      redirigir(res, `${base}?error=${encodeURIComponent(codigo)}&error_description=${encodeURIComponent(texto || codigo)}`, 'Volviendo…');

    if (authError) return conError(authError, descripcion);
    if (!code) return conError('missing_code', 'Microsoft no devolvió el código de acceso');

    try {
      const { token, personal } = await autogestionAuthService.procesarCallback(code);
      logger.info('Ingreso a autogestión', { personalId: personal.id, email: personal.email });
      return redirigir(res, `${base}#token=${encodeURIComponent(token)}`, 'Ingresando…');
    } catch (err) {
      logger.warn('Ingreso a autogestión rechazado:', { message: err.message, code: err.code });
      return conError(err.code || 'auth_error', err.statusCode === 403 ? err.message : 'No se pudo completar el ingreso');
    }
  };

  devUsuarios = async (req, res) => {
    if (!autogestionAuthService.devHabilitado()) return error(res, 'Login de desarrollo deshabilitado', 403);
    const usuarios = await autogestionAuthService.usuariosDev();
    return success(res, usuarios.map(p => ({
      email: p.email, nombre: `${p.apellido}, ${p.nombre}`, puesto: p.puesto?.nombre || null
    })));
  };

  devLogin = async (req, res) => {
    try {
      const { token } = await autogestionAuthService.devLogin(req.body?.email);
      return success(res, { token });
    } catch (err) {
      return error(res, err.message, err.statusCode || 500);
    }
  };

  /** Equipos asignados a quien ingresó (para elegir el equipo a reponer). */
  misEquipos = async (req, res) => {
    try {
      return success(res, await asignacionInventarioService.equiposAsignadosDe(req.autogestion.personalId, req.query.tipo_equipo || null));
    } catch (err) {
      logger.error('Error listando equipos propios:', err);
      return error(res, 'No se pudieron obtener tus equipos', 500);
    }
  };

  /** Datos de quien ingresó: ficha del portal, puesto y quién aprobaría sus pedidos. */
  me = async (req, res) => {
    try {
      const personal = await Personal.findByPk(req.autogestion.personalId, {
        attributes: ['id', 'nombre', 'apellido', 'email', 'activo'],
        include: [
          { model: Sede, as: 'sede', attributes: ['id', 'nombre_sede'] },
          { model: Puesto, as: 'puesto', attributes: ['id', 'nombre'] }
        ]
      });
      if (!personal?.activo) return error(res, 'Tu usuario ya no figura como personal activo', 403);

      const { aprobador } = await puestoService.aprobadorDe(personal.id);
      return success(res, {
        id: personal.id,
        nombre: personal.nombre,
        apellido: personal.apellido,
        email: personal.email,
        sede: personal.sede,
        puesto: personal.puesto,
        aprobador
      });
    } catch (err) {
      logger.error('Error obteniendo datos de autogestión:', err);
      return error(res, 'No se pudieron obtener tus datos', 500);
    }
  };
}

export default new AutogestionController();
