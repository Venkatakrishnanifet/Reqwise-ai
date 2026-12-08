import { Component, input, output } from '@angular/core';
import { GenerationOptionModel } from '../../../core/models/generation-option-model';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

@Component({
  selector: 'app-deliverable-card',
  standalone: true,
  imports:[FluentIconComponent],
  templateUrl: './deliverable-card.html',
  styleUrl: './deliverable-card.scss'
})
export class DeliverableCardComponent {

  option = input.required<GenerationOptionModel>();
  description = input.required<string>();

  toggle = output<string>();

  onClick(): void {
    this.toggle.emit(this.option().id);
  }

}