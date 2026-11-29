import {pieces,choices,freePreview,isSpatial} from '../engine/queue-pieces.js';
import {spatialPreview} from './spatial-preview.js';
import {getViewAppearance} from './view-appearance.js';
function shape(el) {
  const cells = Array.from({ length: 9 }, () => {
    const i = document.createElement("i");
    el.append(i);
    return i;
  });
  return (piece, palette) => {
    el.style.color = palette[choices(piece)[0]];
    const spatial=isSpatial(piece) || piece>=10;
    el.classList.toggle('spatial-shape',spatial);
    el.style.backgroundImage=piece>=10?freePreview(piece,palette):spatial?spatialPreview(pieces[piece===8?8:piece-1].cells,palette[piece],piece===8):'';
    el.title=pieces[piece-1]?.name || 'Empty';
    cells.forEach((c, i) =>
      c.classList.toggle("filled", piece>0 && piece<=6 && pieces[piece-1].planar.some(([x,y]) => x+3*y===i)),
    );
  };
}

export function createPieceHud($) {
  const queueShapes=[];
  const target = shape($("target")),
    heldShape = shape($("heldShape"));

  for (let j = 0; j < 5; j++) {
    const item = document.createElement("div");
    item.className = "queue-item";
    const s = document.createElement("div");
    s.className = "shape";
    const label = document.createElement("small");
    item.append(s, label);
    $("queue").append(item);
    queueShapes.push({ update: shape(s), label, item });
  }
  function refresh(piece,held,queue) {
    const palette=getViewAppearance('active').palette;
    target(piece,palette);
    heldShape(held,palette);
    $('pieceName').style.color=palette[choices(piece)[0]];
    $('pieceName').textContent=pieces[piece-1]?.name;
    queueShapes.forEach((q,i)=>{
      q.update(queue[i],palette);
      q.label.textContent=pieces[queue[i]-1]?.letter;
    });
  }
  return {refresh,queueShapes};
}
