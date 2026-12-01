import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SELECT } from './select.component';

@Component({
  imports: [...SELECT],
  template: `
    <div class="scroll-container">
      <app-select inputId="level" ariaLabel="Nivel" [(value)]="level">
        <app-option value="primary" label="Primaria" />
        <app-option value="disabled" label="Sin cupo" [disabled]="true" />
        <app-option value="secondary" label="Secundaria" />
      </app-select>
    </div>
    <app-select inputId="category" ariaLabel="Categoría" [searchable]="true" [searchExternally]="true"
      [showRawValue]="true" value="Arte" createLabel="Agregar categoría"
      (searchChange)="searched.set($event)" (createRequested)="requested.set($event)" />
    <app-select #menu ariaLabel="Acciones" [actionTrigger]="trigger" [actionItems]="items" />
    <ng-template #trigger>
      <button id="actions" type="button" aria-haspopup="menu" [attr.aria-expanded]="menu.open()" (click)="menu.toggle()">Nuevo</button>
    </ng-template>
    <ng-template #items>
      <button type="button" role="menuitem" (click)="created.set(true)">Unidad</button>
    </ng-template>
  `,
  styles: '.scroll-container { width: 240px; height: 44px; overflow: auto; }',
})
class SelectTestHost {
  readonly level = signal('primary');
  readonly searched = signal('');
  readonly requested = signal('');
  readonly created = signal(false);
}

describe('SelectComponent', () => {
  function render() {
    const fixture = TestBed.createComponent(SelectTestHost);
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement, state: fixture.componentInstance };
  }

  it('opens outside an overflow container and keeps its options clickable', () => {
    const { fixture, host, state } = render();
    host.querySelector<HTMLButtonElement>('#level')!.click();
    fixture.detectChanges();

    const container = host.querySelector('.scroll-container')!.getBoundingClientRect();
    const option = host.querySelector<HTMLButtonElement>('[role="option"]:last-child')!;
    const bounds = option.getBoundingClientRect();
    const hit = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
    expect(bounds.top).toBeGreaterThan(container.bottom);
    expect(option.contains(hit)).toBeTrue();

    option.click();
    fixture.detectChanges();
    expect(state.level()).toBe('secondary');
    expect(host.querySelector(':popover-open')).toBeNull();
  });

  it('selects with the keyboard while skipping disabled options', () => {
    const { fixture, host, state } = render();
    const trigger = host.querySelector<HTMLButtonElement>('#level')!;
    trigger.click();
    fixture.detectChanges();
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();

    expect(state.level()).toBe('secondary');
    expect(trigger.textContent).toContain('Secundaria');
    expect(host.querySelector('[role="listbox"]')).toBeNull();
  });

  it('forwards remote searches and starts creation with the typed query', () => {
    const { fixture, host, state } = render();
    const trigger = host.querySelector<HTMLButtonElement>('#category')!;
    expect(trigger.textContent).toContain('Arte');
    trigger.click();
    fixture.detectChanges();

    const search = host.querySelector<HTMLInputElement>('input[aria-label="Buscar Categoría"]')!;
    search.value = 'Ciencias';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(state.searched()).toBe('Ciencias');
    host.querySelector<HTMLButtonElement>('.agregar')!.click();
    fixture.detectChanges();

    expect(state.requested()).toBe('Ciencias');
    expect(trigger.textContent).toContain('Arte');
    expect(host.querySelector('[role="listbox"]')).toBeNull();
  });

  it('closes a projected action menu after activating an item', () => {
    const { fixture, host, state } = render();
    const trigger = host.querySelector<HTMLButtonElement>('#actions')!;
    trigger.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    host.querySelector<HTMLButtonElement>('[role="menuitem"]')!.click();
    fixture.detectChanges();
    expect(state.created()).toBeTrue();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });
});
