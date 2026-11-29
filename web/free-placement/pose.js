// The engine indexes (x, y, z) as 9x + 3y + z. Rotations use the cube center.
export const indexOf = ([x, y, z]) => 9 * x + 3 * y + z;
export const coordinates = i => [Math.floor(i / 9), Math.floor(i / 3) % 3, i % 3];

export function transform(mask, axis, direction, rotate) {
  let next = 0;
  for (let i = 0; i < 27; i++) {
    if (!(mask & (1 << i))) continue;
    const p = coordinates(i);
    if (rotate) {
      const a = (axis + 1) % 3, b = (axis + 2) % 3;
      [p[a], p[b]] = [1 - direction * (p[b] - 1), 1 + direction * (p[a] - 1)];
    } else {
      p[axis] += direction;
      if (p[axis] < 0 || p[axis] > 2) return 0;
    }
    next |= 1 << indexOf(p);
  }
  return next;
}
