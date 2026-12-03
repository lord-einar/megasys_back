// src/models/PedidoEquipoAdjunto.js
import { DataTypes } from 'sequelize';
import { sequelize } from '../shared/utils/database.js';
import { randomUUID as uuidv4 } from 'node:crypto';

/** Denuncia o foto de rotura de un pedido de autogestión (se copia a la solicitud al aprobarse). */
const PedidoEquipoAdjunto = sequelize.define('PedidoEquipoAdjunto', {
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: () => uuidv4() },
  pedido_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'pedidos_equipo', key: 'id' } },
  tipo: { type: DataTypes.ENUM('denuncia', 'rotura'), allowNull: false },
  filename: { type: DataTypes.STRING(255), allowNull: false },
  url: { type: DataTypes.TEXT, allowNull: false },
  nombre_original: { type: DataTypes.STRING(255), allowNull: true },
  tamanio: { type: DataTypes.INTEGER, allowNull: true },
  mime_type: { type: DataTypes.STRING(100), allowNull: true }
}, {
  tableName: 'pedido_equipo_adjuntos'
});

export default PedidoEquipoAdjunto;
