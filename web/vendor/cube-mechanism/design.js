// Local CAD adaptation of the center shaft and captured feet in Zeng et al.,
// Figures 8–12. See SOURCE.md. Distances are millimetres, with +Z facing out.
export const reference = 'https://doi.org/10.1186/s10033-018-0269-7';
export const schematic = 'https://link.springer.com/article/10.1186/s10033-018-0269-7#Fig9';
// Published Figure 9, used in the illustrated assembly sheet.
export const figureImage='https://media.springernature.com/lw685/springer-static/image/art:10.1186%2Fs10033-018-0269-7/MediaObjects/10033_2018_269_Fig9_HTML.png';
export const kinds = ['core','center','edge','corner'];

export function mechanism(width) {
  if (!Number.isFinite(width) || width < 54 || width > 90) {
    throw Error('Choose a width from 54 to 90 mm for the M3 mechanism.');
  }
  const pitchGap=1, pitch=(width+pitchGap)/3, half=width/2;
  const clearance = 0.45, postRadius = 3.8, postEnd = width * 0.25;
  const seat = postEnd + 4;
  const coreRadius = width * 0.172, innerRadius = coreRadius + clearance;
  // The cut position along each axis depends only on distance from the pivot.
  // Rotating a face about that axis therefore preserves its entire track.
  const start=1.10*pitch, end=1.245*pitch;
  function track(r) {
    const t=Math.max(0,Math.min(1,(r-start)/(end-start)));
    const limit=pitch*(.31+.19*t*t*(3-2*t));
    const slope=.19*pitch*6*t*(1-t)/(end-start);
    // Blend the working clearance into the one-millimetre outer seams.
    const margin=(clearance+(pitchGap-clearance)*t*t*(3-2*t))/2*Math.hypot(1,slope);
    return {limit,margin};
  }
  function field(kind,x,y,z) {
    const r = Math.hypot(x,y,z);
    if (kind === 'core') {
      let body = r-coreRadius, holes = Infinity;
      for (const [axis,radial] of [[Math.abs(x),Math.hypot(y,z)],[Math.abs(y),Math.hypot(z,x)],[Math.abs(z),Math.hypot(x,y)]]) {
        body = Math.min(body, Math.max(radial-postRadius, axis-postEnd));
        // Blind tapping pilot for M3 x 12 screws. Leave a solid central web.
        holes = Math.min(holes, Math.max(radial-1.25, postEnd-9-axis));
      }
      return Math.max(body,-holes);
    }
    const {limit,margin}=track(r);
    let body = Math.max(Math.abs(x)-half, Math.abs(y)-half, z-half,
      innerRadius-r, limit+margin-z,
      kind==='center' ? Math.abs(x)-limit+margin : limit+margin-x,
      kind==='corner' ? limit+margin-y : Math.abs(y)-limit+margin);
    if (kind==='center') {
      const radial = Math.hypot(x,y);
      const socket = Math.max(radial-postRadius-clearance, z-postEnd-clearance);
      const shaft = radial-1.7;
      const head = Math.max(radial-3.1,seat-z);
      body = Math.max(body,-Math.min(socket,shaft,head));
    }
    return body;
  }
  // Every actual surface lies strictly inside its sampling box.
  function bounds(kind) {
    if(kind==='core')return [[-postEnd,postEnd],[-postEnd,postEnd],[-postEnd,postEnd]];
    const middle=[-pitch/2,pitch/2],outer=[0.27*pitch,half];
    return [kind==='center'?middle:outer,kind==='corner'?outer:middle,outer];
  }
  return {width,half,field,bounds,clearance,postEnd,seat,postRadius,innerRadius,track,pitchGap,end,pitch};
}
