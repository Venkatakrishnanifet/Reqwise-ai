import { Component, computed, input, output, signal } from '@angular/core';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

export interface TechnologyOptionModel{
  value:string;
  label:string;
}

@Component({
  selector:'app-technology-selector',
  standalone:true,
  imports:[FluentIconComponent],
  templateUrl:'./technology-selector.html',
  styleUrl:'./technology-selector.scss'
})
export class TechnologySelectorComponent{

  title=input.required<string>();

  description=input('');

  value=input.required<string>();

  options=input.required<TechnologyOptionModel[]>();

  valueChange=output<string>();

  multiple = input(false);

  open=signal(false);

  readonly selectedValues = computed(() => this.value().split(',').map(item => item.trim()).filter(Boolean));

  readonly selectedLabel=computed(()=>{
    if (this.multiple()) {
      const labels = this.selectedValues().map(value => this.options().find(option => option.value === value)?.label).filter(Boolean);
      return labels.length ? `Primary: ${labels[0]}${labels.length > 1 ? ` (+${labels.length - 1})` : ''}` : 'Not specified';
    }
    return this.options().find(x=>x.value===this.value())?.label ?? 'Select';
  });

  toggle():void{
    this.open.update(v=>!v);
  }

  select(value:string):void{
    if (this.multiple()) {
      if (!value) {
        this.valueChange.emit('');
      } else {
        const selected = this.selectedValues();
        const index = selected.indexOf(value);
        if (index === 0) this.valueChange.emit(selected.slice(1).join(', '));
        else if (index > 0) this.valueChange.emit([value, ...selected.filter(item => item !== value)].join(', '));
        else this.valueChange.emit([...selected, value].join(', '));
      }
      return;
    }
    this.valueChange.emit(value);
    if (!this.multiple()) this.open.set(false);
  }

}
