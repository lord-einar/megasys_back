'use strict';

/**
 * Estructura de puestos que administra RRHH (organigrama): cada puesto depende
 * de un puesto superior y puede estar asociado a una sede. Cada persona ocupa
 * a lo sumo un puesto (personal.puesto_id). La usa la autogestión de pedidos de
 * equipos para saber a quién pedirle la aprobación.
 *
 * Solo agrega una tabla y una columna nullable: no toca datos existentes.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('puestos', {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        allowNull: false
      },
      // Código opcional para relacionar filas al importar el Excel de RRHH
      codigo: {
        type: Sequelize.STRING(50),
        allowNull: true,
        unique: true
      },
      nombre: {
        type: Sequelize.STRING(120),
        allowNull: false
      },
      sede_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'sedes', key: 'id' },
        onDelete: 'SET NULL'
      },
      puesto_superior_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'puestos', key: 'id' },
        onDelete: 'SET NULL'
      },
      activo: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    await queryInterface.addIndex('puestos', ['puesto_superior_id']);
    await queryInterface.addIndex('puestos', ['sede_id']);

    await queryInterface.addColumn('personal', 'puesto_id', {
      type: Sequelize.UUID,
      allowNull: true,
      references: { model: 'puestos', key: 'id' },
      onDelete: 'SET NULL'
    });
    await queryInterface.addIndex('personal', ['puesto_id']);
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('personal', 'puesto_id');
    await queryInterface.dropTable('puestos');
  }
};
