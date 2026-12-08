import {
  Component,
  input,
  output,
  HostListener
} from '@angular/core';

import { UserMode } from '../../../core/models/user-mode.model';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

export interface WorkspaceModeModel{
  id:UserMode;
  icon:'briefcase'|'code'|'beaker';
  title:string;
  description:string;
  footer:string;
  color:'business'|'developer'|'tester';
}

@Component({
  selector:'app-workspace-selector',
  standalone:true,
  imports:[FluentIconComponent],
  templateUrl:'./workspace-selector.html',
  styleUrl:'./workspace-selector.scss'
})
export class WorkspaceSelectorComponent{

  mode=input.required<UserMode>();

  items=input.required<WorkspaceModeModel[]>();

  modeChange=output<UserMode>();

  private currentIndex():number{

    return this.items().findIndex(i=>i.id===this.mode());

  }

  select(mode:UserMode):void{

    this.modeChange.emit(mode);

  }

  @HostListener('keydown',['$event'])
  onKeyDown(event:KeyboardEvent):void{

    const items=this.items();

    let index=this.currentIndex();

    switch(event.key){

      case'ArrowRight':

        index=Math.min(index+1,items.length-1);

        this.select(items[index].id);

        event.preventDefault();

        break;

      case'ArrowLeft':

        index=Math.max(index-1,0);

        this.select(items[index].id);

        event.preventDefault();

        break;

      case'Enter':

      case' ':

        this.select(items[index].id);

        event.preventDefault();

        break;

    }

  }

}