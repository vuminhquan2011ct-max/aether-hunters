// Positions are in the 720 × 420 sky chart. Each pair is an undirected thread.
export const CHARTS = [
  {
    name: 'Butterfly Wings', color: '#61f6ff', dye: 'Turquoise',
    stars: [[360,157],[114,48],[177,209],[202,357],[360,265],[518,357],[543,209],[606,48]],
    threads: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,0],[0,4]],
    figure: 'M360 157Q240 40 114 48Q100 158 177 209Q135 290 202 357Q300 375 360 265Q420 375 518 357Q585 290 543 209Q620 158 606 48Q480 40 360 157Z',
    detail: 'M177 209Q288 190 360 232Q432 190 543 209 M360 265Q345 130 296 105 M360 265Q375 130 424 105 M236 95Q298 177 360 232Q422 177 484 95 M221 229Q270 271 233 318Q244 263 221 229 M499 229Q450 271 487 318Q476 263 499 229',
  },
  {
    name: 'Pink Lotus', color: '#ffa9dc', dye: 'Peach Blossom',
    stars: [[360,310],[184,269],[73,145],[261,178],[360,36],[459,178],[647,145],[536,269],[360,388]],
    threads: [[0,1],[1,2],[2,3],[3,0],[3,4],[4,5],[5,3],[0,5],[5,6],[6,7],[7,0],[0,8]],
    figure: 'M360 310Q107 306 73 145Q183 129 261 178Q272 108 360 36Q448 108 459 178Q537 129 647 145Q613 306 360 310Z M360 310Q240 242 261 178Q331 196 360 267Q389 196 459 178Q480 242 360 310Z',
    detail: 'M360 310V388 M152 347Q253 332 330 348 M390 348Q467 332 568 347',
  },
  {
    name: 'Spirit Fox', color: '#ffc177', dye: 'Amber', start: 2,
    stars: [[226,185],[145,40],[315,138],[405,138],[575,40],[494,185],[565,253],[360,380],[155,253],[295,256],[425,256]],
    threads: [[0,1],[1,2],[2,0],[2,3],[3,4],[4,5],[5,3],[0,8],[8,7],[7,6],[6,5],[0,9],[9,7],[7,10],[10,5]],
    figure: 'M360 380Q300 302 155 253L205 210Q155 159 145 40Q255 61 315 138Q360 124 405 138Q465 61 575 40Q565 159 515 210L565 253Q420 302 360 380Z M218 229Q284 235 309 274Q248 278 218 229Z M502 229Q436 235 411 274Q472 278 502 229Z M333 337H387L360 362Z',
  },
  {
    name: 'Paper Crane', color: '#c6acff', dye: 'Wisteria',
    stars: [[368,296],[207,283],[135,180],[57,135],[195,93],[296,207],[270,37],[405,146],[557,34],[501,192],[667,152],[305,380]],
    threads: [[1,2],[2,3],[3,4],[4,1],[1,5],[5,6],[6,7],[7,8],[8,9],[9,10],[10,0],[0,1],[0,5],[5,7],[7,9],[9,0],[0,11]],
    figure: 'M57 135L195 93L207 283L296 207L270 37L405 146L557 34L501 192L667 152L368 296L305 380L207 283L135 180Z',
    detail: 'M270 37L368 296L557 34 M207 283L405 146L368 296L296 207 M195 93L135 180',
  },
  {
    name: 'North Star', color: '#ffdf72', dye: 'Starlight Gold', start: 2,
    stars: [[360,210],[360,30],[453,135],[645,210],[453,285],[360,390],[267,285],[75,210],[267,135],[525,60],[525,360],[195,360],[195,60]],
    threads: [[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,1],
      [2,4],[4,6],[6,8],[8,2],[1,9],[9,3],[3,10],[10,5],[5,11],[11,7],[7,12],[12,1],
      [2,0],[0,6]],
    figure: 'M360 30Q390 182 645 210Q390 238 360 390Q330 238 75 210Q330 182 360 30Z M195 60Q360 185 525 60Q411 210 525 360Q360 235 195 360Q309 210 195 60Z',
  },
];

export function createTrace(chart) {
  const path = [chart.start ?? 0];
  const used = new Set();
  const neighbors = chart.stars.map(() => new Map());
  chart.threads.forEach(([a,b], i) => {
    neighbors[a].set(b, i);
    neighbors[b].set(a, i);
  });
  const head = () => path.at(-1);
  const choices = () => [...neighbors[head()].keys()].filter(v => !used.has(neighbors[head()].get(v)));

  function move(v) {
    const edge = neighbors[head()].get(v);
    if (edge === undefined || used.has(edge)) return false;
    used.add(edge);
    path.push(v);
    return true;
  }
  function undo() {
    if (path.length === 1) return;
    const last = path.pop();
    used.delete(neighbors[head()].get(last));
  }

  // The charts start at a valid Euler endpoint. Walking a prefix preserves
  // parity, so a continuation exists iff the remaining edges are connected
  // to the current star. Never suggest a bridge that abandons a whole loop.
  function reachable() {
    const seen = new Set([head()]);
    for (const v of seen) {
      for (const [w,edge] of neighbors[v]) if (!used.has(edge)) seen.add(w);
    }
    return chart.threads.every(([v],i) => used.has(i) || seen.has(v));
  }
  function hint() {
    const before = used.size;
    while (used.size && !reachable()) undo();
    for (const v of choices()) {
      move(v);
      const ok = reachable();
      undo();
      if (ok) return { next: v, undone: before - used.size };
    }
    return null;
  }
  return { path, used, head, choices, move, undo, hint, get complete() { return used.size === chart.threads.length; } };
}
