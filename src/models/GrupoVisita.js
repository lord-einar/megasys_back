// src/models/GrupoVisita.js
// Grupo de sedes que el cronograma visita siempre el mismo día.
import { DataTypes } from 'sequelize';
import { sequelize } from '../shared/utils/database.js';
import { randomUUID as uuidv4 } from 'node:crypto';

const GrupoVisita = sequelize.define('GrupoVisita', {
    id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: () => uuidv4()
    },
    nombre: {
        type: DataTypes.STRING(100),
        allowNull: true
    },
    creado_por_id: {
        type: DataTypes.UUID,
        allowNull: true
    }
}, {
    tableName: 'grupos_visita'
});

export default GrupoVisita;
