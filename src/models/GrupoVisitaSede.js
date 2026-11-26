// src/models/GrupoVisitaSede.js
// Sedes de un grupo de visita (una sede está a lo sumo en un grupo).
import { DataTypes } from 'sequelize';
import { sequelize } from '../shared/utils/database.js';

const GrupoVisitaSede = sequelize.define('GrupoVisitaSede', {
    grupo_id: {
        type: DataTypes.UUID,
        primaryKey: true,
        allowNull: false
    },
    sede_id: {
        type: DataTypes.UUID,
        primaryKey: true,
        allowNull: false,
        unique: true
    }
}, {
    tableName: 'grupo_visita_sedes'
});

export default GrupoVisitaSede;
