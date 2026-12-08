import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';


@Component({
  selector: 'app-project-details-card',
  standalone: true,
  imports: [FormsModule, FluentIconComponent],
  templateUrl: './project-details-card.html',
  styleUrl: './project-details-card.scss'
})
export class ProjectDetailsCardComponent {

  projectName = input.required<string>();

  projectNameChange = output<string>();

}