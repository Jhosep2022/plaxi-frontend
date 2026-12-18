// Asignación automática de docentes, como el armado automático de horarios: llena las materias sin docente
// de uno o varios paralelos eligiendo, para cada una, al docente que mejor calza:
// - por especialidad (nunca alguien de otra área),
// - en inicial y primaria, el profesor de aula de ese grado dicta las materias troncales y los
//   especialistas (Educación física, Música, Inglés, Artes…) las suyas,
// - en secundaria, el especialista del área,
// - repartiendo la carga (sin pasar de la carga completa) y sin choques con el horario ya armado.
// Lo que ya tiene docente no se toca.
import type { Asignacion, ClaseHorario, Docente, Materia, Paralelo } from '../../../../core/models/academics.model';
import { detalleAjuste, esMateriaEspecial } from './teacher-fit';

export interface Propuesta {
  paraleloId: number;
  materiaId: number;
  docenteId: number;
}

export type MotivoFaltante = 'sin-especialidad' | 'sin-profesor-de-grado' | 'sin-horas';

export interface Faltante {
  paraleloId: number;
  materiaId: number;
  motivo: MotivoFaltante;
}

export interface DatosAsignacion {
  paralelos: Paralelo[]; // los que se llenan
  todosLosParalelos: Pick<Paralelo, 'id' | 'turno' | 'nivel' | 'grado'>[];
  materias: Pick<Materia, 'id' | 'nombre' | 'nivel' | 'horasSemanales'>[];
  docentes: Pick<Docente, 'id' | 'nombre' | 'especialidad' | 'activo'>[];
  asignaciones: Pick<Asignacion, 'paraleloId' | 'materiaId' | 'docenteId'>[];
  clases: Pick<ClaseHorario, 'paraleloId' | 'dia' | 'bloque' | 'materiaId'>[];
  horasMaximas: number;
}

