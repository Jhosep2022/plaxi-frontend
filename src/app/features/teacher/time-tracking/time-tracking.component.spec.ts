import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';
import { Marcacion, PuntoMarcacion } from '../../../core/models/time-tracking.model';
import { TimeTrackingService } from '../../../services/time-tracking.service';
import { NotificationService } from '../../../shared/ui/notification.service';
import { TimeTrackingComponent } from './time-tracking.component';

const punto = { id: 7, nombre: 'Portería', latitud: -16.5, longitud: -68.15, radioM: 100, activo: true } as PuntoMarcacion;

function montar(respuesta: () => unknown) {
  const service = jasmine.createSpyObj<TimeTrackingService>('TimeTrackingService', [
    'getExpectedAttendance',
    'getLocations',
    'getTeacherEntries',
    'recordEntry',
  ]);
  service.getExpectedAttendance.and.returnValue(null as never);
  service.getLocations.and.returnValue(of([punto]));
  service.getTeacherEntries.and.returnValue(of([] as Marcacion[]));
  service.recordEntry.and.callFake(respuesta as never);
  const avisos = jasmine.createSpyObj<NotificationService>('NotificationService', ['success', 'error']);
  TestBed.configureTestingModule({
    imports: [TimeTrackingComponent],
    providers: [
      provideRouter([]),
      { provide: TimeTrackingService, useValue: service },
      { provide: NotificationService, useValue: avisos },
      {
        provide: SessionService,
        useValue: { activeSpace: () => ({ id: 1, slug: 'colegio' }), userId: () => 3, roleRoute: (...s: (string | number)[]) => ['/docente', ...s] },
      },
    ],
  });
  const fixture = TestBed.createComponent(TimeTrackingComponent);
  return { fixture, component: fixture.componentInstance, service, avisos };
}

async function listoParaMarcar(fixture: ReturnType<typeof montar>['fixture']) {
  const component = fixture.componentInstance;
  fixture.detectChanges();
  await fixture.whenStable();
  component.marcando.set(true);
  component.ubicacion.set({ latitud: punto.latitud, longitud: punto.longitud, precision: 5 });
  component.puntoDelQr.set(punto.id);
  component.codigo.set('123456');
  fixture.detectChanges();
  await fixture.whenStable();
}

describe('Marcar entrada y salida', () => {
  it('has the camera video in the page before the camera is opened', async () => {
    const { fixture, component } = montar(() => new Subject());
    await listoParaMarcar(fixture);
    // La cámara se conecta a este video: tiene que existir antes de abrirla (antes no existía y no se veía nada)
    expect(component.video()).toBeDefined();
    expect(component.video()!.nativeElement.hidden).toBeTrue();
  });

  it('sends a mark only once while the first one is on its way', async () => {
    const enCamino = new Subject<Marcacion>();
    const { fixture, component, service } = montar(() => enCamino);
    await listoParaMarcar(fixture);
    const primero = component.enviar();
    const segundo = component.enviar();
    expect(service.recordEntry).toHaveBeenCalledTimes(1);
    enCamino.next({ id: 1, tipo: 'entrada', fecha: component.hoy } as Marcacion);
    enCamino.complete();
    await Promise.all([primero, segundo]);
    expect(service.recordEntry).toHaveBeenCalledTimes(1);
  });

  it('shows an already saved entry as done, not as an error', async () => {
    const repetida = new HttpErrorResponse({
      status: 409,
      error: { code: 'entrada_repetida', message: 'Ya registraste tu entrada hoy.' },
    });
    const { fixture, component, avisos } = montar(() => {
      const respuesta = new Subject<Marcacion>();
      queueMicrotask(() => respuesta.error(repetida));
      return respuesta;
    });
    await listoParaMarcar(fixture);
    await component.enviar();
    expect(avisos.error).not.toHaveBeenCalled();
    expect(avisos.success).toHaveBeenCalledWith('Tu entrada ya estaba registrada.');
    expect(component.marcando()).toBeFalse();
  });
});
