import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom, of } from 'rxjs';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faCircleInfo, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { NIVELES, classGroupLabel, compararParalelos, type Nivel, type Paralelo } from '../../../../core/models/academics.model';
import {
  type ContinuityDecision,
  type ContinuityPreview,
  type ContinuityResult,
  type ContinuityStudent,
  ContinuityService,
} from '../../../../services/continuity.service';
import { NotificationService } from '../../../../shared/ui/notification.service';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { SELECT, type SelectItem } from '../../../../shared/ui/select.component';
import { getErrorMessage } from '../academics.ui';

const RESULTADO: Record<ContinuityResult, { texto: string; tono: string }> = {
  promovido: { texto: 'Aprobó', tono: 'tono-lima' },
  repite: { texto: 'Reprobó', tono: 'tono-coral' },
  egresado: { texto: 'Egresa', tono: 'tono-azul' },
  sin_resultado: { texto: 'Sin resultado', tono: 'tono-crema' },
};

const DECISIONES: { value: ContinuityDecision; label: string }[] = [
  { value: 'promovido', label: 'Pasa de grado' },
  { value: 'repite', label: 'Repite el grado' },
  { value: 'egresado', label: 'Egresa' },
  { value: 'no_continua', label: 'No continúa' },
];

const YA: Record<string, string> = { inscrito: 'Ya inscrito', promovido: 'Pasó de grado', repite: 'Repite', egresado: 'Egresó', no_continua: 'No continúa' };

interface Fila {
  decision: ContinuityDecision | '';
  paraleloDestinoId: string;
}

interface OriginGroup {
  id: string;
  label: string;
  level: Nivel;
  canPromote: boolean;
  students: ContinuityStudent[];
}

function promotionGrade(origin: Paralelo): Pick<Paralelo, 'nivel' | 'grado'> | undefined {
  const index = NIVELES.findIndex(({ id }) => id === origin.nivel);
  if (origin.grado < NIVELES[index].grados) return { nivel: origin.nivel, grado: origin.grado + 1 };
  const nextLevel = NIVELES[index + 1];
  return nextLevel && { nivel: nextLevel.id, grado: 1 };
}

function destinationOptions(origin: Paralelo, grade: Pick<Paralelo, 'nivel' | 'grado'>, groups: Paralelo[]): SelectItem[] {
  const preference = (group: Paralelo) => group.letra === origin.letra ? Number(group.turno !== origin.turno) : 2;
  return groups
    .filter((group) => group.nivel === grade.nivel && group.grado === grade.grado)
    .sort((first, second) => preference(first) - preference(second) || compararParalelos(first, second))
    .map((group) => ({
      value: String(group.id),
      label: classGroupLabel(group),
      hint: group.estudiantes + '/' + group.capacidad,
      disabled: group.estudiantes >= group.capacidad,
    }));
}