export function proponerAsignaciones(datos: DatosAsignacion): { propuestas: Propuesta[]; faltantes: Faltante[] } {
  const materia = new Map(datos.materias.map((m) => [m.id, m]));
  const paralelo = new Map(datos.todosLosParalelos.map((p) => [p.id, p]));
  const activos = datos.docentes.filter((d) => d.activo);

  // Estado que va cambiando con cada propuesta
  const horas = new Map<number, number>();
  const ocupado = new Map<number, Set<string>>(); // docente → "turno:dia:bloque"
  const enParalelo = new Map<number, Set<number>>(); // docente → paralelos donde ya dicta
  const materiaGrado = new Map<number, Set<string>>(); // docente → "materia:grado"
  const clasesDe = (paraleloId: number, materiaId: number) =>
    datos.clases.filter((c) => c.paraleloId === paraleloId && c.materiaId === materiaId);
  const huecos = (paraleloId: number, materiaId: number) => {
    const turno = paralelo.get(paraleloId)?.turno ?? '';
    return clasesDe(paraleloId, materiaId).map((c) => `${turno}:${c.dia}:${c.bloque}`);
  };
  const registrar = (docenteId: number, paraleloId: number, materiaId: number) => {
    const m = materia.get(materiaId);
    const p = paralelo.get(paraleloId);
    horas.set(docenteId, (horas.get(docenteId) ?? 0) + (m?.horasSemanales ?? 0));
    const libres = ocupado.get(docenteId) ?? new Set<string>();
    for (const h of huecos(paraleloId, materiaId)) libres.add(h);
    ocupado.set(docenteId, libres);
    enParalelo.set(docenteId, (enParalelo.get(docenteId) ?? new Set()).add(paraleloId));
    if (p) materiaGrado.set(docenteId, (materiaGrado.get(docenteId) ?? new Set()).add(`${materiaId}:${p.nivel}:${p.grado}`));
  };
  for (const a of datos.asignaciones) if (a.docenteId) registrar(a.docenteId, a.paraleloId, a.materiaId);

  // Qué tan bien calza un docente (null: no puede dictarla)
  const calce = (d: (typeof activos)[number], p: Pick<Paralelo, 'nivel' | 'grado'>, m: Pick<Materia, 'nombre' | 'nivel'>): number | null => {
    const det = detalleAjuste(d.especialidad, m);
    if (!det || (!det.porArea && !det.porAula)) return null;
    // El profesor de aula de otro grado no entra (salvo que también sea del área)
    if (!det.porArea && det.grados.length && !det.grados.includes(p.grado)) return null;
    // En inicial la maestra de sección dicta casi todo; Educación física, Música o Inglés, si hay especialista
    if (p.nivel === 'inicial') return esMateriaEspecial(m.nombre) && det.porArea ? 80 : det.porAula ? 60 : 30;
    if (p.nivel === 'primaria') {
      if (esMateriaEspecial(m.nombre)) return det.porArea ? 60 : 20;
      if (det.porAula) return det.grados.includes(p.grado) ? 60 : 40;
      return 25;
    }
    return det.porArea ? 60 : 10;
  };

  // Materias por llenar
  const pendientes: { p: Paralelo; m: Pick<Materia, 'id' | 'nombre' | 'nivel' | 'horasSemanales'> }[] = [];
  const conDocente = new Set(datos.asignaciones.filter((a) => a.docenteId).map((a) => `${a.paraleloId}:${a.materiaId}`));
  for (const p of datos.paralelos)
    for (const m of datos.materias)
      if (m.nivel === p.nivel && !conDocente.has(`${p.id}:${m.id}`)) pendientes.push({ p, m });

  // Primero las que tienen menos docentes posibles y más horas: así las difíciles no se quedan sin nadie
  const posibles = (x: (typeof pendientes)[number]) => activos.filter((d) => calce(d, x.p, x.m) !== null).length;
  pendientes.sort((a, b) => posibles(a) - posibles(b) || b.m.horasSemanales - a.m.horasSemanales || a.p.grado - b.p.grado);

  const propuestas: Propuesta[] = [];
  const faltantes: Faltante[] = [];
  for (const { p, m } of pendientes) {
    const suyos = huecos(p.id, m.id);
    let mejor: { id: number; puntaje: number; nombre: string } | null = null;
    let calzaAlguno = false;
    let calzaSinGrado = false;
    for (const d of activos) {
      const base = calce(d, p, m);
      if (base === null) {
        const det = detalleAjuste(d.especialidad, m);
        if (det?.porAula) calzaSinGrado = true;
        continue;
      }
      calzaAlguno = true;
      const cargaActual = horas.get(d.id) ?? 0;
      if (cargaActual + m.horasSemanales > datos.horasMaximas) continue;
      const agenda = ocupado.get(d.id);
      if (agenda && suyos.some((h) => agenda.has(h))) continue;
      let puntaje = base - cargaActual / 2;
      if (p.nivel !== 'secundaria' && enParalelo.get(d.id)?.has(p.id)) puntaje += 15; // un mismo profesor de aula en el paralelo
      if (materiaGrado.get(d.id)?.has(`${m.id}:${p.nivel}:${p.grado}`)) puntaje += 8; // la misma materia en paralelos del mismo grado
      if (!mejor || puntaje > mejor.puntaje || (puntaje === mejor.puntaje && d.nombre.localeCompare(mejor.nombre) < 0))
        mejor = { id: d.id, puntaje, nombre: d.nombre };
    }
    if (mejor) {
      propuestas.push({ paraleloId: p.id, materiaId: m.id, docenteId: mejor.id });
      registrar(mejor.id, p.id, m.id);
    } else
      faltantes.push({
        paraleloId: p.id,
        materiaId: m.id,
        motivo: calzaAlguno ? 'sin-horas' : calzaSinGrado ? 'sin-profesor-de-grado' : 'sin-especialidad',
      });
  }
  mejorarConIntercambios(propuestas, faltantes, { datos, activos, calce, huecos, paralelo, materia });
  return { propuestas, faltantes };
}

