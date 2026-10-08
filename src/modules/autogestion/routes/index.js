// src/modules/autogestion/routes/index.js — pantalla de autogestión de pedidos de equipos.
// Público: login. El resto exige token de autogestión (no el del portal).
import express from 'express';
import { body, param } from 'express-validator';
import validate from '../../../shared/middleware/validation.js';
import { requireAutogestion } from '../middleware/requireAutogestion.js';
import autogestionController from '../controllers/autogestionController.js';
import pedidoEquipoController from '../controllers/pedidoEquipoController.js';
import SolicitudAsignacion from '../../../models/SolicitudAsignacion.js';
import { uploadAdjuntoMiddleware } from '../../../shared/middleware/uploadAdjunto.js';

const router = express.Router();

router.get('/login', autogestionController.login);
router.get('/dev-usuarios', autogestionController.devUsuarios);
router.post('/dev-login', [body('email').isEmail()], validate, autogestionController.devLogin);

router.get('/me', requireAutogestion, autogestionController.me);
router.get('/mis-equipos', requireAutogestion, autogestionController.misEquipos);

const validarId = [param('id').isUUID().withMessage('ID inválido')];

// Pedidos propios
router.get('/pedidos', requireAutogestion, pedidoEquipoController.misPedidos);
router.post('/pedidos', requireAutogestion, [
  body('tipo_equipo').isIn(SolicitudAsignacion.TIPOS_EQUIPO).withMessage('Elegí el tipo de equipo'),
  body('motivo').isIn(SolicitudAsignacion.MOTIVOS).withMessage('Elegí el motivo'),
  body('observacion').isString().trim().notEmpty().withMessage('Contá para qué necesitás el equipo').isLength({ max: 2000 }),
  body('inventario_anterior_id').optional({ nullable: true, checkFalsy: true }).isUUID(),
  body('denuncia_presentada').optional({ nullable: true }).isBoolean()
], validate, pedidoEquipoController.crear);
router.post('/pedidos/:id/cancelar', requireAutogestion, validarId, validate, pedidoEquipoController.cancelar);
router.post('/pedidos/:id/adjuntos', requireAutogestion, validarId, validate, uploadAdjuntoMiddleware, pedidoEquipoController.subirAdjunto);

// Aprobaciones (la persona como superior)
router.get('/aprobaciones', requireAutogestion, pedidoEquipoController.pendientesDeAprobar);
router.get('/aprobaciones/:id', requireAutogestion, validarId, validate, pedidoEquipoController.paraAprobar);
router.post('/aprobaciones/:id/aprobar', requireAutogestion, [
  ...validarId, body('nota').optional({ nullable: true }).isString().isLength({ max: 1000 })
], validate, pedidoEquipoController.aprobar);
router.post('/aprobaciones/:id/rechazar', requireAutogestion, [
  ...validarId, body('motivo').isString().trim().notEmpty().withMessage('Indicá el motivo del rechazo').isLength({ max: 1000 })
], validate, pedidoEquipoController.rechazar);

export default router;
