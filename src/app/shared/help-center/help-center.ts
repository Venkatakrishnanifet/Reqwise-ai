import {
  Component,
  input,
  output,
  inject,
  PLATFORM_ID,
  effect,
  HostListener
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FluentIconComponent } from '../../shared/fluent-icon/fluent-icon';
import { NavigationStep } from '../../core/models/navigation.model';

interface HelpItem{
  icon:'search'|'workflow'|'settings'|'keyboard';
  title:string;
  description:string;
}

@Component({
  selector:'app-help-center',
  standalone:true,
  imports:[FluentIconComponent],
  templateUrl:'./help-center.html',
  styleUrl:'./help-center.scss'
})
export class HelpCenterComponent{

  open=input(false);
  unlocked=input<NavigationStep[]>(['mode']);

  close=output<void>();
  navigate=output<NavigationStep>();
  openSettings=output<void>();
  search=output<void>();

  readonly navigationSteps: Array<{ id: NavigationStep; label: string }> = [
    { id: 'mode', label: 'Workspace' },
    { id: 'requirement', label: 'Requirement' },
    { id: 'technology', label: 'Technology' },
    { id: 'generate', label: 'Generate' },
    { id: 'report', label: 'Report' }
  ];

  private readonly platformId=inject(PLATFORM_ID);
  private readonly isBrowser=isPlatformBrowser(this.platformId);

  readonly helpItems:HelpItem[]=[
    {
      icon:'search',
      title:'Command Search',
      description:'Press Ctrl + K to quickly navigate anywhere.'
    },
    {
      icon:'workflow',
      title:'Blueprint Generation',
      description:'Complete each stage before generating a blueprint.'
    },
    {
      icon:'settings',
      title:'Workspace Settings',
      description:'Configure your AI provider and appearance.'
    },
    {
      icon:'keyboard',
      title:'Keyboard Shortcuts',
      description:'Use Escape to close panels and dialogs.'
    }
  ];

  constructor(){

    effect(()=>{

      if(!this.isBrowser){
        return;
      }

      document.body.style.overflow=this.open()
        ?'hidden'
        :'';

    });

  }

  goTo(step: NavigationStep): void {
    if (!this.unlocked().includes(step)) return;
    this.navigate.emit(step);
    this.close.emit();
  }

  openCommandSearch(): void {
    this.search.emit();
    this.close.emit();
  }

  showSettings(): void {
    this.openSettings.emit();
    this.close.emit();
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (this.open() && event.key === 'Escape') this.close.emit();
  }

}
