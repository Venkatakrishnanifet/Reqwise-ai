import {
  Component,
  input,
  output
} from '@angular/core';

@Component({
  selector: 'app-workspace-shell',
  standalone: true,
  templateUrl: './workspace-shell.html',
  styleUrl: './workspace-shell.scss'
})
export class WorkspaceShellComponent {

  active = input('requirements');

  navigate = output<string>();

}