// Segunda pasada: si una materia quedó con un docente de respaldo (o sin docente) porque el especialista
// tenía clase a esa hora, se intenta pasar esa otra clase a un colega del mismo nivel y liberar al especialista.
function mejorarConIntercambios(
  propuestas: Propuesta[],
  faltantes: Faltante[],
  ctx: {
    datos: DatosAsignacion;
    activos: DatosAsignacion['docentes'];
    calce: (d: DatosAsignacion['docentes'][number], p: Pick<Paralelo, 'nivel' | 'grado'>, m: Pick<Materia, 'nombre' | 'nivel'>) => number | null;
    huecos: (paraleloId: number, materiaId: number) => string[];
    paralelo: Map<number, Pick<Paralelo, 'id' | 'turno' | 'nivel' | 'grado'>>;
    materia: Map<number, Pick<Materia, 'id' | 'nombre' | 'nivel' | 'horasSemanales'>>;
  },
): void {
  const { datos, activos, calce, huecos, paralelo, materia } = ctx;
  const base = (docenteId: number, x: { paraleloId: number; materiaId: number }) => {
    const d = activos.find((a) => a.id === docenteId);
    const p = paralelo.get(x.paraleloId);
    const m = materia.get(x.materiaId);
    return d && p && m ? calce(d, p, m) : null;
  };
  const todas = () => [...datos.asignaciones.filter((a) => a.docenteId), ...propuestas];
  const horasDe = (docenteId: number, sin?: Propuesta) =>
    todas()
      .filter((a) => a.docenteId === docenteId && a !== sin)
      .reduce((s, a) => s + (materia.get(a.materiaId)?.horasSemanales ?? 0), 0);
  const agendaDe = (docenteId: number, sin?: Propuesta) =>
    new Set(todas().filter((a) => a.docenteId === docenteId && a !== sin).flatMap((a) => huecos(a.paraleloId, a.materiaId)));
  const libre = (docenteId: number, x: { paraleloId: number; materiaId: number }, sin?: Propuesta) => {
    const agenda = agendaDe(docenteId, sin);
    const h = materia.get(x.materiaId)?.horasSemanales ?? 0;
    return huecos(x.paraleloId, x.materiaId).every((k) => !agenda.has(k)) && horasDe(docenteId, sin) + h <= datos.horasMaximas;
  };

  // Lo mejorable: propuestas con un docente de menor calce que el mejor posible, y las que quedaron sin nadie
  const objetivos: { x: { paraleloId: number; materiaId: number }; actual?: Propuesta; faltante?: Faltante }[] = [
    ...propuestas.map((pr) => ({ x: pr, actual: pr })),
    ...faltantes.filter((f) => f.motivo === 'sin-horas').map((f) => ({ x: f, faltante: f })),
  ];
  for (const objetivo of objetivos) {
    const { x, actual } = objetivo;
    const puntajes = activos.map((d) => ({ d, b: base(d.id, x) })).filter((c): c is { d: (typeof activos)[number]; b: number } => c.b !== null);
    if (!puntajes.length) continue;
    const mejorBase = Math.max(...puntajes.map((c) => c.b));
    if (actual && (base(actual.docenteId, x) ?? 0) >= mejorBase) continue;
    const horasPropias = materia.get(x.materiaId)?.horasSemanales ?? 0;
    for (const { d: especialista } of puntajes.filter((c) => c.b === mejorBase)) {
      // La única clase propuesta del especialista que choca con esta
      const mios = huecos(x.paraleloId, x.materiaId);
      const choques = propuestas.filter(
        (o) => o !== actual && o.docenteId === especialista.id && huecos(o.paraleloId, o.materiaId).some((k) => mios.includes(k)),
      );
      if (choques.length !== 1) continue;
      const otra = choques[0];
      const nivelOtra = base(especialista.id, otra);
      const colega = activos.find((c) => c.id !== especialista.id && base(c.id, otra) === nivelOtra && libre(c.id, otra));
      if (!colega) continue;
      const agenda = agendaDe(especialista.id, otra);
      if (mios.some((k) => agenda.has(k)) || horasDe(especialista.id, otra) + horasPropias > datos.horasMaximas) continue;
      // Intercambio: la otra clase pasa al colega y esta al especialista
      otra.docenteId = colega.id;
      if (actual) actual.docenteId = especialista.id;
      else {
        propuestas.push({ paraleloId: x.paraleloId, materiaId: x.materiaId, docenteId: especialista.id });
        faltantes.splice(faltantes.indexOf(objetivo.faltante!), 1);
      }
      break;
    }
  }
}
