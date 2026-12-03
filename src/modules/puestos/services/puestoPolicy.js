// Reglas puras del organigrama de puestos. Sin acceso a la base: reciben
// mapas armados por puestoService y se testean en
// __tests__/modules/puestos/puestoPolicy.test.js.

/**
 * Indica si asignar `nuevoSuperiorId` como superior de `puestoId` cerraría un
 * ciclo (el puesto quedaría debajo de sí mismo).
 * @param {string} puestoId
 * @param {string|null} nuevoSuperiorId
 * @param {Map<string, string|null>} superiorDe - id de puesto -> id de su superior
 */
export function generaCiclo(puestoId, nuevoSuperiorId, superiorDe) {
  const visitados = new Set();
  let actual = nuevoSuperiorId;
  while (actual) {
    if (actual === puestoId) return true;
    if (visitados.has(actual)) return true; // ciclo previo en los datos
    visitados.add(actual);
    actual = superiorDe.get(actual) || null;
  }
  return false;
}

/**
 * Sube por la cadena de superiores (sin incluir el puesto de partida) y
 * devuelve el primer puesto con ocupantes activos: la vacante escala al
 * superior del superior. null si nadie en la cadena tiene ocupantes (sin
 * superior asignado).
 * @param {string|null} puestoId - puesto de quien pide
 * @param {Map<string, string|null>} superiorDe
 * @param {Map<string, Array>} ocupantesDe - id de puesto -> ocupantes activos
 * @returns {{ puestoId: string, ocupantes: Array, saltos: number } | null}
 *   saltos = cuántos niveles se subió (1 = superior directo)
 */
export function primerSuperiorOcupado(puestoId, superiorDe, ocupantesDe) {
  const visitados = new Set([puestoId]);
  let actual = puestoId ? superiorDe.get(puestoId) || null : null;
  let saltos = 1;
  while (actual && !visitados.has(actual)) {
    const ocupantes = ocupantesDe.get(actual) || [];
    if (ocupantes.length) return { puestoId: actual, ocupantes, saltos };
    visitados.add(actual);
    actual = superiorDe.get(actual) || null;
    saltos++;
  }
  return null;
}

/**
 * Arma el árbol a partir de la lista plana. Los puestos cuyo superior no está
 * en la lista (inactivo o inexistente) quedan como raíz. Hijos ordenados por nombre.
 * @param {Array<{id, nombre, puesto_superior_id}>} puestos
 * @returns {Array} raíces, cada una con `subordinados: [...]`
 */
export function construirArbol(puestos) {
  const nodos = new Map(puestos.map(p => [p.id, { ...p, subordinados: [] }]));
  const superiorDe = new Map(puestos.map(p => [p.id, p.puesto_superior_id || null]));
  const raices = [];
  for (const nodo of nodos.values()) {
    const padre = nodo.puesto_superior_id ? nodos.get(nodo.puesto_superior_id) : null;
    // Un ciclo en los datos dejaría nodos sin raíz: se muestran como raíz
    if (padre && !generaCiclo(nodo.id, nodo.puesto_superior_id, superiorDe)) padre.subordinados.push(nodo);
    else raices.push(nodo);
  }
  const ordenar = (lista) => {
    lista.sort((a, b) => a.nombre.localeCompare(b.nombre));
    lista.forEach(n => ordenar(n.subordinados));
    return lista;
  };
  return ordenar(raices);
}
