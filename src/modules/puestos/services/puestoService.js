// Organigrama de puestos que administra RRHH. Las reglas puras están en puestoPolicy.js.
import { Op } from 'sequelize';
import { Personal, Puesto, Sede } from '../../../models/index.js';
import AuditService from '../../../shared/services/auditService.js';
import { construirArbol, generaCiclo, primerSuperiorOcupado } from './puestoPolicy.js';

const conStatus = (mensaje, statusCode) => Object.assign(new Error(mensaje), { statusCode });

const ATRIBUTOS_PERSONA = ['id', 'nombre', 'apellido', 'email', 'sede_id', 'puesto_id'];

const persona = (p) => ({ id: p.id, nombre: p.nombre, apellido: p.apellido, email: p.email });

class PuestoService {
  /**
   * Puestos con su sede, superior y ocupantes activos.
   * @param {Object} filtros - { incluirInactivos }
   */
  async listar({ incluirInactivos = false } = {}) {
    return Puesto.findAll({
      where: incluirInactivos ? {} : { activo: true },
      include: [
        { model: Sede, as: 'sede', attributes: ['id', 'nombre_sede'] },
        { model: Puesto, as: 'superior', attributes: ['id', 'nombre'] },
        { model: Personal, as: 'ocupantes', attributes: ATRIBUTOS_PERSONA, where: { activo: true }, required: false }
      ],
      order: [['nombre', 'ASC']]
    });
  }

  /**
   * Árbol de puestos activos. Cada nodo trae quién aprobaría los pedidos de sus
   * ocupantes (primer superior con alguien activo, o null = autoaprobación).
   */
  async arbol() {
    const puestos = await this.listar();
    const { superiorDe, ocupantesDe } = this.mapas(puestos);

    const planos = puestos.map(p => {
      const aprobador = primerSuperiorOcupado(p.id, superiorDe, ocupantesDe);
      return {
        id: p.id,
        codigo: p.codigo,
        nombre: p.nombre,
        puesto_superior_id: p.puesto_superior_id,
        sede: p.sede ? { id: p.sede.id, nombre_sede: p.sede.nombre_sede } : null,
        ocupantes: (p.ocupantes || []).map(persona),
        aprobador: aprobador && {
          puesto_id: aprobador.puestoId,
          puesto_nombre: puestos.find(x => x.id === aprobador.puestoId)?.nombre || null,
          ocupantes: aprobador.ocupantes.map(persona),
          escalado: aprobador.saltos > 1
        }
      };
    });

    return construirArbol(planos);
  }

  /**
   * Puesto de una persona y quién aprobaría sus pedidos (autogestión).
   * @returns {Promise<{ puesto: {id, nombre}|null, aprobador: {puesto_id, puesto_nombre, ocupantes, escalado}|null }>}
   *   aprobador null = sin superior con ocupantes (se autoaprueba) o persona sin puesto
   */
  async aprobadorDe(personalId) {
    const personal = await Personal.findByPk(personalId, { attributes: ['id', 'puesto_id'] });
    if (!personal?.puesto_id) return { puesto: null, aprobador: null };

    const puestos = await this.listar();
    const propio = puestos.find(p => p.id === personal.puesto_id);
    if (!propio) return { puesto: null, aprobador: null }; // puesto dado de baja

    const { superiorDe, ocupantesDe } = this.mapas(puestos);
    // La persona no se aprueba a sí misma si comparte puesto con su aprobador
    const sinSiMismo = new Map([...ocupantesDe].map(([id, ocup]) => [id, ocup.filter(o => o.id !== personalId)]));
    const encontrado = primerSuperiorOcupado(propio.id, superiorDe, sinSiMismo);

    return {
      puesto: { id: propio.id, nombre: propio.nombre },
      aprobador: encontrado && {
        puesto_id: encontrado.puestoId,
        puesto_nombre: puestos.find(p => p.id === encontrado.puestoId)?.nombre || null,
        ocupantes: encontrado.ocupantes.map(persona),
        escalado: encontrado.saltos > 1
      }
    };
  }

  mapas(puestos) {
    const superiorDe = new Map(puestos.map(p => [p.id, p.puesto_superior_id || null]));
    const ocupantesDe = new Map(puestos.map(p => [p.id, p.ocupantes || []]));
    return { superiorDe, ocupantesDe };
  }

  async validarSuperior(puestoId, superiorId) {
    if (!superiorId) return;
    const superior = await Puesto.findByPk(superiorId);
    if (!superior || !superior.activo) throw conStatus('El puesto superior no existe o está inactivo', 400);
    if (!puestoId) return;

    const todos = await Puesto.findAll({ attributes: ['id', 'puesto_superior_id'] });
    const superiorDe = new Map(todos.map(p => [p.id, p.puesto_superior_id || null]));
    if (generaCiclo(puestoId, superiorId, superiorDe)) {
      throw conStatus('El puesto superior elegido depende de este puesto: se formaría un ciclo', 400);
    }
  }

  async validarCodigo(codigo, puestoId = null) {
    if (!codigo) return;
    const existente = await Puesto.findOne({ where: { codigo } });
    if (existente && existente.id !== puestoId) throw conStatus(`Ya existe un puesto con el código ${codigo}`, 400);
  }

