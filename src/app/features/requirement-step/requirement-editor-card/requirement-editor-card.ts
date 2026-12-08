import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UserMode } from '../../../core/models/user-mode.model';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

@Component({
  selector: 'app-requirement-editor-card',
  standalone: true,
  imports: [FormsModule, FluentIconComponent],
  templateUrl: './requirement-editor-card.html',
  styleUrl: './requirement-editor-card.scss'
})
export class RequirementEditorCardComponent {

  mode = input<UserMode>('business');

  requirement = input.required<string>();

  requirementChange = output<string>();

}