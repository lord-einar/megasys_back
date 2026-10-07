// src/modules/puestos/routes/index.js — organigrama de RRHH (super_admin y rrhh)
import express from 'express';
import { body, param, query } from 'express-validator';
import { authenticate } from '../../auth/middleware/authMiddleware.js';
import { requirePermission } from '../../auth/middleware/roleMiddleware.js';
import validate from '../../../shared/middleware/validation.js';
import puestoController from '../controllers/puestoController.js';

const router = express.Router();
router.use(authenticate);

const validarId = [param('id').isUUID().withMessage('ID debe ser un UUID válido')];
const uuidOpcional = (campo) => body(campo).optional({ nullable: true, checkFalsy: true }).isUUID().withMessage(`${campo} debe ser un UUID válido`);
const validarDatos = (crear) => [
  (crear ? body('nombre') : body('nombre').optional()).isString().trim().notEmpty().withMessage('El nombre es requerido').isLength({ max: 120 }),
  body('codigo').optional({ nullable: true, checkFalsy: true }).isString().trim().isLength({ max: 50 }),
  uuidOpcional('sede_id'),
  uuidOpcional('puesto_superior_id')
];

// Antes de '/:id'
router.get('/arbol', requirePermission('puestos', 'read'), puestoController.arbol);
router.get('/lookups/personal',
  requirePermission('puestos', 'read'),
  [query('q').optional().isString(), query('limit').optional().isInt({ min: 1, max: 100 })], validate,
  puestoController.lookupPersonal
);

router.get('/lookups/sedes', requirePermission('puestos', 'read'), puestoController.lookupSedes);

router.get('/', requirePermission('puestos', 'read'), puestoController.listar);
router.post('/', requirePermission('puestos', 'create'), validarDatos(true), validate, puestoController.crear);
router.put('/:id', requirePermission('puestos', 'update'), [...validarId, ...validarDatos(false)], validate, puestoController.actualizar);
router.delete('/:id', requirePermission('puestos', 'delete'), validarId, validate, puestoController.desactivar);

router.put('/personal/:personalId',
  requirePermission('puestos', 'update'),
  [param('personalId').isUUID(), uuidOpcional('puesto_id')], validate,
  puestoController.asignarPersona
);

export default router;
