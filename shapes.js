export function box(id, kind, x, y, w, h) {
  const u = w / 2, v = h / 2;
  return { id, kind, x, y, w, h, a: 0, points: [[-u,-v],[u,-v],[u,v],[-u,v]] };
}
