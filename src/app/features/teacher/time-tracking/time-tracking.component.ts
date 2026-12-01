import { ApiLoadStateComponent } from '../../../shared/ui/api-load-state.component';
import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, of } from 'rxjs';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
  faCamera,
  faCheck,
  faCircleCheck,
  faClock,
  faListCheck,
  faLocationDot,
  faQrcode,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import { readApiError } from '../../../core/api/api-error';
import { SessionService } from '../../../core/auth/session.service';
import {
  ESTADO_MARCACION_LABEL,
  Marcacion,
  PuntoMarcacion,
  TipoMarcacion,
} from '../../../core/models/time-tracking.model';
import { todayIso } from '../../../core/utils/attendance';
import {
  distanciaLabel,
  distanciaMetros,
  leerQr,
  puntoYCodigo,
} from '../../../core/utils/time-tracking';
import { TimeTrackingService } from '../../../services/time-tracking.service';
import { NotificationService } from '../../../shared/ui/notification.service';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { getErrorMessage } from '../../management/academics/academics.ui';

interface Ubicacion {
  latitud: number;
  longitud: number;
  precision: number;
  demo?: boolean;
}

// API nativa de lectura de códigos (Chrome en Android y otros navegadores modernos)
declare const BarcodeDetector:
  | {
      new (opciones: { formats: string[] }): {
        detect(fuente: CanvasImageSource): Promise<{ rawValue: string }[]>;
      };
    }
  | undefined;

@Component({
  selector: 'app-time-tracking',
  host: { class: 'ui-pagina' },
  imports: [
    FaIconComponent,
    FormsModule,
    RouterLink,
    ApiLoadStateComponent,
    PageHeaderComponent,
  ],
  templateUrl: './time-tracking.component.html',
  styleUrls: ['./time-tracking.component.css'],
})
export class TimeTrackingComponent {
  private marcacion = inject(TimeTrackingService);
  private avisos = inject(NotificationService);
  protected readonly session = inject(SessionService);

  readonly modoDemo = false;
  readonly estadoLabel = ESTADO_MARCACION_LABEL;
  readonly distanciaLabel = distanciaLabel;
  readonly faQrcode = faQrcode;
  readonly faLocationDot = faLocationDot;
  readonly faCamera = faCamera;
  readonly faCheck = faCheck;
  readonly faCircleCheck = faCircleCheck;
  readonly faClock = faClock;
  readonly faListCheck = faListCheck;
  readonly faTriangleExclamation = faTriangleExclamation;

  private readonly espacioId = this.session.activeSpace()!.id;
  private readonly docenteId = this.session.userId()!;
  readonly hoy = todayIso();

  readonly esperado = computed(() =>
    this.marcacion.getExpectedAttendance(
      this.espacioId,
      this.docenteId,
      this.hoy,
    ),
  );
  readonly puntos = rxResource({
    stream: () => this.marcacion.getLocations(this.espacioId),
    defaultValue: [],
  });
  readonly marcaciones = rxResource({
    stream: () => this.marcacion.getTeacherEntries(this.docenteId),
    defaultValue: [],
  });

  readonly deHoy = computed(() =>
    this.marcaciones.value().filter((m) => m.fecha === this.hoy),
  );
  readonly entrada = computed(
    () => this.deHoy().find((m) => m.tipo === 'entrada') ?? null,
  );
  readonly salida = computed(
    () => this.deHoy().find((m) => m.tipo === 'salida') ?? null,
  );
  readonly siguiente = computed<TipoMarcacion | null>(() =>
    !this.entrada() ? 'entrada' : !this.salida() ? 'salida' : null,
  );

  // ---------- Paso 1: ubicación ----------
  readonly marcando = signal(false);
  readonly ubicacion = signal<Ubicacion | null>(null);
  readonly errorUbicacion = signal('');
  readonly buscandoUbicacion = signal(false);

