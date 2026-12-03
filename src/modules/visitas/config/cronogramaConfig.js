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

// Excepciones por período: días de la semana que ese técnico también sale a sedes.
export const DIAS_DE_CAMPO_EXTRA_POR_EMAIL = {
    // Diciembre 2026 arranca el 9: con el miércoles no le alcanzan los días para 2 vueltas
    'jlago@megatlon.com.ar': [{ desde: '2026-12-01', hasta: '2026-12-31', diasSemana: [3] }]
};

// Días sin visitas para todos: feriados nacionales y no laborables acordados.
// 2027 según Ley 27.399 (trasladables movidos por su art. 6), consultado el 03/12/2026.
// Pendiente de decreto: los días no laborables con fines turísticos de 2027 y el
// traslado del 20/11 (cae sábado; podría pasar al viernes 19 o al lunes 22).
export const FERIADOS = [
    '2026-12-08', '2026-12-24', '2026-12-25', '2026-12-31',
    '2027-01-01',
    '2027-02-08', '2027-02-09',                // Carnaval
    '2027-03-24',                              // Memoria
    '2027-03-25',                              // Jueves Santo (no laborable)
    '2027-03-26',                              // Viernes Santo
    '2027-04-02',                              // Malvinas
    '2027-05-25',                              // Revolución de Mayo (1/5 cae sábado)
    '2027-06-21',                              // Güemes (del jueves 17)
    '2027-07-09',                              // Independencia
    '2027-08-16',                              // San Martín (del martes 17)
    '2027-10-11',                              // Diversidad Cultural (del martes 12)
    '2027-11-20',                              // Soberanía (sábado; traslado a confirmar)
    '2027-12-08', '2027-12-24', '2027-12-25', '2027-12-31'
];

// Una sede sin otra a menos de esta distancia se visita sola ese día.
export const UMBRAL_SEDE_ALEJADA_KM = 15;
export const MAX_SEDES_POR_DIA = 3;

export const MOTIVO_CRONOGRAMA = 'Visita programada (cronograma)';

// Ubicación de cada sede, geocodificada desde su dirección con OpenStreetMap (Nominatim)
// el 26/11/2026; las que no se encontraron con número se ubicaron a mano.
// Sirve solo para agrupar sedes cercanas; una sede que no figure acá se agrupa al final.
export const COORDENADAS_SEDES = {
    'Alcorta': [-34.577, -58.403],
    'Almagro': [-34.6023, -58.4187],
    'Alto Palermo': [-34.5878, -58.4094],
    'Ateneo': [-34.6076, -58.3933],
    'Barracas': [-34.6491, -58.3764],
    'Barrio Norte': [-34.5955, -58.3905],
    'Belgrano': [-34.5602, -58.457],
    'Caballito': [-34.6196, -58.4424],
    'Center': [-34.6039, -58.3724],
    'Devoto': [-34.6008, -58.514],
    'Distrito Arcos': [-34.5795, -58.4255],
    'Distrito Tecnológico': [-34.6372, -58.4064],
    'Fiter Abasto': [-34.6042, -58.4109],
    'Fiter Adrogué': [-34.799, -58.389],
    'Fiter Almagro': [-34.6138, -58.4204],
    'Fiter Almagro 2': [-34.5981, -58.4203],
    'Fiter Barrio Norte': [-34.5948, -58.4082],
    'Fiter Caballito': [-34.6204, -58.4393],
    'Fiter Caballito 2': [-34.6177, -58.4369],
    'Fiter Caballito 3': [-34.6148, -58.4289],
    'Fiter Center': [-34.5991, -58.3754],
    'Fiter Cid Campeador': [-34.6084, -58.4426],
    'Fiter Congreso': [-34.6099, -58.3973],
    'Fiter Flores': [-34.6281, -58.4574],
    'Fiter Hollywood': [-34.5859, -58.4365],
    'Fiter Lomas': [-34.764, -58.3985],
    'Fiter Microcentro': [-34.6024, -58.3786],
    'Fiter Núñez': [-34.548, -58.47],
    'Fiter Palermo': [-34.5788, -58.4282],
    'Fiter Quilmes': [-34.72, -58.2571],
    'Floresta': [-34.6215, -58.4905],
    'Gonnet': [-34.8722, -58.0292],
    'La Imprenta': [-34.5649, -58.4365],
    'Martínez I': [-34.4935, -58.5065],
    'Martínez II': [-34.4873, -58.4994],
    'Núñez': [-34.5417, -58.4627],
    'Olivos': [-34.5079, -58.4793],
    'Pilar': [-34.444, -58.867],
    'Puerto Madero': [-34.6164, -58.3655],
    'Racing Club': [-34.6634, -58.363],
    'Recoleta': [-34.5947, -58.395],
    'Villa Crespo': [-34.5975, -58.445]
};
