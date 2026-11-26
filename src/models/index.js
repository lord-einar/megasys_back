// src/models/index.js - COMPLETO CON RELACIONES
import { Sequelize } from 'sequelize';
import { sequelize } from '../shared/utils/database.js';
import logger from '../shared/utils/logger.js';

// Importar todos los modelos
import Empresa from './Empresa.js';
import Sede from './Sede.js';
import Personal from './Personal.js';
import PersonalSede from './PersonalSede.js';
import SedeAsignacion from './SedeAsignacion.js';
import TipoArticulo from './TipoArticulo.js';
import Rol from './Rol.js';
import Inventario from './Inventario.js';
import Proveedor from './Proveedor.js';
import EjecutivoCuentas from './EjecutivoCuentas.js';
import TipoServicio from './TipoServicio.js';
import Servicio from './Servicio.js';
import SoporteNivel from './SoporteNivel.js';
import Remito from './Remito.js';
import RemitoDetalle from './RemitoDetalle.js';
import HistorialMovimiento from './HistorialMovimiento.js';
import HistoricoInventario from './HistoricoInventario.js';
import Auditoria from './Auditoria.js';
import Visita from './Visita.js';
import VisitaRecurrencia from './VisitaRecurrencia.js';
import AusenciaTecnico from './AusenciaTecnico.js';
import GrupoVisita from './GrupoVisita.js';
import GrupoVisitaSede from './GrupoVisitaSede.js';
import VisitaSolicitudPrevia from './VisitaSolicitudPrevia.js';
import VisitaInforme from './VisitaInforme.js';
import VisitaProblemaResuelto from './VisitaProblemaResuelto.js';
import VisitaChecklistItem from './VisitaChecklistItem.js';
import VisitaImagen from './VisitaImagen.js';
import SedeImagen from './SedeImagen.js';
import CategoriaProblema from './CategoriaProblema.js';
import EquipoServicio from './EquipoServicio.js';
import Reclamo from './Reclamo.js';
import Garantia from './Garantia.js';
import AsignacionInventario from './AsignacionInventario.js';
import CatalogoEquipo from './CatalogoEquipo.js';
import SolicitudCompra from './SolicitudCompra.js';
import SolicitudCompraAdjunto from './SolicitudCompraAdjunto.js';
import SolicitudCompraHistorial from './SolicitudCompraHistorial.js';
import CategoriaEquipo from './CategoriaEquipo.js';
import SolicitudAsignacion from './SolicitudAsignacion.js';
import SolicitudAsignacionHistorial from './SolicitudAsignacionHistorial.js';
import SolicitudAsignacionAdjunto from './SolicitudAsignacionAdjunto.js';
import NovedadMovimientoPersonal from './NovedadMovimientoPersonal.js';
import Puesto from './Puesto.js';
import PedidoEquipo from './PedidoEquipo.js';
import PedidoEquipoAdjunto from './PedidoEquipoAdjunto.js';

// =====================================================
// DEFINICIÓN DE RELACIONES
// =====================================================

// Relaciones Empresa -> Sede
Empresa.hasMany(Sede, {
  foreignKey: 'empresa_id',
  as: 'sedes'
});
Sede.belongsTo(Empresa, {
  foreignKey: 'empresa_id',
  as: 'empresa'
});

// Relaciones Sede -> Personal
Sede.hasMany(Personal, {
  foreignKey: 'sede_id',
  as: 'personalSede'
});
Personal.belongsTo(Sede, {
  foreignKey: 'sede_id',
  as: 'sede'
});

// Relaciones Rol -> Personal
Rol.hasMany(Personal, {
  foreignKey: 'rol_id',
  as: 'personalRol'
});
Personal.belongsTo(Rol, {
  foreignKey: 'rol_id',
  as: 'rol'
});

// Relaciones jerárquicas de Rol (parent-child)
Rol.hasMany(Rol, {
  foreignKey: 'parent_id',
  as: 'subRoles'
});
Rol.belongsTo(Rol, {
  foreignKey: 'parent_id',
  as: 'rolPadre'
});

// Relaciones Personal -> PersonalSede (uno a muchos)
Personal.hasMany(PersonalSede, {
  foreignKey: 'personal_id',
  as: 'sedesAsignadas'
});
PersonalSede.belongsTo(Personal, {
  foreignKey: 'personal_id',
  as: 'personal'
});

// Relaciones Sede -> PersonalSede (uno a muchos)
Sede.hasMany(PersonalSede, {
  foreignKey: 'sede_id',
  as: 'personalAsignado'
});
PersonalSede.belongsTo(Sede, {
  foreignKey: 'sede_id',
  as: 'sede'
});

