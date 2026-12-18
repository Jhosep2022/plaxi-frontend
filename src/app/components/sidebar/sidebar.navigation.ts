import {
  IconDefinition,
  faBell,
  faBook,
  faBookOpen,
  faBullhorn,
  faBus,
  faCalendarDays,
  faCalendarXmark,
  faChalkboard,
  faChalkboardTeacher,
  faChartLine,
  faChild,
  faClipboardCheck,
  faClipboardList,
  faClock,
  faCog,
  faDoorOpen,
  faFileExport,
  faFileSignature,
  faFolderOpen,
  faForward,
  faHome,
  faLink,
  faListCheck,
  faLock,
  faMoneyBillWave,
  faPenToSquare,
  faPeopleGroup,
  faPlus,
  faQrcode,
  faSchool,
  faShieldHalved,
  faSitemap,
  faStar,
  faTasks,
  faUser,
  faUserCheck,
  faUserCircle,
  faUserGraduate,
  faUserPlus,
  faUsers,
  faVideo,
} from '@fortawesome/free-solid-svg-icons';
import { SpaceRole, SpaceType, SchoolType } from '../../core/models/space.model';

export interface NavItem {
  label: string;
  icon: IconDefinition;
  route: string; // relativa al espacio: 'docente/contenido/cursos'
  exact?: boolean; // resaltar solo con la ruta exacta
}

export interface NavSection {
  title?: string;
  items: NavItem[];
  misCursos?: boolean; // se completa con los cursos del usuario
  emptyText?: string;
}

export interface NavModule {
  id: string;
  label: string;
  icon: IconDefinition;
  sections: NavSection[];
}

const item = (label: string, icon: IconDefinition, route: string, exact = false): NavItem => ({ label, icon, route, exact });

const CUENTA: NavModule = {
  id: 'cuenta',
  label: 'Mi cuenta',
  icon: faUser,
  sections: [{
    items: [
      item('Mi perfil', faUserCircle, 'perfil', true),
      item('Mis espacios', faSchool, 'perfil/espacios'),
      item('Seguridad', faShieldHalved, 'perfil/seguridad'),
      item('Preferencias', faBell, 'perfil/preferencias'),
    ],
  }],
};

// Menú del sidebar según el tipo de espacio y el rol del usuario en él
export function navegacion(tipo: SpaceType, rol: SpaceRole, schoolType: SchoolType = 'fiscal'): NavModule[] {
  const modulos = rol === 'docente'
    ? tipo === 'colegio' ? docenteColegio() : docenteAcademia()
    : rol === 'estudiante' ? estudiante(tipo)
    : rol === 'direccion' ? direccion()
    : rol === 'secretaria' ? secretaria()
    : padre();
  if (tipo === 'colegio' && schoolType !== 'fiscal' && (rol === 'direccion' || rol === 'secretaria')) {
    modulos.push({ id: 'pensiones', label: 'Pensiones', icon: faFileSignature, sections: [{ items: [
      item('Pensiones', faFileSignature, `${rol}/pensiones`),
    ] }] });
    modulos.push(billingModule(rol));
  }
  // The parent sees their children's school fees in private schools (never the student)
  if (tipo === 'colegio' && schoolType !== 'fiscal' && rol === 'padre') {
    modulos.splice(modulos.length - 1, 0,
      { id: 'pagos', label: 'Pagos', icon: faFileSignature, sections: [{ items: [
        item('Pagos', faFileSignature, 'padre/pagos'),
      ] }] },
      { id: 'cobros', label: 'Cobros', icon: faMoneyBillWave, sections: [{ items: [
        item('Cobros', faMoneyBillWave, 'padre/billing'),
      ] }] },
    );
  }
  return [...modulos, CUENTA];
}