// Next school year without loading students again: Aulix proposes from the annual grades who passes,
// repeats or graduates and a class group for each; the direction reviews and confirms in a batch.
@Component({
  selector: 'app-continuity',
  host: { class: 'ui-pagina' },
  imports: [FaIconComponent, PageHeaderComponent, ...SELECT],
  template: `
    <app-page-header miga="Académico" titulo="Paso a la siguiente gestión" descripcion="Inscribe en la nueva gestión a los estudiantes que siguen, sin volver a cargarlos. Sus fichas, cuentas e historial se conservan." />

    <section class="ui-card cont-elegir">
      <div class="ui-campo">
        <label for="cont-destino">Gestión que preparas</label>
        <app-select inputId="cont-destino" placeholder="Elige la gestión" [(value)]="destinoId">
          @for (g of destinos(); track g.id) {
            <app-option [value]="g.id" [label]="g.anio + (g.estado === 'activa' ? ' (activa)' : ' (planificada)')" />
          }
        </app-select>
      </div>
      @if (originGroupOptions().length) {
        <div class="ui-campo">
          <label for="cont-origin-level">Nivel de origen</label>
          <app-select inputId="cont-origin-level" ariaLabel="Nivel de origen" [options]="levelOptions()" [(value)]="selectedLevel" />
        </div>
        <div class="ui-campo">
          <label for="cont-origin-group">Paralelo de origen</label>
          <app-select
            inputId="cont-origin-group"
            ariaLabel="Paralelo de origen"
            searchPlaceholder="Buscar paralelo o turno"
            [options]="originGroupOptions()"
            [(value)]="selectedOriginGroupId"
          />
        </div>
      }
      @if (!destinos().length && !years.isLoading()) {
        <p class="ui-ayuda">Primero crea la gestión siguiente y sus paralelos en «Gestión y periodos» y «Grados y paralelos».</p>
      }
    </section>

    @if (vista.isLoading()) {
      <p class="ui-ayuda">Revisando notas y paralelos…</p>
    } @else if (vista.error()) {
      <p class="ui-aviso" role="alert">{{ errorDe(vista.error()) }}</p>
      <button type="button" class="ui-btn ui-btn--secundario" (click)="vista.reload()">Volver a cargar</button>
    } @else if (vista.value(); as v) {
      @if (!v.origen.periodosCerrados) {
        <p class="ui-aviso cont-aviso"><fa-icon [icon]="faTriangleExclamation" /> Los periodos de {{ v.origen.anio }} todavía no están cerrados: Aulix no puede saber quién aprobó. Cierra los periodos en «Cierre de periodos» o decide a mano.</p>
      }
      @if (!v.destinationClassGroups.length) {
        <p class="ui-aviso cont-aviso"><fa-icon [icon]="faTriangleExclamation" /> La gestión {{ v.destino.anio }} no tiene paralelos. Créalos en «Grados y paralelos» antes de continuar.</p>
      }
      <section class="ui-card cont-resumen">
        <strong>Todo el colegio</strong>
        <span><strong>{{ pendientes().length }}</strong> por resolver</span>
        <span><strong>{{ listos().length }}</strong> listos para confirmar</span>
        <span><strong>{{ yaHechos() }}</strong> ya registrados en {{ v.destino.anio }}</span>
        <button type="button" class="ui-btn" [disabled]="!listos().length || confirmando()" (click)="confirmar(v)">
          {{ confirmando() ? 'Confirmando…' : 'Confirmar ' + listos().length + ' estudiantes' }}
        </button>
      </section>
      <p class="ui-ayuda cont-ayuda"><fa-icon [icon]="faCircleInfo" /> Aprobó = todas las materias con promedio anual de {{ v.notaAprobacion }} o más. Revisa y cambia lo que haga falta; quienes no tengan decisión no se inscriben.</p>

      @if (selectedOriginGroup(); as group) {
        <section class="ui-card cont-grupo">
          <h2>{{ group.label }}</h2>
          <p class="group-details">
            {{ v.origen.anio }} → {{ v.destino.anio }} · {{ group.students.length }}
            {{ group.students.length === 1 ? 'estudiante' : 'estudiantes' }}
          </p>
          @if (editableGroupStudents().length) {
            <div class="group-decision">
              <div class="ui-campo">
                <label for="cont-group-decision">Decisión para este paralelo</label>
                <app-select inputId="cont-group-decision" placeholder="Elige una decisión"
                  [options]="groupDecisions()" [(value)]="bulkDecision" />
              </div>
              <button type="button" class="ui-btn ui-btn--secundario" id="cont-apply-group"
                [disabled]="!bulkDecision() || confirmando()" (click)="applyGroupDecision()">
                Aplicar a {{ editableGroupStudents().length }} {{ editableGroupStudents().length === 1 ? 'estudiante' : 'estudiantes' }}
              </button>
              <p class="ui-ayuda">Afecta a quienes aún no se confirmaron. Puedes ajustar cada decisión antes de confirmar.</p>
            </div>
          }
          <div class="cont-tabla" role="table">
            @for (e of group.students; track e.estudianteId) {
              <div class="cont-fila" role="row">
                <div class="cont-nombre" role="cell">
                  <strong>{{ e.nombre }}</strong>
                  <small>Promedio {{ e.promedio ?? '—' }}@if (e.reprobadas) { · {{ e.reprobadas }} materias reprobadas }</small>
                </div>
                <span role="cell" class="ui-badge" [class]="resultado(e.resultado).tono">{{ resultado(e.resultado).texto }}</span>
                @if (e.yaDecidido) {
                  <span role="cell" class="ui-badge tono-azul cont-ya">{{ ya(e.yaDecidido) }}</span>
                } @else {
                  <div role="cell">
                    <app-select [inputId]="'cont-dec-' + e.estudianteId" placeholder="Decidir" [options]="groupDecisions()"
                      [value]="fila(e).decision" (valueChange)="changeDecision(e, $event)" />
                  </div>
                  <div role="cell">
                    @if (necesitaParalelo(e)) {
                      @let options = optionsFor(e.paraleloOrigenId, fila(e).decision);
                      @if (options.length) {
                        <app-select [inputId]="'cont-par-' + e.estudianteId" ariaLabel="Paralelo de destino" placeholder="Elige un destino con cupo"
                          [value]="fila(e).paraleloDestinoId" [options]="options" [forceError]="!fila(e).paraleloDestinoId"
                          (valueChange)="changeDestination(e, $event)" />
                      } @else {
                        <span class="ui-ayuda">Falta un paralelo de destino para ese grado.</span>
                      }
                    } @else if (!fila(e).decision) {
                      <span class="ui-ayuda">Destino por decidir</span>
                    } @else {
                      <span class="ui-ayuda" aria-label="Sin inscripción en la nueva gestión">—</span>
                    }
                  </div>
                }
              </div>
            }
          </div>
        </section>
      } @else {
        <p class="ui-ayuda">No hay estudiantes inscritos en la gestión {{ v.origen.anio }}.</p>
      }
    }
  `,
  styles: `
    .cont-elegir { display: grid; grid-template-columns: repeat(3, minmax(0, 320px)); gap: 12px 16px; margin-bottom: 16px; }
    .cont-elegir > .ui-ayuda { grid-column: 1 / -1; }
    .cont-aviso { margin: 0 0 12px; }
    .cont-resumen { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 20px; margin-bottom: 8px; }
    .cont-resumen .ui-btn { margin-left: auto; }
    .cont-ayuda { margin: 0 0 16px; }
    .cont-grupo { margin-bottom: 16px; }
    .cont-grupo h2 { margin: 0 0 4px; font-size: 18px; }
    .group-details { margin: 0 0 12px; color: var(--muted); font-size: 13px; }
    .group-decision { display: flex; flex-wrap: wrap; align-items: end; gap: 8px 12px; margin-bottom: 12px; }
    .group-decision .ui-campo { flex: 0 1 280px; min-width: 0; }
    .group-decision .ui-ayuda { flex-basis: 100%; margin: 0; }
    .cont-tabla { display: grid; gap: 8px; }
    .cont-fila { display: grid; grid-template-columns: minmax(0, 1.4fr) auto minmax(0, 1fr) minmax(0, 1fr); gap: 10px; align-items: center; padding: 8px 0; border-top: 1px solid var(--line, #ece4da); }
    .cont-nombre { display: grid; gap: 2px; }
    .cont-nombre small { color: var(--muted); }
    .cont-ya { justify-self: start; }
    @media (max-width: 760px) { .cont-fila { grid-template-columns: 1fr auto; } .cont-fila > :nth-child(n + 3) { grid-column: 1 / -1; } }
    @media (max-width: 760px) { .cont-elegir { grid-template-columns: minmax(0, 1fr); } }
  `,
})
export class ContinuityComponent {
  private api = inject(ContinuityService);
  private avisos = inject(NotificationService);

