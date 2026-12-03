// src/modules/visitas/services/cronogramaVisitasPolicy.js
// Reparto de las visitas programadas de cada técnico a sus sedes.
// Reglas (ADR 0012):
//   - Cada sede recibe 2 visitas por mes: una en cada mitad de los días de campo del mes.
//   - Solo se visita en los días de campo del técnico, sin feriados ni ausencias.
//   - Los grupos fijos van juntos ese día, sin sumar otras sedes.
//   - Las sedes alejadas (sin otra sede a menos de umbralKm) se visitan solas ese día.
//   - El resto se agrupa por cercanía, a lo sumo maxPorDia sedes por día, repartidas parejo.
//   - Si hay más salidas que días, comparten día las más cercanas entre sí (y avisa).
//   - Una sede que ya tiene visita en esa mitad del mes no se vuelve a programar.
// Funciones puras: fechas como 'YYYY-MM-DD', sin Sequelize ni Express.

const aFecha = (texto) => new Date(`${texto}T00:00:00Z`);
const aTexto = (fecha) => fecha.toISOString().slice(0, 10);

/**
 * Fechas de un rango (inclusive) que caen en los días de la semana dados
 * (0 = domingo … 6 = sábado) o en `extras`, y no están en noLaborables.
 */
export function diasDeCampo({ desde, hasta, diasSemana, extras = [], noLaborables = [] }) {
    const excluir = new Set(noLaborables);
    const adicionales = new Set(extras);
    const dias = [];
    const fin = aFecha(hasta);
    for (let d = aFecha(desde); d <= fin; d.setUTCDate(d.getUTCDate() + 1)) {
        const texto = aTexto(d);
        if ((diasSemana.includes(d.getUTCDay()) || adicionales.has(texto)) && !excluir.has(texto)) dias.push(texto);
    }
    return dias;
}

/** Fechas cubiertas por una lista de ausencias { fecha_desde, fecha_hasta }. */
export function fechasDeAusencias(ausencias = []) {
    const fechas = new Set();
    for (const { fecha_desde, fecha_hasta } of ausencias) {
        const fin = aFecha(fecha_hasta);
        for (let d = aFecha(fecha_desde); d <= fin; d.setUTCDate(d.getUTCDate() + 1)) {
            fechas.add(aTexto(d));
        }
    }
    return [...fechas];
}

