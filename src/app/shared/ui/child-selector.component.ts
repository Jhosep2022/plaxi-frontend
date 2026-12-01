import { Component, ElementRef, computed, inject, input, viewChildren } from '@angular/core';
import { AvatarComponent } from '../../shared/ui/avatar.component';
import { rxResource } from '@angular/core/rxjs-interop';
import { SelectedChildService, type Hijo } from '../../services/selected-child.service';

// Pestañas para que el padre elija de cuál de sus hijos ver la información (solo si tiene más de uno)
@Component({
  selector: 'app-child-selector',
  imports: [AvatarComponent],
  styles: `
    :host { display: block; }
    .ui-tabs { margin-bottom: 16px; }
    small { font-weight: normal; opacity: 0.75; }
  `,
  template: `
    @if (availableChildren().length > 1) {
      <div class="ui-tabs" role="tablist" aria-label="Elegir hijo">
        @for (h of availableChildren(); track h.id; let index = $index) {
          <button #childTab type="button" role="tab" class="ui-tab" [class.activa]="h.id === activeId()"
            [attr.id]="panelId() ? panelId() + '-tab-' + h.id : null" [attr.aria-controls]="panelId()"
            [attr.aria-selected]="h.id === activeId()" [attr.tabindex]="h.id === activeId() ? 0 : -1"
            (click)="childService.elegir(h.id)" (keydown)="moveFocus($event, index)">
            <app-avatar [avatar]="h.avatar" [name]="h.nombre" [size]="22" /> {{ h.nombre }} <small>· {{ h.curso }}</small>
          </button>
        }
      </div>
    }
  `,
})
export class ChildSelectorComponent {
  readonly children = input<readonly Hijo[]>();
  readonly panelId = input<string | null>(null);
  protected readonly childService = inject(SelectedChildService);
  private readonly tabs = viewChildren<ElementRef<HTMLButtonElement>>('childTab');
  private readonly linkedChildren = rxResource({
    params: () => this.children() === undefined ? true : undefined,
    stream: () => this.childService.hijos(),
    defaultValue: [],
  });
  protected readonly availableChildren = computed(() =>
    this.children() ?? (this.linkedChildren.hasValue() ? this.linkedChildren.value() : []),
  );
  protected readonly activeId = computed(() => this.childService.activeChild(this.availableChildren())?.id);

  protected moveFocus(event: KeyboardEvent, current: number): void {
    const children = this.availableChildren();
    let next: number;
    switch (event.key) {
      case 'ArrowRight': next = (current + 1) % children.length; break;
      case 'ArrowLeft': next = (current - 1 + children.length) % children.length; break;
      case 'Home': next = 0; break;
      case 'End': next = children.length - 1; break;
      default: return;
    }
    event.preventDefault();
    this.childService.elegir(children[next].id);
    this.tabs()[next]?.nativeElement.focus();
  }
}
