// All generators draw queue IDs so the same policy works for any enabled subset.
export function createRandomizer(ids, mode, random=Math.random) {
  if (!ids.length) throw Error('Select at least one piece');
  const pick = array => Math.floor(random()*array.length);
  if (mode === 'random') return () => ids[pick(ids)];
  if (mode === 'history') {
    const pool = Array.from({length:5},()=>ids).flat();
    const order = [...ids];
    const history = [5,6,5].filter(id=>ids.includes(id));
    const starters = ids.filter(id=>![1,5,6].includes(id));
    let first = true;
    return () => {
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
  }
  let bag=[];
  return () => {
    if (!bag.length) bag=mode==='double' ? [...ids,...ids] : [...ids];
    return bag.splice(pick(bag),1)[0];
  };
}