  // Punto activo más cercano y su distancia
  readonly cercano = computed(() => {
    const u = this.ubicacion();
    if (!u) return null;
    const lista = this.puntos
      .value()
      .filter((p) => p.activo)
      .map((p) => ({ punto: p, distancia: distanciaMetros(p, u) }));
    return lista.sort((a, b) => a.distancia - b.distancia)[0] ?? null;
  });
  readonly dentroDelRadio = computed(() => {
    const c = this.cercano();
    return !!c && c.distancia <= c.punto.radioM;
  });

  iniciar(): void {
    this.marcando.set(true);
    this.resultado.set(null);
    this.codigo.set('');
    this.pedirUbicacion();
  }

  cancelar(): void {
    this.detenerCamara();
    this.marcando.set(false);
    this.ubicacion.set(null);
    this.errorUbicacion.set('');
  }

  pedirUbicacion(): void {
    this.errorUbicacion.set('');
    if (!('geolocation' in navigator)) {
      this.errorUbicacion.set('Tu navegador no permite obtener la ubicación.');
      return;
    }
    this.buscandoUbicacion.set(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.buscandoUbicacion.set(false);
        this.ubicacion.set({
          latitud: pos.coords.latitude,
          longitud: pos.coords.longitude,
          precision: Math.round(pos.coords.accuracy),
        });
      },
      (error) => {
        this.buscandoUbicacion.set(false);
        this.errorUbicacion.set(
          error.code === error.PERMISSION_DENIED
            ? 'No diste permiso para usar tu ubicación. Actívalo en el navegador para poder marcar.'
            : 'No pudimos obtener tu ubicación. Verifica que el GPS esté encendido e inténtalo de nuevo.',
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }

  // Solo en desarrollo: simula estar en el primer punto de marcación
  usarUbicacionDemo(): void {
    const p = this.puntos.value().find((x) => x.activo);
    if (!p) return;
    this.errorUbicacion.set('');
    this.ubicacion.set({
      latitud: p.latitud + 0.0002,
      longitud: p.longitud,
      precision: 10,
      demo: true,
    });
  }

  // ---------- Paso 2: código (QR o manual) ----------
  readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  readonly puedeEscanear = typeof BarcodeDetector !== 'undefined';
  readonly camaraActiva = signal(false);
  readonly codigo = signal('');
  readonly puntoDelQr = signal<number | null>(null);
  readonly enviando = signal(false);
  readonly resultado = signal<Marcacion | null>(null);
  private flujo: MediaStream | null = null;
  private siguienteLectura: ReturnType<typeof setTimeout> | null = null;

  // Llegó desde el QR de la pantalla (enlace /marcar/...): el código ya viene puesto
  private envioAutomatico = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.detenerCamara());
    this.usarEnlaceDelQr();
    // Se envía solo cuando ya se sabe dónde está el docente y qué le toca (entrada o salida)
    effect(() => {
      const listo =
        this.dentroDelRadio() &&
        this.marcaciones.hasValue() &&
        !this.marcaciones.isLoading() &&
        this.siguiente() !== null &&
        !this.enviando();
      if (!this.envioAutomatico || !listo) return;
      this.envioAutomatico = false;
      untracked(() => void this.enviar());
    });
    // Si el día ya tiene entrada y salida, no hay nada que marcar: se cierra el formulario (antes quedaba
    // abierto con un botón «Registrar null» al llegar desde el QR con las dos marcaciones hechas)
    effect(() => {
      if (!this.marcaciones.hasValue() || this.marcaciones.isLoading() || this.siguiente() !== null) return;
      untracked(() => {
        if (!this.marcando()) return;
        const desdeElQr = this.envioAutomatico;
        this.envioAutomatico = false;
        this.cancelar();
        if (desdeElQr) this.avisos.success('Ya registraste tu entrada y tu salida de hoy.');
      });
    });
  }

  private usarEnlaceDelQr(): void {
    const parametros = inject(ActivatedRoute).snapshot.queryParamMap;
    const datos = puntoYCodigo(parametros.get('p'), parametros.get('c'));
    if (!datos) return;
    // Se quita el código de la dirección: vence en segundos y no debe reusarse al recargar
    void inject(Router).navigate([], { queryParams: {}, replaceUrl: true });
    this.iniciar();
    this.puntoDelQr.set(datos.puntoId);
    this.codigo.set(datos.codigo);
    this.envioAutomatico = true;
  }

