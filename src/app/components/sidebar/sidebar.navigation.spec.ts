import { navegacion } from './sidebar.navigation';

describe('menú de la secretaría', () => {
  const rutas = (rol: 'direccion' | 'secretaria') => navegacion('colegio', rol).flatMap((m) => m.sections.flatMap((s) => s.items.map((i) => i.route)));

  it('usa sus propias rutas y no muestra lo que decide la dirección', () => {
    const suyas = rutas('secretaria').filter((r) => !r.startsWith('perfil'));
    expect(suyas.every((r) => r.startsWith('secretaria/'))).toBe(true);
    for (const prohibida of ['calificaciones/escala', 'calificaciones/periodos', 'asistencia/personal', 'reportes/puntualidad', 'pagos', 'institucion', 'personas/secretaria'])
      expect(suyas).not.toContain(`secretaria/${prohibida}`);
    expect(suyas).toContain('secretaria/personas/estudiantes');
    expect(suyas).toContain('secretaria/comunicados');
  });

  it('la dirección ve la pantalla para crear la secretaría', () => {
    expect(rutas('direccion')).toContain('direccion/personas/secretaria');
  });
});

describe('pensions navigation', () => {
  it('shows pensions to management of private and agreement schools only', () => {
    const routes = (type: 'colegio' | 'academia', role: 'direccion' | 'secretaria' | 'padre' | 'docente' | 'estudiante', schoolType: 'fiscal' | 'privado' | 'convenio') =>
      navegacion(type, role, schoolType).flatMap((module) => module.sections.flatMap((section) => section.items.map((entry) => entry.route)));
    expect(routes('colegio', 'direccion', 'privado')).toContain('direccion/pensiones');
    expect(routes('colegio', 'secretaria', 'convenio')).toContain('secretaria/pensiones');
    for (const role of ['padre', 'docente', 'estudiante'] as const) expect(routes('colegio', role, 'privado').some((route) => route.endsWith('/pensiones'))).toBe(false);
    expect(routes('colegio', 'direccion', 'fiscal')).not.toContain('direccion/pensiones');
    expect(routes('academia', 'direccion', 'privado')).not.toContain('direccion/pensiones');
    expect(routes('colegio', 'padre', 'privado')).toContain('padre/pagos');
    expect(routes('colegio', 'padre', 'fiscal')).not.toContain('padre/pagos');
    expect(routes('colegio', 'estudiante', 'privado').some((route) => route.endsWith('/pagos'))).toBe(false);
  });
});
