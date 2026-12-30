import * as T from 'three';
import { endpointKey, getDevice } from './components';
import { catalogById } from './library';
import { disposeModel } from './model';

const wireColors=['#68cff1','#d5ec68','#fb9c68','#bd95ff','#f385a0','#70e9bb'];
const pinColor=id=>id.includes('GND')||id==='-'||id==='BOT-'||id==='TOP-'?'#7b9db6':id==='5V'||id==='VCC'||id.includes('+')||id.includes('3V3')||id==='HV'||id==='LV'?'#ff8a8a':'#7de4f7';

export function createWiring(scene, mounted, callbacks, invalidate) {
  const geometry=new T.SphereGeometry(1,9,7);
  const dotMaterials=new Map();
  for(const color of ['#7b9db6','#ff8a8a','#7de4f7']) dotMaterials.set(color,new T.MeshBasicMaterial({color,toneMapped:false}));
  const dots=new Map(), cables=new Map();
  const preview=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({color:'#c5f4ff',transparent:true,opacity:.78}));
  const halo=new T.Mesh(new T.SphereGeometry(.092,12,8),new T.MeshBasicMaterial({color:'#efffc5',toneMapped:false}));
  preview.visible=halo.visible=false;
  scene.add(preview,halo);
  let mode=false, source=null, pointer=null, activeWires=[];
  let lastPin=null;
  const byPart=new Map();
  const tmp=new T.Vector3();
  function clearDots(id) {
    for(const dot of byPart.get(id)??[]) { dot.removeFromParent(); dots.delete(endpointKey(dot.userData.pin)); }
    byPart.delete(id);
  }
  function syncParts(items) {
    const alive=new Set(items.map(item=>item.id));
    for(const id of byPart.keys()) if(!alive.has(id)) clearDots(id);
    for(const item of items) {
      if(byPart.has(item.id)) continue;
      const part=mounted.get(item.id);
      const device=getDevice(item.type);
      if(!part||!device) continue;
      const list=device.pins.map(pin=>{
        const dot=new T.Mesh(geometry,dotMaterials.get(pinColor(pin.id)));
        dot.userData.pin={part:item.id,pin:pin.id};
        dot.userData.name=catalogById[item.type].name;
        dot.userData.description=pin.description;
        dot.position.set(pin.x,pin.y,pin.z);
        const radius=item.type==='breadboard'? .027 : device.kind==='board'?.055:.066;
        dot.scale.setScalar(radius);
        dot.visible=mode;
        part.group.add(dot);
        dots.set(endpointKey(dot.userData.pin),dot);
        return dot;
      });
      byPart.set(item.id,list);
    }
    if(source&&!dots.has(endpointKey(source))) cancel();
    invalidate();
  }
  function getPin(ray) {
    const hit=ray.intersectObjects([...dots.values()],false)[0];
    if(hit) return hit.object;
    let nearest=null,score=Infinity;
    for(const dot of dots.values()) {
      const position=dot.getWorldPosition(tmp);
      if(ray.ray.direction.dot(position.clone().sub(ray.ray.origin))<0) continue;
      const distance=ray.ray.distanceToPoint(position);
      const radius=dot.scale.x<.04?.051:.105;
      if(distance<radius&&distance<score) {nearest=dot;score=distance;}
    }
    return nearest;
  }
  function describe(dot) {
    const key=dot?endpointKey(dot.userData.pin):null;
    if(key===lastPin) return;
    lastPin=key;
    callbacks.onPin?.(dot?{...dot.userData.pin,name:dot.userData.name,description:dot.userData.description}:null);
  }
  function setMode(value) {
    mode=value;
    for(const dot of dots.values()) dot.visible=value;
    cancel();
    invalidate();
  }
  function setPreview(from,to) {
    const first=dots.get(endpointKey(from))?.getWorldPosition(new T.Vector3());
    if(!first) return;
    replaceTube(preview,first,to,.031);
    preview.visible=true;
    invalidate();
  }
  function cancel() {
    pointer=null;source=null;
    preview.visible=halo.visible=false;
    describe(null);
    callbacks.onWireStart?.(null);
    invalidate();
  }
  function down(event,ray) {
    if(!mode||event.button!==0) return false;
    const hit=getPin(ray);
    if(!hit) {
      if(source) cancel();
      return false;
    }
    const endpoint=hit.userData.pin;
    if(source&&endpointKey(source)!==endpointKey(endpoint)) {
      callbacks.onConnect(source,endpoint);
      cancel();
      return true;
    }
    pointer=event.pointerId;
    source=endpoint;
    callbacks.onWireStart?.({name:hit.userData.name,pin:endpoint.pin});
    describe(hit);
    invalidate();
    return true;
  }
  function move(event,ray,point) {
    if(!mode) return false;
    const hit=getPin(ray);
    describe(hit);
    if(hit) { halo.visible=true; hit.getWorldPosition(halo.position); }
    else halo.visible=false;
    if(source&&(hit||point)) setPreview(source,hit?hit.getWorldPosition(new T.Vector3()):point.clone());
    invalidate();
    return pointer===event.pointerId;
  }
  function up(event,ray) {
    if(pointer!==event.pointerId||!source) return false;
    const hit=getPin(ray);
    if(hit&&endpointKey(hit.userData.pin)!==endpointKey(source)) {
      callbacks.onConnect(source,hit.userData.pin);
      cancel();
    } else {
      pointer=null;
      preview.visible=false;
      invalidate();
    }
    return true;
  }
  function syncWires(wires) {
    activeWires=wires;
    const ids=new Set(wires.map(wire=>wire.id));
    for(const [id,item] of cables) {
      if(ids.has(id)) continue;
      scene.remove(item.mesh);disposeModel(item.mesh);cables.delete(id);
    }
    wires.forEach((wire,i)=>{
      if(cables.has(wire.id)) return;
      const color=wireColors[i%wireColors.length];
      const mesh=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.19,roughness:.36}));
      mesh.castShadow=true;
      scene.add(mesh);cables.set(wire.id,{mesh,color,coordinates:''});
    });
    invalidate();
  }
  function update(result) {
    for(const wire of activeWires) {
      const item=cables.get(wire.id);
      const a=dots.get(endpointKey(wire.from))?.getWorldPosition(new T.Vector3());
      const b=dots.get(endpointKey(wire.to))?.getWorldPosition(new T.Vector3());
      item.mesh.visible=!!a&&!!b;
      if(!a||!b) continue;
      const coordinates=[...a,...b].join(',');
      if(coordinates!==item.coordinates) {replaceTube(item.mesh,a,b,.035);item.coordinates=coordinates;}
      const state=result?.wireSignal?.[wire.id];
      const color=state?.fault?'#ff536c':item.color;
      item.mesh.material.color.set(color);
      item.mesh.material.emissive.set(color);
      item.mesh.material.emissiveIntensity=state?.fault ? 1.45 : state?.high ? .64 : .18;
    }
  }
  function leave() {
    if(pointer!==null) return;
    halo.visible=preview.visible=false;
    describe(null);
    invalidate();
  }
  function dispose() {
    for(const id of byPart.keys()) clearDots(id);
    geometry.dispose();
    dotMaterials.forEach(material=>material.dispose());
  }
  return {syncParts,setMode,syncWires,update,down,move,up,cancel,leave,dispose,removePart:clearDots,cancelPointer:event=>{if(pointer===event.pointerId)cancel();}};
}
function replaceTube(mesh,a,b,radius) {
  const lift=Math.min(.86,Math.max(.18,a.distanceTo(b)*.22));
  const curve=new T.CubicBezierCurve3(a,a.clone().add(new T.Vector3(0,0,lift)),b.clone().add(new T.Vector3(0,0,lift)),b);
  mesh.geometry.dispose();
  mesh.geometry=new T.TubeGeometry(curve,28,radius,7,false);
}
