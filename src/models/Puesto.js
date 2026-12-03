// src/models/Puesto.js
import { DataTypes } from 'sequelize';
import { sequelize } from '../shared/utils/database.js';
import { randomUUID as uuidv4 } from 'node:crypto';

/**
 * Nodo del organigrama que administra RRHH. Depende de un puesto superior y
 * puede estar asociado a una sede (p. ej. "Coordinador de venta – Palermo") o
 * ser genérico. Las personas lo ocupan vía personal.puesto_id.
 */
const Puesto = sequelize.define('Puesto', {
  id: {
    type: DataTypes.UUID,
    primaryKey: true,
    defaultValue: () => uuidv4()
  },
  codigo: {
    type: DataTypes.STRING(50),
    allowNull: true,
    unique: true
  },
  nombre: {
    type: DataTypes.STRING(120),
    allowNull: false,
    validate: {
      notEmpty: { msg: 'El nombre del puesto es requerido' }
    }
  },
  sede_id: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'sedes', key: 'id' }
  },
  puesto_superior_id: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'puestos', key: 'id' }
  },
  activo: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  }
}, {
  tableName: 'puestos',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  underscored: true
});

export default Puesto;