// Relaciones Rol -> PersonalSede (uno a muchos)
Rol.hasMany(PersonalSede, {
  foreignKey: 'rol_id',
  as: 'asignacionesRol'
});
PersonalSede.belongsTo(Rol, {
  foreignKey: 'rol_id',
  as: 'rol'
});

// =====================================================
// RELACIONES SEDE-ASIGNACION (Asignación de técnicos de soporte a sedes)
// =====================================================

// Sede -> SedeAsignacion (uno a muchos)
Sede.hasMany(SedeAsignacion, {
  foreignKey: 'sede_id',
  as: 'asignacionesSoporte'
});
SedeAsignacion.belongsTo(Sede, {
  foreignKey: 'sede_id',
  as: 'sede'
});

// Personal -> SedeAsignacion (uno a muchos)
Personal.hasMany(SedeAsignacion, {
  foreignKey: 'personal_id',
  as: 'asignacionesSede'
});
SedeAsignacion.belongsTo(Personal, {
  foreignKey: 'personal_id',
  as: 'personal'
});

// Relaciones TipoArticulo -> Inventario
TipoArticulo.hasMany(Inventario, {
  foreignKey: 'tipo_articulo_id',
  as: 'articulosTipo'
});
Inventario.belongsTo(TipoArticulo, {
  foreignKey: 'tipo_articulo_id',
  as: 'tipoArticulo'
});

// Relaciones Sede -> Inventario
Sede.hasMany(Inventario, {
  foreignKey: 'sede_id',
  as: 'inventarioSede'
});
Inventario.belongsTo(Sede, {
  foreignKey: 'sede_id',
  as: 'sedePrincipal'
});

// Relaciones Inventario -> Garantia
Inventario.hasMany(Garantia, {
  foreignKey: 'inventario_id',
  as: 'garantias'
});
Garantia.belongsTo(Inventario, {
  foreignKey: 'inventario_id',
  as: 'inventario'
});

// Relaciones Proveedor -> EjecutivoCuentas
Proveedor.hasMany(EjecutivoCuentas, {
  foreignKey: 'proveedor_id',
  as: 'ejecutivos'
});
EjecutivoCuentas.belongsTo(Proveedor, {
  foreignKey: 'proveedor_id',
  as: 'proveedor'
});

// Relaciones TipoServicio -> Servicio
TipoServicio.hasMany(Servicio, {
  foreignKey: 'tipo_servicio_id',
  as: 'servicios'
});
Servicio.belongsTo(TipoServicio, {
  foreignKey: 'tipo_servicio_id',
  as: 'tipoServicio'
});

// Relaciones Proveedor -> Servicio
Proveedor.hasMany(Servicio, {
  foreignKey: 'proveedor_id',
  as: 'servicios'
});
Servicio.belongsTo(Proveedor, {
  foreignKey: 'proveedor_id',
  as: 'proveedor'
});

// Relaciones Proveedor -> SoporteNivel
Proveedor.hasMany(SoporteNivel, {
  foreignKey: 'proveedor_id',
  as: 'soporteNiveles'
});
SoporteNivel.belongsTo(Proveedor, {
  foreignKey: 'proveedor_id',
  as: 'proveedor'
});

// Relaciones TipoServicio -> SoporteNivel
TipoServicio.hasMany(SoporteNivel, {
  foreignKey: 'tipo_servicio_id',
  as: 'soporteNiveles'
});
SoporteNivel.belongsTo(TipoServicio, {
  foreignKey: 'tipo_servicio_id',
  as: 'tipoServicio'
});

// Relaciones TipoServicio -> EjecutivoCuentas
TipoServicio.hasMany(EjecutivoCuentas, {
  foreignKey: 'tipo_servicio_id',
  as: 'ejecutivos'
});
EjecutivoCuentas.belongsTo(TipoServicio, {
  foreignKey: 'tipo_servicio_id',
  as: 'tipoServicio'
});

// Relaciones Servicio -> EquipoServicio
Servicio.hasMany(EquipoServicio, {
  foreignKey: 'servicio_id',
  as: 'equipos'
});
EquipoServicio.belongsTo(Servicio, {
  foreignKey: 'servicio_id',
  as: 'servicio'
});

// Relaciones Sede -> EquipoServicio
Sede.hasMany(EquipoServicio, {
  foreignKey: 'sede_id',
  as: 'equiposServicio'
});
EquipoServicio.belongsTo(Sede, {
  foreignKey: 'sede_id',
  as: 'sede'
});