  readonly faCircleInfo = faCircleInfo;
  readonly faTriangleExclamation = faTriangleExclamation;

  readonly years = rxResource({ stream: () => this.api.years() });
  // Years that can receive students: planned or active, after the first one
  readonly destinos = computed(() => {
    const lista = this.years.value() ?? [];
    const anios = new Set(lista.map((g) => g.anio));
    return lista.filter((g) => g.estado !== 'cerrada' && anios.has(g.anio - 1)).sort((a, b) => b.anio - a.anio);
  });
  readonly destinoId = linkedSignal(() => {
    const d = this.destinos();
    return d.find((g) => g.estado === 'planificada')?.id.toString() ?? d.at(0)?.id.toString() ?? '';
  });

  readonly vista = rxResource({
    params: () => Number(this.destinoId()) || null,
    stream: ({ params }) => (params ? this.api.preview(params) : of(null)),
  });

  private readonly plansByOrigin = computed(() => {
    const plans = new Map<number, Record<'promovido' | 'repite', SelectItem[]>>();
    const review = this.vista.hasValue() ? this.vista.value() : null;
    if (!review) return plans;
    for (const origin of review.originClassGroups) {
      const nextGrade = promotionGrade(origin);
      plans.set(origin.id, {
        promovido: nextGrade ? destinationOptions(origin, nextGrade, review.destinationClassGroups) : [],
        repite: destinationOptions(origin, origin, review.destinationClassGroups),
      });
    }
    return plans;
  });

