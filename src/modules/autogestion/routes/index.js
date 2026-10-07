// src/modules/autogestion/routes/index.js — pantalla de autogestión de pedidos de equipos.
// Público: login. El resto exige token de autogestión (no el del portal).
import express from 'express';
import { body } from 'express-validator';
import validate from '../../../shared/middleware/validation.js';
import { requireAutogestion } from '../middleware/requireAutogestion.js';
import autogestionController from '../controllers/autogestionController.js';

const router = express.Router();

router.get('/login', autogestionController.login);
router.get('/dev-usuarios', autogestionController.devUsuarios);
router.post('/dev-login', [body('email').isEmail()], validate, autogestionController.devLogin);

router.get('/me', requireAutogestion, autogestionController.me);

export default router;
