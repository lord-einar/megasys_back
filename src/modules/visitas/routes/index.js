import express from 'express';
const router = express.Router();
import visitaController from '../controllers/visitaController.js';
import visitaImagenController, { uploadMiddleware } from '../controllers/visitaImagenController.js';
import cronogramaController from '../controllers/cronogramaController.js';
import { authenticate } from '../../auth/middleware/authMiddleware.js';
import { requireRole, requireLegacyAccess } from '../../auth/middleware/roleMiddleware.js';
import { publicEndpointLimiter } from '../../../shared/middleware/rateLimiter.js';
import { body, param, query } from 'express-validator';
import validate from '../../../shared/middleware/validation.js';
import { cargarAlcanceVisitas, exigirVisitaEnAlcance, exigirSedeEnAlcance } from '../middleware/alcanceVisitas.js';

// Validaciones
const validarCrearVisita = [
  body('sede_id').isUUID().withMessage('Sede ID debe ser UUID válido'),
  body('tecnico_asignado_id').isUUID().withMessage('Técnico ID debe ser UUID válido'),
  body('fecha').isISO8601().withMessage('Fecha debe ser válida'),
  body('tipo').isIn(['urgencia', 'solicitud', 'programada']).withMessage('Tipo inválido'),
  body('casos_tickets').optional().isArray().withMessage('Casos/tickets debe ser un array'),
  body('es_recurrente').optional().isBoolean().withMessage('Es recurrente debe ser booleano'),
  body('motivo').optional().isString(),
  body('observaciones').optional().isString(),
  validate
];

const validarActualizarVisita = [
  param('id').isUUID().withMessage('ID debe ser UUID válido'),
  body('sede_id').optional().isUUID().withMessage('Sede ID debe ser UUID válido'),
  body('tecnico_asignado_id').optional().isUUID().withMessage('Técnico ID debe ser UUID válido'),
  body('fecha').optional().isISO8601().withMessage('Fecha debe ser válida'),
  body('tipo').optional().isIn(['urgencia', 'solicitud', 'programada']).withMessage('Tipo inválido'),
  validate
];

const validarMarcarRealizada = [
  param('id').isUUID().withMessage('ID debe ser UUID válido'),
  body('checklist_items').isArray().withMessage('Checklist items debe ser un array'),
  body('observaciones').optional().isString(),
  validate
];

const validarSolicitudPublica = [
  body('token').notEmpty().withMessage('Token es requerido'),
  body('email').isEmail().withMessage('Email debe ser válido'),
  body('descripcion').notEmpty().withMessage('Descripción es requerida'),
  body('nombre').optional().isString(),
  validate
];

const validarCancelar = [
  param('id').isUUID().withMessage('ID debe ser UUID válido'),
  body('motivo').notEmpty().withMessage('Motivo de cancelación es requerido'),
  validate
];

const validarReprogramar = [
  param('id').isUUID().withMessage('ID debe ser UUID válido'),
  body('nueva_fecha').isISO8601().withMessage('Nueva fecha debe ser válida'),
  validate
];

const validarFeedbackToken = [
  param('token').notEmpty().isLength({ min: 24, max: 48 }).withMessage('Token inválido'),
  validate
];

const validarAgregarFeedback = [
  param('token').notEmpty().isLength({ min: 24, max: 48 }).withMessage('Token inválido'),
  body('comentarios').notEmpty().trim().withMessage('Los comentarios son requeridos'),
  body('nombre').notEmpty().trim().withMessage('El nombre es requerido'),
  validate
];

// Rutas Públicas (con rate limiting restrictivo)
router.post('/solicitudes', publicEndpointLimiter, validarSolicitudPublica, visitaController.agregarSolicitud);
router.get('/feedback/:token', publicEndpointLimiter, validarFeedbackToken, visitaController.obtenerInfoFeedback);
router.post('/feedback/:token', publicEndpointLimiter, validarAgregarFeedback, visitaController.agregarFeedback);

// Rutas Protegidas
router.use(authenticate);
router.use(requireLegacyAccess);

// Alcance por sedes asignadas (ver visitaAlcancePolicy): los listados aceptan
// ?solo_mis_sedes=true; el detalle y las acciones solo aplican la restricción obligatoria.
const alcanceListado = cargarAlcanceVisitas({ permitirFiltro: true });
const alcance = cargarAlcanceVisitas();

// Calendario y Listas (lectura - super_admin, helpdesk, support; support limitado a su alcance)
router.get('/mi-alcance', requireRole('support'), visitaController.obtenerMiAlcance);