// Relaciones Servicio -> Reclamo
Servicio.hasMany(Reclamo, {
  foreignKey: 'servicio_id',
  as: 'reclamos'
});
Reclamo.belongsTo(Servicio, {
  foreignKey: 'servicio_id',
  as: 'servicio'
});

// Relaciones Sede -> Reclamo
Sede.hasMany(Reclamo, {
  foreignKey: 'sede_id',
  as: 'reclamos'
});
Reclamo.belongsTo(Sede, {
  foreignKey: 'sede_id',
  as: 'sede'
});

// Relaciones EquipoServicio -> Reclamo
EquipoServicio.hasMany(Reclamo, {
  foreignKey: 'equipo_id',
  as: 'reclamos'
});
Reclamo.belongsTo(EquipoServicio, {
  foreignKey: 'equipo_id',
  as: 'equipo'
});

// Relaciones Personal (Creado Por) -> Reclamo
Personal.hasMany(Reclamo, {
  foreignKey: 'creado_por_id',
  as: 'reclamosCreados'
});
Reclamo.belongsTo(Personal, {
  foreignKey: 'creado_por_id',
  as: 'creador'
});

// Relaciones Personal (Asignado A) -> Reclamo
Personal.hasMany(Reclamo, {
  foreignKey: 'asignado_a_id',
  as: 'reclamosAsignados'
});
Reclamo.belongsTo(Personal, {
  foreignKey: 'asignado_a_id',
  as: 'tecnicoAsignado'
});

// Relaciones Sede -> Servicio (muchos a muchos)
const SedeServicio = sequelize.define('SedeServicio', {
  sede_id: {
    type: Sequelize.UUID,
    references: {
      model: Sede,
      key: 'id'
    }
  },
  servicio_id: {
    type: Sequelize.UUID,
    references: {
      model: Servicio,
      key: 'id'
    }
  },
  fecha_contratacion: {
    type: Sequelize.DATEONLY,
    allowNull: true
  },
  fecha_vencimiento: {
    type: Sequelize.DATEONLY,
    allowNull: true
  },
  activo: {
    type: Sequelize.BOOLEAN,
    defaultValue: true
  }
}, {
  tableName: 'sede_servicios',
  indexes: [
    {
      unique: true,
      fields: ['sede_id', 'servicio_id']
    }
  ]
});

Sede.belongsToMany(Servicio, {
  through: SedeServicio,
  foreignKey: 'sede_id',
  otherKey: 'servicio_id',
  as: 'servicios'
});

Servicio.belongsToMany(Sede, {
  through: SedeServicio,
  foreignKey: 'servicio_id',
  otherKey: 'sede_id',
  as: 'sedesServicio'
});

// Relaciones de Remito
// Sede origen
Sede.hasMany(Remito, {
  foreignKey: 'sede_origen_id',
  as: 'remitosOrigen'
});
Remito.belongsTo(Sede, {
  foreignKey: 'sede_origen_id',
  as: 'sedeOrigen'
});

// Sede destino
Sede.hasMany(Remito, {
  foreignKey: 'sede_destino_id',
  as: 'remitosDestino'
});
Remito.belongsTo(Sede, {
  foreignKey: 'sede_destino_id',
  as: 'sedeDestino'
});

// Personal solicitante
Personal.hasMany(Remito, {
  foreignKey: 'solicitante_id',
  as: 'remitosSolicitados'
});
Remito.belongsTo(Personal, {
  foreignKey: 'solicitante_id',
  as: 'solicitante'
});

// Personal técnico asignado
Personal.hasMany(Remito, {
  foreignKey: 'tecnico_asignado_id',
  as: 'remitosAsignados'
});
Remito.belongsTo(Personal, {
  foreignKey: 'tecnico_asignado_id',
  as: 'tecnicoAsignado'
});

// Relaciones Remito -> RemitoDetalle
Remito.hasMany(RemitoDetalle, {
  foreignKey: 'remito_id',
  as: 'detalles'
});
RemitoDetalle.belongsTo(Remito, {
  foreignKey: 'remito_id',
  as: 'remito'
});

// Relaciones Inventario -> RemitoDetalle
Inventario.hasMany(RemitoDetalle, {
  foreignKey: 'inventario_id',
  as: 'detallesRemito'
});
RemitoDetalle.belongsTo(Inventario, {
  foreignKey: 'inventario_id',
  as: 'inventarioDetalle'
});

// Relaciones HistorialMovimiento
Inventario.hasMany(HistorialMovimiento, {
  foreignKey: 'inventario_id',
  as: 'historialMovimientosInventario'
});
HistorialMovimiento.belongsTo(Inventario, {
  foreignKey: 'inventario_id',
  as: 'inventarioMovimiento'
});

