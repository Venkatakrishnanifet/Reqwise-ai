import { Component, output } from '@angular/core';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

@Component({
  selector: 'app-template-cards',
  standalone: true,
  imports: [FluentIconComponent],
  templateUrl: './template-cards.html',
  styleUrl: './template-cards.scss'
})
export class TemplateCardsComponent {

  templateSelected = output<'ecommerce' | 'hr' | 'banking'>();

}