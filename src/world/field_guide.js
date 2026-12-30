// A route is either a point on the mainland map or a reference to a live
// contract. Never keep a second copy of its progress in the save file.
export function createFieldGuide({getContract, away}) {
  let route = null;
  function restore(data) {
    route = null;
    if (typeof data?.contractId === 'string') {
      const c = getContract(data.contractId);
      if (c?.targetPos && c.status !== 'available') route = { contractId: c.id };
    } else if (Number.isFinite(data?.x) && Number.isFinite(data.z) &&
        Math.abs(data.x) <= 720 && Math.abs(data.z) <= 720) {
      route = {x:Math.round(data.x),z:Math.round(data.z)};
    }
  }
  function target() {
    if (!route) return null;
    if (!route.contractId) return {...route, name:'Điểm ghim', route:true, away:away()};
    const c = getContract(route.contractId);
    if (!c?.targetPos || c.status === 'available') { route = null; return null; }
    return {...c.targetPos, contractId:c.id, route:true, away:away(),
      name:c.title, progress:c.progress + '/' + c.target, ready:c.status === 'ready'};
  }
  return { restore, target, get contractId(){return route?.contractId;},
    snapshot: () => route && {...route}, clear: () => { route = null; } };
}

// The soft column tapers off above the ground. No lights, shadows or textures.
export function createGuideBeacon(T, scene, groundY) {
  const group = new T.Group();
  group.name = 'HunterBeacon';
  group.visible = false;
  scene.add(group);
  const mat = new T.MeshBasicMaterial({color:0x69fff4,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,side:T.DoubleSide});
  const rim = new T.Mesh(new T.RingGeometry(1.76,1.85,48),mat);
  rim.rotation.x = -Math.PI/2;
  const gem = new T.Mesh(new T.OctahedronGeometry(.5),new T.MeshBasicMaterial({
    color:0x92fff8,wireframe:true,transparent:true,opacity:.96,depthWrite:false
  }));
  const beamMat = mat.clone();
  beamMat.opacity = .19;
  beamMat.vertexColors = true;
  const column = new T.CylinderGeometry(.27,.75,16,16,1,true);
  const positions = column.attributes.position;
  const colors = new T.BufferAttribute(new Float32Array(positions.count*3),3);
  for(let i=0;i<positions.count;i++) {
    const f = positions.getY(i) < 0 ? 1 : 0;
    colors.setXYZ(i,f,f,f);
  }
  column.setAttribute('color',colors);
  const beam = new T.Mesh(column,beamMat);
  beam.position.y = 8;
  group.add(beam,rim,gem);
  return (target,player,t) => {
    if(!target?.route || target.away || target.ready ||
       Math.hypot(target.x-player.x,target.z-player.z)>260) {
      group.visible=false;
      return;
    }
    if(!group.visible || group.position.x!==target.x || group.position.z!==target.z) {
      group.position.set(target.x,groundY(target.x,target.z)+.18,target.z);
    }
    group.visible = true;
    gem.position.y=3.4+.22*Math.sin(2*t);
    gem.scale.y=1.8;
    gem.rotation.y=t;
    rim.scale.setScalar(1+.1*Math.sin(2*t));
    mat.opacity=.72+.23*Math.cos(2*t);
  };
}
