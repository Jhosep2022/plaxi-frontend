import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';
import { AcademicsService } from '../../../services/academics.service';
import { AcademicPerformanceComponent } from './academic-performance.component';

describe('AcademicPerformanceComponent', () => {
  it('paginates independently, searches all rows, and prints or exports the complete filtered list', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: { activeSpace: () => ({ id: 1, slug: 'escuela' }) } },
        { provide: AcademicsService, useValue: {
          getActiveAcademicYear: () => of({
            anio: 2026, periodos: [{ nombre: 'Trimestre', inicio: '2026-01-01', fin: '2026-12-31' }],
          }),
        } },
      ],
    });
    const fixture = TestBed.createComponent(AcademicPerformanceComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne((request) => request.url.endsWith('/reportes/rendimiento')).flush({
      notaMaxima: 100,
      notaAprobacion: 51,
      resumen: { promedio: 62, aprobacion: 80, enRiesgo: 22, evaluados: 30 },
      porCurso: Array.from({ length: 12 }, (_, index) => ({ paraleloId: index, curso: `Curso ${index + 1}`, promedio: 62, aprobacion: 80 })),
      distribucion: [],
      materiasCriticas: Array.from({ length: 11 }, (_, index) => ({
        materia: `Materia ${index + 1}`, docente: 'Docente', curso: 'Curso A', reprobados: 1, total: 30, promedio: 60,
      })),
      enRiesgo: Array.from({ length: 22 }, (_, index) => ({
        estudianteId: index + 1,
        nombre: index === 21 ? 'María Fernández' : `Estudiante ${index + 1}`,
        curso: 'Curso A',
        promedio: 50,
        reprobadas: [{ materia: index % 2 === 0 ? 'Matemática' : 'Historia', nota: 48 }],
      })),
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const riskSection = host.querySelector('#tabla-riesgo')!.closest('section')!;
    const riskRows = () => riskSection.querySelectorAll('tbody tr');
    const search = riskSection.querySelector<HTMLInputElement>('input[type="search"]')!;
    const riskPager = () => riskSection.querySelector('nav')?.textContent;
    function searchFor(value: string): void {
      search.value = value;
      search.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }

    expect(host.querySelectorAll('app-bar-chart .fila').length).toBe(8);
    expect(host.querySelectorAll('#tabla-materias tbody tr').length).toBe(10);
    expect(riskRows().length).toBe(10);
    riskSection.querySelector<HTMLButtonElement>('nav button:last-child')!.click();
    fixture.detectChanges();
    expect(riskPager()).toContain('Página 2 de 3');
    expect(riskRows()[0].textContent).toContain('Estudiante 11');
    expect(host.querySelector('#tabla-materias tbody tr')?.textContent).toContain('Materia 1');

    searchFor('matematica');
    expect(riskPager()).toContain('Página 1 de 2');
    expect(riskRows().length).toBe(10);
    window.dispatchEvent(new Event('beforeprint'));
    expect(riskRows().length).toBe(11);
    window.dispatchEvent(new Event('afterprint'));
    expect(riskRows().length).toBe(10);

    const createUrl = spyOn(URL, 'createObjectURL').and.returnValue('blob:report-test');
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click');
    riskSection.querySelector<HTMLButtonElement>('.exportar')!.click();
    const csv = await (createUrl.calls.mostRecent().args[0] as Blob).text();
    expect(csv).toContain('Estudiante 21');
    expect(csv).not.toContain('María Fernández');

    searchFor('FERNANDEZ');
    expect(riskRows().length).toBe(1);
    expect(riskRows()[0].textContent).toContain('María Fernández');
    expect(riskSection.querySelector('nav')).toBeNull();
    http.verify();
  });
});
