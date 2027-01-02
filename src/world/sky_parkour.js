// Course coordinates are metres. Positive d points towards the city (-Z in Three).
export const ROUTES = [
  { id:'dawn', name:'Windward Hills', level:'Medium', count:144, section:8, seed:147 },
  { id:'dusk', name:'Sunset Ascent', level:'Hard', count:216, section:9, seed:793 },
  { id:'moon', name:'Eclipse Peak', level:'Extreme', count:300, section:10, seed:320 }
];
export const STEP = 1 / 120;
export const SPEED = 8.8;
export const GRAVITY = 26;
export const jumpSpeed = pad => pad.kind === 'spring' ? 16.2 : 11.2;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
export const STARS = [[0,9],[-13,15],[13,15],[-9,30],[9,30]];
export const TOWERS = [-1,1].flatMap(s => [[s*18,9,3],[s*8.6,19,3.4],[s*18,29,4]]);
export const TREES = [-1,1].flatMap(s => [5,12,24,33].map(d=>[s*(d===24?16:5.6),d,.27]));
const blockers = [...TOWERS,...TREES,[-3.2,0,.65],[3.2,0,.65]];

export function randomSource(seed) {
  return () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296);
}

// Each bar is a checkpoint section, played in order. The first section teaches
// the rhythm before combining moving targets, timed jumps and long launches.
const sequences = [
  ['.......', '..n..n.', '.m...m.', '..b..n.', '.n.m.n.', 'b..m.n.', 'm.n.b.m', '.c.c..b'],
  ['..n.m..b', '.cc..n.m', 'm.n..b.m', '.nm.n.cc', 'b..cc.m.', 'm.c.n.mc', 'n.m.b.cn', '.cmm..bn'],
  ['.n.m.b.cn', '.m.w.n.mc', 'cm.n.cc.b', 'n.w.mb.cn', 'm.ccm.w.n', 'b.m.nmc.c', 'c.n.w.mcb', 'm.b.cc.mn']
];
const types = { '.':'stone', n:'beam', c:'crack', b:'spring', m:'drift', w:'sweep' };

export function makeCourse(index) {
  const route = ROUTES[index], random = randomSource(route.seed);
  const pads = [];
  let d = 0, y = 0, distance = 0, x = 0;
  for (let i = 0; i <= route.count; i++) {
    const t = i / route.count, section = Math.floor(i / route.section);
    const local = i % route.section;
    const bars = sequences[index];
    const bar = bars[section < bars.length ? section : 2 + Math.floor(randomBar(section, route.seed) * (bars.length-2))];
    const kind = i === route.count ? 'city' : !local ? 'gate' : types[bar[local-1]];
    let w = 3.8 - .48*index - t*.66, l = w;
    if (!local) w = l = 5.2;
    if (kind === 'beam') { w = 1.86 - index*.24 - .37*t; l = 4.2; }
    if (kind === 'sweep') w = l = 4.6;
    if (kind === 'spring') w = l = 3.25;
    if (i) {
      const prev = pads[i-1], boost = prev.kind === 'spring';
      // Curves, slaloms, alternating doglegs, then a straight approach.
      const a = i * (.39 + index*.08), dir = section%2 ? -1 : 1;
      const curve = [Math.sin(a)*2.7, (i%2 ? 1 : -1)*1.28, dir * (local%4-1.5)*1.36, Math.sin(2*a)*2][section%4];
      const dx = clamp((i > route.count-5 ? 0 : curve*(1+.22*index)) - x, -3.3, 3.3);
      const span = boost ? 8.4 + random()*.7 : 5.0 + index*.42 + t*.51 + random()*.42;
      const dz = Math.max(.5*l + .5*prev.l + .95, Math.sqrt(span*span - dx*dx));
      x += dx;
      d += dz;
      y += boost ? 3.9 : .78 + .23*index + random()*.36 + t*.12;
      distance += Math.hypot(dx,dz);
    }
    pads.push({i, kind, x, y, d, w, l, phase: random()*Math.PI*2,
      amplitude: kind === 'drift' ? 1.2 + index*.27 + t*.45 : 0,
      rate: 1.18 + .21*index + t*.36, life: 1.4 - .22*index - .23*t });
  }
  return {route, index, pads, end:pads.at(-1), distance};
}

function randomBar(section,seed) {
  return randomSource(seed*section)();
}

export const centerX = (pad,time) => pad.x + pad.amplitude * Math.sin(time*pad.rate + pad.phase);
export const sweepAngle = (pad,time) => pad.phase + time*2.3;
export function above(pad,x,d,time,margin=0) {
  if (pad.kind === 'city') return Math.abs(x) <= 22+margin && d >= pad.d-2.6-margin && d <= pad.d+38+margin;
  return Math.abs(x-centerX(pad,time)) <= pad.w*.5+margin && Math.abs(d-pad.d) <= pad.l*.5+margin;
}

export function validRecord(course,data={}) {
  const n = v => Number.isFinite(v) && v >= 0 && v < 1e9 ? v : 0;
  const gate = n(data?.gate);
  return {
    gate: gate <= course.end.i && gate % course.route.section === 0 ? gate : 0,
    seconds: n(data?.seconds), falls: Math.floor(n(data?.falls)),
    best: n(data?.best), stars: Math.floor(n(data?.stars)) & 31
  };
}

