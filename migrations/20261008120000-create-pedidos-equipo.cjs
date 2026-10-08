'use strict';

/**
 * Autogestión de pedidos de equipos (etapa 3).
 *
 * - pedidos_equipo: pedido que hace una persona para sí misma. Espera la
 *   aprobación de su superior y recién al aprobarse se crea la solicitud de
 *   asignación (no entra a los listados ni conteos hasta entonces).
 * - pedido_equipo_adjuntos: denuncia / foto de rotura subidas con el pedido;
 *   se copian a la solicitud al aprobarse.
 * - solicitudes_asignacion.pedido_equipo_id: de qué pedido salió la solicitud.
 * - enum solicitante_grupo += 'autogestion'.
 *
 * Solo agrega: no modifica datos existentes. El valor de enum no se quita en
 * el down (Postgres no permite quitar valores sin recrear el tipo).
 */
const TIPOS_EQUIPO = ['celular', 'notebook', 'pc_escritorio'];
const MOTIVOS = ['nuevo_ingreso', 'nuevo_puesto', 'reposicion_robo', 'reposicion_perdida', 'reposicion_rotura', 'cambio_equipo', 'otro'];
const ESTADOS = ['pendiente_superior', 'aprobado', 'rechazado', 'vencido', 'cancelado'];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      "ALTER TYPE enum_solicitudes_asignacion_solicitante_grupo ADD VALUE IF NOT EXISTS 'autogestion';"
    );

    const timestamps = {
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
    };

    await queryInterface.createTable('pedidos_equipo', {
      id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
      numero: { type: Sequelize.INTEGER, autoIncrement: true, allowNull: false, unique: true },
      solicitante_personal_id: {
        type: Sequelize.UUID, allowNull: false, references: { model: 'personal', key: 'id' }
      },
      tipo_equipo: { type: Sequelize.ENUM(...TIPOS_EQUIPO), allowNull: false },
      motivo: { type: Sequelize.ENUM(...MOTIVOS), allowNull: false },
      observacion: { type: Sequelize.TEXT, allowNull: false },
      inventario_anterior_id: {
        type: Sequelize.UUID, allowNull: true, references: { model: 'inventario', key: 'id' }, onDelete: 'SET NULL'
      },
      denuncia_presentada: { type: Sequelize.BOOLEAN, allowNull: true },
      estado: { type: Sequelize.ENUM(...ESTADOS), allowNull: false, defaultValue: 'pendiente_superior' },
      // Aprobador elegido al crear el pedido (ocupante del primer superior con alguien)
      aprobador_personal_id: {
        type: Sequelize.UUID, allowNull: true, references: { model: 'personal', key: 'id' }
      },
      aprobador_puesto_id: {
        type: Sequelize.UUID, allowNull: true, references: { model: 'puestos', key: 'id' }, onDelete: 'SET NULL'
      },
      autoaprobado: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      decision_fecha: { type: Sequelize.DATE, allowNull: true },
      nota_aprobacion: { type: Sequelize.TEXT, allowNull: true },
      motivo_rechazo: { type: Sequelize.TEXT, allowNull: true },
      // Recordatorios y vencimiento (etapa 5)
      vence_en: { type: Sequelize.DATE, allowNull: true },
      recordatorios_enviados: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      ultimo_recordatorio_en: { type: Sequelize.DATE, allowNull: true },
      solicitud_asignacion_id: {
        type: Sequelize.UUID, allowNull: true, references: { model: 'solicitudes_asignacion', key: 'id' }, onDelete: 'SET NULL'
      },
      ...timestamps
    });
    await queryInterface.addIndex('pedidos_equipo', ['solicitante_personal_id']);
    await queryInterface.addIndex('pedidos_equipo', ['estado']);
    await queryInterface.addIndex('pedidos_equipo', ['aprobador_personal_id']);

    await queryInterface.createTable('pedido_equipo_adjuntos', {
      id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
      pedido_id: {
        type: Sequelize.UUID, allowNull: false, references: { model: 'pedidos_equipo', key: 'id' }, onDelete: 'CASCADE'
      },
      tipo: { type: Sequelize.ENUM('denuncia', 'rotura'), allowNull: false },
      filename: { type: Sequelize.STRING(255), allowNull: false },
      url: { type: Sequelize.TEXT, allowNull: false },
      nombre_original: { type: Sequelize.STRING(255), allowNull: true },
      tamanio: { type: Sequelize.INTEGER, allowNull: true },
      mime_type: { type: Sequelize.STRING(100), allowNull: true },
      ...timestamps
    });
    await queryInterface.addIndex('pedido_equipo_adjuntos', ['pedido_id']);

    await queryInterface.addColumn('solicitudes_asignacion', 'pedido_equipo_id', {
      type: Sequelize.UUID,
      allowNull: true,
      references: { model: 'pedidos_equipo', key: 'id' },
      onDelete: 'SET NULL'
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('solicitudes_asignacion', 'pedido_equipo_id');
    await queryInterface.dropTable('pedido_equipo_adjuntos');
    await queryInterface.dropTable('pedidos_equipo');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_pedido_equipo_adjuntos_tipo";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_pedidos_equipo_tipo_equipo";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_pedidos_equipo_motivo";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_pedidos_equipo_estado";');
  }
};
