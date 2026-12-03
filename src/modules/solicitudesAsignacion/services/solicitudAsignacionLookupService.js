// Consultas auxiliares de los formularios de solicitudes de asignación
// (beneficiarios, inventario disponible, soporte para remitos). Solo lectura;
// el workflow vive en solicitudAsignacionService.
import { Op } from 'sequelize';
import { CategoriaEquipo, Inventario, Personal, Rol, Sede, TipoArticulo } from '../../../models/index.js';
import { TIPO_EQUIPO_TO_TIPO_ARTICULO, tipoArticuloCoincide } from '../../../shared/constants/tipoEquipo.js';
import destinatariosService from '../../../shared/services/destinatariosService.js';

class SolicitudAsignacionLookupService {
  async lookupPersonal({ q = '', limit = 50 } = {}) {
    const where = { activo: true };
    if (q) {
      where[Op.or] = [
        { nombre: { [Op.iLike]: `%${q}%` } },
        { apellido: { [Op.iLike]: `%${q}%` } },
        { email: { [Op.iLike]: `%${q}%` } }
      ];
    }
    return Personal.findAll({
      where,
      attributes: ['id', 'nombre', 'apellido', 'email', 'sede_id'],
      include: [{ model: Sede, as: 'sede', attributes: ['id', 'nombre_sede'] }],
      order: [['apellido', 'ASC'], ['nombre', 'ASC']],
      limit: Math.min(parseInt(limit, 10) || 50, 200)
    });
  }

  async lookupInventarioDisponible({ tipo_equipo, categoria_id } = {}) {
    const where = { estado: 'disponible', activo: true };

    if (tipo_equipo) {
      const nombreBuscar = TIPO_EQUIPO_TO_TIPO_ARTICULO[tipo_equipo] || 'Celular';
      const tiposArticulo = await TipoArticulo.findAll({
        where: { nombre: { [Op.iLike]: `%${nombreBuscar}%` } },
        attributes: ['id', 'nombre']
      });
      // Filtro estricto por coincidencia de tipo (evita que "PC" matchee parcialmente otros nombres).
      const idsValidos = tiposArticulo
        .filter(t => tipoArticuloCoincide(tipo_equipo, t.nombre))
        .map(t => t.id);
      if (!idsValidos.length) return [];
      where.tipo_articulo_id = { [Op.in]: idsValidos };
    }

    if (categoria_id) where.categoria_id = categoria_id;

    // Se ofrece cualquier equipo disponible del tipo/categoría, sin importar la
    // sede (consistente con lo que muestra "Stock disponible"). La sede del equipo
    // se usa luego como origen del remito.

    return Inventario.findAll({
      where,
      include: [
        { model: TipoArticulo, as: 'tipoArticulo', attributes: ['id', 'nombre'] },
        { model: Sede, as: 'sedePrincipal', attributes: ['id', 'nombre_sede', 'localidad'] },
        { model: CategoriaEquipo, as: 'categoria', attributes: ['id', 'nombre', 'tipo'] }
      ],
      order: [['marca', 'ASC'], ['modelo', 'ASC']],
      limit: 500
    });
  }

  async lookupSoporte() {
    // Para remitos generados desde solicitudes de asignación, además de los
    // técnicos de sede se incluye al personal de Compras (suele entregar los
    // celulares). Este lookup es exclusivo de este flujo; "Nuevo remito" usa
    // otro criterio y no se ve afectado.
    const attributes = ['id', 'nombre', 'apellido', 'email'];
    // Quién es de Compras lo define el grupo de Azure (ADR 0006)
    const emailsCompras = await destinatariosService.porArea('compras');
    const [tecnicos, compras] = await Promise.all([
      Personal.findAll({
        where: { activo: true },
        include: [{ model: Rol, as: 'rol', where: { nombre: 'Tecnico sede' }, attributes: [] }],
        attributes
      }),
      emailsCompras.length
        ? Personal.findAll({ where: { activo: true, email: { [Op.in]: emailsCompras } }, attributes })
        : []
    ]);

    const porId = new Map();
    [...tecnicos, ...compras].forEach(p => porId.set(p.id, p));
    return Array.from(porId.values()).sort((a, b) => {
      const porApellido = (a.apellido || '').localeCompare(b.apellido || '');
      return porApellido !== 0 ? porApellido : (a.nombre || '').localeCompare(b.nombre || '');
    });
  }
}

export default new SolicitudAsignacionLookupService();
