// src/modules/sedes/services/sedeAsignacionService.js
import { SedeAsignacion, Sede, Personal, Rol, sequelize } from '../../../models/index.js';
import logger from '../../../shared/utils/logger.js';
import { Op } from 'sequelize';
import { ROLES_TECNICOS, esRolTecnico } from './responsableSedePolicy.js';

class SedeAsignacionService {
  /**
   * Asignar un técnico de soporte a una sede
   */
  async asignarTecnico(sedeId, personalId, notas = null) {
    const t = await sequelize.transaction();

    try {
      // Validar que la sede existe
      const sede = await Sede.findByPk(sedeId, { transaction: t });
      if (!sede) {
        throw new Error('La sede no existe');
      }

      // Validar que el personal existe y es técnico: este vínculo define de qué
      // sedes es responsable (visitas, CRM), no dónde trabaja la persona.
      const personal = await Personal.findByPk(personalId, {
        include: [{ model: Rol, as: 'rol', attributes: ['nombre'] }],
        transaction: t
      });
      if (!personal) {
        throw new Error('El personal no existe');
      }
      if (!esRolTecnico(personal.rol?.nombre)) {
        throw new Error(
          `${personal.nombre} ${personal.apellido} no es técnico (rol: ${personal.rol?.nombre || 'sin rol'}). ` +
          `Solo ${ROLES_TECNICOS.join(', ')} pueden quedar a cargo de una sede`
        );
      }

      // Validar que el personal tiene grupo Soporte
      const personalConRol = await Personal.findByPk(personalId, {
        include: [{ model: Rol, as: 'rol', attributes: ['nombre'] }],
        transaction: t
      });

      logger.info('Asignando técnico a sede:', {
        sedeId,
        personalId,
        personalNombre: personal.nombre
      });

      // Una sede tiene un solo técnico responsable: cerrar cualquier asignación
      // activa de la sede (de este u otro técnico) antes de crear la nueva.
      // De esto depende el alcance de visitas (visitaAlcancePolicy).
      await SedeAsignacion.update(
        { activo: false, fecha_fin_asignacion: new Date() },
        {
          where: {
            sede_id: sedeId,
            activo: true
          },
          transaction: t
        }
      );

      // Crear nueva asignación
      const asignacion = await SedeAsignacion.create({
        sede_id: sedeId,
        personal_id: personalId,
        notas,
        activo: true
      }, { transaction: t });

      await t.commit();

      logger.info('Técnico asignado exitosamente:', {
        asignacionId: asignacion.id,
        sedeId,
        personalId
      });

      return asignacion;
    } catch (error) {
      await t.rollback();
      logger.error('Error asignando técnico:', error);
      throw error;
    }
  }

  /**
   * Desasignar un técnico de una sede
   */
  async desasignarTecnico(sedeId, personalId) {
    const t = await sequelize.transaction();

    try {
      logger.info('Desasignando técnico de sede:', {
        sedeId,
        personalId
      });

      const asignacion = await SedeAsignacion.findOne({
        where: {
          sede_id: sedeId,
          personal_id: personalId,
          activo: true
        },
        transaction: t
      });

      if (!asignacion) {
        throw new Error('No hay asignación activa para desactivar');
      }

      await asignacion.update({
        activo: false,
        fecha_fin_asignacion: new Date()
      }, { transaction: t });

      await t.commit();

      logger.info('Técnico desasignado exitosamente:', {
        asignacionId: asignacion.id,
        sedeId,
        personalId
      });

      return asignacion;
    } catch (error) {
      await t.rollback();
      logger.error('Error desasignando técnico:', error);
      throw error;
    }
  }

  /**
   * Obtener técnico asignado actualmente a una sede
   */
  async obtenerTecnicoAsignado(sedeId) {
    try {
      const asignacion = await SedeAsignacion.findOne({
        where: {
          sede_id: sedeId,
          activo: true
        },
        include: [
          {
            model: Personal,
            as: 'personal',
            attributes: ['id', 'nombre', 'apellido', 'email', 'telefono']
          }
        ]
      });

      return asignacion;
    } catch (error) {
      logger.error('Error obteniendo técnico asignado:', error);
      throw error;
    }
  }

