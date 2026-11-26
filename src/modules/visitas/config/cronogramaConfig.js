// src/modules/visitas/config/cronogramaConfig.js
// Parámetros del cronograma de visitas programadas (ADR 0012).

// Días de la semana en que cada técnico sale a visitar sedes (0 = domingo … 6 = sábado).
// Los demás días tiene home o va a Central.
export const DIAS_DE_CAMPO_POR_EMAIL = {
    'jlago@megatlon.com.ar': [1, 2, 4, 5],        // home: miércoles
    'lsocolovsky@megatlon.com.ar': [1, 2, 3, 4],  // home: viernes
    'cramirez@megatlon.com.ar': [2, 3]            // home: lunes; jueves y viernes en Central
};
export const DIAS_DE_CAMPO_POR_DEFECTO = [1, 2, 3, 4, 5];

// Días sin visitas para todos: feriados nacionales y no laborables acordados.
export const FERIADOS = [
    '2026-12-08', '2026-12-24', '2026-12-25', '2026-12-31',
    '2027-01-01',
    '2027-02-08', '2027-02-09'
];

// Una sede sin otra a menos de esta distancia se visita sola ese día.
export const UMBRAL_SEDE_ALEJADA_KM = 15;
export const MAX_SEDES_POR_DIA = 3;

// Sedes que se visitan siempre juntas ese día (por nombre de sede). Tienen prioridad
// sobre el agrupamiento por cercanía y no se les suman otras sedes.
export const GRUPOS_FIJOS = [
    ['Center', 'Fiter Center', 'Fiter Microcentro'],
    ['Barracas', 'Puerto Madero'],
    ['Fiter Lomas', 'Fiter Adrogué']
];

export const MOTIVO_CRONOGRAMA = 'Visita programada (cronograma)';

// Ubicación aproximada de cada sede, a partir de su dirección. Sirve solo para
// agrupar sedes cercanas en el mismo día; una sede que no figure acá se agrupa al final.
export const COORDENADAS_SEDES = {
    'Alcorta': [-34.5765, -58.4035],
    'Almagro': [-34.6028, -58.4205],
    'Alto Palermo': [-34.5880, -58.4105],
    'Ateneo': [-34.6060, -58.3925],
    'Barracas': [-34.6455, -58.3870],
    'Barrio Norte': [-34.5960, -58.3920],
    'Belgrano': [-34.5615, -58.4565],
    'Caballito': [-34.6180, -58.4390],
    'Center': [-34.6010, -58.3715],
    'Devoto': [-34.6010, -58.5170],
    'Distrito Arcos': [-34.5800, -58.4250],
    'Distrito Tecnológico': [-34.6370, -58.4045],
    'Fiter Abasto': [-34.6040, -58.4095],
    'Fiter Adrogué': [-34.7990, -58.3905],
    'Fiter Almagro': [-34.6110, -58.4195],
    'Fiter Almagro 2': [-34.6030, -58.4220],
    'Fiter Barrio Norte': [-34.5930, -58.4080],
    'Fiter Caballito': [-34.6200, -58.4400],
    'Fiter Caballito 2': [-34.6130, -58.4370],
    'Fiter Caballito 3': [-34.6135, -58.4230],
    'Fiter Center': [-34.5990, -58.3760],
    'Fiter Cid Campeador': [-34.6110, -58.4450],
    'Fiter Congreso': [-34.6110, -58.3980],
    'Fiter Flores': [-34.6280, -58.4620],
    'Fiter Hollywood': [-34.5865, -58.4370],
    'Fiter Lomas': [-34.7620, -58.4010],
    'Fiter Microcentro': [-34.6020, -58.3790],
    'Fiter Núñez': [-34.5460, -58.4690],
    'Fiter Palermo': [-34.5800, -58.4290],
    'Fiter Quilmes': [-34.7230, -58.2560],
    'Floresta': [-34.6150, -58.4900],
    'Gonnet': [-34.8790, -58.0170],
    'La Imprenta': [-34.5650, -58.4400],
    'Martínez I': [-34.4920, -58.5040],
    'Martínez II': [-34.4960, -58.5140],
    'Núñez': [-34.5410, -58.4600],
    'Olivos': [-34.5090, -58.4900],
    'Pilar': [-34.4400, -58.8650],
    'Puerto Madero': [-34.6150, -58.3640],
    'Racing Club': [-34.6675, -58.3680],
    'Recoleta': [-34.5940, -58.3960],
    'Villa Crespo': [-34.5960, -58.4440]
};
