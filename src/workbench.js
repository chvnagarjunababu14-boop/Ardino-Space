import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { addHit, buildArduino, buildBench, buildDock, buildLibraryPart, buildPart, disposeModel, docks, material, parked, parts, wire } from './model';
import { catalogById } from './library';
import { createWiring } from './wiring';
import { formatTime } from './simulation';

const pins = [[1.63,1.56],[1.27,1.56],[1.08,1.56],[.43,1.56],[.22,1.56],[1.80,1.56],[1.45,1.56],[.60,1.56],[2.05,-1.51]];
const initialSlots = Object.fromEntries(parts.map(part => [part.id,part.id]));

function inspect(slots) {
  const problems = [];
  for (const part of parts) {
    const location = slots[part.id];
    if (part.id === location) continue;
    const current = docks.find(dock => dock.id === location);
    problems.push(current
      ? part.name + ' on ' + current.part.pin + '. Move to ' + part.pin + '.'
      : part.name + ' disconnected. Reconnect to ' + part.pin + '.');
  }
  return problems;
}

export function createWorkbench(canvas, callbacks) {
  const editable = callbacks.editable;
  let dirty = true;
  const invalidate = () => { dirty = true; };
  const scene = new T.Scene();
  scene.background = new T.Color('#111215');
  scene.fog = new T.FogExp2('#111215',.012);
  const renderer = new T.WebGLRenderer({canvas,antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,1.6));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;

  const camera = new T.PerspectiveCamera(38,1,.1,140);
  camera.up.set(0,0,1);
  const controls = new OrbitControls(camera,canvas);
  controls.target.set(0,-.53,0);
  controls.enableDamping = true;
  controls.dampingFactor = .09;
  controls.minDistance = 5;
  controls.maxDistance = 58;
  controls.maxPolarAngle = Math.PI*.485;
  controls.rotateSpeed = .7;
  controls.zoomSpeed = .85;
  controls.mouseButtons = { LEFT:T.MOUSE.ROTATE, MIDDLE:T.MOUSE.DOLLY, RIGHT:T.MOUSE.PAN };
  controls.addEventListener('change',invalidate);

  const overhead = new T.DirectionalLight('#f4f1e5',3.5);
  overhead.position.set(-2,4,12);
  overhead.castShadow = true;
  overhead.shadow.mapSize.set(1536,1536);
  Object.assign(overhead.shadow.camera,{ left:-8,right:8,top:8,bottom:-8,near:.5,far:26 });
  overhead.shadow.normalBias = .035;
  overhead.shadow.bias = -.00012;
  const teal = new T.DirectionalLight('#adf0f0',1.25);
  teal.position.set(-7,-4,5);
  const violet = new T.DirectionalLight('#b4c0dc',1.28);
  violet.position.set(7,5,4);
  scene.add(overhead,teal,violet,new T.HemisphereLight('#eeeeeb','#44474c',1.12));
  const ground = new T.Mesh(new T.PlaneGeometry(175,175),material('#131417',.28,.86));
  ground.position.z = -.49;
  ground.receiveShadow = true;
  scene.add(ground);
  const grid = new T.GridHelper(175,350,'#444647','#303236');
  grid.rotation.x = Math.PI/2;
  grid.position.z = -.482;
  grid.material.transparent = true;
  grid.material.opacity = .46;
  scene.add(grid);

  const drawStatus = buildBench(scene,editable);
  const board = editable ? null : buildArduino(scene,invalidate);
  const boardHit = board && addHit(board,'uno',[5.4,3.62,.7],.24);
  const mounted = new Map(editable ? [] : parts.map(part => [part.id,buildPart(scene,part)]));
  const sockets = new Map(editable ? [] : docks.map(dock => [dock.id,buildDock(scene,dock)]));
  const cables = (editable ? [] : docks).map((dock,i) => {
    const [x,y] = pins[i];
    let points;
    if (i<5) {
      points = [[x,y,.62],[x+(i-2)*.15,1.99+(4-i)*.11,.43],[dock.x,2.29,.24],[dock.x,2.59,.19]];
    } else if (i<7) {
      const lane = i === 5 ? 2.02 : 2.30;
      points = [[x,y,.62],[x-.14,lane,.43],[-3.12,lane,.22],[-3.17,dock.y,.21],[dock.x+.73,dock.y,.19]];
    } else if (i===7) {
      points = [[x,y,.62],[x,1.97,.49],[3.12,1.79,.29],[3.45,dock.y,.21],[dock.x-.75,dock.y,.19]];
    } else {
      points = [[x,y,.62],[2.22,-2.02,.28],[1.48,-2.46,.24],[1.48,-2.85,.17]];
      wire(scene,[[2.24,y,.62],[2.46,-2.11,.28],[1.72,-2.46,.24],[1.72,-2.85,.17]],'#498fbe',.032);
    }
    const item = wire(scene,points,dock.part.color);
    const pulse = new T.Mesh(new T.SphereGeometry(.065,10,8),new T.MeshBasicMaterial({color:dock.part.color}));
    scene.add(pulse);
    return {...item,pulse,dock};
  });

  let slots = {...initialSlots};
  let faults = [];
  let selected = null;
  let drag = null;
  let hovered = null;
  let frame = 0;
  let stopped = false;
  let lastStatus = '';
  let lastLCD = '';
  let lastState = null;
  let cameraMove = null;
  let inspected = null;
  let catalogFocus = null;
  const ray = new T.Raycaster();
  const ndc = new T.Vector2();
  const floor = new T.Plane(new T.Vector3(0,0,1),-.25);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const floorPoint = new T.Vector3();
  const indicator = new T.Box3Helper(new T.Box3(),0x87dfed);
  indicator.visible = false;
  scene.add(indicator);
  const wiring = editable ? createWiring(scene,mounted,callbacks,invalidate) : null;
  let customFrame = null;
  let previousFrame = null;
  function pick() {
    const hits = Array.from(mounted.values(),part => part.hit);
    if (boardHit) hits.push(boardHit);
    return ray.intersectObjects(hits,false)[0]?.object.userData.partId;
  }
  function inspectPart(id,event) {
    if (id === inspected && event?.pointerType !== 'touch') return;
    inspected = id;
    const type = mounted.get(id)?.type ?? id;
    callbacks.onInspect?.(id ? {
      id, type, slot: editable || id === 'uno' ? undefined : docks.find(dock=>dock.id===slots[id])?.part.pin ?? 'Disconnected',
      x:event.clientX,y:event.clientY,
    } : null);
    invalidate();
  }
  function syncParts(items) {
    if (!editable) return;
    const ids = new Set(items.map(item=>item.id));
    for (const [id,mesh] of mounted) {
      if (ids.has(id)) continue;
      wiring.removePart(id);
      scene.remove(mesh.group);
      disposeModel(mesh.group);
      mounted.delete(id);
      if (id === selected) selected = null;
      if (id === inspected) inspectPart(null);
    }
    for (const item of items) {
      if (!catalogById[item.type]) continue;
      if (!mounted.has(item.id)) {
        mounted.set(item.id,{...buildLibraryPart(scene,catalogById[item.type],item.id,invalidate),type:item.type});
      }
      if (drag?.id === item.id) continue;
      const mesh = mounted.get(item.id);
      mesh.group.position.set(item.x,item.y,.10);
      mesh.group.rotation.z = item.rotation ?? 0;
    }
    scene.updateMatrixWorld(true);
    wiring.syncParts(items);
    invalidate();
  }
  function getPoint(event) {
    const bounds = canvas.getBoundingClientRect();
    ndc.set((event.clientX-bounds.left)/bounds.width*2-1,-(event.clientY-bounds.top)/bounds.height*2+1);
    ray.setFromCamera(ndc,camera);
    return ray.ray.intersectPlane(floor,floorPoint);
  }
  function dockAt(x,y) {
    return docks.find(dock => Math.abs(x-dock.x)<dock.w/2+.17 && Math.abs(y-dock.y)<dock.h/2+.18);
  }
  function setSlot(id, destination) {
    const previous = slots[id];
    if (previous === destination) return;
    if (destination) {
      const occupant = parts.find(part => slots[part.id] === destination);
      if (occupant) slots[occupant.id] = previous;
    }
    slots[id] = destination;
    faults = inspect(slots);
    callbacks.onWiring(faults);
    invalidate();
  }
  function placeParts() {
    if (editable) return;
    parts.forEach((part,i) => {
      const item = mounted.get(part.id);
      if (drag?.id === part.id) return;
      const dock = docks.find(entry => slots[part.id] === entry.id);
      const pos = dock ?? parked(i);
      const scale = dock ? (part.id === 'lcd' && dock.id !== 'lcd' ? .37 : 1) : (part.id === 'lcd' ? .225 : .64);
      item.group.position.set(pos.x,pos.y+(dock ? .095 : 0),dock ? .16 : .043);
      item.group.scale.setScalar(scale);
    });
    invalidate();
  }
  placeParts();

  function pointerDown(event) {
    if (event.button !== 0 || drag) return;
    cameraMove = null;
    const point = getPoint(event);
    if(wiring?.down(event,ray)) {
      event.stopImmediatePropagation();
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      inspectPart(null);
      return;
    }
    const id = pick();
    if (!id || !point) {
      selected = null;
      callbacks.onSelect?.(null);
      inspectPart(null);
      invalidate();
      return;
    }
    inspectPart(id,event);
    if (boardHit && id === 'uno') return;
    event.stopImmediatePropagation();
    event.preventDefault();
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(event.pointerId);
    selected = id;
    callbacks.onSelect?.(editable ? id : null);
    const position = mounted.get(selected).group.position;
    drag = { id:selected, pointer:event.pointerId, x:event.clientX, y:event.clientY, dx:position.x-point.x, dy:position.y-point.y, moved:false };
    canvas.classList.add('holding');
  }
  function pointerMove(event) {
    const point = getPoint(event);
    if(wiring?.move(event,ray,point)) {event.stopImmediatePropagation();return;}
    if (!drag) {
      const id = pick();
      canvas.classList.toggle('over-part',!!id && !(boardHit && id === 'uno'));
      if (event.buttons === 0) inspectPart(id,event);
      return;
    }
    if (drag.pointer !== event.pointerId) return;
    event.stopImmediatePropagation();
    if (!point || (!drag.moved && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<5)) return;
    drag.moved = true;
    inspectPart(null);
    const item = mounted.get(drag.id);
    item.group.position.set(point.x+drag.dx,point.y+drag.dy,.41);
    if (!editable) hovered = dockAt(item.group.position.x,item.group.position.y)?.id ?? null;
    invalidate();
  }
  function finishDrag(event, cancel = false) {
    if (!drag || drag.pointer !== event.pointerId) return;
    event.stopImmediatePropagation();
    const {id,moved} = drag;
    drag = null;
    if (editable && moved) {
      const {x,y} = mounted.get(id).group.position;
      if (cancel) syncParts(callbacks.getParts());
      else callbacks.onMove(id,Math.round(T.MathUtils.clamp(x,-5.42,5.42)*20)/20,Math.round(T.MathUtils.clamp(y,-5.22,3.95)*20)/20);
    } else if (!cancel && moved) setSlot(id,hovered);
    hovered = null;
    canvas.classList.remove('holding');
    placeParts();
    if (!editable && !cancel && !moved && slots[id] === id) {
      if (id === 'start') callbacks.start();
      if (id === 'stop') callbacks.stop();
    }
    if (editable && !cancel && !moved) callbacks.onPartPress?.(id);
  }
  const pointerUp = event => {
    if(wiring) {
      getPoint(event);
      if(wiring.up(event,ray)) {event.stopImmediatePropagation();return;}
    }
    finishDrag(event);
  };
  const pointerCancel = event => {wiring?.cancelPointer(event);finishDrag(event,true);};
  const pointerLeave = event => { wiring?.leave(); if (!drag && event.pointerType !== 'touch') inspectPart(null); };
  function keydown(event) {
    if ((event.key === 'Delete' || event.key === 'Backspace') && selected) {
      event.preventDefault();
      if (editable) callbacks.onRemove(selected);
      else { setSlot(selected,null); placeParts(); }
    }
    if (!editable && event.key.toLowerCase() === 'r' && !drag) {
      slots = {...initialSlots};
      faults = [];
      callbacks.onWiring(faults);
      placeParts();
    }
  }
  canvas.addEventListener('pointerdown',pointerDown,true);
  canvas.addEventListener('pointermove',pointerMove,true);
  canvas.addEventListener('pointerup',pointerUp,true);
  canvas.addEventListener('pointercancel',pointerCancel,true);
  canvas.addEventListener('lostpointercapture',pointerCancel,true);
  canvas.addEventListener('pointerleave',pointerLeave);
  canvas.addEventListener('keydown',keydown);

  function fitPosition(preset = 'orbit') {
    const mobile = camera.aspect < .79;
    const distance = Math.max(preset === 'close' ? 11.6 : 18.65, (preset === 'close' ? 12.8 : 20.9) / camera.aspect);
    const target = new T.Vector3(0,preset === 'close' ? -.25 : mobile ? -.67 : -1.08,0);
    const direction = preset === 'top' ? new T.Vector3(0,-.001,1) : new T.Vector3(mobile ? .018 : .055,-.47,1);
    return {target,position:target.clone().addScaledVector(direction.normalize(),distance)};
  }
  function setView(preset) {
    const {target,position} = fitPosition(preset);
    inspectPart(null);
    if (reduced.matches) {
      camera.position.copy(position);
      controls.target.copy(target);
    } else cameraMove = { begin:performance.now(), from:camera.position.clone(), to:position, start:controls.target.clone(), target };
    invalidate();
  }

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const wasMobile = camera.aspect < .79;
    camera.aspect = width/height;
    camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
    const isMobile = camera.aspect < .79;
    if (frame === 0 || wasMobile !== isMobile) {
      const {target,position} = fitPosition();
      controls.maxDistance = Math.max(62,position.length()*1.3);
      controls.target.copy(target);
      camera.position.copy(position);
      controls.update();
    }
    invalidate();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  if (editable) syncParts(callbacks.getParts());

  function loop(now) {
    if (stopped) return;
    frame = requestAnimationFrame(loop);
    if (cameraMove) {
      const progress = Math.min(1,Math.max(0,(now-cameraMove.begin)/460));
      const eased = 1-(1-progress)**3;
      camera.position.lerpVectors(cameraMove.from,cameraMove.to,eased);
      controls.target.lerpVectors(cameraMove.start,cameraMove.target,eased);
      if (progress === 1) cameraMove = null;
      invalidate();
    }
    controls.update();
    if (editable) {
      if (dirty) {
        dirty = false;
        scene.updateMatrixWorld(true);
        wiring.update(customFrame?.result);
        if(customFrame!==previousFrame) {
          updateCustomDevices();
          previousFrame=customFrame;
        }
        updateIndicator();
        renderer.render(scene,camera);
      }
      return;
    }
    const {state,duration} = callbacks.read();
    const problem = faults.length ? faults[Math.floor(now/2600)%faults.length] : '';
    const status = problem || (state.phase === 'countdown' ? 'COUNTDOWN  /  ' + formatTime(state.remaining) : state.phase === 'birthday' ? 'MELODY LOOP  /  ACTIVE' : 'CIRCUIT READY  /  ' + formatTime(duration));
    if (!dirty && lastState === state && lastStatus === status && state.phase === 'idle') return;
    dirty = false;
    lastState = state;
    if (lastStatus !== status) {
      lastStatus = status;
      drawStatus((ctx,w,h) => {
        ctx.font = 'bold 26px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = problem ? '#ff8590' : '#a7eac4';
        ctx.fillText(status.toUpperCase(),w/2,h/2,w-10);
      });
    }
    const lines = slots.lcd !== 'lcd' ? ['', ''] : faults.length ? ['WIRING ERROR','CHECK CONNECTION'] : state.phase === 'birthday' ? ['HAPPY BIRTHDAY',''] : state.phase === 'countdown' ? ['Countdown','Time: ' + formatTime(state.remaining) + 's'] : ['Birthday Lights','Press Start'];
    const lcdText = lines.join('|');
    if (lcdText !== lastLCD) {
      lastLCD = lcdText;
      mounted.get('lcd').display((ctx,w,h) => {
        ctx.fillStyle = lcdText === '|' ? '#293527' : '#c8f177';
        ctx.fillRect(0,0,w,h);
        if (lcdText === '|') return;
        ctx.fillStyle = '#698a4927';
        for(let y=0;y<h;y+=4) ctx.fillRect(0,y,w,1);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#243614';
        ctx.font = 'bold 37px monospace';
        ctx.fillText(lines[0],w/2,lines[1] ? h*.29 : h*.5);
        if (lines[1]) ctx.fillText(lines[1],w/2,h*.73);
      });
    }
    const occupants = new Set(Object.values(slots));
    cables.forEach(({dock,curve,surface,pulse},i) => {
      const correct = slots[dock.id] === dock.id;
      const active = correct && (i<5 ? state.led === i : dock.id === 'buzzer' ? state.buzzer : dock.id === 'lcd' ? state.phase !== 'idle' : dock.id === 'start' && state.phase === 'countdown');
      surface.emissiveIntensity = active ? 1.6 : .16;
      pulse.visible = active;
      if (active) curve.getPointAt(reduced.matches ? .65 : (now*.0025+i*.17)%1,pulse.position);
      const socket = sockets.get(dock.id);
      socket.emissive.set(hovered === dock.id ? '#83eeff' : correct ? dock.part.color : '#ff415d');
      socket.emissiveIntensity = hovered === dock.id ? .72 : correct ? (active ? .48 : .12) : occupants.has(dock.id) ? .39 : .24;
      mounted.get(dock.id).color.emissiveIntensity = active ? 1.8 : .07;
    });
    updateIndicator();
    renderer.render(scene,camera);
  }
  frame = requestAnimationFrame(loop);

  function updateIndicator() {
    const id = inspected ?? catalogFocus ?? (editable ? selected : null);
    const group = id === 'uno' ? board : mounted.get(id)?.group;
    indicator.visible = !!group && !drag;
    if (indicator.visible) indicator.box.setFromObject(group).expandByScalar(.06);
  }
  function highlight(type) {
    catalogFocus = editable ? [...mounted].find(([,item])=>item.type===type)?.[0] : type;
    invalidate();
  }
  function select(id) {
    selected = id;
    invalidate();
  }
  function updateCustomDevices() {
    for(const [id,mesh] of mounted) {
      const output=customFrame?.result?.powered?.[id];
      const tint=output?.channel==='G'?'#42ff69':output?.channel==='B'?'#56b2ff':output?.channel==='R'?'#ff4f58':catalogById[mesh.type].color;
      if(mesh.color) {
        mesh.color.emissive.set(tint);
        mesh.color.emissiveIntensity=output?.level ? .4+output.level*2.15 : .07;
      }
      if(mesh.indicator) mesh.indicator.material.emissiveIntensity=output?.level ? .7+output.level : 0;
      if(mesh.actuator) mesh.actuator.rotation.z=output?.angle??(output?.level??0)*1.7;
      mesh.lights?.forEach((light,index)=>{
        const color=output?.lights?.[index];
        light.material.emissive.set(color??'#111218');
        light.material.emissiveIntensity=color?2.3:0;
        light.material.color.set(color??'#e5e3d8');
      });
      if(mesh.display) mesh.display((ctx,w,h)=>{
        ctx.fillStyle=output?.display?'#c5ec76':'#526f39';
        ctx.fillRect(0,0,w,h);
        if(!output?.display) return;
        ctx.font='bold 34px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#253610';
        ctx.fillText(customFrame?.line??'Circuit online',w/2,h/2,w-18);
      });
    }
  }
  function dispose() {
    stopped = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    controls.removeEventListener('change',invalidate);
    controls.dispose();
    canvas.removeEventListener('pointerdown',pointerDown,true);
    canvas.removeEventListener('pointermove',pointerMove,true);
    canvas.removeEventListener('pointerup',pointerUp,true);
    canvas.removeEventListener('pointercancel',pointerCancel,true);
    canvas.removeEventListener('lostpointercapture',pointerCancel,true);
    canvas.removeEventListener('pointerleave',pointerLeave);
    canvas.removeEventListener('keydown',keydown);
    wiring?.dispose();
    disposeModel(scene);
    renderer.dispose();
  }
  return {
    dispose,setView,syncParts,highlight,select,
    setWireMode:value=>wiring?.setMode(value),
    syncWires:wires=>wiring?.syncWires(wires),
    renderCircuit:frame=>{customFrame=frame;invalidate();},
  };
}
