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

export function ajusteDocente(especialidad: string, materia: MateriaParaAjuste): Ajuste {
  const partes = especialidad.split(/\s*[,;/·]\s*/).map((p) => p.trim()).filter(Boolean);
  if (!partes.length) return 'sin-dato';
  const nombreMateria = normalizar(materia.nombre);
  for (const parte of partes) {
    const p = normalizar(parte);
    if (DE_AULA.test(p)) return 'si';
    if (/\binicial\b/.test(p) && materia.nivel === 'inicial') return 'si';
    if (/\bprimaria\b/.test(p) && materia.nivel === 'primaria') return 'si';
    if (p === nombreMateria) return 'si';
    const comunes = [...areas(parte)].filter((a) => areas(materia.nombre).has(a));
    if (comunes.length) return 'si';
  }
  return 'no';
}
