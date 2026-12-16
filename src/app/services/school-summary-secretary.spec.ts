import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import type { Membership } from '../core/models/space.model';
import { AcademicsService } from './academics.service';
import { AccountProfileService } from './account-profile.service';
import { AnnouncementsService } from './announcements.service';
import { AssignmentsService } from './assignments.service';
import { AttendanceService } from './attendance.service';
import { GradesApiService } from './grades-api.service';
import { SchedulesService } from './schedules.service';
import { SchoolSummaryService } from './school-summary.service';
import { SelectedChildService } from './selected-child.service';
import { TeacherClassesService } from './teacher-classes.service';
import { TimeTrackingService } from './time-tracking.service';

// The secretary's home: its own panel, without staff time-tracking (the API refuses it to the secretary)
describe('Panel de secretaría', () => {
  const membership = (rol: 'secretaria' | 'direccion') =>
    ({ rol, espacio: { id: 1, slug: 'aurora-andina', nombre: 'Aurora Andina', tipo: 'colegio' } }) as unknown as Membership;

  function setup() {
    const timeTracking = jasmine.createSpyObj<TimeTrackingService>('TimeTrackingService', ['getEntriesBetween', 'getExpectedTeachers']);
    timeTracking.getEntriesBetween.and.returnValue(of([]));
    timeTracking.getExpectedTeachers.and.returnValue([]);
    TestBed.configureTestingModule({
      providers: [
        { provide: AccountProfileService, useValue: { myProfile: () => of({ nombre: 'Rosa', primerApellido: 'Quispe', imagenUrl: undefined }) } },
        {
          provide: SchedulesService,
          useValue: {
            getScheduleData: () =>
              of({ jornada: { espacioId: 1, duracionPeriodoMin: 40, dias: [1, 2, 3, 4, 5], turnos: [] }, paralelos: [], asignaciones: [], clases: [], materias: [], docentes: [], aulas: [] }),
          },
        },
        { provide: AcademicsService, useValue: { getActiveAcademicYear: () => of(undefined) } },
        {
          provide: AttendanceService,
          useValue: {
            getRecordsBetween: () => of([]),
            getStudents: () => of([{ id: 5, nombre: 'Ana Mamani', paraleloId: null }]),
            getLeaveRequests: () => of([{ id: 1, estudianteId: 5, estado: 'pendiente' }]),
          },
        },
        { provide: GradesApiService, useValue: {} },
        { provide: TeacherClassesService, useValue: {} },
        { provide: AssignmentsService, useValue: {} },
        { provide: AnnouncementsService, useValue: { enviados: () => of([]) } },
        { provide: TimeTrackingService, useValue: timeTracking },
        { provide: SelectedChildService, useValue: {} },
      ],
    });
    return { service: TestBed.inject(SchoolSummaryService), timeTracking };
  }

  it('builds the secretary panel without asking for staff time-tracking, with links to /secretaria', async () => {
    const { service, timeTracking } = setup();
    const data = await firstValueFrom(service.obtener(membership('secretaria'), 9));
    expect(timeTracking.getEntriesBetween).not.toHaveBeenCalled();
    expect(data.perfil.insignia).toBe('Secretaría');
    expect(data.proximos.titulo).toBe('Para atender');
    expect(data.progreso.map((p) => p.titulo)).not.toContain('Docentes que marcaron');
    expect(data.perfil.semana.texto).toContain('asistencia tomada');
    expect(data.accion?.link).toBe('/aurora-andina/secretaria/personas/estudiantes');
    const links = data.proximos.items.map((i) => i.accion?.link);
    expect(links).toEqual(['/aurora-andina/secretaria/asistencia/licencias', '/aurora-andina/secretaria/personas/inscripciones']);
    expect(JSON.stringify(data)).not.toContain('/direccion/');
  });

  it('keeps the direction panel with staff time-tracking', async () => {
    const { service, timeTracking } = setup();
    const data = await firstValueFrom(service.obtener(membership('direccion'), 9));
    expect(timeTracking.getEntriesBetween).toHaveBeenCalled();
    expect(data.perfil.insignia).toBe('Dirección');
    expect(data.progreso.map((p) => p.titulo)).toContain('Docentes que marcaron');
  });
});
