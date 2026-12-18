// ¿Puede un docente dictar una materia según su especialidad? Para que Asignación docente proponga a quien
// corresponde y no deje poner, por ejemplo, a la profesora de Matemática en Artes plásticas.
// La especialidad es texto ("Matemática, Física"): se compara por áreas, no letra por letra.

export type Ajuste = 'si' | 'no' | 'sin-dato'; // sin-dato: el docente no tiene especialidad registrada

interface MateriaParaAjuste {
  nombre: string;
  nivel: string;
}

// Áreas reconocibles en nombres de materias y especialidades (sin tildes y en minúsculas)
const AREAS: Record<string, RegExp> = {
  matematica: /matem|logico/,
  lenguaje: /comunicacion|lenguaje|literatura|redaccion/,
  ingles: /ingles|extranjera/,
  sociales: /sociales|historia|civica/,
  naturales: /naturales|biolog|geograf/,
  fisica: /\bfisica\b/,
  quimica: /quimica/,
  edfisica: /edfisica|deporte|psicomotric/,
  musica: /music/,
  artes: /artes?\b|plastic|dibujo/,
  tecnica: /tecnic|tecnolog|informatic|computa|sistemas|robotic/,
  valores: /valores|filosof|religion|espiritual|cosmovision|psicolog|etica/,
};

// Especialidades de profesor de aula: dictan todas las materias (de su nivel, si lo dicen)
const DE_AULA = /profesor de aula|todas las materias|maestr[oa] de aula|polivalente/;

export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/educacion fisica/g, 'edfisica'); // que "Física" no se confunda con Educación física
}

function areas(texto: string): Set<string> {
  const t = normalizar(texto);
  return new Set(Object.entries(AREAS).filter(([, patron]) => patron.test(t)).map(([area]) => area));
}

// Por qué un docente calza con una materia: por su área (Matemática → Matemática) o por ser profesor de aula
// del nivel (Educación primaria → todas las de primaria). grados: los que dice su especialidad («5.º grado»).
export interface DetalleAjuste {
  porArea: boolean;
  porAula: boolean;
  grados: number[];
}

export function detalleAjuste(especialidad: string, materia: MateriaParaAjuste): DetalleAjuste | null {
  const partes = especialidad.split(/\s*[,;/·]\s*/).map((p) => p.trim()).filter(Boolean);
  if (!partes.length) return null;
  const nombreMateria = normalizar(materia.nombre);
  const areasMateria = areas(materia.nombre);
  const detalle: DetalleAjuste = { porArea: false, porAula: false, grados: [] };
  for (const parte of partes) {
    const p = normalizar(parte);
    if (DE_AULA.test(p)) detalle.porAula = true;
    if (/\binicial\b/.test(p) && materia.nivel === 'inicial') detalle.porAula = true;
    if (/\bprimaria\b/.test(p) && materia.nivel === 'primaria') detalle.porAula = true;
    if (p === nombreMateria || [...areas(parte)].some((a) => areasMateria.has(a))) detalle.porArea = true;
    for (const m of p.matchAll(/(\d+)\D{0,3}grado/g)) detalle.grados.push(+m[1]);
  }
  return detalle;
}

export function ajusteDocente(especialidad: string, materia: MateriaParaAjuste): Ajuste {
  const detalle = detalleAjuste(especialidad, materia);
  if (!detalle) return 'sin-dato';
  return detalle.porArea || detalle.porAula ? 'si' : 'no';
}

// Áreas que en primaria suele dictar un especialista y no el profesor de aula
export function esMateriaEspecial(nombre: string): boolean {
  return [...areas(nombre)].some((a) => ['edfisica', 'musica', 'ingles', 'artes', 'tecnica', 'valores'].includes(a));
}
