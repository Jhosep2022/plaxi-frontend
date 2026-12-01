import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { faBook } from '@fortawesome/free-solid-svg-icons';
import { of, Subject } from 'rxjs';
import { SchoolApiService } from '../../core/api/school-api.service';
import { SessionService } from '../../core/auth/session.service';
import { OverviewService } from '../../services/overview.service';
import { SelectedChildService } from '../../services/selected-child.service';
import type { ResumenData } from '../../shared/dashboard/dashboard.models';
import { OverviewComponent } from './overview.component';

describe('Parent overview', () => {
  const family = [
    { id: 11, nombre: 'Luis Mamani', parentesco: 'madre', avatar: 'zorro-01', paralelo: { id: 3, etiqueta: '3ro A' } },
    { id: 22, nombre: 'Sofía Mamani', parentesco: 'madre', avatar: 'rana-01', paralelo: { id: 6, etiqueta: '6to A' } },
  ];

  function summary(name: string, subject: string): ResumenData {
    return {
      saludo: '¡Hola, Rosa!',
      subtitulo: 'Así le va a ' + name,
      progreso: [{ titulo: subject, icono: faBook, tono: 'lima', actual: 90, total: 100, unidad: 'puntos' }],
      horario: { titulo: 'Horario de ' + name + ' hoy', eventos: [], desde: '07:00', hasta: '14:00' },
      proximos: { titulo: 'Próximos eventos', items: [] },
      lista: { titulo: 'Comunicados', items: [] },
      perfil: { nombre: name, organizacion: 'Colegio', insignia: '', semana: { valor: 2, texto: 'días que asistió ' + name, dias: [] } },
      actividad: { titulo: 'Novedades de ' + name, items: [] },
      asistente: { sugerencia: 'Acompañar a ' + name },
    };
  }

  function setup(children: typeof family) {
    const sofiaSummary = new Subject<ResumenData>();
    const member = jasmine.createSpy('member').and.returnValue(of({ hijos: children }));
    const loadSummary = jasmine.createSpy('obtener').and.callFake((_membership, _user, child) =>
      child.id === 11 ? of(summary('Luis', 'Matemática')) : sofiaSummary,
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SessionService, useValue: { activeMembership: () => ({ rol: 'padre', espacio: { tipo: 'colegio' } }), userId: () => 1 } },
        { provide: SchoolApiService, useValue: { member } },
        { provide: OverviewService, useValue: { obtener: loadSummary } },
      ],
    });
    const selection = TestBed.inject(SelectedChildService);
    selection.elegidoId.set(0);
    spyOn(selection, 'elegir').and.callFake((id) => selection.elegidoId.set(id));
    const fixture = TestBed.createComponent(OverviewComponent);
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement, member, loadSummary, sofiaSummary, selection };
  }

  it('switches to the other child, keeps the tabs visible while loading and shares the selection', fakeAsync(() => {
    const { fixture, host, member, loadSummary, sofiaSummary, selection } = setup(family);
    tick();
    fixture.detectChanges();
    const [luis, sofia] = host.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    const panel = () => host.querySelector('[role="tabpanel"]');
    expect(luis.textContent).toContain('Luis');
    expect(sofia.textContent).toContain('Sofía');
    expect(luis.getAttribute('aria-selected')).toBe('true');
    expect(panel()?.textContent).toContain('Matemática');

    sofia.click();
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(sofia.getAttribute('aria-selected')).toBe('true');
    expect(panel()?.textContent).not.toContain('Matemática');
    expect(panel()?.textContent).toContain('Cargando el resumen de Sofía');
    sofiaSummary.next(summary('Sofía', 'Lenguaje'));
    sofiaSummary.complete();
    tick();
    fixture.detectChanges();
    expect(panel()?.textContent).toContain('Horario de Sofía hoy');
    expect(panel()?.textContent).toContain('Lenguaje');
    expect(panel()?.textContent).toContain('Novedades de Sofía');
    expect(selection.elegidoId()).toBe(22);
    expect(loadSummary.calls.allArgs().map((args) => args[2].id)).toEqual([11, 22]);
    expect(member).toHaveBeenCalledTimes(1);

    sofia.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(luis.getAttribute('aria-selected')).toBe('true');
    expect(panel()?.textContent).toContain('Horario de Luis hoy');
    fixture.destroy();
  }));

  it('shows the summary directly when there is only one linked child', fakeAsync(() => {
    const { fixture, host } = setup(family.slice(0, 1));
    tick();
    fixture.detectChanges();
    expect(host.querySelector('[role="tablist"]')).toBeNull();
    expect(host.textContent).toContain('Horario de Luis hoy');
    fixture.destroy();
  }));
});
