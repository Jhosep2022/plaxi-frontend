import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import type { Paralelo } from '../../../../core/models/academics.model';
import { ContinuityReview, ContinuityService, ContinuityStudent } from '../../../../services/continuity.service';
import { NotificationService } from '../../../../shared/ui/notification.service';
import { ContinuityComponent } from './continuity.component';

describe('ContinuityComponent', () => {
  it('filters by level, assigns the right destinations, and confirms the reviewed batch', async () => {
    const classGroup = (id: number, nivel: Paralelo['nivel'], grado: number, turno: Paralelo['turno'] = 'manana'): Paralelo => ({
      id, nivel, grado, turno, letra: 'A', espacioId: 1, gestionId: id < 100 ? 26 : 27, aulaId: 0, capacidad: 30, estudiantes: 0,
    });
    const student = (estudianteId: number, nombre: string, paraleloOrigenId: number, paraleloOrigen = '1ro A'): ContinuityStudent => ({
      estudianteId, nombre, paraleloOrigenId, paraleloOrigen,
      resultado: 'sin_resultado', reprobadas: 0, promedio: null, paraleloDestinoId: null, yaDecidido: null,
    });
    const preview: ContinuityReview = {
      origen: { id: 26, anio: 2026, periodosCerrados: false },
      destino: { id: 27, anio: 2027 },
      notaAprobacion: 51,
      originClassGroups: [classGroup(31, 'primaria', 1), classGroup(35, 'primaria', 6), classGroup(41, 'secundaria', 1, 'tarde')],
      destinationClassGroups: [
        classGroup(131, 'primaria', 1),
        classGroup(142, 'primaria', 2, 'tarde'),
        classGroup(132, 'primaria', 2),
        classGroup(141, 'secundaria', 1),
      ],
      estudiantes: [
        student(11, 'Ana de Primaria', 31),
        student(12, 'Marcos de Primaria', 31),
        { ...student(13, 'Ya confirmada', 31), yaDecidido: 'inscrito' },
        student(15, 'Sara de sexto', 35, '6to A'),
        student(22, 'Luis de Secundaria', 41),
      ],
    };
    const api = jasmine.createSpyObj<ContinuityService>('ContinuityService', ['years', 'preview', 'confirm']);
    api.years.and.returnValue(of([
      { id: 26, anio: 2026, estado: 'activa' },
      { id: 27, anio: 2027, estado: 'planificada' },
    ]));
    api.preview.and.returnValue(of(preview));
    api.confirm.and.returnValue(of({ inscritos: 0, egresados: 0, noContinuan: 2, yaRegistrados: 0 }));
    TestBed.configureTestingModule({
      providers: [
        { provide: ContinuityService, useValue: api },
        { provide: NotificationService, useValue: jasmine.createSpyObj('NotificationService', ['success', 'error']) },
      ],
    });
    const fixture = TestBed.createComponent(ContinuityComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;

    function chooseOption(selector: string, label: string): void {
      host.querySelector<HTMLButtonElement>(selector)!.click();
      fixture.detectChanges();
      const options = Array.from(host.querySelectorAll<HTMLButtonElement>('[role="option"]'));
      options.find((option) => option.textContent?.trim() === label)!.click();
      fixture.detectChanges();
    }

    const buttonText = (id: string) => host.querySelector(id)?.textContent;
    expect(buttonText('#cont-origin-level')).toContain('Primaria');
    expect(buttonText('#cont-origin-group')).toContain('1ro A · Primaria · Mañana');
    expect(host.querySelector('[role="table"]')?.textContent).toContain('Ana de Primaria');
    expect(host.querySelector('[role="table"]')?.textContent).not.toContain('Luis de Secundaria');
    expect(host.querySelector('[role="table"]')?.textContent).toContain('Destino por decidir');
    chooseOption('#cont-group-decision', 'Pasa de grado');
    const apply = host.querySelector<HTMLButtonElement>('#cont-apply-group')!;
    expect(apply.textContent).toContain('Aplicar a 2 estudiantes');
    apply.click();
    fixture.detectChanges();
    expect(buttonText('#cont-par-11')).toContain('2do A · Primaria · Mañana');
    expect(buttonText('#cont-par-12')).toContain('2do A · Primaria · Mañana');
    expect(host.querySelector('#cont-dec-13')).toBeNull();
    chooseOption('#cont-dec-11', 'Repite el grado');
    expect(buttonText('#cont-par-11')).toContain('1ro A · Primaria · Mañana');

    chooseOption('#cont-origin-group', '6to A · Primaria · Mañana');
    chooseOption('#cont-dec-15', 'Pasa de grado');
    expect(buttonText('#cont-par-15')).toContain('1ro A · Secundaria · Mañana');

    chooseOption('#cont-origin-level', 'Secundaria');
    expect(buttonText('#cont-origin-group')).toContain('1ro A · Secundaria · Tarde');
    expect(host.querySelector('[role="table"]')?.textContent).toContain('Luis de Secundaria');
    expect(host.querySelector('[role="table"]')?.textContent).not.toContain('Ana de Primaria');
    chooseOption('#cont-dec-22', 'Pasa de grado');
    expect(host.querySelector('[role="table"]')?.textContent).toContain('Falta un paralelo de destino para ese grado.');
    chooseOption('#cont-dec-22', 'No continúa');
    expect(host.querySelector('#cont-par-22')).toBeNull();
    chooseOption('#cont-origin-level', 'Primaria');
    expect(buttonText('#cont-dec-11')).toContain('Repite el grado');
    expect(api.preview).toHaveBeenCalledOnceWith(27);

    spyOn(window, 'confirm').and.returnValue(true);
    host.querySelector<HTMLButtonElement>('.cont-resumen button')!.click();
    expect(api.confirm).toHaveBeenCalledOnceWith(27, [
      { estudianteId: 11, decision: 'repite', paraleloDestinoId: 131 },
      { estudianteId: 12, decision: 'promovido', paraleloDestinoId: 132 },
      { estudianteId: 15, decision: 'promovido', paraleloDestinoId: 141 },
      { estudianteId: 22, decision: 'no_continua' },
    ]);
    await fixture.whenStable();
  });
});
