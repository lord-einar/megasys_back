// Exige un token de autogestión (audiencia 'autogestion'). Los tokens del
// portal no sirven acá, y estos no sirven en el portal.
import autogestionAuthService from '../services/autogestionAuthService.js';
import { error } from '../../../shared/utils/response.js';

export const requireAutogestion = (req, res, next) => {
  const [tipo, token] = (req.headers.authorization || '').split(' ');
  if (tipo !== 'Bearer' || !token) return error(res, 'Ingresá con tu cuenta de Megatlon', 401);

  try {
    const decoded = autogestionAuthService.verificarToken(token);
    req.autogestion = { personalId: decoded.id, email: decoded.email, name: decoded.name };
    next();
  } catch (err) {
    return error(res, err.name === 'TokenExpiredError' ? 'Tu sesión venció: volvé a ingresar' : 'Sesión inválida', 401);
  }
};

export default requireAutogestion;
