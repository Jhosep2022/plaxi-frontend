import { Component, input, output } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faPaperclip, faXmark } from '@fortawesome/free-solid-svg-icons';

@Component({
  selector: 'app-file-picker',
  imports: [FaIconComponent],
  styles: `
    :host { display: block; min-width: 0; }
    .picker { display: flex; align-items: stretch; min-width: 0; border: 1.5px dashed var(--line); border-radius: 12px; background: var(--page-bg); transition: border-color .15s, background .15s; }
    .picker:hover, .picker:focus-within { border-color: var(--lime-green); background: var(--lime-soft); }
    .picker.selected { border-style: solid; border-color: var(--lime-green); background: var(--lime-soft); }
    .picker.disabled { opacity: .55; }
    input { position: absolute; width: 1px; height: 1px; opacity: 0; }
    label { display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0; padding: 13px; cursor: pointer; }
    .disabled label { cursor: not-allowed; }
    .icon { display: grid; place-items: center; width: 40px; height: 40px; flex: none; border-radius: 10px; background: #fff; color: var(--dark-blue); }
    .details { display: flex; flex-direction: column; min-width: 0; flex: 1; }
    strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
    small { color: var(--muted); font-size: 12px; }
    .action { color: var(--dark-blue); font-size: 12px; font-weight: 700; white-space: nowrap; }
    button { align-self: center; display: grid; place-items: center; width: 32px; height: 32px; margin-right: 10px; border: 0; border-radius: 8px; background: transparent; color: var(--muted); cursor: pointer; }
    button:hover { background: #fff; color: #b42318; }
    @media (max-width: 400px) { .action { display: none; } }
  `,
  template: `
    <div class="picker" [class.selected]="selectedName()" [class.disabled]="disabled()">
      <input #fileInput [id]="inputId()" type="file" [accept]="accept()" [multiple]="multiple()" [disabled]="disabled()" (change)="select(fileInput)" />
      <label [for]="inputId()">
        <span class="icon" aria-hidden="true"><fa-icon [icon]="paperclipIcon" /></span>
        <span class="details"><strong>{{ selectedName() || label() }}</strong><small>{{ selectedName() ? selectedHint() : hint() }}</small></span>
        <span class="action" aria-hidden="true">{{ selectedName() ? 'Cambiar' : 'Elegir archivo' }}</span>
      </label>
      @if (selectedName() && removable()) {
        <button type="button" [attr.aria-label]="'Quitar ' + selectedName()" (click)="remove.emit()"><fa-icon [icon]="removeIcon" /></button>
      }
    </div>
  `,
})
export class FilePickerComponent {
  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly selectedName = input('');
  readonly selectedHint = input('Listo para enviar');
  readonly accept = input('');
  readonly multiple = input(false);
  readonly disabled = input(false);
  readonly removable = input(true);
  readonly filesSelected = output<File[]>();
  readonly remove = output<void>();
  protected readonly paperclipIcon = faPaperclip;
  protected readonly removeIcon = faXmark;

  select(input: HTMLInputElement): void {
    const files = [...(input.files ?? [])];
    input.value = '';
    if (files.length) this.filesSelected.emit(files);
  }
}