// Cronograma de visitas programadas y ausencias de técnicos (ADR 0012).
// Van antes de '/:id' para que no las tome esa ruta.
const validarRango = (origen) => [
  origen('desde').isISO8601({ strict: true }).withMessage('Fecha desde inválida'),
  origen('hasta').isISO8601({ strict: true }).withMessage('Fecha hasta inválida'),
  validate
];
const validarAusencia = [
  body('personal_id').isUUID().withMessage('Técnico inválido'),
  body('fecha_desde').isISO8601({ strict: true }).withMessage('Fecha desde inválida'),
  body('fecha_hasta').isISO8601({ strict: true }).withMessage('Fecha hasta inválida'),
  body('motivo').optional().isString().isLength({ max: 255 }),
  validate
];
router.get('/cronograma/propuesta', requireRole('super_admin'), validarRango(query), cronogramaController.proponer);
router.post('/cronograma', requireRole('super_admin'), validarRango(body), cronogramaController.generar);
router.delete('/cronograma', requireRole('super_admin'), validarRango(query), cronogramaController.limpiar);
router.get('/ausencias', requireRole('super_admin'), cronogramaController.listarAusencias);
router.post('/ausencias', requireRole('super_admin'), validarAusencia, cronogramaController.crearAusencia);
router.delete('/ausencias/:id', requireRole('super_admin'), param('id').isUUID(), validate, cronogramaController.eliminarAusencia);
const validarGrupo = [
  body('sede_ids').isArray({ min: 1 }).withMessage('Elegí las sedes del grupo'),
  body('sede_ids.*').isUUID().withMessage('Sede inválida'),
  body('nombre').optional({ nullable: true }).isString().isLength({ max: 100 }),
  validate
];
router.get('/grupos', requireRole('super_admin'), cronogramaController.listarGrupos);
router.post('/grupos', requireRole('super_admin'), validarGrupo, cronogramaController.crearGrupo);
router.put('/grupos/:id', requireRole('super_admin'), param('id').isUUID(), validarGrupo, cronogramaController.actualizarGrupo);
router.delete('/grupos/:id', requireRole('super_admin'), param('id').isUUID(), validate, cronogramaController.eliminarGrupo);
router.get('/calendario', requireRole('support'), alcanceListado, visitaController.obtenerCalendario);
router.get('/checklist-items', requireRole('support'), visitaController.obtenerChecklistItems);
router.get('/estadisticas', requireRole('support'), alcanceListado, visitaController.obtenerEstadisticas);
router.get('/reportes/dashboard', requireRole('super_admin', 'support', 'helpdesk'), alcanceListado, visitaController.obtenerDashboard);
router.get('/', requireRole('support'), alcanceListado, visitaController.listar);

// CRUD Visitas
router.post('/', requireRole('support'), validarCrearVisita, alcance, exigirSedeEnAlcance, visitaController.crear);
router.get('/:id', requireRole('support'), param('id').isUUID(), validate, alcance, exigirVisitaEnAlcance, visitaController.obtener);
router.put('/:id', requireRole('support'), validarActualizarVisita, alcance, exigirVisitaEnAlcance, exigirSedeEnAlcance, visitaController.actualizar);
router.delete('/:id', requireRole('super_admin'), param('id').isUUID(), validate, visitaController.eliminar);

// Acciones específicas
router.post('/:id/realizada', requireRole('support'), validarMarcarRealizada, alcance, exigirVisitaEnAlcance, visitaController.marcarRealizada);
router.post('/:id/cancelar', requireRole('support'), validarCancelar, alcance, exigirVisitaEnAlcance, visitaController.cancelar);
router.post('/:id/reprogramar', requireRole('support'), validarReprogramar, alcance, exigirVisitaEnAlcance, visitaController.reprogramar);
router.post('/:id/aviso', requireRole('support'), param('id').isUUID(), validate, alcance, exigirVisitaEnAlcance, visitaController.enviarAviso);

// Imágenes de visita
router.post('/:id/imagenes', requireRole('support'), param('id').isUUID(), validate, alcance, exigirVisitaEnAlcance, uploadMiddleware, visitaImagenController.subir);
router.delete('/:id/imagenes/:imagenId', requireRole('support'), param('id').isUUID(), param('imagenId').isUUID(), validate, alcance, exigirVisitaEnAlcance, visitaImagenController.eliminar);

export default router;
