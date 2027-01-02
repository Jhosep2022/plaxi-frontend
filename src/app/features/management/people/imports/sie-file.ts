import type { ImportClassGroup, ImportWorkbook } from './import-api.service';
import { courseLabel } from './import-workbook';

// File made by the "Aulix · Traer datos del SIE" Chrome extension (plaxi-frontend/extension-sie):
// what the school's director sees in the Ministry's SIE, turned into the same rows as the Excel template.

interface SieStudent {
  rude: string;
  ci: string;
  paterno: string;
  materno: string;
  nombres: string;
  fechaNacimiento: string;
  estado: string;
}
interface SieTeacher {
  ci: string;
  paterno: string;
  materno: string;
  nombres: string;
  cargo: string;
  vigente: boolean;
}
export interface SieCourse {
  nivel: 'inicial' | 'primaria' | 'secundaria';
  grado: number;
  paralelo: string;
  turno: 'manana' | 'tarde' | 'noche';
  estudiantes: SieStudent[];
  materias: { nombre: string; docente: string; horasMes: number | null }[];
}
export interface SieFile {
  formato: 'aulix-sie';
  version: number;
  sie: string;
  gestion: number;
  unidadEducativa: string;
  cursos: SieCourse[];
  docentes: SieTeacher[];
}

const NIVELES = ['inicial', 'primaria', 'secundaria'];
const TURNOS = ['manana', 'tarde', 'noche'];
const text = (value: unknown) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

// Checks the file is the extension's and keeps only well-formed courses
export function readSieFile(content: string): SieFile {
  let data: Partial<SieFile> & { cursos?: unknown; docentes?: unknown };
  try {
    data = JSON.parse(content);
  } catch {
    throw new Error('El archivo no se pudo leer. Descárgalo otra vez desde la extensión de Aulix en el SIE.');
  }
  if (data?.formato !== 'aulix-sie') throw new Error('Este archivo no es el de la extensión de Aulix para el SIE.');
  if (data.version !== 1) throw new Error('El archivo es de otra versión de la extensión. Actualízala y descárgalo otra vez.');
  const cursos = (Array.isArray(data.cursos) ? data.cursos : []).filter(
    (c): c is SieCourse =>
      !!c && NIVELES.includes(c.nivel) && Number.isInteger(c.grado) && c.grado > 0 && /^[A-Z]$/.test(text(c.paralelo)) && TURNOS.includes(c.turno),
  );
  return {
    formato: 'aulix-sie',
    version: 1,
    sie: text(data.sie),
    gestion: Number(data.gestion) || 0,
    unidadEducativa: text(data.unidadEducativa),
    cursos: cursos.map((c) => ({
      ...c,
      paralelo: text(c.paralelo),
      estudiantes: Array.isArray(c.estudiantes) ? c.estudiantes : [],
      materias: Array.isArray(c.materias) ? c.materias : [],
    })),
    docentes: Array.isArray(data.docentes) ? data.docentes : [],
  };
}

const plain = (value: string) => value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// Students who left the school in the SIE are not loaded
const sigue = (estado: string) => !/retir|traslad|abandon|baja/.test(plain(estado));
// Only teachers go to the Docentes sheet (the SIE list also has the director and staff)
const esDocente = (cargo: string) => !cargo || /maestr|docent|profes/.test(plain(cargo));
const titulo = (value: string) =>
  text(value)
    .toLocaleLowerCase('es')
    .replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, letter: string) => sep + letter.toLocaleUpperCase('es'));
// The SIE writes the second surname alone when there is no first one: it becomes the first one
const apellidos = (p: { paterno: string; materno: string }) =>
  text(p.paterno) ? { primerApellido: titulo(p.paterno), segundoApellido: titulo(p.materno) } : { primerApellido: titulo(p.materno), segundoApellido: '' };

const sameCourse = (g: Pick<ImportClassGroup, 'nivel' | 'grado' | 'letra' | 'turno'>, c: SieCourse) =>
  g.nivel === c.nivel && g.grado === c.grado && g.letra.toUpperCase() === c.paralelo && g.turno === c.turno;

export interface SieLoad {
  workbook: ImportWorkbook;
  missingCourses: SieCourse[]; // courses of the SIE that this school year does not have yet in Aulix
  students: number;
  teachers: number;
  leftOut: number; // students who left the school or staff who are not teachers
}