  /**
   * Obtener todas las asignaciones de una sede (incluyendo históricas)
   */
  async obtenerAsignacionesSede(sedeId, soloActivas = true) {
    try {
      const whereClause = { sede_id: sedeId };
      if (soloActivas) {
        whereClause.activo = true;
      }

      const asignaciones = await SedeAsignacion.findAll({
        where: whereClause,
        include: [
          {
            model: Personal,
            as: 'personal',
            attributes: ['id', 'nombre', 'apellido', 'email', 'telefono']
          }
        ],
        order: [['fecha_asignacion', 'DESC']]
      });

      return asignaciones;
    } catch (error) {
      logger.error('Error obteniendo asignaciones de sede:', error);
      throw error;
    }
  }

  /**
   * Obtener todas las sedes asignadas a un técnico
   */
  async obtenerSedesAsignadas(personalId, soloActivas = true) {
    try {
      const whereClause = { personal_id: personalId };
      if (soloActivas) {
        whereClause.activo = true;
      }

      const asignaciones = await SedeAsignacion.findAll({
        where: whereClause,
        include: [
          {
            model: Sede,
            as: 'sede',
            attributes: ['id', 'nombre_sede', 'direccion', 'localidad', 'provincia', 'crm_account_id']
          }
        ],
        order: [['fecha_asignacion', 'DESC']]
      });

      return asignaciones;
    } catch (error) {
      logger.error('Error obteniendo sedes asignadas:', error);
      throw error;
    }
  }

  /**
   * Técnicos con al menos una sede asignada, cada uno con sus sedes activas.
   * Lo usa el selector de técnico de Soporte CRM.
   */
  async listarResponsables() {
    try {
      const asignaciones = await SedeAsignacion.findAll({
        where: { activo: true },
        include: [
          { model: Personal, as: 'personal', attributes: ['id', 'nombre', 'apellido', 'email'], where: { activo: true } },
          { model: Sede, as: 'sede', attributes: ['id', 'nombre_sede', 'crm_account_id'] }
        ]
      });

      const porTecnico = new Map();
      for (const { personal, sede } of asignaciones) {
        if (!personal || !sede) continue;
        if (!porTecnico.has(personal.id)) {
          porTecnico.set(personal.id, { id: personal.id, nombre: personal.nombre, apellido: personal.apellido, email: personal.email, sedes: [] });
        }
        porTecnico.get(personal.id).sedes.push({ id: sede.id, nombre_sede: sede.nombre_sede, crm_account_id: sede.crm_account_id });
      }

      return [...porTecnico.values()]
        .map(t => ({ ...t, sedes: t.sedes.sort((a, b) => a.nombre_sede.localeCompare(b.nombre_sede)) }))
        .sort((a, b) => `${a.nombre} ${a.apellido}`.localeCompare(`${b.nombre} ${b.apellido}`));
    } catch (error) {
      logger.error('Error listando responsables de sede:', error);
      throw error;
    }
  }

  /**
   * Responsable activo de cada sede pedida: { sedeId: personalId | null }.
   * Las sedes que no existen no aparecen en el resultado.
   */
  async responsablesDeSedes(sedeIds) {
    const sedes = await Sede.findAll({ where: { id: sedeIds }, attributes: ['id'] });
    const asignaciones = await SedeAsignacion.findAll({
      where: { sede_id: sedeIds, activo: true },
      attributes: ['sede_id', 'personal_id']
    });
    const responsables = Object.fromEntries(sedes.map(s => [s.id, null]));
    for (const a of asignaciones) responsables[a.sede_id] = a.personal_id;
    return responsables;
  }

  /**
   * Cuentas de Dynamics 365 de las sedes asignadas a un técnico. Las sedes sin
   * vincular al CRM (sedes.crm_account_id) no aportan casos.
   */
  async cuentasCrmDeTecnico(personalId) {
    const asignaciones = await this.obtenerSedesAsignadas(personalId);
    return [...new Set(asignaciones.map(a => a.sede?.crm_account_id).filter(Boolean))];
  }

  /**
   * Listar todos los técnicos disponibles (grupo Soporte)
   */
  async obtenerTecnicosDisponibles() {
    try {
      const tecnicos = await Personal.findAll({
        attributes: ['id', 'nombre', 'apellido', 'email', 'telefono'],
        where: { activo: true },
        order: [['nombre', 'ASC'], ['apellido', 'ASC']],
        include: [
          {
            // Antes filtraba por un rol 'Soporte' inexistente con required: false,
            // así que devolvía a todo el personal activo.
            model: Rol,
            as: 'rol',
            attributes: ['nombre'],
            where: { nombre: { [Op.in]: ROLES_TECNICOS } },
            required: true
          }
        ]
      });

      return tecnicos;
    } catch (error) {
      logger.error('Error obteniendo técnicos disponibles:', error);
      throw error;
    }
  }
}

export default new SedeAsignacionService();