Remito.hasMany(HistorialMovimiento, {
  foreignKey: 'remito_id',
  as: 'historialMovimientosRemito'
});
HistorialMovimiento.belongsTo(Remito, {
  foreignKey: 'remito_id',
  as: 'remitoMovimiento'
});

// Sede origen en historial
Sede.hasMany(HistorialMovimiento, {
  foreignKey: 'sede_origen_id',
  as: 'historialMovimientosOrigen'
});
HistorialMovimiento.belongsTo(Sede, {
  foreignKey: 'sede_origen_id',
  as: 'sedeOrigenMovimiento'
});

// Sede destino en historial
Sede.hasMany(HistorialMovimiento, {
  foreignKey: 'sede_destino_id',
  as: 'historialMovimientosDestino'
});
HistorialMovimiento.belongsTo(Sede, {
  foreignKey: 'sede_destino_id',
  as: 'sedeDestinoMovimiento'
});

// Usuario en historial
Personal.hasMany(HistorialMovimiento, {
  foreignKey: 'usuario_id',
  as: 'historialMovimientosPersonal'
});
HistorialMovimiento.belongsTo(Personal, {
  foreignKey: 'usuario_id',
  as: 'usuarioMovimiento'
});

// Relaciones HistoricoInventario
// Remito -> HistoricoInventario
Remito.hasMany(HistoricoInventario, {
  foreignKey: 'remito_id',
  as: 'historicoInventario'
});
HistoricoInventario.belongsTo(Remito, {
  foreignKey: 'remito_id',
  as: 'remito'
});

// Inventario -> HistoricoInventario
Inventario.hasMany(HistoricoInventario, {
  foreignKey: 'inventario_id',
  as: 'historicoInventario'
});
HistoricoInventario.belongsTo(Inventario, {
  foreignKey: 'inventario_id',
  as: 'inventario'
});

// Sede origen -> HistoricoInventario
Sede.hasMany(HistoricoInventario, {
  foreignKey: 'sede_origen_id',
  as: 'historicoInventarioOrigen'
});
HistoricoInventario.belongsTo(Sede, {
  foreignKey: 'sede_origen_id',
  as: 'sedeOrigen'
});

// Sede destino -> HistoricoInventario
Sede.hasMany(HistoricoInventario, {
  foreignKey: 'sede_destino_id',
  as: 'historicoInventarioDestino'
});
HistoricoInventario.belongsTo(Sede, {
  foreignKey: 'sede_destino_id',
  as: 'sedeDestino'
});

// =====================================================
// RELACIONES MÓDULO VISITAS
// =====================================================

// Visita -> Sede
Sede.hasMany(Visita, {
  foreignKey: 'sede_id',
  as: 'visitas'
});
Visita.belongsTo(Sede, {
  foreignKey: 'sede_id',
  as: 'sedePrincipal'
});

// Visita -> Personal (Técnico Asignado)
Personal.hasMany(Visita, {
  foreignKey: 'tecnico_asignado_id',
  as: 'visitasAsignadas'
});
Visita.belongsTo(Personal, {
  foreignKey: 'tecnico_asignado_id',
  as: 'tecnicoAsignado'
});

// Visita -> Personal (Creado Por)
Personal.hasMany(Visita, {
  foreignKey: 'creado_por_id',
  as: 'visitasCreadas'
});
Visita.belongsTo(Personal, {
  foreignKey: 'creado_por_id',
  as: 'creador'
});

// VisitaRecurrencia -> Visita
VisitaRecurrencia.hasMany(Visita, {
  foreignKey: 'recurrencia_id',
  as: 'instancias'
});
Visita.belongsTo(VisitaRecurrencia, {
  foreignKey: 'recurrencia_id',
  as: 'recurrencia'
});

// VisitaRecurrencia -> Sede
Sede.hasMany(VisitaRecurrencia, {
  foreignKey: 'sede_id',
  as: 'recurrenciasVisita'
});
VisitaRecurrencia.belongsTo(Sede, {
  foreignKey: 'sede_id',
  as: 'sede'
});

// VisitaRecurrencia -> Personal (Técnico)
Personal.hasMany(VisitaRecurrencia, {
  foreignKey: 'tecnico_asignado_id',
  as: 'recurrenciasAsignadas'
});
VisitaRecurrencia.belongsTo(Personal, {
  foreignKey: 'tecnico_asignado_id',
  as: 'tecnicoAsignado'
});

