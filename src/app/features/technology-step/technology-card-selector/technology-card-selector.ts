import { Component, computed, input, output } from '@angular/core';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

export interface TechnologyCardOptionModel{
  value:string;
  label:string;
  icon:'code'|'rocket'|'database'|'cloud'|'shield'|'beaker';
}

@Component({
  selector:'app-technology-card-selector',
  standalone:true,
  imports:[FluentIconComponent],
  templateUrl:'./technology-card-selector.html',
  styleUrl:'./technology-card-selector.scss'
})
export class TechnologyCardSelectorComponent{

  title=input.required<string>();

  disabled = input(false);

  multiple = input(false);

  description=input('');

  value=input.required<string>();

  options=input.required<TechnologyCardOptionModel[]>();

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