function billingModule(role: 'direccion' | 'secretaria'): NavModule {
  const base = `${role}/billing`;
  const configuration = [
    item('Casilleros', faLock, `${base}/lockers`),
    item('Transporte', faBus, `${base}/transport`),
    ...(role === 'direccion' ? [item('Ajustes', faCog, `${base}/settings`)] : []),
  ];
  return {
    id: 'cobros',
    label: 'Cobros',
    icon: faMoneyBillWave,
    sections: [
      {
        title: 'Operación',
        items: [
          item('Resumen', faChartLine, base, true),
          item('Alumnos', faUserGraduate, `${base}/students`),
          item('Cuentas por cobrar', faFileSignature, `${base}/charges`),
          item('Pagos y recibos', faMoneyBillWave, `${base}/payments`),
        ],
      },
      { title: 'Configuración', items: configuration },
      {
        title: 'Reportes',
        items: [
          item('Reportes', faClipboardList, `${base}/reports`),
          item('Caja', faListCheck, `${base}/cash`),
        ],
      },
    ],
  };
}

function docenteColegio(): NavModule[] {
  return [
    { id: 'inicio', label: 'Inicio', icon: faHome, sections: [{ items: [item('Resumen del día', faHome, 'docente/inicio')] }] },
    {
      id: 'clases', label: 'Mis clases', icon: faChalkboard, sections: [{
        items: [
          item('Mis clases', faChalkboard, 'docente/clases'),
          item('Asistencia', faUserCheck, 'docente/asistencia'),
          item('Tareas', faTasks, 'docente/tareas'),
          item('Calificaciones', faStar, 'docente/calificaciones'),
        ],
      }, { title: 'Mis aulas', items: [], misCursos: true, emptyText: 'Todavía no tienes clases asignadas.' }],
    },
    { id: 'horario', label: 'Horario', icon: faCalendarDays, sections: [{ items: [item('Mi horario', faCalendarDays, 'docente/horario')] }] },
    {
      id: 'marcacion', label: 'Marcación', icon: faClock, sections: [{
        items: [
          item('Marcar entrada / salida', faQrcode, 'docente/marcacion', true),
          item('Mi historial', faListCheck, 'docente/marcacion/historial'),
          item('Mis permisos', faCalendarXmark, 'docente/permisos'),
        ],
      }],
    },
    { id: 'comunicados', label: 'Comunicados', icon: faBullhorn, sections: [{ items: [item('Comunicados', faBullhorn, 'docente/comunicados')] }] },
  ];
}

function docenteAcademia(): NavModule[] {
  return [
    { id: 'inicio', label: 'Inicio', icon: faHome, sections: [{ items: [item('Resumen', faHome, 'docente/inicio'), item('Pagos e historial', faFileSignature, 'docente/pagos')] }] },
    contenidoDocente('Cursos', faFolderOpen, [item('Links de invitación', faLink, 'docente/invitaciones')]),
    {
      id: 'estudiantes', label: 'Estudiantes', icon: faUsers, sections: [{
        items: [
          item('Estudiantes', faUsers, 'docente/estudiantes', true),
          item('Solicitudes', faUserPlus, 'docente/estudiantes/solicitudes'),
        ],
      }],
    },
    { id: 'sesiones', label: 'Sesiones', icon: faVideo, sections: [{ items: [item('Sesiones en vivo', faVideo, 'docente/sesiones')] }] },
    {
      id: 'seguimiento', label: 'Seguimiento', icon: faClipboardCheck, sections: [{
        items: [item('Tareas', faTasks, 'docente/tareas'), item('Asistencia', faUserCheck, 'docente/asistencia'), item('Calificaciones', faStar, 'docente/calificaciones')],
      }],
    },
  ];
}

// Contenido digital del docente (cursos, lecciones, temas) + lista de sus cursos
function contenidoDocente(label: string, icon: IconDefinition, extras: NavItem[]): NavModule {
  return {
    id: 'contenido', label, icon, sections: [
      {
        title: 'Gestión',
        items: [
          item('Mis cursos', faChalkboardTeacher, 'docente/clases', true),
          item('Crear curso', faPlus, 'docente/cursos/nuevo'),
          ...extras,
        ],
      },
      { title: 'Mis cursos', items: [], misCursos: true, emptyText: 'Todavía no creaste cursos.' },
    ],
  };
}

