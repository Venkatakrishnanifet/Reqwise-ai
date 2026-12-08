import { Component, input } from '@angular/core';
import { UserMode } from '../../../core/models/user-mode.model';

@Component({
  selector: 'app-technology-hero',
  standalone: true,
  templateUrl: './technology-hero.html',
  styleUrl: './technology-hero.scss'
})
export class TechnologyHeroComponent {

  mode = input<UserMode>('business');

}