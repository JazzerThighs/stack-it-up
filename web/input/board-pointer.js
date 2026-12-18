// The camera, sticker turns and Free Placement share one physical board gesture.
// Captured input stays local to the owner. Other buttons and scroll areas stay native.
let owner;

function frame(canvas) {
  if(!canvas.getBoundingClientRect)return [];
  const {left=0,top=0,width=0,height=0}=canvas.getBoundingClientRect();
  return [left,top,width,height];
}

export function cancelBoardPointer() {
  if(!owner)return false;
  owner.cancel();
  return true;
}

export function captureBoardPointer(canvas,event,cancel) {
  if(owner || event.isPrimary===false)return false;
  const id=event.pointerId;
  try {canvas.setPointerCapture(id);}
  catch {return false;} // The system may already have cancelled the pointer.
  owner={canvas,id,cancel,bounds:frame(canvas)};
  return true;
}

// A pointerup can arrive before the resize observer. Never apply the old
// coordinates to the new board, even in that single-frame window.
export function releaseBoardPointer(canvas,id) {
  if(!owner || owner.canvas!==canvas || owner.id!==id)return false;
  const {bounds}=owner;
  owner=undefined;
  if(canvas.hasPointerCapture?.(id))canvas.releasePointerCapture(id);
  return frame(canvas).every((value,index)=>Math.abs(value-bounds[index])<0.5);
}

export function checkBoardPointer() {
  if(owner && frame(owner.canvas).some((value,index)=>Math.abs(value-owner.bounds[index])>=0.5))
    cancelBoardPointer();
}