function estudiante(tipo: SpaceType): NavModule[] {
  const cursos = tipo === 'colegio' ? 'Mis materias' : 'Mis cursos';
  return [
    { id: 'inicio', label: 'Inicio', icon: faHome, sections: [{ items: [item('Resumen', faHome, 'estudiante/inicio')] }] },
    {
      id: 'aprendizaje', label: cursos, icon: faBook, sections: [
        {
          items: [
            item(cursos, faBook, 'estudiante/aulas', true),
            ...(tipo === 'academia' ? [item('Catálogo', faBookOpen, 'estudiante/catalogo')] : []),
            item('Tareas', faTasks, 'estudiante/tareas'),
          ],
        },
        { title: cursos, items: [], misCursos: true, emptyText: 'Aún no estás inscrito en ningún curso.' },
      ],
    },
    tipo === 'colegio'
      ? { id: 'horario', label: 'Horario', icon: faCalendarDays, sections: [{ items: [item('Mi horario', faCalendarDays, 'estudiante/horario')] }] }
      : { id: 'sesiones', label: 'Sesiones', icon: faVideo, sections: [{ items: [item('Sesiones en vivo', faVideo, 'estudiante/sesiones')] }] },
    {
      id: 'seguimiento', label: 'Seguimiento', icon: faClipboardCheck, sections: [{
        items: [
          item('Calificaciones', faStar, 'estudiante/calificaciones'),
          item('Asistencia', faUserCheck, 'estudiante/asistencia'),
          ...(tipo === 'colegio' ? [item('Comunicados', faBullhorn, 'estudiante/comunicados')] : []),
        ],
      }],
    },
  ];
}

