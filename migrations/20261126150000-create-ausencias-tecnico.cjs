'use strict';

// Ausencias de técnicos (vacaciones, licencias): el cronograma de visitas no
// programa esos días y las visitas ya programadas se cancelan (ADR 0012).
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('ausencias_tecnico', {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        allowNull: false
      },
      personal_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'personal', key: 'id' },
        onDelete: 'CASCADE'
      },
      fecha_desde: {
        type: Sequelize.DATEONLY,
        allowNull: false
      },
      fecha_hasta: {
        type: Sequelize.DATEONLY,
        allowNull: false
      },
      motivo: {
        type: Sequelize.STRING(255),
        allowNull: false,
        defaultValue: 'Vacaciones'
      },
      creado_por_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'personal', key: 'id' },
        onDelete: 'SET NULL'
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false
      }
    });
    await queryInterface.addIndex('ausencias_tecnico', ['personal_id', 'fecha_desde', 'fecha_hasta']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('ausencias_tecnico');
  }
};