  async crear({ nombre, codigo = null, sede_id = null, puesto_superior_id = null }, { usuarioEmail }) {
    await this.validarCodigo(codigo);
    await this.validarSuperior(null, puesto_superior_id);

    const puesto = await Puesto.create({ nombre: nombre.trim(), codigo: codigo || null, sede_id, puesto_superior_id });
    await this.auditar('crear', puesto, usuarioEmail, { valores_nuevos: puesto.toJSON() });
    return puesto;
  }

  async actualizar(id, cambios, { usuarioEmail }) {
    const puesto = await Puesto.findByPk(id);
    if (!puesto) throw conStatus('Puesto no encontrado', 404);

    if ('codigo' in cambios) await this.validarCodigo(cambios.codigo, id);
    if ('puesto_superior_id' in cambios) await this.validarSuperior(id, cambios.puesto_superior_id);

    const anteriores = puesto.toJSON();
    for (const campo of ['nombre', 'codigo', 'sede_id', 'puesto_superior_id']) {
      if (campo in cambios) puesto[campo] = campo === 'nombre' ? cambios.nombre.trim() : (cambios[campo] || null);
    }
    await puesto.save();
    await this.auditar('actualizar', puesto, usuarioEmail, { valores_anteriores: anteriores, valores_nuevos: puesto.toJSON() });
    return puesto;
  }

  /** Baja lógica: solo sin ocupantes ni puestos activos que dependan de él. */
  async desactivar(id, { usuarioEmail }) {
    const puesto = await Puesto.findByPk(id);
    if (!puesto) throw conStatus('Puesto no encontrado', 404);

    const [ocupantes, subordinados] = await Promise.all([
      Personal.count({ where: { puesto_id: id, activo: true } }),
      Puesto.count({ where: { puesto_superior_id: id, activo: true } })
    ]);
    if (ocupantes) throw conStatus('El puesto tiene personas asignadas: reasignalas antes de darlo de baja', 400);
    if (subordinados) throw conStatus('Hay puestos que dependen de este: cambiales el superior antes de darlo de baja', 400);

    puesto.activo = false;
    await puesto.save();
    await this.auditar('desactivar', puesto, usuarioEmail);
    return puesto;
  }

  /**
   * Asigna una persona a un puesto (o la quita con puestoId = null). Cada
   * persona ocupa a lo sumo un puesto (asignarla mueve su puesto anterior) y
   * cada puesto tiene a lo sumo una persona: el aprobador es siempre una sola.
   */
  async asignarPersona(personalId, puestoId, { usuarioEmail }) {
    const personal = await Personal.findByPk(personalId);
    if (!personal || !personal.activo) throw conStatus('La persona no existe o no está activa', 404);

    let puesto = null;
    if (puestoId) {
      puesto = await Puesto.findByPk(puestoId);
      if (!puesto || !puesto.activo) throw conStatus('El puesto no existe o está inactivo', 400);

      const ocupante = await Personal.findOne({
        where: { puesto_id: puestoId, activo: true, id: { [Op.ne]: personalId } },
        attributes: ['nombre', 'apellido']
      });
      if (ocupante) {
        throw conStatus(`El puesto ya lo ocupa ${ocupante.nombre} ${ocupante.apellido}: quitalo antes de asignar a otra persona`, 400);
      }
    }

    const anterior = personal.puesto_id;
    personal.puesto_id = puestoId || null;
    await personal.save();

    await AuditService.registrarAccion({
      usuario_email: usuarioEmail,
      modulo: 'puestos',
      accion: puestoId ? 'asignar_persona' : 'quitar_persona',
      recurso: 'Personal',
      recurso_id: personal.id,
      descripcion: `${personal.nombre} ${personal.apellido}: ${puesto ? `puesto ${puesto.nombre}` : 'sin puesto'}`,
      valores_anteriores: { puesto_id: anterior },
      valores_nuevos: { puesto_id: personal.puesto_id }
    });
    return personal;
  }

  /** Búsqueda de personas activas para asignar a un puesto (con su puesto actual). */
  async lookupPersonal({ q = '', limit = 30 } = {}) {
    const where = { activo: true };
    if (q) {
      where[Op.or] = ['nombre', 'apellido', 'email'].map(campo => ({ [campo]: { [Op.iLike]: `%${q}%` } }));
    }
    return Personal.findAll({
      where,
      attributes: ATRIBUTOS_PERSONA,
      include: [
        { model: Sede, as: 'sede', attributes: ['id', 'nombre_sede'] },
        { model: Puesto, as: 'puesto', attributes: ['id', 'nombre'] }
      ],
      order: [['apellido', 'ASC'], ['nombre', 'ASC']],
      limit: Math.min(parseInt(limit, 10) || 30, 100)
    });
  }

  /** Sedes activas para asociar a un puesto (RRHH no tiene acceso a /api/sedes). */
  async lookupSedes() {
    return Sede.findAll({ where: { activo: true }, attributes: ['id', 'nombre_sede'], order: [['nombre_sede', 'ASC']] });
  }

  async auditar(accion, puesto, usuarioEmail, valores = {}) {
    await AuditService.registrarAccion({
      usuario_email: usuarioEmail,
      modulo: 'puestos',
      accion,
      recurso: 'Puesto',
      recurso_id: puesto.id,
      descripcion: `Puesto ${puesto.nombre}`,
      ...valores
    });
  }
}

export default new PuestoService();
