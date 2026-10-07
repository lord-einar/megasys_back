/**
 * Organigrama de PRUEBA para desarrollo local (hasta tener el Excel de RRHH).
 * Ejecutar: node --env-file=.env scripts/seed-puestos-dev.mjs
 *
 * - Solo corre contra una base local (DB_HOST localhost) y nunca en producción.
 * - Es idempotente: los puestos se identifican por código "DEV-*". Con --borrar
 *   elimina los puestos DEV-* y libera a sus ocupantes.
 * - Los puestos que APRUEBAN los ocupan solo los usuarios de desarrollo (sus
 *   mails son del desarrollador); el personal real va en puestos hoja, que
 *   nunca aprueban, para no mandar mails a gente real.
 * - Hay vacantes a propósito para probar el escalamiento al superior.
 */
import { Op } from 'sequelize';

if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1'].includes(process.env.DB_HOST)) {
  console.error('❌ Este script solo corre contra una base local (DB_HOST=localhost) y fuera de producción.');
  process.exit(1);
}

const { Personal, Puesto, Rol, Sede, sequelize } = await import('../src/models/index.js');

const DEV_EMAILS = {
  infra: 'germanojeda83@gmail.com',
  rrhh: 'germanojedait@gmail.com',
  compras: 'germanojeda@outlook.com.ar'
};

const borrar = async () => {
  const dev = await Puesto.findAll({ where: { codigo: { [Op.like]: 'DEV-%' } }, attributes: ['id'] });
  const ids = dev.map(p => p.id);
  if (!ids.length) return;
  await Personal.update({ puesto_id: null }, { where: { puesto_id: { [Op.in]: ids } } });
  await Puesto.update({ puesto_superior_id: null }, { where: { id: { [Op.in]: ids } } });
  await Puesto.destroy({ where: { id: { [Op.in]: ids } } });
  console.log(`🗑️  ${ids.length} puestos DEV-* eliminados`);
};

const upsertPuesto = async ({ codigo, nombre, sede = null, superior = null }) => {
  const datos = { codigo, nombre, sede_id: sede?.id || null, puesto_superior_id: superior?.id || null, activo: true };
  const existente = await Puesto.findOne({ where: { codigo } });
  if (existente) return existente.update(datos);
  return Puesto.create(datos);
};

const asignar = async (personas, puesto) => {
  for (const p of personas.filter(Boolean)) {
    await p.update({ puesto_id: puesto.id });
    console.log(`   · ${p.apellido}, ${p.nombre} → ${puesto.nombre}`);
  }
};

const devUser = (clave) => Personal.findOne({ where: { email: DEV_EMAILS[clave], activo: true } });

// Personal real de la sede con un rol dado (solo para puestos hoja)
const personalDeSede = async (sede, nombreRol, limite = 2) => Personal.findAll({
  where: { sede_id: sede.id, activo: true, puesto_id: null, email: { [Op.notIn]: Object.values(DEV_EMAILS) } },
  include: [{ model: Rol, as: 'rol', where: { nombre: { [Op.iLike]: nombreRol } }, attributes: [] }],
  limit: limite
});

try {
  await borrar();
  if (process.argv.includes('--borrar')) process.exit(0);

  const sedes = Object.fromEntries(await Promise.all(
    ['Almagro', 'Caballito', 'Pilar', 'Núñez'].map(async n => [n, await Sede.findOne({ where: { nombre_sede: n } })])
  ));
  const faltantes = Object.entries(sedes).filter(([, s]) => !s).map(([n]) => n);
  if (faltantes.length) throw new Error(`Faltan sedes en la base local: ${faltantes.join(', ')}`);

  const [infra, rrhh, compras] = await Promise.all([devUser('infra'), devUser('rrhh'), devUser('compras')]);
  if (!infra || !rrhh || !compras) throw new Error('Faltan usuarios de desarrollo: entrá una vez con /api/auth/dev-login para crearlos');

  console.log('🏗️  Creando organigrama de prueba');
  const dir = await upsertPuesto({ codigo: 'DEV-DIR', nombre: 'Dirección de Operaciones' });
  const norte = await upsertPuesto({ codigo: 'DEV-REG-N', nombre: 'Regional Zona Norte', superior: dir });
  const sur = await upsertPuesto({ codigo: 'DEV-REG-S', nombre: 'Regional Zona Sur (vacante)', superior: dir });

  const zonas = { Almagro: norte, Caballito: norte, Pilar: sur, 'Núñez': sur };
  for (const [nombreSede, regional] of Object.entries(zonas)) {
    const sede = sedes[nombreSede];
    const slug = nombreSede.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
    const cm = await upsertPuesto({ codigo: `DEV-CM-${slug}`, nombre: `Club Manager – ${nombreSede}`, sede, superior: regional });
    const vta = await upsertPuesto({ codigo: `DEV-VTA-${slug}`, nombre: `Coordinador de venta – ${nombreSede}`, sede, superior: cm });
    const pil = await upsertPuesto({ codigo: `DEV-PIL-${slug}`, nombre: `Coordinador de pileta – ${nombreSede}`, sede, superior: cm });

    await asignar(await personalDeSede(sede, 'Coordinador de Venta'), vta);
    await asignar(await personalDeSede(sede, 'Coordinador de Pileta'), pil);
  }

  // Aprobadores: solo usuarios de desarrollo. Club Manager de Almagro ocupado;
  // el resto de los Club Manager quedan vacantes (escalan a la regional o a Dirección).
  await asignar([infra], dir);
  await asignar([rrhh], norte);
  await asignar([compras], await Puesto.findOne({ where: { codigo: 'DEV-CM-ALMAGRO' } }));

  console.log('✅ Listo. Vacantes de prueba: Regional Zona Sur y Club Manager de Caballito, Pilar y Núñez.');
} catch (err) {
  console.error('❌', err.message);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
