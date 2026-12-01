import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject, of } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';
import { Marcacion, PuntoMarcacion } from '../../../core/models/time-tracking.model';
import { todayIso } from '../../../core/utils/attendance';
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

  it('fits a narrow phone: nothing goes past the card and the code field stays usable', async () => {
    const { fixture } = montar(() => new Subject());
    fixture.nativeElement.style.display = 'block';
    fixture.nativeElement.style.width = '260px';
    await listoParaMarcar(fixture);
    const raiz: HTMLElement = fixture.nativeElement;
    const ancho = raiz.getBoundingClientRect().right;
    for (const selector of ['.marca', '.codigo input', '.codigo button']) {
      for (const el of Array.from(raiz.querySelectorAll<HTMLElement>(selector))) {
        expect(el.getBoundingClientRect().right).toBeLessThanOrEqual(ancho + 1);
      }
    }
    expect(raiz.querySelector<HTMLElement>('.codigo input')!.getBoundingClientRect().width).toBeGreaterThan(120);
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

  it('does not offer to mark again from the QR link when entry and exit are already done', async () => {
    const { service } = montar(() => of({} as Marcacion));
    const avisos = jasmine.createSpyObj<NotificationService>('NotificationService', ['success', 'error']);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'docente/marcacion', component: TimeTrackingComponent }]),
        { provide: TimeTrackingService, useValue: service },
        { provide: NotificationService, useValue: avisos },
        {
          provide: SessionService,
          useValue: { activeSpace: () => ({ id: 1, slug: 'colegio' }), userId: () => 3, roleRoute: (...s: (string | number)[]) => ['/docente', ...s] },
        },
      ],
    });
    const fecha = todayIso();
    service.getTeacherEntries.and.returnValue(
      of([
        { id: 1, tipo: 'entrada', fecha, hora: '07:10' },
        { id: 2, tipo: 'salida', fecha, hora: '14:05' },
      ] as Marcacion[]),
    );
    spyOn(navigator.geolocation, 'getCurrentPosition').and.callFake((ok) =>
      ok({ coords: { latitude: punto.latitud, longitude: punto.longitud, accuracy: 5 } } as GeolocationPosition),
    );
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/docente/marcacion?p=7&c=042913', TimeTrackingComponent);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(service.recordEntry).not.toHaveBeenCalled();
    expect(component.marcando()).toBeFalse();
    expect(harness.routeNativeElement!.textContent).not.toContain('Registrar null');
    expect(avisos.success).toHaveBeenCalledWith('Ya registraste tu entrada y tu salida de hoy.');
  });

  it('marks on its own when opened from the QR link, once the teacher is at the school', async () => {
    const { service } = montar(() => of({ id: 1, tipo: 'entrada', fecha: '2026-12-01' } as Marcacion));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'docente/marcacion', component: TimeTrackingComponent }]),
        { provide: TimeTrackingService, useValue: service },
        { provide: NotificationService, useValue: jasmine.createSpyObj<NotificationService>('NotificationService', ['success', 'error']) },
        {
          provide: SessionService,
          useValue: { activeSpace: () => ({ id: 1, slug: 'colegio' }), userId: () => 3, roleRoute: (...s: (string | number)[]) => ['/docente', ...s] },
        },
      ],
    });
    spyOn(navigator.geolocation, 'getCurrentPosition').and.callFake((ok) =>
      ok({ coords: { latitude: punto.latitud, longitude: punto.longitud, accuracy: 5 } } as GeolocationPosition),
    );
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/docente/marcacion?p=7&c=042913', TimeTrackingComponent);
    harness.detectChanges();
    await harness.fixture.whenStable();
    expect(service.recordEntry).toHaveBeenCalledTimes(1);
    expect(service.recordEntry.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ puntoId: 7, codigo: '042913', tipo: 'entrada' }));
    expect(component.resultado()).not.toBeNull();
    // El código ya no queda en la dirección
    expect(TestBed.inject(Router).url).toBe('/docente/marcacion');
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
