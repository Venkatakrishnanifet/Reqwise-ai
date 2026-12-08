import { Component, computed, input, output } from '@angular/core';

export interface SegmentedOptionModel{
  value:string;
  label:string;
}

@Component({
  selector:'app-technology-segmented-selector',
  standalone:true,
  templateUrl:'./technology-segmented-selector.html',
  styleUrl:'./technology-segmented-selector.scss'
})
export class TechnologySegmentedSelectorComponent{

  title=input.required<string>();

  description=input('');

  value=input.required<string>();

  options=input.required<SegmentedOptionModel[]>();

  multiple=input(false);

  valueChange=output<string>();

  readonly selectedValues = computed(() => this.value().split(',').map(item => item.trim()).filter(Boolean));

  select(value: string): void {
    if (!this.multiple()) {
      this.valueChange.emit(value);
      return;
    }
    if (!value) {
      this.valueChange.emit('');
      return;
    }
    const selected = this.selectedValues();
    const index = selected.indexOf(value);
    if (index === 0) this.valueChange.emit(selected.slice(1).join(', '));
    else if (index > 0) this.valueChange.emit([value, ...selected.filter(item => item !== value)].join(', '));
    else this.valueChange.emit([...selected, value].join(', '));
  }

}