// La secretaría usa las pantallas de la dirección, sin lo que decide la dirección
const SOLO_DIRECCION = new Set([
  'academico/continuidad', 'personas/secretaria', 'asistencia/permisos', 'asistencia/personal', 'asistencia/puntos-marcacion', 'calificaciones/escala',
  'calificaciones/periodos', 'reportes/puntualidad', 'institucion', 'institucion/horario-laboral', 'institucion/exportar', 'pagos',
]);
function secretaria(): NavModule[] {
  return direccion()
    .map((modulo) => ({
      ...modulo,
      sections: modulo.sections.map((seccion) => ({
        ...seccion,
        items: seccion.items
          .filter((i) => !SOLO_DIRECCION.has(i.route.replace(/^direccion\//, '')))
          .map((i) => ({ ...i, label: i.label === 'Panel de dirección' ? 'Panel de secretaría' : i.label, route: i.route.replace(/^direccion\//, 'secretaria/') }))
          // The secretary asks for her own permissions (the direction answers them)
          .concat(modulo.id === 'asistencia' ? [item('Mis permisos', faCalendarXmark, 'secretaria/asistencia/mis-permisos')] : []),
      })).filter((seccion) => seccion.items.length),
    }))
    .filter((modulo) => modulo.sections.length);
}

function direccion(): NavModule[] {
  return [
    { id: 'inicio', label: 'Inicio', icon: faHome, sections: [{ items: [item('Panel de dirección', faHome, 'direccion/inicio')] }] },
    {
      id: 'academico', label: 'Académico', icon: faSchool, sections: [{
        items: [
          item('Gestión y periodos', faCalendarDays, 'direccion/academico/gestion'),
          item('Paso a la siguiente gestión', faForward, 'direccion/academico/continuidad'),
          item('Grados y paralelos', faSitemap, 'direccion/academico/paralelos'),
          item('Materias', faBook, 'direccion/academico/materias'),
          item('Aulas', faDoorOpen, 'direccion/academico/aulas'),
          item('Asignación docente', faChalkboardTeacher, 'direccion/academico/asignaciones'),
          item('Horarios', faClock, 'direccion/academico/horarios'),
        ],
      }],
    },
    {
      id: 'personas', label: 'Personas', icon: faPeopleGroup, sections: [{
        items: [
          item('Docentes', faChalkboardTeacher, 'direccion/personas/docentes'),
          item('Estudiantes', faUserGraduate, 'direccion/personas/estudiantes'),
          item('Padres y tutores', faChild, 'direccion/personas/padres'),
          item('Secretaría', faUserCheck, 'direccion/personas/secretaria'),
          item('Inscripciones', faUserPlus, 'direccion/personas/inscripciones'),
          item('Carga desde Excel', faFileSignature, 'direccion/personas/carga-excel'),
          item('Tarjetas de acceso', faQrcode, 'direccion/personas/tarjetas'),
        ],
      }],
    },
    {
      id: 'asistencia', label: 'Asistencia', icon: faUserCheck, sections: [{
        items: [
          item('Estudiantes', faUserGraduate, 'direccion/asistencia/estudiantes'),
          item('Licencias', faFileSignature, 'direccion/asistencia/licencias'),
          item('Permisos del personal', faCalendarXmark, 'direccion/asistencia/permisos'),
          item('Personal (marcaciones)', faClock, 'direccion/asistencia/personal'),
          item('Puntos de marcación', faQrcode, 'direccion/asistencia/puntos-marcacion'),
        ],
      }],
    },
    {
      id: 'calificaciones', label: 'Calificaciones', icon: faStar, sections: [{
        items: [
          item('Escala y ponderación', faFileSignature, 'direccion/calificaciones/escala'),
          item('Cierre de periodos', faClipboardList, 'direccion/calificaciones/periodos'),
          item('Corregir notas', faPenToSquare, 'direccion/calificaciones/correcciones'),
          item('Boletines', faFileSignature, 'direccion/calificaciones/boletines'),
        ],
      }],
    },
    {
      id: 'reportes', label: 'Reportes', icon: faChartLine, sections: [{
        items: [
          item('Rendimiento académico', faChartLine, 'direccion/reportes/rendimiento'),
          item('Asistencia de estudiantes', faUserCheck, 'direccion/reportes/asistencia'),
          item('Puntualidad del personal', faClock, 'direccion/reportes/puntualidad'),
        ],
      }],
    },
    { id: 'comunicados', label: 'Comunicados', icon: faBullhorn, sections: [{ items: [item('Comunicados', faBullhorn, 'direccion/comunicados')] }] },
    {
      id: 'institucion', label: 'Institución', icon: faCog, sections: [{
        items: [
          item('Datos de la institución', faSchool, 'direccion/institucion', true),
          item('Jornada escolar', faCalendarDays, 'direccion/institucion/jornada'),
          item('Horario laboral', faClock, 'direccion/institucion/horario-laboral'),
          item('Pagos e historial', faFileSignature, 'direccion/pagos'),
          item('Exportar datos', faFileExport, 'direccion/institucion/exportar'),
        ],
      }],
    },
  ];
}

function padre(): NavModule[] {
  return [
    { id: 'inicio', label: 'Inicio', icon: faHome, sections: [{ items: [item('Resumen', faHome, 'padre/inicio')] }] },
    { id: 'hijos', label: 'Mis hijos', icon: faChild, sections: [{ items: [item('Mis hijos', faChild, 'padre/hijos')] }] },
    {
      id: 'seguimiento', label: 'Seguimiento', icon: faClipboardCheck, sections: [{
        items: [
          item('Calificaciones', faStar, 'padre/calificaciones'),
          item('Asistencia', faUserCheck, 'padre/asistencia'),
          item('Tareas', faTasks, 'padre/tareas'),
          item('Horario', faCalendarDays, 'padre/horario'),
        ],
      }],
    },
    { id: 'comunicados', label: 'Comunicados', icon: faBullhorn, sections: [{ items: [item('Comunicados', faBullhorn, 'padre/comunicados')] }] },
  ];
}

// Módulo cuyo link coincide mejor con la ruta (relativa al espacio). Lo usan el sidebar y la barra de celular.
export function moduloParaRuta(modulos: NavModule[], ruta: string): string {
  let mejor = { id: modulos[0]?.id ?? 'inicio', largo: -1 };
  for (const modulo of modulos) {
    for (const section of modulo.sections) {
      for (const item of section.items) {
        const coincide = ruta === item.route || ruta.startsWith(`${item.route}/`);
        if (coincide && item.route.length > mejor.largo) mejor = { id: modulo.id, largo: item.route.length };
      }
    }
  }
  return mejor.id;
}
