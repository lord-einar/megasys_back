// src/models/PedidoEquipo.js
import { DataTypes } from 'sequelize';
import { sequelize } from '../shared/utils/database.js';
import { randomUUID as uuidv4 } from 'node:crypto';
import SolicitudAsignacion from './SolicitudAsignacion.js';

const ESTADOS = ['pendiente_superior', 'aprobado', 'rechazado', 'vencido', 'cancelado'];

/**
 * Pedido de equipo hecho por una persona para sí misma desde la autogestión.
 * Espera la aprobación de su superior; al aprobarse se crea la
 * SolicitudAsignacion (solicitud_asignacion_id). Ver docs/context/flows/autogestion.md.
 */
const PedidoEquipo = sequelize.define('PedidoEquipo', {
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: () => uuidv4() },
  numero: { type: DataTypes.INTEGER, autoIncrement: true, allowNull: false, unique: true },
  solicitante_personal_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'personal', key: 'id' } },
  tipo_equipo: { type: DataTypes.ENUM(...SolicitudAsignacion.TIPOS_EQUIPO), allowNull: false },
  motivo: { type: DataTypes.ENUM(...SolicitudAsignacion.MOTIVOS), allowNull: false },
  observacion: { type: DataTypes.TEXT, allowNull: false },
  inventario_anterior_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'inventario', key: 'id' } },
  denuncia_presentada: { type: DataTypes.BOOLEAN, allowNull: true },
  estado: { type: DataTypes.ENUM(...ESTADOS), allowNull: false, defaultValue: 'pendiente_superior' },
  aprobador_personal_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'personal', key: 'id' } },
  aprobador_puesto_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'puestos', key: 'id' } },
  autoaprobado: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  decision_fecha: { type: DataTypes.DATE, allowNull: true },
  nota_aprobacion: { type: DataTypes.TEXT, allowNull: true },
  motivo_rechazo: { type: DataTypes.TEXT, allowNull: true },
  vence_en: { type: DataTypes.DATE, allowNull: true },
  recordatorios_enviados: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  ultimo_recordatorio_en: { type: DataTypes.DATE, allowNull: true },
  solicitud_asignacion_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'solicitudes_asignacion', key: 'id' } }
}, {
  tableName: 'pedidos_equipo'
});

PedidoEquipo.ESTADOS = ESTADOS;
PedidoEquipo.prototype.getCodigo = function () {
  return `PE-${String(this.numero).padStart(4, '0')}`;
};

export default PedidoEquipo;
