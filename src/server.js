// src/server.js
import 'dotenv/config';
import fs from 'fs';
import app from './app.js';
import { connectDatabase, sequelize } from './shared/utils/database.js';
import logger from './shared/utils/logger.js';

const PORT = process.env.PORT || 4000;

// Función para inicializar el servidor
const initializeServer = async () => {
  try {
    logger.info('🔄 Intentando conectar a la base de datos...');

    // Conectar a la base de datos (con timeout y fallback)
    try {
      await Promise.race([
        connectDatabase(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('DB connection timeout')), 15000)
        )
      ]);
    } catch (dbError) {
      logger.warn('No se pudo conectar a la base de datos inicialmente:', dbError.message);
      logger.warn('El servidor continuará iniciándose. La BD puede estar disponible en breve.');
    }

    // Crear directorio de logs si no existe
    const logsDir = 'logs';
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
    }

    // Iniciar servidor
    const server = app.listen(PORT, async () => {
      logger.info(`🚀 Servidor ejecutándose en puerto ${PORT}`);
      logger.info(`📊 Entorno: ${process.env.NODE_ENV}`);
      logger.info(`🔗 URL: http://localhost:${PORT}`);
      logger.info(`🏥 Health check: http://localhost:${PORT}/health`);

      // Iniciar Scheduler de Visitas
      try {
        const { default: visitasScheduler } = await import('./modules/visitas/jobs/visitasScheduler.js');
        visitasScheduler.iniciar();
      } catch (schedulerError) {
        logger.error('Error iniciando scheduler de visitas:', schedulerError);
      }

      // Iniciar Cron Job para Sincronización Entra ID (3:00 AM todos los días)
      try {
        const cron = await import('node-cron');
        const entraSyncService = await import('./modules/personal/services/entraSyncService.js');

        cron.schedule('0 3 * * *', async () => {
          logger.info('⏰ Ejecutando cron job: Sincronización Entra ID');
          await entraSyncService.default.syncGerentes();
        });

        logger.info('⏰ Cron job de Entra ID configurado (03:00 AM)');
      } catch (cronError) {
        logger.error('Error iniciando cron job Entra ID:', cronError);
      }

      // Cron job: verificación diaria de stock por categoría (8:00 AM)
      try {
        const cron = await import('node-cron');
        const stockAlertDiario = await import('./modules/solicitudesAsignacion/services/stockAlertDiarioService.js');

        cron.schedule('0 8 * * *', async () => {
          logger.info('⏰ Ejecutando cron job: verificación de stock por categoría');
          await stockAlertDiario.default.ejecutar();
        }, { timezone: 'America/Argentina/Buenos_Aires' });

        logger.info('⏰ Cron job de stock diario configurado (08:00 AM Argentina)');
      } catch (cronError) {
        logger.error('Error iniciando cron job de stock diario:', cronError);
      }

      // Cron job: recordatorios y vencimiento de pedidos de autogestión
      // (cada hora de 8 a 20, para no mandar mails de noche)
      try {
        const cron = await import('node-cron');
        const pedidoEquipoService = await import('./modules/autogestion/services/pedidoEquipoService.js');

        cron.schedule('0 8-20 * * *', async () => {
          const r = await pedidoEquipoService.default.procesarPendientes();
          if (r.recordatorios || r.vencidos) logger.info('⏰ Pedidos de autogestión procesados', r);
        }, { timezone: 'America/Argentina/Buenos_Aires' });

        logger.info('⏰ Cron job de pedidos de autogestión configurado (cada hora, 08 a 20 Argentina)');
      } catch (cronError) {
        logger.error('Error iniciando cron job de pedidos de autogestión:', cronError);
      }
    });

    // Manejo de errores del servidor
    server.on('error', (error) => {
      logger.error('Error del servidor:', error);
    });

    // Manejo de cierre graceful
    const gracefulShutdown = () => {
      logger.info('Señal de terminación recibida, cerrando servidor...');
      server.close(async () => {
        try {
          await sequelize.close();
          logger.info('Conexión a la base de datos cerrada');
          logger.info('Servidor cerrado correctamente');
          process.exit(0);
        } catch (error) {
          logger.error('Error al cerrar conexiones:', error);
          process.exit(1);
        }
      });
    };

    process.on('SIGTERM', gracefulShutdown);
    process.on('SIGINT', gracefulShutdown);

    return server;
  } catch (error) {
    logger.error('Error al inicializar el servidor:', error);
    process.exit(1);
  }
};

// Inicializar servidor
initializeServer();