// The same rows the Excel template produces, so the load reviews and saves them the same way
export function sieToWorkbook(file: SieFile, yearId: number, groups: ImportClassGroup[]): SieLoad {
  let leftOut = 0;
  const students = file.cursos.flatMap((curso) =>
    curso.estudiantes.filter((e) => sigue(text(e.estado)) || (leftOut++, false)).map((e) => ({
      nombres: titulo(e.nombres),
      ...apellidos(e),
      ci: text(e.ci),
      rude: text(e.rude).replace(/\s/g, '').toUpperCase(),
      fechaNacimiento: text(e.fechaNacimiento),
      curso: courseLabel({ nivel: curso.nivel, grado: curso.grado, letra: curso.paralelo, turno: curso.turno }),
    })),
  );
  const teachers = file.docentes
    .filter((d) => (d.vigente !== false && esDocente(text(d.cargo))) || (leftOut++, false))
    .map((d) => ({ nombres: titulo(d.nombres), ...apellidos(d), ci: text(d.ci) }));
  return {
    workbook: {
      yearId,
      students: students.map((row, i) => ({ _row: i + 2, ...row })),
      teachers: teachers.map((row, i) => ({ _row: i + 2, ...row })),
      parents: [],
    },
    missingCourses: file.cursos.filter((curso) => !groups.some((g) => sameCourse(g, curso))),
    students: students.length,
    teachers: teachers.length,
    leftOut,
  };
}

// ---------- Subjects and teachers of each course ----------

interface SieGroup {
  id: number;
  nivel: string;
  grado: number;
  letra: string;
  turno: string;
}
interface SieTeacherInAulix {
  id: number;
  nombre: string;
  ci: string;
  activo: boolean;
}
export interface SieAssignments {
  assign: { paraleloId: number; materiaId: number; docenteId: number }[];
  kept: number; // the school already chose a teacher for that subject and course
  withoutTeacher: number; // the SIE has no teacher for that subject yet
  unknownTeachers: string[]; // names in the SIE that are not a teacher in Aulix
  missingCourses: number;
}

const palabras = (value: string) => plain(value).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);

// The SIE shows the teacher as a name (and sometimes the CI): it is the active Aulix teacher with the same
// CI, or the only one whose words are all in that text (surnames and names in any order)
export function findTeacher<T extends SieTeacherInAulix>(sieName: string, teachers: T[]): T | undefined {
  const words = new Set(palabras(sieName));
  const active = teachers.filter((t) => t.activo);
  const byCi = active.filter((t) => t.ci && words.has(plain(t.ci).replace(/[^a-z0-9]+/g, '')));
  if (byCi.length === 1) return byCi[0];
  const byName = active.filter((t) => {
    const own = palabras(t.nombre);
    return own.length >= 2 && own.every((w) => words.has(w));
  });
  return byName.length === 1 ? byName[0] : undefined;
}

// Which subject × course × teacher to assign: never replaces a teacher the school already chose
export function sieAssignments(
  file: SieFile,
  groups: SieGroup[],
  subjectOf: (nivel: string, nombre: string) => number | undefined,
  teachers: SieTeacherInAulix[],
  existing: { paraleloId: number; materiaId: number }[],
): SieAssignments {
  const result: SieAssignments = { assign: [], kept: 0, withoutTeacher: 0, unknownTeachers: [], missingCourses: 0 };
  for (const curso of file.cursos) {
    if (!curso.materias.length) continue;
    const group = groups.find((g) => sameCourse(g, curso));
    if (!group) {
      result.missingCourses++;
      continue;
    }
    for (const materia of curso.materias) {
      const materiaId = subjectOf(curso.nivel, materia.nombre);
      if (!materiaId) continue;
      if (!materia.docente) {
        result.withoutTeacher++;
        continue;
      }
      if (existing.some((a) => a.paraleloId === group.id && a.materiaId === materiaId)) {
        result.kept++;
        continue;
      }
      const teacher = findTeacher(materia.docente, teachers);
      if (!teacher) {
        const name = titulo(materia.docente);
        if (!result.unknownTeachers.includes(name)) result.unknownTeachers.push(name);
        continue;
      }
      result.assign.push({ paraleloId: group.id, materiaId, docenteId: teacher.id });
    }
  }
  return result;
}