/** Distancia en km entre dos puntos { lat, lng } (haversine). */
export function distanciaKm(a, b) {
    const rad = (g) => (g * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const tieneCoordenadas = (sede) => Number.isFinite(sede.lat) && Number.isFinite(sede.lng);

/**
 * Separa las sedes alejadas (la más cercana está a más de umbralKm) del resto.
 * Las sedes sin coordenadas quedan en el resto: no se puede saber si están lejos.
 */
export function separarAlejadas(sedes, umbralKm) {
    const conCoordenadas = sedes.filter(tieneCoordenadas);
    const alejadas = [];
    const cercanas = [];
    for (const sede of sedes) {
        const otras = conCoordenadas.filter(s => s.id !== sede.id);
        const lejos = tieneCoordenadas(sede) && otras.length > 0
            && Math.min(...otras.map(o => distanciaKm(sede, o))) > umbralKm;
        (lejos ? alejadas : cercanas).push(sede);
    }
    return { alejadas, cercanas };
}

/**
 * Ordena las sedes como un recorrido: arranca por la más alejada del centro y
 * sigue siempre por la más cercana. Así, cortar la lista en tramos consecutivos
 * da grupos de sedes vecinas. Las sedes sin coordenadas van al final.
 */
export function ordenarPorCercania(sedes) {
    const pendientes = sedes.filter(tieneCoordenadas);
    const sinCoordenadas = sedes.filter(s => !tieneCoordenadas(s));
    if (pendientes.length === 0) return sinCoordenadas;

    const centro = {
        lat: pendientes.reduce((t, s) => t + s.lat, 0) / pendientes.length,
        lng: pendientes.reduce((t, s) => t + s.lng, 0) / pendientes.length
    };
    const masLejana = (desde, lista) => lista.reduce((m, s) => (distanciaKm(desde, s) > distanciaKm(desde, m) ? s : m));
    const masCercana = (desde, lista) => lista.reduce((m, s) => (distanciaKm(desde, s) < distanciaKm(desde, m) ? s : m));

    const ruta = [masLejana(centro, pendientes)];
    let restantes = pendientes.filter(s => s !== ruta[0]);
    while (restantes.length > 0) {
        const siguiente = masCercana(ruta[ruta.length - 1], restantes);
        ruta.push(siguiente);
        restantes = restantes.filter(s => s !== siguiente);
    }
    return [...mejorarRecorrido(ruta), ...sinCoordenadas];
}

/**
 * 2-opt sobre un recorrido abierto: invierte tramos mientras acorte el total.
 * Corrige los saltos largos que deja "ir a la más cercana" (la última sede
 * suele quedar lejos de la anterior).
 */
function mejorarRecorrido(ruta) {
    const r = [...ruta];
    const d = (i, j) => distanciaKm(r[i], r[j]);
    let mejoro = true;
    while (mejoro) {
        mejoro = false;
        for (let i = 0; i < r.length - 1; i++) {
            for (let j = i + 1; j < r.length; j++) {
                // Invertir r[i..j]: cambian el arco (i-1, i) y el arco (j, j+1)
                const antes = (i > 0 ? d(i - 1, i) : 0) + (j < r.length - 1 ? d(j, j + 1) : 0);
                const despues = (i > 0 ? d(i - 1, j) : 0) + (j < r.length - 1 ? d(i, j + 1) : 0);
                if (despues < antes - 1e-9) {
                    r.splice(i, j - i + 1, ...r.slice(i, j + 1).reverse());
                    mejoro = true;
                }
            }
        }
    }
    return r;
}

/** Reparte n elementos en k grupos de tamaños parejos (difieren a lo sumo en 1). */
export function tamaniosParejos(n, k) {
    if (k <= 0) return [];
    const base = Math.floor(n / k);
    const extra = n % k;
    return Array.from({ length: k }, (_, i) => base + (i < extra ? 1 : 0)).filter(t => t > 0);
}

/** Índices repartidos parejo de `cantidad` posiciones entre `total`. */
function posicionesParejas(cantidad, total) {
    if (cantidad >= total) return Array.from({ length: total }, (_, i) => i);
    if (cantidad === 1) return [0];
    return Array.from({ length: cantidad }, (_, i) => Math.round((i * (total - 1)) / (cantidad - 1)));
}

const centroDe = (sedes) => {
    const con = sedes.filter(tieneCoordenadas);
    if (con.length === 0) return null;
    return { lat: con.reduce((t, s) => t + s.lat, 0) / con.length, lng: con.reduce((t, s) => t + s.lng, 0) / con.length };
};
// Cada sede de más sobre maxPorDia pesa como estos km de distancia al elegir qué juntar
const KM_POR_SEDE_DE_MAS = 5;
const KM_SIN_UBICACION = 1000;

/**
 * Junta en una las dos unidades (sedes de un mismo día) más convenientes:
 * las más cercanas entre sí, penalizando pasarse de maxPorDia. Modifica `unidades`.
 */
function juntarMasCercanas(unidades, maxPorDia) {
    const centros = unidades.map(centroDe);
    let mejor = null;
    for (let i = 0; i < unidades.length; i++) {
        for (let j = i + 1; j < unidades.length; j++) {
            const km = centros[i] && centros[j] ? distanciaKm(centros[i], centros[j]) : KM_SIN_UBICACION;
            const deMas = Math.max(0, unidades[i].length + unidades[j].length - maxPorDia);
            const costo = km + deMas * KM_POR_SEDE_DE_MAS;
            if (!mejor || costo < mejor.costo) mejor = { i, j, costo };
        }
    }
    unidades[mejor.i] = [...unidades[mejor.i], ...unidades[mejor.j]];
    unidades.splice(mejor.j, 1);
}

/**
 * Arma los días de una tanda (media mes). Cada grupo fijo y cada sede alejada
 * ocupa un día propio; el resto se agrupa por cercanía en los días que quedan.
 * @param {Array<Array>} p.fijos - grupos de sedes que van juntas siempre
 * @returns {{ dias: Array<{fecha, sedes}>, avisos: string[] }}
 */
export function planificarTanda({ dias, ruta, alejadas, fijos = [], maxPorDia }) {
    const avisos = [];
    let solas = alejadas;
    let resto = ruta;
    // Si no alcanzan los días para dejar solas a las alejadas, entran al recorrido.
    if (solas.length > 0 && dias.length - fijos.length - solas.length < Math.ceil(resto.length / maxPorDia)) {
        resto = ordenarPorCercania([...resto, ...solas]);
        solas = [];
    }
    const bloques = [...fijos, ...solas.map(s => [s])];

    const diasParaGrupos = Math.min(dias.length - bloques.length, resto.length);
    const grupos = [];
    let inicio = 0;
    for (const tamanio of tamaniosParejos(resto.length, diasParaGrupos)) {
        grupos.push(resto.slice(inicio, inicio + tamanio));
        inicio += tamanio;
    }
    // Sin días libres para el recorrido: va entero y se reparte con el resto de los días
    if (resto.length > 0 && diasParaGrupos <= 0) grupos.push(resto);

    // Los bloques (grupos fijos y sedes alejadas) se intercalan entre los grupos, repartidos parejo.
    const unidades = [...grupos];
    posicionesParejas(bloques.length, unidades.length + bloques.length)
        .forEach((pos, i) => unidades.splice(pos, 0, bloques[i]));

    // Con más unidades que días, se juntan las más cercanas (no se pierde ninguna sede).
    while (unidades.length > dias.length && unidades.length > 1) juntarMasCercanas(unidades, maxPorDia);

    const porFecha = new Map();
    const indices = posicionesParejas(unidades.length, dias.length);
    unidades.forEach((sedes, i) => {
        const fecha = dias[indices[i]];
        porFecha.set(fecha, [...(porFecha.get(fecha) || []), ...sedes]);
    });

    const resultado = [...porFecha].map(([fecha, sedes]) => ({ fecha, sedes }));
    if (resultado.some(d => d.sedes.length > maxPorDia)) {
        avisos.push(`Hay días con más de ${maxPorDia} sedes entre ${dias[0]} y ${dias[dias.length - 1]}: faltan días de campo`);
    }
    return { dias: resultado, avisos };
}

/** Meses (año, mes 1-12) que toca el rango. */
function mesesDelRango(desde, hasta) {
    const meses = [];
    const fin = aFecha(hasta);
    for (let d = aFecha(`${desde.slice(0, 7)}-01`); d <= fin; d.setUTCMonth(d.getUTCMonth() + 1)) {
        meses.push({ anio: d.getUTCFullYear(), mes: d.getUTCMonth() + 1 });
    }
    return meses;
}

const sumarVisita = (cuenta, sedeId) => cuenta.set(sedeId, (cuenta.get(sedeId) || 0) + 1);
const cuposLibres = (cuenta, sedeId) => (cuenta.get(sedeId) || 0) < VISITAS_POR_MES;

/** Cantidad de visitas por sede entre dos fechas. */
function visitasPorSede(visitas, desde, hasta) {
    const cuenta = new Map();
    for (const v of visitas) {
        if (v.fecha >= desde && v.fecha <= hasta) sumarVisita(cuenta, v.sede_id);
    }
    return cuenta;
}

/** Una visita por mitad de mes. */
export const VISITAS_POR_MES = 2;

const finDeMes = (anio, mes) => aTexto(new Date(Date.UTC(anio, mes, 0)));
const pad = (n) => String(n).padStart(2, '0');

/**
 * Genera el cronograma de un técnico.
 * @param {Object} p
 * @param {Object} p.tecnico - { id, nombre, diasSemana, diasExtra: ['YYYY-MM-DD'], sedes: [{ id, nombre, lat, lng }], ausencias: ['YYYY-MM-DD'], grupos: [[sedeId]] }
 * @param {string} p.desde, p.hasta
 * @param {string[]} p.feriados
 * @param {Array<{sede_id, fecha}>} p.existentes - visitas ya programadas (no canceladas)
 */
export function cronogramaDeTecnico({ tecnico, desde, hasta, feriados = [], existentes = [], umbralKm = 15, maxPorDia = 3 }) {
    const visitas = [];
    const avisos = [];
    if (tecnico.sedes.length === 0) return { visitas, avisos };

    const sinCoordenadas = tecnico.sedes.filter(s => !tieneCoordenadas(s));
    if (sinCoordenadas.length > 0) {
        avisos.push(`${tecnico.nombre}: sin ubicación cargada para ${sinCoordenadas.map(s => s.nombre).join(', ')} (se agrupan al final)`);
    }

    // Grupos fijos: sedes que van juntas siempre (ids). Sus sedes salen del recorrido.
    const fijos = (tecnico.grupos || [])
        .map(ids => tecnico.sedes.filter(sede => ids.includes(sede.id)))
        .filter(g => g.length > 0);
    const enGrupo = new Set(fijos.flat().map(sede => sede.id));
    const { alejadas: todasAlejadas, cercanas } = separarAlejadas(tecnico.sedes, umbralKm);
    const alejadas = todasAlejadas.filter(sede => !enGrupo.has(sede.id));
    const ruta = ordenarPorCercania(cercanas.filter(sede => !enGrupo.has(sede.id)));
    const ausente = new Set(tecnico.ausencias || []);

    for (const { anio, mes } of mesesDelRango(desde, hasta)) {
        // Las mitades se cortan sobre los días de campo del mes (sin feriados) desde
        // `desde` si el rango arranca a mitad de mes; las ausencias no mueven el corte.
        // El tope de VISITAS_POR_MES evita una tercera visita si se regenera otro día.
        const inicioMes = `${anio}-${pad(mes)}-01`;
        const finMes = finDeMes(anio, mes);
        const base = diasDeCampo({ desde: desde > inicioMes ? desde : inicioMes, hasta: finMes, diasSemana: tecnico.diasSemana, extras: tecnico.diasExtra, noLaborables: feriados });
        const enElMes = visitasPorSede(existentes, inicioMes, finMes);
        if (base.length === 0) {
            avisos.push(`${tecnico.nombre}: sin días de campo en ${pad(mes)}/${anio}`);
            continue;
        }

        const mitad = Math.ceil(base.length / 2);
        const corte = base[mitad];
        const tandas = [
            { dias: base.slice(0, mitad), desde: inicioMes, hasta: corte ? aTexto(new Date(aFecha(corte).getTime() - 86400000)) : finMes },
            { dias: base.slice(mitad), desde: corte, hasta: finMes }
        ];

        for (const tanda of tandas) {
            if (tanda.dias.length === 0) continue;
            const visitadas = new Set(existentes
                .filter(v => v.fecha >= tanda.desde && v.fecha <= tanda.hasta)
                .map(v => v.sede_id));
            const pendiente = (s) => !visitadas.has(s.id) && cuposLibres(enElMes, s.id);
            const enRango = tanda.dias.filter(d => d >= desde && d <= hasta);
            if (enRango.length === 0) continue;
            const dias = enRango.filter(d => !ausente.has(d));
            const pendientes = tecnico.sedes.filter(pendiente);
            if (dias.length === 0) {
                if (pendientes.length > 0) {
                    avisos.push(`${tecnico.nombre}: sin días disponibles entre ${enRango[0]} y ${enRango[enRango.length - 1]} para ${pendientes.map(s => s.nombre).join(', ')}`);
                }
                continue;
            }

            const plan = planificarTanda({
                dias,
                ruta: ruta.filter(pendiente),
                alejadas: alejadas.filter(pendiente),
                fijos: fijos.map(g => g.filter(pendiente)).filter(g => g.length > 0),
                maxPorDia
            });
            avisos.push(...plan.avisos.map(a => `${tecnico.nombre}: ${a}`));
            for (const { fecha, sedes } of plan.dias) {
                for (const sede of sedes) {
                    sumarVisita(enElMes, sede.id);
                    visitas.push({ fecha, sede_id: sede.id, sede_nombre: sede.nombre, tecnico_id: tecnico.id });
                }
            }
        }
    }
    return { visitas, avisos };
}

/** Cronograma de todos los técnicos, ordenado por fecha. */
export function generarCronograma({ tecnicos, desde, hasta, feriados = [], existentes = [], umbralKm = 15, maxPorDia = 3 }) {
    if (!desde || !hasta || desde > hasta) throw new Error('El rango de fechas es inválido');
    const visitas = [];
    const avisos = [];
    for (const tecnico of tecnicos) {
        const plan = cronogramaDeTecnico({ tecnico, desde, hasta, feriados, existentes, umbralKm, maxPorDia });
        visitas.push(...plan.visitas);
        avisos.push(...plan.avisos);
    }
    visitas.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.sede_nombre.localeCompare(b.sede_nombre));
    return { visitas, avisos };
}

/**
 * Visitas del cronograma que se pueden borrar para volver a generarlo.
 * Solo las que creó el cronograma y siguen intactas (mismo motivo, 'programada'),
 * desde mañana: las de hoy, las que ya avisaron a la sede (recordatorio_enviado),
 * las realizadas, las canceladas y las cargadas o editadas a mano se quedan.
 * @param {Array<{fecha, tipo, estado, motivo, es_recurrente}>} visitas
 * @param {{ desde, hasta, hoy, motivo }} p - fechas 'YYYY-MM-DD'
 */
export function visitasALimpiar(visitas, { desde, hasta, hoy, motivo }) {
    return visitas.filter(v => v.motivo === motivo
        && v.tipo === 'programada'
        && v.estado === 'programada'
        && !v.es_recurrente
        && v.fecha > hoy
        && v.fecha >= desde
        && v.fecha <= hasta);
}
