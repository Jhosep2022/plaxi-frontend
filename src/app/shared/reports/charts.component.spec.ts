import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BarChartComponent, ColumnChartComponent, type ChartItem } from './charts.component';

@Component({
  imports: [BarChartComponent, ColumnChartComponent],
  template: `
    <app-bar-chart [items]="bars" />
    <app-column-chart [items]="columns" />
  `,
  styles: `:host { display: block; width: 360px; }`,
})
class ChartsTestHost {
  readonly bars: ChartItem[] = [
    { etiqueta: '3ro A', valor: 75, texto: '75%', detalle: 'Primaria', alerta: true },
    { etiqueta: '3ro A', valor: 100, texto: '100%', detalle: 'Secundaria' },
  ];
  readonly columns: ChartItem[] = [{ etiqueta: 'Lunes', valor: 95, texto: '95%' }];
}

describe('Report charts', () => {
  it('uses separate styles for horizontal bars and vertical columns', () => {
    const fixture = TestBed.createComponent(ChartsTestHost);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const rows = host.querySelectorAll<HTMLElement>('app-bar-chart .fila');
    const track = rows[0].querySelector<HTMLElement>('.pista')!;
    const fill = track.querySelector<HTMLElement>('span')!;
    const column = host.querySelector<HTMLElement>('app-column-chart .grafico')!;

    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Primaria');
    expect(rows[1].textContent).toContain('Secundaria');
    expect(getComputedStyle(rows[0]).display).toBe('grid');
    expect(getComputedStyle(track).height).toBe('12px');
    expect(getComputedStyle(fill).display).toBe('block');
    expect(fill.style.width).toBe('75%');
    expect(getComputedStyle(column).display).toBe('flex');
  });
});