// AusenciaTecnico -> Personal
Personal.hasMany(AusenciaTecnico, {
  foreignKey: 'personal_id',
  as: 'ausencias'
});
AusenciaTecnico.belongsTo(Personal, {
  foreignKey: 'personal_id',
  as: 'personal'
});

// GrupoVisita <-> Sede (grupos del cronograma de visitas)
GrupoVisita.belongsToMany(Sede, {
  through: GrupoVisitaSede,
  foreignKey: 'grupo_id',
  otherKey: 'sede_id',
  as: 'sedes'
});
GrupoVisita.hasMany(GrupoVisitaSede, {
  foreignKey: 'grupo_id',
  as: 'integrantes'
});
GrupoVisitaSede.belongsTo(GrupoVisita, {
  foreignKey: 'grupo_id',
  as: 'grupo'
});

// Visita -> VisitaSolicitudPrevia
Visita.hasMany(VisitaSolicitudPrevia, {
  foreignKey: 'visita_id',
  as: 'solicitudesPrevias'
});
VisitaSolicitudPrevia.belongsTo(Visita, {
  foreignKey: 'visita_id',
  as: 'visita'
});

// Visita -> VisitaInforme
Visita.hasOne(VisitaInforme, {
  foreignKey: 'visita_id',
  as: 'informe'
});
VisitaInforme.belongsTo(Visita, {
  foreignKey: 'visita_id',
  as: 'visita'
});

// VisitaInforme -> Personal (Técnico)
Personal.hasMany(VisitaInforme, {
  foreignKey: 'tecnico_id',
  as: 'informesVisita'
});
VisitaInforme.belongsTo(Personal, {
  foreignKey: 'tecnico_id',
  as: 'tecnico'
});

// VisitaInforme -> Personal (Editor - quien editó el informe)
Personal.hasMany(VisitaInforme, {
  foreignKey: 'editado_por_id',
  as: 'informesEditados'
});
VisitaInforme.belongsTo(Personal, {
  foreignKey: 'editado_por_id',
  as: 'editor'
});

// VisitaInforme -> VisitaProblemaResuelto
VisitaInforme.hasMany(VisitaProblemaResuelto, {
  foreignKey: 'informe_id',
  as: 'problemasResueltos'
});

// VisitaInforme -> VisitaImagen
VisitaInforme.hasMany(VisitaImagen, {
  foreignKey: 'informe_id',
  as: 'imagenes'
});
VisitaImagen.belongsTo(VisitaInforme, {
  foreignKey: 'informe_id',
  as: 'informe'
});

// Sede -> SedeImagen
Sede.hasMany(SedeImagen, {
  foreignKey: 'sede_id',
  as: 'imagenes'
});
SedeImagen.belongsTo(Sede, {
  foreignKey: 'sede_id',
  as: 'sede'
});
SedeImagen.belongsTo(Personal, {
  foreignKey: 'subido_por_id',
  as: 'subidoPor'
});
VisitaProblemaResuelto.belongsTo(VisitaInforme, {
  foreignKey: 'informe_id',
  as: 'informe'
});

// CategoriaProblema -> VisitaProblemaResuelto
CategoriaProblema.hasMany(VisitaProblemaResuelto, {
  foreignKey: 'categoria_id',
  as: 'problemasResueltos'
});
VisitaProblemaResuelto.belongsTo(CategoriaProblema, {
  foreignKey: 'categoria_id',
  as: 'categoriaProblema' // Cambiado de 'categoria' para evitar conflicto con el campo ENUM 'categoria'
});

// =====================================================
// HOOKS Y FUNCIONES AUTOMÁTICAS
// =====================================================

// Hook para crear historial de movimientos automáticamente
RemitoDetalle.addHook('afterCreate', async (remitoDetalle, options) => {
  try {
    // Obtener el remito completo
    const remito = await Remito.findByPk(remitoDetalle.remito_id, {
      transaction: options.transaction
    });

    if (remito) {
      // Crear registro en historial
      await HistorialMovimiento.create({
        inventario_id: remitoDetalle.inventario_id,
        remito_id: remito.id,
        sede_origen_id: remito.sede_origen_id,
        sede_destino_id: remito.sede_destino_id,
        tipo_movimiento: remitoDetalle.es_prestamo ? 'prestamo' : 'transferencia',
        fecha_movimiento: new Date(),
        observaciones: `${remitoDetalle.es_prestamo ? 'Préstamo' : 'Transferencia'} vía remito ${remito.numero_remito}`
      }, { transaction: options.transaction });
    }
  } catch (error) {
    logger.error('Error creando historial de movimiento en hook afterCreate de RemitoDetalle:', {
      remitoDetalleId: remitoDetalle.id,
      remitoId: remitoDetalle.remito_id,
      error: error.message,
      stack: error.stack
    });
    throw error; // Propagate error to rollback transaction
  }
});