  // El <video> ya está en la página (oculto): se conecta la cámara y recién entonces se muestra.
  // Antes se buscaba el <video> en el mismo instante en que se pedía dibujarlo, no se encontraba
  // y la cámara quedaba encendida sin imagen.
  async abrirCamara(): Promise<void> {
    if (!this.puedeEscanear || this.camaraActiva()) return;
    const video = this.video()?.nativeElement;
    if (!video) return;
    try {
      this.flujo = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      video.srcObject = this.flujo;
      await video.play();
      this.camaraActiva.set(true);
      this.leerQr(new BarcodeDetector!({ formats: ['qr_code'] }), video);
    } catch {
      this.detenerCamara();
      this.avisos.error(
        'No pudimos abrir la cámara. Escribe el código que aparece en la pantalla.',
      );
    }
  }

  // Una lectura a la vez: la siguiente empieza cuando termina la anterior. Con un intervalo fijo,
  // en un celular lento quedaban varias lecturas en curso y el mismo QR se enviaba dos veces.
  private leerQr(
    detector: { detect(fuente: CanvasImageSource): Promise<{ rawValue: string }[]> },
    video: HTMLVideoElement,
  ): void {
    this.siguienteLectura = setTimeout(async () => {
      const [leido] = await detector.detect(video).catch(() => []);
      if (!this.camaraActiva()) return; // se cerró la cámara mientras leía
      const qr = leido ? leerQr(leido.rawValue) : null;
      if (!qr) {
        this.leerQr(detector, video);
        return;
      }
      this.detenerCamara();
      this.puntoDelQr.set(qr.puntoId);
      this.codigo.set(qr.codigo);
      void this.enviar();
    }, 300);
  }

  detenerCamara(): void {
    if (this.siguienteLectura) clearTimeout(this.siguienteLectura);
    this.siguienteLectura = null;
    this.flujo?.getTracks().forEach((t) => t.stop());
    this.flujo = null;
    const video = this.video()?.nativeElement;
    if (video) video.srcObject = null;
    this.camaraActiva.set(false);
  }

  async enviar(): Promise<void> {
    // Un envío a la vez: un segundo toque o una segunda lectura del QR no vuelven a marcar
    if (this.enviando()) return;
    const tipo = this.siguiente();
    const u = this.ubicacion();
    const punto: PuntoMarcacion | undefined =
      this.puntos.value().find((p) => p.id === this.puntoDelQr()) ??
      this.cercano()?.punto;
    const codigo = this.codigo().replace(/\D/g, '');
    if (!tipo || !u || !punto) return;
    if (codigo.length !== 6) {
      this.avisos.error('El código tiene 6 dígitos.');
      return;
    }
    this.enviando.set(true);
    try {
      const marcacion = await firstValueFrom(
        this.marcacion.recordEntry({
          espacioId: this.espacioId,
          docenteId: this.docenteId,
          tipo,
          puntoId: punto.id,
          codigo,
          latitud: u.latitud,
          longitud: u.longitud,
        }),
      );
      this.resultado.set(marcacion);
      this.marcando.set(false);
      this.marcaciones.reload();
    } catch (error) {
      // La marcación ya estaba guardada (por ejemplo, llegó un envío anterior): no es un error para el docente
      const codigoError = readApiError(error).code;
      if (codigoError === 'entrada_repetida' || codigoError === 'salida_repetida') {
        this.avisos.success(
          tipo === 'entrada'
            ? 'Tu entrada ya estaba registrada.'
            : 'Tu salida ya estaba registrada.',
        );
        this.marcando.set(false);
        this.marcaciones.reload();
      } else {
        this.avisos.error(getErrorMessage(error));
      }
    } finally {
      this.enviando.set(false);
    }
  }
  readonly loadResources = [this.puntos, this.marcaciones];
  readonly hasLoadError = computed(() =>
    this.loadResources.some((resource) => !!resource.error()),
  );
}
