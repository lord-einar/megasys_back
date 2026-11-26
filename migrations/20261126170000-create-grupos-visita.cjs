'use strict';

// Grupos de sedes que el cronograma visita siempre el mismo día (ADR 0012).
// Una sede está a lo sumo en un grupo.
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('grupos_visita', {
      id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
      nombre: { type: Sequelize.STRING(100), allowNull: true },
      creado_por_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'personal', key: 'id' },
        onDelete: 'SET NULL'
      },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false }
    });
    await queryInterface.createTable('grupo_visita_sedes', {
      grupo_id: {
        type: Sequelize.UUID,
        allowNull: false,
        primaryKey: true,
        references: { model: 'grupos_visita', key: 'id' },
        onDelete: 'CASCADE'
      },
      sede_id: {
        type: Sequelize.UUID,
        allowNull: false,
        primaryKey: true,
        unique: true,
        references: { model: 'sedes', key: 'id' },
        onDelete: 'CASCADE'
      },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false }
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('grupo_visita_sedes');
    await queryInterface.dropTable('grupos_visita');
  }
};
