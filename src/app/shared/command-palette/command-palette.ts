import {
  Component,
  ElementRef,
  ViewChild,
  HostListener,
  input,
  output,
  effect,
  inject,
  PLATFORM_ID,
  signal,
  computed
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { isPlatformBrowser } from '@angular/common';
import { FluentIconComponent } from '../fluent-icon/fluent-icon';

type NavigationStep =
  | 'mode'
  | 'requirement'
  | 'technology'
  | 'generate'
  | 'report';

interface CommandItem{
  id:string;
  label:string;
  group:'Navigation'|'Workspace';
}

@Component({
  selector:'app-command-palette',
  standalone:true,
  imports:[
    FormsModule,
    FluentIconComponent
  ],
  templateUrl:'./command-palette.html',
  styleUrl:'./command-palette.scss'
})
export class CommandPaletteComponent{

  open=input(false);

  unlocked=input<NavigationStep[]>(['mode']);

  execute=output<string>();
  close=output<void>();

  query=signal('');

  selectedIndex=signal(0);

  @ViewChild('searchBox')
  searchBox!:ElementRef<HTMLInputElement>;

  private readonly platformId=inject(PLATFORM_ID);
  private readonly isBrowser=isPlatformBrowser(this.platformId);

  readonly commands:CommandItem[]=[
    {id:'mode',label:'Go to Mode',group:'Navigation'},
    {id:'requirement',label:'Go to Requirement',group:'Navigation'},
    {id:'technology',label:'Technology Stack',group:'Navigation'},
    {id:'generate',label:'Generate Blueprint',group:'Navigation'},
    {id:'report',label:'Open Report',group:'Navigation'},
    {id:'settings',label:'Open Settings',group:'Workspace'},
    {id:'help',label:'Open Help',group:'Workspace'},
    {id:'theme',label:'Toggle Theme',group:'Workspace'}
  ];

  readonly filteredCommands=computed(()=>{

    const q=this.query().trim().toLowerCase();

    return this.commands.filter(command=>{

      if(command.group==='Navigation'){

        if(!this.unlocked().includes(command.id as NavigationStep)){
          return false;
        }

      }

      if(!q){
        return true;
      }

      return command.label.toLowerCase().includes(q)
        || command.id.includes(q);

    });

  });

  constructor(){

    effect(()=>{

      if(!this.isBrowser){
        return;
      }

      if(this.open()){

        this.query.set('');
        this.selectedIndex.set(0);

        document.body.style.overflow='hidden';

        queueMicrotask(()=>this.searchBox?.nativeElement.focus());

      }else{

        document.body.style.overflow='';

      }

    });

  }

  run(command:string):void{
    this.execute.emit(command);
  }

  @HostListener('document:keydown',['$event'])
  onKeyDown(event:KeyboardEvent):void{

    if(!this.open()){
      return;
    }

    switch(event.key){

      case'Escape':
        this.close.emit();
        event.preventDefault();
        break;

      case'ArrowDown':
        this.selectedIndex.update(i=>
          Math.min(i+1,this.filteredCommands().length-1)
        );
        event.preventDefault();
        break;

      case'ArrowUp':
        this.selectedIndex.update(i=>
          Math.max(i-1,0)
        );
        event.preventDefault();
        break;

      case'Enter':{

        const item=this.filteredCommands()[this.selectedIndex()];

        if(item){
          this.run(item.id);
        }

        event.preventDefault();
        break;

      }

    }

  }

}