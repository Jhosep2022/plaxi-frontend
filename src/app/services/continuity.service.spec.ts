import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { SessionService } from '../core/auth/session.service';
import { ContinuityService } from './continuity.service';

describe('ContinuityService', () => {
  it('loads both class catalogs even when the continuity API returns only short group labels', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: { activeSpace: () => ({ id: 1, slug: 'colegio' }) } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const base = environment.API_URL + '/espacios/colegio';
    const result = firstValueFrom(TestBed.inject(ContinuityService).preview(27));

    http.expectOne(base + '/continuidad/27').flush({
      origen: { id: 26, anio: 2026 },
      destino: { id: 27, anio: 2027 },
      estudiantes: [
        { estudianteId: 11, paraleloOrigenId: 31, paraleloOrigen: '3ro A' },
        { estudianteId: 12, paraleloOrigenId: 41, paraleloOrigen: '3ro A' },
      ],
    });
    http.expectOne(base + '/paralelos?gestion=26').flush([
      { id: 31, nivel: 'primaria', turno: 'manana' },
      { id: 41, nivel: 'secundaria', turno: 'tarde' },
    ]);
    http.expectOne(base + '/paralelos?gestion=27').flush([
      { id: 61, nivel: 'secundaria', grado: 4, turno: 'tarde' },
    ]);

    const review = await result;
    expect(review.originClassGroups.map(({ nivel }) => nivel)).toEqual(['primaria', 'secundaria']);
    expect(review.destinationClassGroups[0]).toEqual(jasmine.objectContaining({ id: 61, grado: 4, turno: 'tarde' }));
    http.verify();
  });
});
