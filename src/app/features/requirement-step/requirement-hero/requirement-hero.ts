import { Component, input } from '@angular/core';

@Component({
  selector: 'app-requirement-hero',
  standalone: true,
  templateUrl: './requirement-hero.html',
  styleUrl: './requirement-hero.scss'
})
export class RequirementHeroComponent {

  title = input('Business Requirement');

  description = input(
    'Describe the business need before defining technology.'
  );

}