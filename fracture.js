// Hand-cut puzzle pieces. The straight chords are convex contact surfaces;
// the two artwork faces share the same splintered seam.
function partition(outline, start, end, seam) {
  const forward = [];
  for (let i = start; ; i = (i + 1) % outline.length) {
    forward.push(outline[i]);
    if (i === end) break;
  }
  const backward = [];
  for (let i = end; ; i = (i + 1) % outline.length) {
    backward.push(outline[i]);
    if (i === start) break;
  }
  return [
    { hull: forward, face: [...forward, ...seam.slice().reverse()], cuts: [[outline[start], ...seam, outline[end]]] },
    { hull: backward, face: [...backward, ...seam], cuts: [[outline[end], ...seam.slice().reverse(), outline[start]]] },
  ];
}

function wallParts(mirrored) {
  const left = [-56, mirrored ? 17 : -15], right = [56, mirrored ? -24 : 10];
  const boards = [left, [-56,-72], [56,-72], right, [56,72], [-56,72]];
  const teeth = mirrored
    ? [[-35,11],[-27,-5],[-19,9],[-7,-12],[1,-2],[15,-22],[25,-12],[39,-27]]
    : [[-42,-8],[-30,-19],[-22,0],[-9,-9],[-3,8],[9,-1],[17,16],[30,4],[42,16]];
  return partition(boards, 0, 3, teeth);
}

function roofParts() {
  const leftTop = [-86, -39 - 33*46/119], rightTop = [76, -85 + 76*46/119];
  const leftFoot = [-60,44], rightFoot = [62,44];
  const left = [leftTop,[-86,-32],[-76,-38],[-78,-16],[-66,-20],[-70,1],[-60,-4],[-66,21],[-57,19],leftFoot];
  const right = [rightTop,[73,-36],[82,-39],[69,-17],[76,-17],[61,2],[69,0],[59,22],[66,18],rightFoot];
  const leftOuter = [leftFoot,[-153,44],[-119,-39],leftTop];
  const rightOuter = [rightTop,[119,-39],[153,44],rightFoot];
  return [
    {hull:leftOuter, face:[...leftOuter,...left.slice(1,-1)], cuts:[left]},
    {hull:[leftTop,[0,-85],rightTop,rightFoot,leftFoot], face:[leftTop,[0,-85],...right,...left.slice().reverse().slice(0,-1)], cuts:[left,right]},
    {hull:rightOuter, face:[...rightOuter,...right.slice().reverse().slice(1,-1)], cuts:[right]},
  ];
}

const patterns = new Map([
  ['wall-left', wallParts(false)], ['wall-right', wallParts(true)], ['roof', roofParts()],
]);

function centroid(hull) {
  let crossSum = 0, cx = 0, cy = 0;
  hull.forEach(([x,y], i) => {
    const [u,v] = hull[(i + 1) % hull.length];
    const cross = x*v - u*y;
    crossSum += cross;
    cx += (x+u)*cross;
    cy += (y+v)*cross;
  });
  return {x:cx/(3*crossSum), y:cy/(3*crossSum), area:crossSum/2};
}

// Split the painted face and its matching convex contact hull along the grain.
function clipBoard(points, edge, side) {
  const clipped = [];
  for (let i=0; i<points.length; i++) {
    const a=points[i], b=points[(i+1)%points.length];
    const da=side*(a[0]-edge), db=side*(b[0]-edge);
    if (da>=0) clipped.push(a);
    if (da*db<0) clipped.push([edge,a[1]+(b[1]-a[1])*da/(da-db)]);
  }
  return clipped;
}

// Pitch turns the broad face away from the camera around its long edge.
// A board always retains an edge thickness in its projected contact shape.
export function panelScale(pitch=0) {
  return .085 + .915*Math.cos(pitch);
}

export function fracture(parent) {
  const pattern = patterns.get(parent.id);
  if (!pattern) return [parent];
  return pattern.flatMap((part, section) => {
    const split = parent.kind==='wall' || section!==1;
    const edge = parent.kind==='wall' ? (section ? 9 : -10) : section===0 ? -106 : 107;
    const segments = split ? [-1,1].map(side => {
      const hull=clipBoard(part.hull,edge,side), face=clipBoard(part.face,edge,side);
      const seam=hull.filter(([x])=>Math.abs(x-edge)<.001);
      return {hull,face,cuts:[...part.cuts,seam]};
    }) : [part];
    return segments.map(({hull,face,cuts},strip) => {
      const center = centroid(hull);
      const local = vertices => vertices.map(([x,y]) => [x-center.x, y-center.y]);
      const xs = hull.map(p => p[0]), ys = hull.map(p => p[1]);
      return {
        id:parent.id+'-'+(section+1)+(split ? (strip ? 'b' : 'a') : ''),
        kind:parent.kind, parentId:parent.id, section, strip, partIndex:2*section+strip,
        area:center.area, offsetX:center.x, offsetY:center.y, x:parent.x+center.x, y:parent.y+center.y,
        a:0, w:Math.max(...xs)-Math.min(...xs), h:Math.max(...ys)-Math.min(...ys),
        points:local(hull), face:local(face), cuts:cuts.map(local),
      };
    });
  });
}