export function createRun(course, saved, onEvent=()=>{}) {
  const {pads,end} = course;
  const record = validRecord(course,saved);
  const p = {x:0,y:0,d:0,vx:0,vy:0,vd:0,facing:0};
  const broken = new Map();
  let time = 0, step = 0, grounded = true, started = false, buffer = 0, grace = 0;
  let seconds = record.seconds, falls = record.falls, gate = record.gate;

  function spawn() {
    step = gate;
    const pad = pads[step];
    Object.assign(p,{x:pad.x,y:pad.y,d:pad.d,vx:0,vy:0,vd:0,facing:0});
    broken.clear();
    buffer = grace = 0;
    grounded = true;
  }
  spawn();

  function retry(reason='retry') {
    if (step !== end.i) falls++;
    spawn();
    onEvent(reason);
  }

  function land(pad) {
    p.y = pad.y;
    p.vy = 0;
    grounded = true;
    if (step === pad.i) return;
    step = pad.i;
    if (pad.kind === 'crack') broken.set(step,time + pad.life);
    if (pad.kind === 'gate' || pad.kind === 'city') {
      gate = step;
      if (step === end.i) {
        record.best = Math.min(record.best || Infinity,seconds);
        p.vx = p.vd = 0;
      }
      onEvent(step === end.i ? 'finish' : 'gate');
    } else onEvent('land');
  }

  function explore() {
    for (const [x,d,r] of blockers) {
      const dx = p.x-x, dz = p.d-end.d-d, length = Math.hypot(dx,dz);
      if (length < r+.35 && length > 0) {
        p.x = x+dx*(r+.35)/length;
        p.d = end.d+d+dz*(r+.35)/length;
      }
    }
    p.x = clamp(p.x,-21.7,21.7);
    p.d = clamp(p.d,end.d-2.2,end.d+37.7);
    STARS.forEach(([x,d],i) => {
      if (!(record.stars & (1<<i)) && Math.hypot(x-p.x,end.d+d-p.d)<1.25) {
        record.stars |= 1<<i;
        onEvent('star');
      }
    });
  }

  // Called in fixed 1/120 s ticks. Sweep down through the top plane only,
  // so crossing the edge below the surface never teleports the runner up.
  function tick(right,forward) {
    const current = pads[step];
    const prevTime = time;
    time += STEP;
    if (right || forward || buffer>0) started = true;
    if (started && step < end.i) seconds += STEP;
    if (grounded) {
      p.x += centerX(current,time)-centerX(current,prevTime);
      if (broken.get(step) <= time) { grounded=false; grace=0; }
      else grace=.105;
    }
    if (buffer > 0 && grace > 0) {
      p.vy = jumpSpeed(current);
      grace = buffer = 0;
      grounded = false;
      onEvent(current.kind === 'spring' ? 'boost' : 'jump');
    }
    buffer -= STEP;
    grace -= STEP;
    const len = Math.max(1, Math.hypot(right,forward));
    const ax = right*SPEED/len-p.vx, ad = forward*SPEED/len-p.vd;
    const k = Math.min(1, (grounded ? 72 : 49)*STEP/(Math.hypot(ax,ad)||1));
    p.vx += ax*k;
    p.vd += ad*k;
    p.x += p.vx*STEP;
    p.d += p.vd*STEP;
    if (Math.hypot(p.vx,p.vd)>.4) {
      const delta = Math.atan2(p.vx,p.vd)-p.facing;
      p.facing += Math.atan2(Math.sin(delta),Math.cos(delta))*.19;
    }
    if (step===end.i) explore();
    if (grounded && !above(current,p.x,p.d,time,.12)) grounded=false;
    if (!grounded) {
      const y0=p.y;
      p.y += p.vy*STEP - GRAVITY*STEP*STEP/2;
      p.vy -= GRAVITY*STEP;
      if (p.vy<=0) {
        for (let i=Math.min(step+1,end.i);i>=step;i--) {
          const pad=pads[i];
          if (pad.y<=y0 && pad.y>=p.y && above(pad,p.x,p.d,time,.12) && !(broken.get(i)<=time)) {
            land(pad);
            break;
          }
        }
      }
      if (p.y < current.y-5) return retry('fall');
    }
    if (pads[step].kind==='sweep') {
      const pad=pads[step], dx=p.x-pad.x, dz=p.d-pad.d, theta=sweepAngle(pad,time);
      const radius=Math.hypot(dx,dz);
      if (p.y>=pad.y-.05 && p.y<pad.y+.65 && Math.abs(dx*Math.sin(theta)-dz*Math.cos(theta))<.29 &&
          radius>.79 && radius<2.25) retry('hit');
    }
  }
  return {
    p,course,tick,retry,broken, jump(){buffer=.16;},
    get progress(){return {...record, gate, seconds, falls};},
    get step(){return step;}, get time(){return time;}, get grounded(){return grounded;},
    get won(){return step===end.i;}, get stars(){return record.stars;}
  };
}