// Hook para actualizar ubicación del inventario cuando se entrega remito
Remito.addHook('afterUpdate', async (remito, options) => {
  if (remito.changed('estado') && remito.estado === 'entregado') {
    try {
      // Obtener todos los detalles del remito
      const detalles = await RemitoDetalle.findAll({
        where: { remito_id: remito.id },
        include: ['inventarioDetalle'],
        transaction: options.transaction
      });

      // Actualizar la sede de cada item de inventario (siempre, independientemente de si es préstamo)
      for (const detalle of detalles) {
        await detalle.inventarioDetalle.update({
          sede_id: remito.sede_destino_id
        }, { transaction: options.transaction });
      }
    } catch (error) {
      logger.error('Error actualizando ubicación de inventario en hook afterUpdate de Remito:', {
        remitoId: remito.id,
        remitoNumero: remito.numero_remito,
        error: error.message,
        stack: error.stack
      });
      throw error; // Propagate error to rollback transaction
    }
  }
});

// =====================================================
// RELACIONES ASIGNACION INVENTARIO (Inventario <-> Personal)
// =====================================================
Personal.hasMany(AsignacionInventario, {
  foreignKey: 'personal_id',
  as: 'asignacionesInventario'
});
AsignacionInventario.belongsTo(Personal, {
  foreignKey: 'personal_id',
  as: 'personal'
});

Inventario.hasMany(AsignacionInventario, {
  foreignKey: 'inventario_id',
  as: 'asignaciones'
});
AsignacionInventario.belongsTo(Inventario, {
  foreignKey: 'inventario_id',
  as: 'inventario'
});

// =====================================================
// NOVEDADES DE MOVIMIENTO DE PERSONAL (sync Entra ID)
// =====================================================
NovedadMovimientoPersonal.belongsTo(Personal, {
  foreignKey: 'personal_id',
  as: 'personal'
});
NovedadMovimientoPersonal.belongsTo(Sede, {
  foreignKey: 'sede_anterior_id',
  as: 'sedeAnterior'
});
NovedadMovimientoPersonal.belongsTo(Sede, {
  foreignKey: 'sede_nueva_id',
  as: 'sedeNueva'
});
NovedadMovimientoPersonal.belongsTo(Personal, {
  foreignKey: 'resuelto_por_id',
  as: 'resueltoPor'
});

// =====================================================
// PUESTOS (organigrama de RRHH)
// =====================================================
Puesto.belongsTo(Puesto, { foreignKey: 'puesto_superior_id', as: 'superior' });
Puesto.hasMany(Puesto, { foreignKey: 'puesto_superior_id', as: 'subordinados' });
Puesto.belongsTo(Sede, { foreignKey: 'sede_id', as: 'sede' });
Puesto.hasMany(Personal, { foreignKey: 'puesto_id', as: 'ocupantes' });
Personal.belongsTo(Puesto, { foreignKey: 'puesto_id', as: 'puesto' });

// =====================================================
// PEDIDOS DE EQUIPO (autogestión)
// =====================================================
PedidoEquipo.belongsTo(Personal, { foreignKey: 'solicitante_personal_id', as: 'solicitante' });
PedidoEquipo.belongsTo(Personal, { foreignKey: 'aprobador_personal_id', as: 'aprobador' });
PedidoEquipo.belongsTo(Puesto, { foreignKey: 'aprobador_puesto_id', as: 'aprobadorPuesto' });
PedidoEquipo.belongsTo(Inventario, { foreignKey: 'inventario_anterior_id', as: 'inventarioAnterior' });
PedidoEquipo.belongsTo(SolicitudAsignacion, { foreignKey: 'solicitud_asignacion_id', as: 'solicitud' });
PedidoEquipo.hasMany(PedidoEquipoAdjunto, { foreignKey: 'pedido_id', as: 'adjuntos' });
PedidoEquipoAdjunto.belongsTo(PedidoEquipo, { foreignKey: 'pedido_id', as: 'pedido' });
SolicitudAsignacion.belongsTo(PedidoEquipo, { foreignKey: 'pedido_equipo_id', as: 'pedidoEquipo' });

// =====================================================
// RELACIONES SOLICITUDES DE COMPRA DE EQUIPOS
// =====================================================

