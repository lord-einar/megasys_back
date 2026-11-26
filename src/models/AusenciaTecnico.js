// src/models/AusenciaTecnico.js
// Ausencia de un técnico (vacaciones, licencia): sin visitas programadas esos días.
import { DataTypes } from 'sequelize';
import { sequelize } from '../shared/utils/database.js';
import { randomUUID as uuidv4 } from 'node:crypto';

const AusenciaTecnico = sequelize.define('AusenciaTecnico', {
    id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: () => uuidv4()
    },
    personal_id: {
        type: DataTypes.UUID,
        allowNull: false
    },
    fecha_desde: {
        type: DataTypes.DATEONLY,
        allowNull: false
    },
    fecha_hasta: {
        type: DataTypes.DATEONLY,
        allowNull: false
    },
    motivo: {
        type: DataTypes.STRING(255),
        allowNull: false,
        defaultValue: 'Vacaciones'
    },
    creado_por_id: {
        type: DataTypes.UUID,
        allowNull: true
    }
}, {
    tableName: 'ausencias_tecnico'
});

export default AusenciaTecnico;
