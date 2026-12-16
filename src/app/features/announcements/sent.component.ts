import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { rxResource, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { debounceTime, firstValueFrom, forkJoin, of } from 'rxjs';
import { FormField, form, maxLength, minLength, required, submit } from '@angular/forms/signals';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { Tooltip } from 'primeng/tooltip';
import { faBullhorn, faCalendarDays, faChevronDown, faChevronUp, faExclamation, faEye, faHandshake, faPaperPlane, faPlus, faTrash, faUsers } from '@fortawesome/free-solid-svg-icons';
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons';
import { SessionService } from '../../core/auth/session.service';
import { NIVELES, TURNOS, compararParalelos, paraleloLabel, type Paralelo } from '../../core/models/academics.model';
import { CATEGORIAS_COMUNICADO, CategoriaComunicado, Comunicado, PUBLICOS, Publico } from '../../core/models/announcements.model';
import { formatLongDate, formatShortDate, todayIso } from '../../core/utils/attendance';
import { calculatePercentage } from '../../core/utils/reports';
import { AcademicsService } from '../../services/academics.service';
import { Alcance, AnnouncementsService } from '../../services/announcements.service';
import { NotificationService } from '../../shared/ui/notification.service';
import { DrawerComponent } from '../../shared/ui/drawer.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { getErrorMessage } from '../management/academics/academics.ui';
import { categoria, cuando, publicoLabel, whatsappShareUrl } from './announcements.ui';
import { SELECT } from '../../shared/ui/select.component';

type Enviado = Comunicado & { alcance: Alcance };

const BORRADOR = { titulo: '', mensaje: '', categoria: 'general' as CategoriaComunicado, fechaEvento: '', importante: false, pideConfirmacion: false };

// Comunicados enviados (dirección: todos los del colegio; docente: los suyos), con su alcance, redacción y detalle
@Component({
  selector: 'app-sent-announcements',
  imports: [...SELECT, FaIconComponent, FormField, DrawerComponent, EmptyStateComponent, Tooltip],
  templateUrl: './sent.component.html',
  styleUrls: ['./announcements.css', './sent.component.css'],
})
export class SentComponent {
  private session = inject(SessionService);
  private servicio = inject(AnnouncementsService);
  private academico = inject(AcademicsService);
  private avisos = inject(NotificationService);

  readonly esDireccion = input(false);

  readonly categorias = CATEGORIAS_COMUNICADO;
  readonly categoria = categoria;
  readonly cuando = cuando;
  readonly formatLongDate = formatLongDate;
  readonly formatShortDate = formatShortDate;
  readonly publicoLabel = publicoLabel;
  readonly calculatePercentage = calculatePercentage;
  readonly paraleloLabel = paraleloLabel;
  readonly faBullhorn = faBullhorn;
  readonly faCalendarDays = faCalendarDays;
  readonly faEye = faEye;
  readonly faPaperPlane = faPaperPlane;
  readonly faPlus = faPlus;
  readonly faTrash = faTrash;
  readonly faUsers = faUsers;
  readonly faChevronDown = faChevronDown;
  readonly faChevronUp = faChevronUp;
  readonly faWhatsapp = faWhatsapp;
  readonly faExclamation = faExclamation;
  readonly faHandshake = faHandshake;

  // Opens WhatsApp with the title, the start of the message and the link to read it in Aulix
  compartir(c: Comunicado): void {
    window.open(whatsappShareUrl(c, { nombre: this.espacio.nombre, slug: this.espacio.slug }), '_blank', 'noopener');
  }

  private readonly espacio = this.session.activeSpace()!;
  private readonly usuarioId = this.session.userId()!;
  readonly rol = computed(() => (this.esDireccion() ? ('direccion' as const) : ('docente' as const)));

  readonly enviados = rxResource({
    params: () => this.rol(),
    stream: ({ params }) => this.servicio.enviados(params),
    defaultValue: [],
  });

  // Cursos a los que puede escribir: la dirección a todos; el docente a los suyos
  readonly cursos = rxResource({
    params: () => this.esDireccion(),
    stream: ({ params }) =>
      forkJoin({
        paralelos: this.academico.getActiveClassGroups(this.espacio.id),
        asignaciones: params ? of([]) : this.academico.getActiveAllocations(this.espacio.id),
        // A teacher's assignments point to their teacher record, not to their account
        fichas: params ? of<number[]>([]) : this.servicio.misFichasDocente(),
      }),
  });
  readonly cursosDisponibles = computed(() => {
    const c = this.cursos.value();
    if (!c) return [];
    const fichas = new Set(c.fichas);
    const propios = new Set(c.asignaciones.filter((a) => fichas.has(a.docenteId)).map((a) => a.paraleloId));
    return [...c.paralelos].filter((p) => this.esDireccion() || propios.has(p.id)).sort(compararParalelos);
  });
  // The courses by level (Inicial, Primaria, Secundaria): "3ro A" exists in both primaria and secundaria.
  // When a level has more than one shift, each course says its shift too.
  readonly cursosPorNivel = computed(() =>
    NIVELES.map((nivel) => {
      const cursos = this.cursosDisponibles().filter((p) => p.nivel === nivel.id);
      const variosTurnos = new Set(cursos.map((p) => p.turno)).size > 1;
      return {
        id: nivel.id,
        label: nivel.label,
        cursos: cursos.map((p) => ({ id: p.id, label: variosTurnos ? `${paraleloLabel(p)} · ${turnoLabel(p)}` : paraleloLabel(p) })),
      };
    }).filter((n) => n.cursos.length),
  );
  readonly nivelesAbiertos = signal<string[]>([]);
  readonly publicos = computed(() => PUBLICOS.filter((p) => this.esDireccion() || p.id !== 'docentes'));

  cursosLabel(c: Comunicado): string {
    if (!c.paraleloIds.length) return 'Todo el colegio';
    const nombres = new Map((this.cursos.value()?.paralelos ?? []).map((p) => [p.id, paraleloLabel(p)]));
    return c.paraleloIds.map((id) => nombres.get(id) ?? '').join(', ');
  }

  // ---------- Redactar ----------
  readonly redactando = signal(false);
  readonly enviando = signal(false);
  readonly modelo = signal({ ...BORRADOR });
  readonly publico = signal<Publico[]>([]);
  readonly todoElColegio = signal(true);
  readonly paraleloIds = signal<number[]>([]);
  readonly formulario = form(this.modelo, (s) => {
    required(s.titulo, { message: 'Ponle un título.' });
    maxLength(s.titulo, 100, { message: 'Máximo 100 caracteres.' });
    required(s.mensaje, { message: 'Escribe el mensaje.' });
    minLength(s.mensaje, 10, { message: 'El mensaje es muy corto.' });
  });

  private readonly cursosElegidos = computed(() => (this.esDireccion() && this.todoElColegio() ? [] : this.paraleloIds()));
  // Asked to the API, which counts the real recipients (only people with an account). It waits until the
  // choices stop changing for a moment: ticking several courses in a row no longer fires one request per click.
  private readonly pedidoConteo = computed(() =>
    this.redactando() && this.publico().length && ((this.esDireccion() && this.todoElColegio()) || this.paraleloIds().length)
      ? { rol: this.rol(), publico: this.publico(), cursos: this.cursosElegidos() }
      : null,
  );
  private readonly pedidoConteoEstable = toSignal(toObservable(this.pedidoConteo).pipe(debounceTime(300)), { initialValue: null });
  private readonly conteo = rxResource({
    params: () => this.pedidoConteoEstable(),
    stream: ({ params }) => (params ? this.servicio.contar(params.rol, params.publico, params.cursos) : of(0)),
    defaultValue: 0,
  });
  readonly alcance = computed(() => this.conteo.value() ?? 0);

  nuevo(): void {
    this.modelo.set({ ...BORRADOR });
    this.publico.set(['padres']);
    this.todoElColegio.set(this.esDireccion());
    this.paraleloIds.set(this.esDireccion() ? [] : this.cursosDisponibles().slice(0, 1).map((p) => p.id));
    this.formulario().reset();
    this.redactando.set(true);
  }

  alternarPublico(id: Publico, activo: boolean): void {
    this.publico.update((ps) => PUBLICOS.map((p) => p.id).filter((p) => (p === id ? activo : ps.includes(p))));
  }

  alternarCurso(id: number, activo: boolean): void {
    this.paraleloIds.update((ids) => (activo ? [...ids, id] : ids.filter((x) => x !== id)));
  }

  elegidosDe(cursos: { id: number }[]): number {
    const elegidos = this.paraleloIds();
    return cursos.filter((c) => elegidos.includes(c.id)).length;
  }

  // Ticks or unticks every course of a level at once
  alternarNivel(cursos: { id: number }[], activo: boolean): void {
    const ids = cursos.map((c) => c.id);
    this.paraleloIds.update((actuales) => (activo ? [...new Set([...actuales, ...ids])] : actuales.filter((x) => !ids.includes(x))));
  }

  alternarAbierto(nivel: string): void {
    this.nivelesAbiertos.update((abiertos) => (abiertos.includes(nivel) ? abiertos.filter((n) => n !== nivel) : [...abiertos, nivel]));
  }

  enviar(): void {
    submit(this.formulario, async () => {
      this.enviando.set(true);
      try {
        const enviado = await firstValueFrom(this.servicio.publicar(this.rol(), { ...this.modelo(), publico: this.publico(), paraleloIds: this.cursosElegidos() }));
        this.avisos.success(`Comunicado enviado a ${enviado.alcance.destinatarios} personas.`);
        this.redactando.set(false);
        this.enviados.reload();
      } catch (error) {
        this.avisos.error(getErrorMessage(error));
      } finally {
        this.enviando.set(false);
      }
    });
  }

  // ---------- Detalle ----------
  readonly detalle = signal<Enviado | null>(null);
  readonly pendientes = rxResource({
    params: () => this.detalle(),
    stream: ({ params }) => (params ? this.servicio.pendientes(params) : of([])),
    defaultValue: [],
  });
  // The list shows 50 at a time; opening another announcement starts again from the top
  readonly verHasta = linkedSignal({ source: this.detalle, computation: () => 50 });
  readonly buscarPendiente = linkedSignal({ source: this.detalle, computation: () => '' });
  readonly pendientesFiltrados = computed(() => {
    const texto = this.buscarPendiente().trim().toLowerCase();
    return texto ? this.pendientes.value().filter((p) => p.nombre.toLowerCase().includes(texto)) : this.pendientes.value();
  });
  readonly pendientesVisibles = computed(() => this.pendientesFiltrados().slice(0, this.verHasta()));
  readonly min = Math.min;

  puedeEliminar(c: Comunicado): boolean {
    return this.esDireccion() || c.autorId === this.usuarioId;
  }

  async eliminar(c: Enviado): Promise<void> {
    if (!confirm(`¿Eliminar "${c.titulo}"? Dejará de verse en las bandejas de sus destinatarios.`)) return;
    try {
      await firstValueFrom(this.servicio.eliminar(c));
      this.avisos.success('Comunicado eliminado.');
      this.detalle.set(null);
      this.enviados.reload();
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    }
  }

  readonly hoy = todayIso();

}

const turnoLabel = (p: Paralelo): string => TURNOS.find((t) => t.id === p.turno)?.label ?? '';