// Catálogo de equipos
CatalogoEquipo.hasMany(SolicitudCompra, {
  foreignKey: 'infra_catalogo_equipo_id',
  as: 'solicitudes'
});
SolicitudCompra.belongsTo(CatalogoEquipo, {
  foreignKey: 'infra_catalogo_equipo_id',
  as: 'catalogoEquipo'
});

// Personal -> Solicitudes (varios roles en la misma solicitud)
SolicitudCompra.belongsTo(Personal, {
  foreignKey: 'beneficiario_personal_id',
  as: 'beneficiario'
});
SolicitudCompra.belongsTo(Personal, {
  foreignKey: 'solicitante_personal_id',
  as: 'solicitante'
});
SolicitudCompra.belongsTo(Personal, {
  foreignKey: 'infra_aprobador_id',
  as: 'infraAprobador'
});
SolicitudCompra.belongsTo(Personal, {
  foreignKey: 'rrhh_aprobador_id',
  as: 'rrhhAprobador'
});
SolicitudCompra.belongsTo(Personal, {
  foreignKey: 'compras_responsable_id',
  as: 'comprasResponsable'
});
SolicitudCompra.belongsTo(Personal, {
  foreignKey: 'rechazo_por_id',
  as: 'rechazadoPor'
});
SolicitudCompra.belongsTo(Personal, {
  foreignKey: 'cancelado_por_id',
  as: 'canceladoPor'
});

// Inventario -> Solicitud (equipo a reponer y equipo creado al cierre)
SolicitudCompra.belongsTo(Inventario, {
  foreignKey: 'inventario_actual_id',
  as: 'inventarioActual'
});
SolicitudCompra.belongsTo(Inventario, {
  foreignKey: 'inventario_creado_id',
  as: 'inventarioCreado'
});

// Adjuntos
SolicitudCompra.hasMany(SolicitudCompraAdjunto, {
  foreignKey: 'solicitud_id',
  as: 'adjuntos',
  onDelete: 'CASCADE'
});
SolicitudCompraAdjunto.belongsTo(SolicitudCompra, {
  foreignKey: 'solicitud_id',
  as: 'solicitud'
});
SolicitudCompraAdjunto.belongsTo(Personal, {
  foreignKey: 'subido_por_id',
  as: 'subidoPor'
});

// Historial / timeline
SolicitudCompra.hasMany(SolicitudCompraHistorial, {
  foreignKey: 'solicitud_id',
  as: 'historial',
  onDelete: 'CASCADE'
});
SolicitudCompraHistorial.belongsTo(SolicitudCompra, {
  foreignKey: 'solicitud_id',
  as: 'solicitud'
});
SolicitudCompraHistorial.belongsTo(Personal, {
  foreignKey: 'actor_personal_id',
  as: 'actor'
});

// =====================================================
// RELACIONES MÓDULO SOLICITUDES DE ASIGNACIÓN
// =====================================================

// CategoriaEquipo <-> Inventario
CategoriaEquipo.hasMany(Inventario, { foreignKey: 'categoria_id', as: 'equipos' });
Inventario.belongsTo(CategoriaEquipo, { foreignKey: 'categoria_id', as: 'categoria' });

// SolicitudAsignacion -> Personal (múltiples roles)
SolicitudAsignacion.belongsTo(Personal, { foreignKey: 'beneficiario_personal_id', as: 'beneficiario' });
SolicitudAsignacion.belongsTo(Personal, { foreignKey: 'solicitante_personal_id', as: 'solicitante' });
SolicitudAsignacion.belongsTo(Personal, { foreignKey: 'infra_asignador_id', as: 'infraAsignador' });
SolicitudAsignacion.belongsTo(Personal, { foreignKey: 'rrhh_aprobador_id', as: 'rrhhAprobador' });
SolicitudAsignacion.belongsTo(Personal, { foreignKey: 'cierre_personal_id', as: 'cierrePor' });
SolicitudAsignacion.belongsTo(Personal, { foreignKey: 'rechazo_por_id', as: 'rechazadoPor' });
SolicitudAsignacion.belongsTo(Personal, { foreignKey: 'cancelado_por_id', as: 'canceladoPor' });

// SolicitudAsignacion -> Inventario
SolicitudAsignacion.belongsTo(Inventario, { foreignKey: 'inventario_anterior_id', as: 'inventarioAnterior' });
SolicitudAsignacion.belongsTo(Inventario, { foreignKey: 'inventario_asignado_id', as: 'inventarioAsignado' });

// SolicitudAsignacion -> CategoriaEquipo
SolicitudAsignacion.belongsTo(CategoriaEquipo, { foreignKey: 'categoria_id', as: 'categoria' });

