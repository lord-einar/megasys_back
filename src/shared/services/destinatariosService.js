// src/shared/services/destinatariosService.js
// A quién se avisa por área (Compras, RRHH, Infraestructura). Ver ADR 0006:
// la fuente es la membresía del grupo de Azure (la misma que da los permisos).
// En desarrollo, o si Graph falla, se usa Personal.privilegio_app.
import axios from 'axios';
import { Personal } from '../../models/index.js';
import { GUID_TO_GROUP_MAP } from '../../modules/auth/config/roles.js';
import { msalInstance } from '../../modules/auth/config/msalConfig.js';
import logger from '../utils/logger.js';

const AREAS = {
  infraestructura: { grupo: 'Infraestructura', privilegio: 'super_admin' },
  rrhh: { grupo: 'RRHH Acceso PortalIT', privilegio: 'rrhh' },
  compras: { grupo: 'Compras', privilegio: 'compras' }
};

const CACHE_MS = 10 * 60 * 1000;
const GRAPH_URL = 'https://graph.microsoft.com/v1.0';

const guidDeGrupo = (nombre) =>
  Object.keys(GUID_TO_GROUP_MAP).find(guid => GUID_TO_GROUP_MAP[guid] === nombre) || null;

/**
 * Emails únicos (en minúscula) de las cuentas habilitadas de una lista de
 * miembros de Graph. Usa `mail` y, si falta, `userPrincipalName`.
 */
export function emailsDeMiembros(miembros = []) {
  const emails = miembros
    .filter(m => m && m.accountEnabled !== false)
    .map(m => (m.mail || m.userPrincipalName || '').trim().toLowerCase())
    .filter(e => e.includes('@'));
  return [...new Set(emails)];
}

class DestinatariosService {
  constructor() {
    this.cache = new Map();
  }

  usaGruposAzure() {
    return process.env.NODE_ENV === 'production' || process.env.DESTINATARIOS_GRUPOS_AZURE === 'true';
  }

  /**
   * Emails a los que avisar para un área.
   * @param {'infraestructura'|'rrhh'|'compras'} area
   * @returns {Promise<string[]>}
   */
  async porArea(area) {
    const config = AREAS[area];
    if (!config) return [];

    if (this.usaGruposAzure()) {
      try {
        const emails = await this.miembrosDeGrupo(config.grupo);
        if (emails.length) return emails;
        logger.warn('Destinatarios: el grupo de Azure no tiene miembros habilitados; se usa privilegio_app', { area });
      } catch (err) {
        logger.warn('Destinatarios: no se pudo leer el grupo de Azure; se usa privilegio_app', { area, error: err.message });
      }
    }

    return this.porPrivilegio(config.privilegio);
  }

  async porPrivilegio(privilegio) {
    const usuarios = await Personal.findAll({
      where: { activo: true, privilegio_app: privilegio },
      attributes: ['email']
    });
    return [...new Set(usuarios.map(u => u.email).filter(Boolean))];
  }

  async miembrosDeGrupo(nombreGrupo) {
    const enCache = this.cache.get(nombreGrupo);
    if (enCache && enCache.expira > Date.now()) return enCache.emails;

    const guid = guidDeGrupo(nombreGrupo);
    if (!guid) throw new Error(`Grupo de Azure desconocido: ${nombreGrupo}`);

    const { accessToken } = await msalInstance.acquireTokenByClientCredential({
      scopes: ['https://graph.microsoft.com/.default']
    });

    // transitiveMembers incluye a los miembros de grupos anidados
    const miembros = [];
    let url = `${GRAPH_URL}/groups/${guid}/transitiveMembers/microsoft.graph.user?$select=mail,userPrincipalName,accountEnabled&$top=999`;
    while (url) {
      const { data } = await axios.get(url, { headers: { Authorization: `Bearer ${accessToken}` } });
      miembros.push(...(data.value || []));
      url = data['@odata.nextLink'] || null;
    }

    const emails = emailsDeMiembros(miembros);
    this.cache.set(nombreGrupo, { emails, expira: Date.now() + CACHE_MS });
    return emails;
  }
}

export default new DestinatariosService();
