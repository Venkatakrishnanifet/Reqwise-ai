import { Component, input, output } from '@angular/core';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

@Component({
  selector: 'app-generation-toolbar',
  standalone: true,
  imports: [FluentIconComponent],
  templateUrl: './generation-toolbar.html',
  styleUrl: './generation-toolbar.scss'
})
export class GenerationToolbarComponent {

  selected = input(0);
  total = input(0);

  selectAll = output<void>();
  clear = output<void>();

}