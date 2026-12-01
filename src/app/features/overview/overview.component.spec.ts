import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { faBook } from '@fortawesome/free-solid-svg-icons';
import { of } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { OverviewService } from '../../services/overview.service';
import { ResumenData } from '../../shared/dashboard/dashboard.models';
import { OverviewComponent } from './overview.component';

describe('OverviewComponent', () => {
  let fixture: ComponentFixture<OverviewComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    const todayClasses = [
      { groupId: 1, titulo: 'Matemática', detalle: 'Aula 1', inicio: '07:30', fin: '08:15', icono: faBook, tono: 'azul' as const },
      { groupId: 2, titulo: 'Historia', detalle: 'Aula 2', inicio: '07:30', fin: '08:15', icono: faBook, tono: 'crema' as const },
      { groupId: 2, titulo: 'Lenguaje', detalle: 'Aula 2', inicio: '08:15', fin: '09:00', icono: faBook, tono: 'crema' as const },
    ];
    const fridayClasses = [
      { groupId: 1, titulo: 'Biología', detalle: 'Aula 2', inicio: '15:30', fin: '16:15', icono: faBook, tono: 'lima' as const },
    ];
    const summary: ResumenData = {
      saludo: 'Buen día',
      subtitulo: '',
      progreso: [],
      horario: {
        titulo: 'Horario del colegio',
        eventos: todayClasses,
        desde: '07:00',
        hasta: '09:00',
        schoolWeek: {
          groups: [{ id: 1, label: '1ro A · Primaria' }, { id: 2, label: '1ro A · Secundaria' }],
          days: [
            { label: 'Hoy', eventos: todayClasses, desde: '07:00', hasta: '09:00' },
            { label: 'Viernes', eventos: fridayClasses, desde: '15:00', hasta: '17:00' },
            { label: 'Sábado', eventos: [], desde: '07:00', hasta: '14:00' },
          ],
        },
      },
      proximos: { titulo: 'Alertas', items: [] },
      lista: {
        kind: 'attendance-by-parallel',
        titulo: 'Asistencia por paralelo',
        verTodo: '/colegio/direccion/reportes/asistencia',
        items: Array.from({ length: 50 }, (_, index) => ({
          titulo: index === 49 ? '3ro B · Secundaria' : `Paralelo ${index + 1} · Primaria`,
          subtitulo: '15 de 16 asistieron a todas sus clases',
          icono: faBook,
          tono: 'azul',
          meta: '94%',
          link: '/colegio/direccion/asistencia/estudiantes',
        })),
      },
      perfil: { nombre: 'Elena', organizacion: 'Colegio', insignia: 'Dirección', semana: { valor: 0, texto: '', dias: [] } },
      actividad: { titulo: 'Comunicados', items: [] },
      asistente: { sugerencia: '' },
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SessionService, useValue: { activeMembership: () => ({ rol: 'direccion', espacio: { tipo: 'colegio' } }), userId: () => 1 } },
        { provide: OverviewService, useValue: { obtener: () => of(summary) } },
      ],
    });
    fixture = TestBed.createComponent(OverviewComponent);
    fixture.detectChanges();
    host = fixture.nativeElement;
  });

  function openOptions(trigger: HTMLButtonElement): HTMLButtonElement[] {
    trigger.click();
    fixture.detectChanges();
    return Array.from(trigger.closest('app-select')!.querySelectorAll<HTMLButtonElement>('[role="option"]'));
  }

  function chooseOption(trigger: HTMLButtonElement, index: number): void {
    openOptions(trigger)[index].click();
    fixture.detectChanges();
  }

  it('shows the first parallel today and updates its timeline when the day changes', () => {
    const daySelect = host.querySelector<HTMLButtonElement>('button[aria-label="Día del horario"]')!;
    const groupSelect = host.querySelector<HTMLButtonElement>('button[aria-label="Paralelo del horario"]')!;
    const timeline = host.querySelector('app-schedule-timeline')!;

    expect(daySelect.textContent?.trim()).toBe('Hoy');
    expect(openOptions(groupSelect).map((option) => option.textContent?.trim())).toEqual([
      '1ro A · Primaria', '1ro A · Secundaria',
    ]);
    expect(groupSelect.textContent?.trim()).toBe('1ro A · Primaria');
    expect(timeline.textContent).toContain('Matemática');
    expect(timeline.textContent).not.toContain('Historia');
    chooseOption(daySelect, 1);
    expect(timeline.textContent).toContain('Biología');
    expect(timeline.textContent).toContain('15:00');
    expect(timeline.querySelector('.ahora')).toBeNull();
    chooseOption(daySelect, 2);
    expect(timeline.textContent).toContain('Este paralelo no tiene clases programadas para este día.');
  });

  it('keeps the chosen parallel when the day changes', () => {
    const groupSelect = host.querySelector<HTMLButtonElement>('button[aria-label="Paralelo del horario"]')!;
    const daySelect = host.querySelector<HTMLButtonElement>('button[aria-label="Día del horario"]')!;
    const timeline = () => host.querySelector('app-schedule-timeline');

    chooseOption(groupSelect, 1);
    expect(timeline()?.textContent).toContain('Historia');
    expect(timeline()?.textContent).not.toContain('Matemática');
    chooseOption(daySelect, 1);
    expect(groupSelect.textContent?.trim()).toBe('1ro A · Secundaria');
    expect(timeline()?.textContent).toContain('Este paralelo no tiene clases programadas para este día.');
    chooseOption(groupSelect, 0);
    expect(timeline()?.textContent).toContain('Biología');
  });

  it('paginates attendance for 50 parallels and keeps the links to their details', () => {
    const attendance = host.querySelector('app-attendance-by-parallel')!;
    const [previous, next] = attendance.querySelectorAll<HTMLButtonElement>('nav button');
    const rows = () => attendance.querySelectorAll('app-item-list a');

    expect(rows().length).toBe(5);
    expect(previous.disabled).toBeTrue();
    for (let page = 1; page < 10; page++) {
      next.click();
      fixture.detectChanges();
    }

    expect(rows().length).toBe(5);
    expect(attendance.querySelector('nav')?.textContent).toContain('Página 10 de 10');
    expect(next.disabled).toBeTrue();
    expect(rows()[4].getAttribute('href')).toBe('/colegio/direccion/asistencia/estudiantes');
  });

  it('searches all attendance rows by parallel or level and resets pagination', () => {
    const attendance = host.querySelector('app-attendance-by-parallel')!;
    const search = attendance.querySelector<HTMLInputElement>('input[type="search"]')!;
    const setSearch = (value: string) => {
      search.value = value;
      search.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const next = attendance.querySelector<HTMLButtonElement>('nav button:last-child')!;
    next.click();
    fixture.detectChanges();
    expect(attendance.querySelector('nav')?.textContent).toContain('Página 2 de 10');

    setSearch(' 3RO b secundária ');
    expect(attendance.querySelector('app-item-list')?.textContent).toContain('3ro B · Secundaria');
    expect(attendance.querySelectorAll('app-item-list a').length).toBe(1);
    expect(attendance.querySelector('nav')).toBeNull();

    setSearch('no existe');
    expect(attendance.textContent).toContain('No encontramos paralelos que coincidan con tu búsqueda.');

    setSearch('');
    expect(attendance.querySelector('nav')?.textContent).toContain('Página 1 de 10');
    expect(attendance.querySelectorAll('app-item-list a').length).toBe(5);
  });
});
