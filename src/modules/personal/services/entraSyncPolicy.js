// Reglas puras de la sincronización con Entra ID (entraSyncService). Sin acceso
// a la base ni a Graph: se testean en __tests__/modules/personal/entraSyncPolicy.test.js.

// Nombre de sede en el grupo de Azure -> nombre de la sede en el portal, cuando
// no coinciden. La clave es la parte media de "Megacore_<sede>_Gerentes", con
// los "_" como espacios (o tal cual, para los que tienen "_" en el nombre).
export const SEDE_MAPPING_EXCEPTIONS = {
  'CID': 'Fiter Cid Campeador',
  'Fiter Mansilla': 'Fiter Barrio Norte',
  'Fiter_Mansilla': 'Fiter Barrio Norte',
  'Mansilla': 'Fiter Barrio Norte',
  'Arcos': 'Distrito Arcos',
  'BarrioJardin': 'Cordoba Barrio Jardín',
  'Fiter Adrogue': 'Fiter Adrogué',
  'Imprenta': 'La Imprenta',
  'Madero': 'Puerto Madero',
  'Martinez': 'Martínez I',
  'Martinez 2': 'Martínez II',
  'Martinez_2': 'Martínez II',
  'Nunez': 'Núñez',
  'Racing': 'Racing Club',
  'AllBoys': 'Floresta',
  'Center2': 'Fiter Center',
  'Fiter Caballito2': 'Fiter Caballito 2',
  'Fiter PuntaCarretas': 'Fiter Punta Carretas'
};

// Roles que la sync nunca pisa aunque el jobTitle diga otra cosa.
export const ROLES_PROTEGIDOS = ['Sistemas', 'Infraestructura'];

/**
 * Nombre de sede a buscar para un grupo "Megacore_<sede>_Gerentes".
 * @returns {string|null} null si el nombre del grupo no tiene ese formato
 */
export function nombreSedeDeGrupo(displayName) {
  const parts = displayName.split('_');
  if (parts.length < 3) return null;

  const sedeNameRaw = parts.slice(1, -1).join(' ');
  return SEDE_MAPPING_EXCEPTIONS[sedeNameRaw] || SEDE_MAPPING_EXCEPTIONS[parts.slice(1, -1).join('_')] || sedeNameRaw;
}

/**
 * Variantes del nombre para buscar la sede: tal cual, con espacios antes de
 * cada mayúscula ("BarrioNorte" -> "Barrio Norte") y sin espacios.
 */
export function variantesNombreSede(nombre) {
  return {
    exacto: nombre,
    separado: nombre.replace(/([A-Z])/g, ' $1').trim(),
    sinEspacios: nombre.replace(/\s+/g, '')
  };
}

/**
 * Sede principal a partir de las sedes de los grupos de la persona: si está en
 * una sola, esa; en ninguna o en varias (regional/administración), null.
 * @param {Set<string>} sedes
 */
export function sedeUnica(sedes) {
  return sedes.size === 1 ? Array.from(sedes)[0] : null;
}

/** Deja solo letras (con tildes y ñ) y espacios. Repara la ñ mal codificada. */
export function limpiarNombre(str) {
  if (!str) return '';
  return str.replace(/�/g, 'ñ')
    .replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑ\s]/g, '')
    .trim();
}

/**
 * Primer teléfono de la lista ("a / b"), solo si tiene un formato válido y al
 * menos un dígito (si no, null: así no pisa el teléfono que ya tenía la persona).
 */
export function limpiarTelefono(str) {
  if (!str) return null;
  let phone = str.split('/')[0].trim();
  phone = phone.replace(/[^0-9+\-()\s]/g, '').trim();
  if (/\d/.test(phone) && /^[+]?[0-9\s\-()]+$/.test(phone)) return phone;
  return null;
}

/**
 * Nombre y apellido desde los datos de Azure: givenName/surname o, si faltan,
 * el displayName partido en la primera palabra y el resto.
 */
export function nombreYApellido(azureData) {
  // displayName solo se lee si falta givenName o surname (como en la sync original)
  const partes = () => azureData.displayName.split(' ');
  const nombreRaw = azureData.givenName || partes()[0];
  const apellidoRaw = azureData.surname || (partes().length > 1 ? partes().slice(1).join(' ') : 'Sin Apellido');

  return {
    nombre: limpiarNombre(nombreRaw) || 'Usuario',
    apellido: limpiarNombre(apellidoRaw) || 'EntraID'
  };
}

/**
 * Rol local según el jobTitle de Azure. Toma el primer rol (en el orden de
 * `roles`) cuyo nombre coincide o está contenido en el título, con algunos
 * alias; si ninguno coincide, el rol por defecto. Los roles protegidos de la
 * persona se conservan.
 * @param {Object} datos - { jobTitle, roles: [{id, nombre}], rolPorDefectoId, rolActualId }
 */
export function resolverRolId({ jobTitle, roles, rolPorDefectoId, rolActualId = null }) {
  const rolActual = rolActualId ? roles.find(r => r.id === rolActualId) : null;
  if (rolActual && ROLES_PROTEGIDOS.includes(rolActual.nombre)) return rolActual.id;

  const titleNorm = (jobTitle || '').toLowerCase().trim();
  const matchedRole = roles.find(r => {
    const rName = r.nombre.toLowerCase();
    return titleNorm === rName ||
      titleNorm.includes(rName) ||
      (rName === 'coordinador de pileta' && titleNorm.includes('pileta')) ||
      (rName === 'coordinador de servicio' && titleNorm.includes('servicio')) ||
      (rName === 'coordinador de venta' && titleNorm.includes('venta')) ||
      (rName === 'club manager' && titleNorm.includes('club manager')) ||
      (rName === 'regional' && titleNorm.includes('regional'));
  });

  return matchedRole ? matchedRole.id : rolPorDefectoId;
}