// SolicitudAsignacion -> Remito
SolicitudAsignacion.belongsTo(Remito, { foreignKey: 'remito_id', as: 'remito' });

// Adjuntos
SolicitudAsignacion.hasMany(SolicitudAsignacionAdjunto, {
  foreignKey: 'solicitud_id',
  as: 'adjuntos',
  onDelete: 'CASCADE'
});
SolicitudAsignacionAdjunto.belongsTo(SolicitudAsignacion, { foreignKey: 'solicitud_id', as: 'solicitud' });
SolicitudAsignacionAdjunto.belongsTo(Personal, { foreignKey: 'subido_por_id', as: 'subidoPor' });

// Historial
SolicitudAsignacion.hasMany(SolicitudAsignacionHistorial, {
  foreignKey: 'solicitud_id',
  as: 'historial',
  onDelete: 'CASCADE'
});
SolicitudAsignacionHistorial.belongsTo(SolicitudAsignacion, { foreignKey: 'solicitud_id', as: 'solicitud' });
SolicitudAsignacionHistorial.belongsTo(Personal, { foreignKey: 'actor_personal_id', as: 'actor' });

// =====================================================
// EXPORTAR TODOS LOS MODELOS
// =====================================================

const models = {
  // Infraestructura
  sequelize,
  Sequelize,

  // Modelos principales
  Empresa,
  Sede,
  Personal,
  PersonalSede,
  SedeAsignacion,
  TipoArticulo,
  Rol,
  Inventario,

  // Proveedores y servicios
  Proveedor,
  EjecutivoCuentas,
  TipoServicio,
  Servicio,
  SoporteNivel,
  EquipoServicio,
  Reclamo,
  Garantia,

  // Remitos y movimientos
  Remito,
  RemitoDetalle,
  HistorialMovimiento,
  HistoricoInventario,

  // Auditoría
  Auditoria,

  // Tablas intermedias
  SedeServicio,

  // Módulo Visitas
  Visita,
  VisitaRecurrencia,
  AusenciaTecnico,
  GrupoVisita,
  GrupoVisitaSede,
  VisitaSolicitudPrevia,
  VisitaInforme,
  VisitaProblemaResuelto,
  VisitaChecklistItem,
  VisitaImagen,
  SedeImagen,
  CategoriaProblema,

  // Asignaciones de inventario a personal
  AsignacionInventario,

  // Solicitudes de compra de equipos
  CatalogoEquipo,
  SolicitudCompra,
  SolicitudCompraAdjunto,
  SolicitudCompraHistorial,

  // Solicitudes de asignación de equipos
  CategoriaEquipo,
  SolicitudAsignacion,
  SolicitudAsignacionHistorial,
  SolicitudAsignacionAdjunto,
  NovedadMovimientoPersonal,
  Puesto,
  PedidoEquipo,
  PedidoEquipoAdjunto
};

// Agregar métodos de asociación globales
models.syncDatabase = async (force = false) => {
  try {
    await sequelize.sync({ force, alter: !force });
    // console.log('✅ Base de datos sincronizada correctamente');
  } catch (error) {
    logger.error('Error sincronizando base de datos:', error);
    throw error;
  }
};

export default models;

// Named exports para imports destructurados
export {
  sequelize,
  Sequelize,
  Empresa,
  Sede,
  Personal,
  PersonalSede,
  SedeAsignacion,
  TipoArticulo,
  Rol,
  Inventario,
  Proveedor,
  EjecutivoCuentas,
  TipoServicio,
  Servicio,
  SoporteNivel,
  EquipoServicio,
  Reclamo,
  Garantia,
  Remito,
  RemitoDetalle,
  HistorialMovimiento,
  HistoricoInventario,
  Auditoria,
  SedeServicio,
  Visita,
  VisitaRecurrencia,
  AusenciaTecnico,
  GrupoVisita,
  GrupoVisitaSede,
  VisitaSolicitudPrevia,
  VisitaInforme,
  VisitaProblemaResuelto,
  VisitaChecklistItem,
  VisitaImagen,
  SedeImagen,
  CategoriaProblema,
  AsignacionInventario,
  CatalogoEquipo,
  SolicitudCompra,
  SolicitudCompraAdjunto,
  SolicitudCompraHistorial,
  CategoriaEquipo,
  SolicitudAsignacion,
  SolicitudAsignacionHistorial,
  SolicitudAsignacionAdjunto,
  NovedadMovimientoPersonal,
  Puesto,
  PedidoEquipo,
  PedidoEquipoAdjunto
};
