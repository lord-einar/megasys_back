// src/modules/visitas/services/cronogramaVisitasPolicy.js
// Reparto de las visitas programadas de cada técnico a sus sedes.
// Reglas (ADR 0012):
//   - Cada sede recibe 2 visitas por mes: una en cada mitad de los días de campo del mes.
//   - Solo se visita en los días de campo del técnico, sin feriados ni ausencias.
//   - Las sedes alejadas (sin otra sede a menos de umbralKm) se visitan solas ese día.
//   - El resto se agrupa por cercanía, a lo sumo maxPorDia sedes por día, repartidas parejo.
//   - Una sede que ya tiene visita en esa mitad del mes no se vuelve a programar.
// Funciones puras: fechas como 'YYYY-MM-DD', sin Sequelize ni Express.

const aFecha = (texto) => new Date(`${texto}T00:00:00Z`);
const aTexto = (fecha) => fecha.toISOString().slice(0, 10);

/**
 * Fechas de un rango (inclusive) que caen en los días de la semana dados
 * (0 = domingo … 6 = sábado) y no están en noLaborables.
 */
export function diasDeCampo({ desde, hasta, diasSemana, noLaborables = [] }) {
    const excluir = new Set(noLaborables);
    const dias = [];
    const fin = aFecha(hasta);
    for (let d = aFecha(desde); d <= fin; d.setUTCDate(d.getUTCDate() + 1)) {
        const texto = aTexto(d);
        if (diasSemana.includes(d.getUTCDay()) && !excluir.has(texto)) dias.push(texto);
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

/**
 * Arma los días de una tanda (media mes): una sede alejada por día y el resto
 * agrupado por cercanía en los días que quedan.
 * @returns {{ dias: Array<{fecha, sedes}>, avisos: string[] }}
 */
export function planificarTanda({ dias, ruta, alejadas, maxPorDia }) {
    const avisos = [];
    let solas = alejadas;
    let resto = ruta;
    // Si no alcanzan los días para dejar solas a las alejadas, entran al recorrido.
    if (solas.length > 0 && dias.length - solas.length < Math.ceil(resto.length / maxPorDia)) {
        resto = ordenarPorCercania([...resto, ...solas]);
        solas = [];
    }

    const diasParaGrupos = Math.min(dias.length - solas.length, resto.length);
    const grupos = [];
    let inicio = 0;
    for (const tamanio of tamaniosParejos(resto.length, diasParaGrupos)) {
        grupos.push(resto.slice(inicio, inicio + tamanio));
        inicio += tamanio;
    }
    if (resto.length > 0 && diasParaGrupos <= 0) {
        avisos.push(`Sin días disponibles para ${resto.map(s => s.nombre).join(', ')}`);
    }
    if (grupos.some(g => g.length > maxPorDia)) {
        avisos.push(`Hay días con más de ${maxPorDia} sedes entre ${dias[0]} y ${dias[dias.length - 1]}: faltan días de campo`);
    }

    // Las sedes alejadas se intercalan entre los grupos, repartidas parejo.
    const unidades = [...grupos];
    posicionesParejas(solas.length, unidades.length + solas.length)
        .forEach((pos, i) => unidades.splice(pos, 0, [solas[i]]));

    const fechas = posicionesParejas(unidades.length, dias.length).map(i => dias[i]);
    return {
        dias: unidades.map((sedes, i) => ({ fecha: fechas[i], sedes })),
        avisos
    };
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

const finDeMes = (anio, mes) => aTexto(new Date(Date.UTC(anio, mes, 0)));
const pad = (n) => String(n).padStart(2, '0');

/**
 * Genera el cronograma de un técnico.
 * @param {Object} p
 * @param {Object} p.tecnico - { id, nombre, diasSemana, sedes: [{ id, nombre, lat, lng }], ausencias: ['YYYY-MM-DD'] }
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

    const { alejadas, cercanas } = separarAlejadas(tecnico.sedes, umbralKm);
    const ruta = ordenarPorCercania(cercanas);
    const ausente = new Set(tecnico.ausencias || []);

    for (const { anio, mes } of mesesDelRango(desde, hasta)) {
        // Las mitades se cortan sobre el mes completo (solo sin feriados), así el
        // corte no se mueve por ausencias ni por generar a mitad de mes: si se
        // movería, una sede podría recibir una tercera visita.
        const inicioMes = `${anio}-${pad(mes)}-01`;
        const finMes = finDeMes(anio, mes);
        const base = diasDeCampo({ desde: inicioMes, hasta: finMes, diasSemana: tecnico.diasSemana, noLaborables: feriados });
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
            const pendiente = (s) => !visitadas.has(s.id);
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
                maxPorDia
            });
            avisos.push(...plan.avisos.map(a => `${tecnico.nombre}: ${a}`));
            for (const { fecha, sedes } of plan.dias) {
                for (const sede of sedes) {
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
