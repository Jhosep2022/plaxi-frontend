import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';
import { addDays, todayIso } from '../../../core/utils/attendance';
import { AcademicsService } from '../../../services/academics.service';
import { TimeTrackingService } from '../../../services/time-tracking.service';
import { PunctualityComponent } from './punctuality.component';

describe('PunctualityComponent', () => {
  it('applies a single teacher search to the totals, chart, table, and CSV', async () => {
    const date = addDays(todayIso(), -1);
    const entries = jasmine.createSpy('getEntriesBetween').and.returnValue(of([
      { docenteId: 1, fecha: date, tipo: 'entrada', estado: 'a-tiempo', minutos: 0 },
      { docenteId: 2, fecha: date, tipo: 'entrada', estado: 'atraso', minutos: 15 },
    ]));
    TestBed.configureTestingModule({
      providers: [
        { provide: SessionService, useValue: { activeSpace: () => ({ id: 1 }) } },
        { provide: AcademicsService, useValue: { getTeachers: () => of([
          { id: 1, nombre: 'María Fernández López' },
          { id: 2, nombre: 'Carmen Villca Medina' },
        ]) } },
        { provide: TimeTrackingService, useValue: {
          getEntriesBetween: entries,
          getExpectedTeachers: (_spaceId: number, day: string) => day === date ? [{ docenteId: 1 }, { docenteId: 2 }] : [],
        } },
      ],
    });
    const fixture = TestBed.createComponent(PunctualityComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const search = host.querySelector<HTMLInputElement>('input[type="search"]')!;
    const indicators = () => host.querySelector('.indicadores')?.textContent;
    const chart = () => host.querySelector('app-bar-chart')?.textContent;
    const table = () => host.querySelector('tbody')?.textContent;
    function searchFor(query: string): void {
      search.value = query;
      search.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }

    expect(indicators()).toContain('50%');
    searchFor('FERNANDEZ maria');
    expect(indicators()).toContain('100%');
    expect(chart()).toContain('María Fernández López');
    expect(chart()).not.toContain('Carmen Villca Medina');
    expect(table()).toContain('María Fernández López');
    expect(table()).not.toContain('Carmen Villca Medina');
    expect(host.querySelector('[role="status"]')?.textContent).toContain('1 de 2 docentes');

    const createUrl = spyOn(URL, 'createObjectURL').and.returnValue('blob:report-test');
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click');
    host.querySelector<HTMLButtonElement>('.exportar')!.click();
    const exported = await (createUrl.calls.mostRecent().args[0] as Blob).text();
    expect(exported).toContain('María Fernández López');
    expect(exported).not.toContain('Carmen Villca Medina');

    searchFor('Nadie');
    expect(host.textContent).toContain('No encontramos docentes');
    expect(host.querySelector('.exportar')).toBeNull();
    searchFor('');
    expect(indicators()).toContain('50%');
    expect(table()).toContain('Carmen Villca Medina');
    expect(entries).toHaveBeenCalledTimes(1);
  });
});
