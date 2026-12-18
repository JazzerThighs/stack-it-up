import {inventory,shape} from './model.js';

// The spatial order changes when the model rotates. Keep this list in physical
// piece order and read the live commands from the corresponding outer cube.
export function createSetPicker(host,toggle,readSet,execute) {
  function element(tag,text){
    const node=document.createElement(tag);
    if(text)node.textContent=text;
    if(tag==='button')node.type='button';
    return node;
  }
  const open=element('button','Sets 1–6');
  open.setAttribute('aria-haspopup','dialog');
  open.setAttribute('aria-controls','explodeSets');
  open.hidden=true;
  toggle.after(open);

  const dialog=element('dialog');
  dialog.id='explodeSets';
  dialog.setAttribute('aria-labelledby','explodeSetsTitle');
  const header=element('header'),title=element('h2','Piece actions'),close=element('button','Close');
  title.id='explodeSetsTitle';
  header.append(title,close);
  const choices=element('div'),summary=element('p'),actions=element('div');
  choices.className='set-list';
  summary.setAttribute('role','status');
  actions.className='set-actions';
  const buttons=Array.from({length:6},(_,i)=>{
    const button=element('button');
    button.onclick=()=>show(i);
    choices.append(button);
    return button;
  });
  dialog.append(header,choices,summary,actions);
  host.append(dialog);

  let selected=0;
  function show(index){
    selected=index;
    const sets=buttons.map((button,i)=>{
      const set=readSet(i);
      button.textContent='Set '+(i+1)+' · '+(set.lock||shape(set.mask)||'Split');
      button.setAttribute('aria-pressed',String(i===index));
      return set;
    });
    const {mask,lock,commands,completion}=sets[index];
    summary.textContent=[inventory(mask),lock?'Shape locked':'Shape unlocked',completion].join(' · ');
    actions.replaceChildren();
    for(const option of commands.options){
      if(!option.value)continue;
      const action=element('button',option.textContent);
      action.disabled=commands.disabled||option.disabled;
      action.onclick=()=>{
        if(action.disabled || commands.disabled || option.disabled || !dialog.open)return;
        dialog.close();
        execute(index,option.value);
      };
      actions.append(action);
    }
    if(!dialog.open)dialog.showModal();
    buttons[index].focus({preventScroll:true});
    dialog.scrollTop=actions.scrollTop=0;
  }
  open.onclick=()=>show(selected);
  close.onclick=()=>dialog.close();
  return {
    show,
    close(){if(dialog.open)dialog.close();},
    destroy(){dialog.remove();open.remove();},
    update(enabled){
      open.hidden=!enabled;
      if(!enabled && dialog.open)dialog.close();
      else if(dialog.open)show(selected);
    },
  };
}
