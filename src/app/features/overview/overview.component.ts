import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faPlus } from '@fortawesome/free-solid-svg-icons';
import { SessionService } from '../../core/auth/session.service';
import { OverviewService } from '../../services/overview.service';
import { SelectedChildService, type Hijo } from '../../services/selected-child.service';
import { ResumenData } from '../../shared/dashboard/dashboard.models';
import { AssistantCardComponent } from '../../shared/dashboard/assistant-card.component';
import { DashCardComponent } from '../../shared/dashboard/dash-card.component';
import { DashHeaderComponent } from '../../shared/dashboard/dash-header.component';
import { ItemListComponent } from '../../shared/dashboard/item-list.component';
import { ProfileCardComponent } from '../../shared/dashboard/profile-card.component';
import { ProgressCardComponent } from '../../shared/dashboard/progress-card.component';
import { ScheduleTimelineComponent } from '../../shared/dashboard/schedule-timeline.component';
import { UpcomingListComponent } from '../../shared/dashboard/upcoming-list.component';
import { StorageCardComponent } from '../../shared/ui/storage-card.component';
import { ChildSelectorComponent } from '../../shared/ui/child-selector.component';
import { SELECT } from '../../shared/ui/select.component';
import { AttendanceByParallelComponent } from './attendance-by-parallel.component';

// Resumen (inicio) de cualquier rol: misma grilla de widgets, distintos datos
@Component({
  selector: 'app-overview',
  templateUrl: './overview.component.html',
  styleUrls: ['./overview.component.css'],
  imports: [
    FaIconComponent,
    ...SELECT,
    DashHeaderComponent,
    DashCardComponent,
    ProgressCardComponent,
    ScheduleTimelineComponent,
    UpcomingListComponent,
    AssistantCardComponent,
    AttendanceByParallelComponent,
    ItemListComponent,
    ProfileCardComponent,
    StorageCardComponent,
    ChildSelectorComponent,
  ],
})
export class OverviewComponent {
  private session = inject(SessionService);
  private resumenService = inject(OverviewService);
  private readonly membership = this.session.activeMembership()!;
  readonly isSchoolParent = this.membership.rol === 'padre' && this.membership.espacio.tipo === 'colegio';
  private readonly childService = this.isSchoolParent ? inject(SelectedChildService) : null;

  readonly faPlus = faPlus;
  readonly selectedScheduleDay = signal(0);
  // In an academy the teacher is the owner: they see its storage on their home page
  readonly showStorage =
    this.membership.rol === 'docente' && this.membership.espacio.tipo === 'academia';

  readonly linkedChildren = toSignal(
    this.childService ? this.childService.hijos().pipe(catchError(() => of(null))) : of([]),
  );
  readonly hasChildTabs = computed(() => (this.linkedChildren()?.length ?? 0) > 1);
  readonly selectedChild = computed(() => this.childService?.activeChild(this.linkedChildren() ?? []) ?? null);

  private readonly parentSummary = this.isSchoolParent ? rxResource({
    params: () => this.selectedChild() ?? undefined,
    stream: ({ params: child }) => this.loadSummary(child),
  }) : null;
  private readonly otherSummary = toSignal<ResumenData | null | undefined>(this.isSchoolParent ? of(undefined) : this.loadSummary());
  readonly data = computed(() => {
    if (!this.parentSummary) return this.otherSummary();
    return this.linkedChildren() === null ? null : this.parentSummary.value();
  });

  private loadSummary(child?: Hijo) {
    return this.resumenService.obtener(this.membership, this.session.userId()!, child).pipe(catchError(() => of(null)));
  }

  readonly selectedGroupId = linkedSignal(() => this.data()?.horario.schoolWeek?.groups[0]?.id ?? null);

  readonly selectedSchoolDay = computed(() => this.data()?.horario.schoolWeek?.days[this.selectedScheduleDay()]);

  readonly groupClasses = computed(() => {
    const groupId = this.selectedGroupId();
    return this.selectedSchoolDay()?.eventos.filter((event) => event.groupId === groupId) ?? [];
  });
}