  // The direction's choices, starting from what the grades propose
  readonly filas = linkedSignal<Map<number, Fila>>(() => {
    const mapa = new Map<number, Fila>();
    for (const e of this.vista.value()?.estudiantes ?? []) {
      const decision: Fila['decision'] = e.resultado === 'sin_resultado' ? '' : e.resultado;
      const options = this.optionsFor(e.paraleloOrigenId, decision);
      const suggested = options.find((option) => +option.value === e.paraleloDestinoId && !option.disabled);
      mapa.set(e.estudianteId, {
        decision,
        paraleloDestinoId: suggested?.value ?? options.find((option) => !option.disabled)?.value ?? '',
      });
    }
    return mapa;
  });
  readonly confirmando = signal(false);

  private readonly originGroups = computed(() => {
    if (!this.vista.hasValue()) return [];
    const preview = this.vista.value();
    if (!preview) return [];

    const catalog = new Map(preview.originClassGroups.map((group) => [group.id, group]));
    const groups = new Map<number, OriginGroup>();
    for (const student of preview.estudiantes) {
      const id = student.paraleloOrigenId;
      const group = groups.get(id);
      if (group) {
        group.students.push(student);
      } else {
        const origin = catalog.get(id)!;
        groups.set(id, {
          id: String(id),
          label: classGroupLabel(origin),
          level: origin.nivel,
          canPromote: !!promotionGrade(origin),
          students: [student],
        });
      }
    }
    return [...groups.values()];
  });
  readonly levelOptions = computed(() => {
    const availableLevels = new Set(this.originGroups().map((group) => group.level));
    return NIVELES.filter(({ id }) => availableLevels.has(id)).map(({ id, label }) => ({ value: id, label }));
  });
  readonly selectedLevel = linkedSignal<SelectItem[], string>({
    source: this.levelOptions,
    computation: (levels, previous): string => levels.find((level) => level.value === previous?.value)?.value ?? levels[0]?.value ?? '',
  });
  private readonly groupsAtLevel = computed(() => this.originGroups().filter((group) => group.level === this.selectedLevel()));
  readonly originGroupOptions = computed(() => this.groupsAtLevel().map(({ id, label }) => ({ value: id, label })));
  readonly selectedOriginGroupId = linkedSignal<OriginGroup[], string>({
    source: this.groupsAtLevel,
    computation: (groups, previous) => groups.find((group) => group.id === previous?.value)?.id ?? groups[0]?.id ?? '',
  });
  readonly selectedOriginGroup = computed(() => this.groupsAtLevel().find((group) => group.id === this.selectedOriginGroupId()));
  readonly editableGroupStudents = computed(() => this.selectedOriginGroup()?.students.filter((student) => !student.yaDecidido) ?? []);
  readonly groupDecisions = computed(() => {
    const canPromote = this.selectedOriginGroup()?.canPromote;
    return DECISIONES.filter(({ value }) => value === 'promovido' ? canPromote : value !== 'egresado' || !canPromote);
  });
  readonly bulkDecision = linkedSignal<string, string>({ source: this.selectedOriginGroupId, computation: () => '' });
  private readonly abiertos = computed(() => (this.vista.value()?.estudiantes ?? []).filter((e) => !e.yaDecidido));
  readonly yaHechos = computed(() => (this.vista.value()?.estudiantes ?? []).filter((e) => e.yaDecidido).length);
  readonly listos = computed(() => this.abiertos().filter((e) => this.completa(e)));
  readonly pendientes = computed(() => this.abiertos().filter((e) => !this.completa(e)));

