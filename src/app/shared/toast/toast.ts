import { Component, input } from '@angular/core';
import { FluentIconComponent } from '../fluent-icon/fluent-icon';

@Component({
  selector: 'app-toast',
  standalone: true,
  imports: [FluentIconComponent],
  templateUrl: './toast.html',
  styleUrl: './toast.scss'
})
export class ToastComponent {

  message = input('');

  type = input<'success' | 'error' | 'warning' | 'info'>('info');

}