// Login de autogestión: cualquier persona activa del portal entra con su cuenta
// de Entra ID y recibe un JWT que SOLO sirve para /api/autogestion (audiencia
// propia; el portal la rechaza). Usa la misma URI de callback que el portal y
// se distingue por el parámetro `state` (no requiere registrar otra URI en Azure).
import jwt from 'jsonwebtoken';
import { Op } from 'sequelize';
import { msalInstance } from '../../auth/config/msalConfig.js';
import { JWT_ISSUER } from '../../auth/services/authService.js';
import devAuthService from '../../auth/services/devAuthService.js';
import { Personal, Puesto } from '../../../models/index.js';

export const AUTOGESTION_AUDIENCE = 'autogestion';
export const AUTOGESTION_STATE = 'autogestion';

const SCOPES = ['openid', 'profile', 'email', 'User.Read'];
const DURACION = process.env.AUTOGESTION_JWT_EXPIRES_IN || '2h';

const conStatus = (mensaje, statusCode, code) => Object.assign(new Error(mensaje), { statusCode, code });

class AutogestionAuthService {
  async generarUrlLogin() {
    return msalInstance.getAuthCodeUrl({
      scopes: SCOPES,
      redirectUri: process.env.AZURE_REDIRECT_URI,
      state: AUTOGESTION_STATE,
      prompt: 'select_account'
    });
  }

  /** Canjea el código de Microsoft y emite el token si la persona está activa en el portal. */
  async procesarCallback(code) {
    const response = await msalInstance.acquireTokenByCode({
      code,
      scopes: SCOPES,
      redirectUri: process.env.AZURE_REDIRECT_URI
    });
    const email = response?.account?.username?.toLowerCase();
    if (!email) throw conStatus('Microsoft no devolvió el usuario', 401, 'auth_error');
    return this.emitirParaEmail(email);
  }

  async emitirParaEmail(email) {
    const personal = await Personal.findOne({ where: { email: email.toLowerCase(), activo: true } });
    if (!personal) {
      throw conStatus('Tu usuario no figura como personal activo de Megatlon. Consultá con RRHH.', 403, 'sin_personal');
    }
    return { token: this.generarToken(personal), personal };
  }

  generarToken(personal) {
    return jwt.sign(
      { id: personal.id, email: personal.email, name: `${personal.nombre} ${personal.apellido}`, scope: 'autogestion' },
      process.env.JWT_SECRET,
      { expiresIn: DURACION, issuer: JWT_ISSUER, audience: AUTOGESTION_AUDIENCE }
    );
  }

  verificarToken(token) {
    return jwt.verify(token, process.env.JWT_SECRET, { audience: AUTOGESTION_AUDIENCE, issuer: JWT_ISSUER });
  }

  // --- Solo desarrollo ---

  devHabilitado() {
    return devAuthService.isEnabled();
  }

  /**
   * Personas con las que se puede entrar sin Microsoft en desarrollo: los
   * usuarios de desarrollo y quienes ocupan puestos de prueba (DEV-*), cuyos
   * aprobadores son usuarios de desarrollo (no se le escribe a gente real).
   */
  async usuariosDev() {
    const emailsDev = devAuthService.getAvailableUsers().map(u => u.email);
    return Personal.findAll({
      where: {
        activo: true,
        [Op.or]: [{ email: { [Op.in]: emailsDev } }, { '$puesto.codigo$': { [Op.like]: 'DEV-%' } }]
      },
      include: [{ model: Puesto, as: 'puesto', attributes: ['nombre'], required: false }],
      attributes: ['id', 'nombre', 'apellido', 'email'],
      order: [['apellido', 'ASC']]
    });
  }

  async devLogin(email) {
    if (!this.devHabilitado()) throw conStatus('Login de desarrollo deshabilitado', 403);
    const permitidos = await this.usuariosDev();
    if (!permitidos.some(p => p.email.toLowerCase() === String(email || '').toLowerCase())) {
      throw conStatus('Usuario de desarrollo no permitido', 403);
    }
    return this.emitirParaEmail(email);
  }
}

export default new AutogestionAuthService();
