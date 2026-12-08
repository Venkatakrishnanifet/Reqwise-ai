import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-help-panel',
  standalone: true,
  templateUrl: './help-panel.html',
  styleUrl: './help-panel.scss'
})
export class HelpPanelComponent {

  open = input(false);

  close = output<void>();

}