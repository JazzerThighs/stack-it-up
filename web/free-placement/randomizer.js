// xorshift32. The session owns separate nonzero states for queue and gravity.
export function advanceSeed(seed) {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  return (seed ^ (seed << 5)) >>> 0;
}

// All generators draw queue IDs so the same policy works for any enabled subset.
export function createRandomizer(ids, mode, random=Math.random, saved=undefined) {
  if (!ids.length) throw Error('Select at least one piece');
  const pick = array => Math.floor(random()*array.length);
  const valid = a => Array.isArray(a) && a.every(id=>ids.includes(id));
  const restoring = saved !== undefined;
  if (restoring && saved?.mode !== mode) throw Error('Randomizer mismatch');
  if (mode === 'random') return Object.assign(()=>ids[pick(ids)], {snapshot:()=>({mode})});
  if (mode === 'history') {
    if (restoring && (!valid(saved.pool) || saved.pool.length!==5*ids.length ||
        !valid(saved.order) || saved.order.length!==ids.length || new Set(saved.order).size!==ids.length ||
        !valid(saved.history) || saved.history.length>4 || typeof saved.first!=='boolean')) {
      throw Error('Invalid history randomizer');
    }
    const pool = restoring ? saved.pool.slice() : Array.from({length:5},()=>ids).flat();
    const order = restoring ? saved.order.slice() : [...ids];
    const history = restoring ? saved.history.slice() : [5,6,5].filter(id=>ids.includes(id));
    const starters = ids.filter(id=>![1,5,6].includes(id));
    let first = restoring ? saved.first : true;
    const draw = () => {
      let id;
      if (first) {
        const options = starters.length ? starters : ids;
        id = options[pick(options)];
        first = false;
      } else {
        for (let roll=0;roll<6;roll++) {
          const slot=pick(pool);
          id=pool[slot];
          pool[slot]=order[0];
          if (!history.includes(id) || roll===5) break;
        }
      }
      order.splice(order.indexOf(id),1);
      order.push(id);
      history.push(id);
      if (history.length>4) history.shift();
      return id;
    };
    draw.snapshot=()=>({mode,pool:pool.slice(),order:order.slice(),history:history.slice(),first});
    return draw;
  }
  if (mode!=='bag' && mode!=='double') throw Error('Invalid randomizer');
  const copies=mode==='double'?2:1;
  if (restoring && (!valid(saved.bag) || saved.bag.length>=copies*ids.length ||
      ids.some(id=>saved.bag.filter(n=>n===id).length>copies))) throw Error('Invalid bag');
  let bag=restoring ? saved.bag.slice() : [];
  const draw=() => {
    if (!bag.length) bag=mode==='double' ? [...ids,...ids] : [...ids];
    return bag.splice(pick(bag),1)[0];
  };
  draw.snapshot=()=>({mode,bag:bag.slice()});
  return draw;
}