  fila(e: ContinuityStudent): Fila {
    return this.filas().get(e.estudianteId) ?? { decision: '', paraleloDestinoId: '' };
  }

  necesitaParalelo(e: ContinuityStudent): boolean {
    const d = this.fila(e).decision;
    return d === 'promovido' || d === 'repite';
  }

  private completa(e: ContinuityStudent): boolean {
    const f = this.fila(e);
    return !!f.decision && (!this.necesitaParalelo(e) || !!f.paraleloDestinoId);
  }

  optionsFor(originId: number, decision: Fila['decision']): SelectItem[] {
    if (decision !== 'promovido' && decision !== 'repite') return [];
    return this.plansByOrigin().get(originId)?.[decision] ?? [];
  }

  private assignDecision(originId: number, decision: ContinuityDecision): Fila {
    const destination = this.optionsFor(originId, decision).find((option) => !option.disabled);
    return { decision, paraleloDestinoId: destination?.value ?? '' };
  }

  changeDecision(student: ContinuityStudent, value: string): void {
    const decision = this.groupDecisions().find((option) => option.value === value)?.value;
    if (!decision || student.yaDecidido || this.fila(student).decision === decision) return;
    const row = this.assignDecision(student.paraleloOrigenId, decision);
    this.filas.update((rows) => new Map(rows).set(student.estudianteId, row));
  }

  changeDestination(student: ContinuityStudent, value: string): void {
    const row = this.fila(student);
    this.filas.update((rows) => new Map(rows).set(student.estudianteId, { ...row, paraleloDestinoId: value }));
  }

  applyGroupDecision(): void {
    const decision = this.groupDecisions().find((option) => option.value === this.bulkDecision())?.value;
    const group = this.selectedOriginGroup();
    if (!decision || !group) return;
    const row = this.assignDecision(Number(group.id), decision);
    this.filas.update((rows) => {
      const updatedRows = new Map(rows);
      for (const student of this.editableGroupStudents()) updatedRows.set(student.estudianteId, row);
      return updatedRows;
    });
    this.bulkDecision.set('');
  }

  resultado(r: ContinuityResult) {
    return RESULTADO[r];
  }

  ya(estado: string): string {
    return YA[estado] ?? estado;
  }

  errorDe(error: unknown): string {
    return getErrorMessage((error as { cause?: unknown }).cause ?? error);
  }

  async confirmar(v: ContinuityPreview): Promise<void> {
    const decisiones = this.listos().map((e) => {
      const f = this.fila(e);
      return {
        estudianteId: e.estudianteId,
        decision: f.decision as ContinuityDecision,
        ...(this.necesitaParalelo(e) ? { paraleloDestinoId: Number(f.paraleloDestinoId) } : {}),
      };
    });
    if (!confirm(`¿Confirmar ${decisiones.length} decisiones para la gestión ${v.destino.anio}? Se incluyen los estudiantes listos de cualquier paralelo.`)) return;
    this.confirmando.set(true);
    try {
      const r = await firstValueFrom(this.api.confirm(v.destino.id, decisiones));
      this.avisos.success(`${r.inscritos} inscritos en ${v.destino.anio}, ${r.egresados} egresados, ${r.noContinuan} no continúan.`);
      this.vista.reload();
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    } finally {
      this.confirmando.set(false);
    }
  }
}
