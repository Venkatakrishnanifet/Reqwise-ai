import { Component, input } from '@angular/core';
import { UserMode } from '../../../core/models/user-mode.model';
//import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';
@Component({
  selector: 'app-generate-hero',
  standalone: true,
  //imports: [FluentIconComponent],
  templateUrl: './generate-hero.html',
  styleUrl: './generate-hero.scss'
})
export class GenerateHeroComponent {

  mode = input<UserMode>('business');

}