import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { inputs, lcd, leds } from './circuit';
import { getDevice } from './components';

export const parts = [...leds, ...inputs, lcd];
export const docks = [
  ...leds.map((part, i) => ({ id: part.id, x: (i-2)*2.18, y: 3.18, w: 1.84, h: 1.42 })),
  { id:'start', x:-4.58, y:.83, w:1.88, h:1.57 },
  { id:'stop', x:-4.58, y:-1.18, w:1.88, h:1.57 },
  { id:'buzzer', x:4.63, y:.08, w:1.88, h:1.68 },
  { id:'lcd', x:0, y:-3.32, w:5, h:1.46 },
].map(dock => ({...dock, part: parts.find(part => part.id === dock.id)}));
export const parked = index => ({ x:(index-4)*1.19, y:-5.05 });

export const material = (color, metalness = .2, roughness = .45, options = {}) => new T.MeshStandardMaterial({color, metalness, roughness, ...options});
const gunmetal = material('#222a37', .65);
const black = material('#11151c', .35);
const steel = material('#a7b8c6', .8, .28);
const brass = material('#e6ba75', .72, .32);
const pcb = material('#0b5571', .42);
const solder = material('#778c94', .73);
for (const surface of [gunmetal,black,steel,brass,pcb,solder]) surface.userData.shared = true;

export function disposeModel(root) {
  const geometries = new Set(), materials = new Set();
  root.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    const surfaces = Array.isArray(object.material) ? object.material : [object.material];
    for (const surface of surfaces) if (surface && !surface.userData.shared) materials.add(surface);
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(surface => { surface.map?.dispose(); surface.dispose(); });
}

export function box(parent, size, xyz, surface, radius = .055) {
  const mesh = new T.Mesh(new RoundedBoxGeometry(...size, 2, radius), surface);
  mesh.position.set(...xyz);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function cylinder(parent, radius, depth, xyz, surface, bottomRadius = radius) {
  const mesh = new T.Mesh(new T.CylinderGeometry(radius,bottomRadius,depth,36),surface);
  mesh.rotation.x = Math.PI/2;
  mesh.position.set(...xyz);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
export function label(parent, w, h, x, y, z, painter, pixels = 130) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w*pixels);
  canvas.height = Math.ceil(h*pixels);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const mesh = new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({ map:texture, transparent:true, depthWrite:false, toneMapped:false }));
  mesh.position.set(x,y,z);
  mesh.renderOrder = 2;
  parent.add(mesh);
  function draw(fn) {
    const context = canvas.getContext('2d');
    context.clearRect(0,0,canvas.width,canvas.height);
    fn(context, canvas.width, canvas.height);
    texture.needsUpdate = true;
  }
  if (painter) draw(painter);
  return draw;
}
export function lettering(parent, text, w, x, y, z, options = {}) {
  label(parent,w,.32,x,y,z,(ctx,width,height) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = options.color ?? '#9aabb6';
    ctx.font = (options.bold ? 'bold ' : '') + '21px monospace';
    ctx.fillText(text,width/2,height/2,width-4);
  });
}
function screw(parent, x, y, z, radius = .095) {
  cylinder(parent,radius,.044,[x,y,z],steel);
  box(parent,[radius*1.5,.018,.007],[x,y,z+.025],black,.002).rotation.z = .55;
}
export function wire(parent, points, color, radius = .035) {
  const curve = new T.CatmullRomCurve3(points.map(point => new T.Vector3(...point)),false,'centripetal');
  const surface = material(color,.3,.36,{emissive:color, emissiveIntensity:.13});
  const tube = new T.Mesh(new T.TubeGeometry(curve,52,radius,7,false), surface);
  tube.castShadow = true;
  parent.add(tube);
  return { curve, surface };
}
export function buildBench(scene, editable = false) {
  const deck = new T.Group();
  scene.add(deck);
  box(deck,[12.1,10.55,.2],[0,-.68,-.18],material('#292a2a',.36,.67),.22);
  box(deck,[11.86,10.31,.055],[0,-.68,-.047],material('#303233',.38,.62),.16);
  label(deck,11.7,10.17,0,-.68,-.016,(ctx,w,h) => {
    ctx.strokeStyle = '#adb6aa23';
    ctx.lineWidth = 1;
    for (let x=16;x<w;x+=35) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,h); ctx.stroke(); }
    for (let y=16;y<h;y+=35) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(w,y); ctx.stroke(); }
    ctx.strokeStyle = '#7799ac36'; ctx.strokeRect(16,16,w-32,h-32);
  });
  for (const x of [-5.73,5.73]) for(const y of [-5.58,4.22]) screw(deck,x,y,.03,.12);
  if (editable) return;
  lettering(deck,'ARDUINO UNO R3  /  BIRTHDAY LIGHTS',7,0,4.23,.01,{color:'#abbccc',bold:true});
  lettering(deck,'PARTS TRAY   ·   DROP TO DISCONNECT',7,0,-4.49,.008);
  for (let i=0;i<parts.length;i++) {
    const pos = parked(i);
    box(deck,[1.02,.72,.065],[pos.x,pos.y,-.006],black,.08);
  }
  return label(deck,10,.38,0,-5.64,.02,null,148);
}

export function buildArduino(scene, invalidate) {
  const board = new T.Group();
  board.position.set(0,-.05,.36);
  scene.add(board);
  box(board,[5.04,3.38,.15],[.17,0,.045],pcb,.13);
  const map = new T.TextureLoader().load(import.meta.env.BASE_URL+'uno-r3.webp',invalidate);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const face = new T.Mesh(new T.PlaneGeometry(5.45,3.633),new T.MeshStandardMaterial({map,roughness:.69,metalness:.12,transparent:true,alphaTest:.1}));
  face.position.z = .124;
  face.receiveShadow = true;
  board.add(face);
  box(board,[1.04,.84,.42],[-2.11,.72,.27],steel,.08);
  box(board,[.045,.51,.20],[-2.645,.72,.28],black,.02);
  box(board,[.83,.62,.38],[-1.97,-1.105,.26],black,.07);
  cylinder(board,.148,.035,[-1.78,1.54,.21],material('#a82e3d'));
  box(board,[2.57,.68,.19],[1.05,-.44,.25],black,.04);
  for(let i=0;i<13;i++) for(const y of [-.82,-.06]) box(board,[.075,.15,.057],[-.10+i*.193,y,.178],solder,.009);
  for(const [x,y,w] of [[.95,1.62,3.39],[.27,-1.46,1.53],[1.85,-1.46,1.25]]) {
    box(board,[w,.21,.1],[x,y,.180],black,.02);
    const count = Math.round(w/.17);
    for(let i=0;i<count;i++) box(board,[.075,.084,.012],[x-w/2+(i+.5)*w/count,y,.237],brass,.005);
  }
  for (const [x,y] of [[-1.23,1.59],[2.43,.6],[2.46,-.98],[-1.29,-1.48]]) screw(board,x,y,.14,.12);
  const power = material('#aeee75',.1,.3,{emissive:'#81ff43',emissiveIntensity:1.6});
  box(board,[.14,.09,.032],[2.14,.55,.17],power,.012);
  return board;
}
export function buildDock(scene, dock) {
  const group = new T.Group();
  group.position.set(dock.x,dock.y,0);
  scene.add(group);
  const surface = material('#2b3c4b',.5,.49,{emissive:'#56c6ef',emissiveIntensity:.1});
  box(group,[dock.w,dock.h,.105],[0,0,.055],surface,.11);
  box(group,[dock.w-.11,dock.h-.11,.055],[0,0,.115],black,.10);
  for(const x of [-1,1]) for(const y of [-1,1]) screw(group,x*(dock.w/2-.15),y*(dock.h/2-.15),.15,.047);
  lettering(group,dock.part.pin,dock.w,0,-dock.h/2+.19,.156,{color:'#a0c6da',bold:true});
  return surface;
}
export function addHit(group, id, size, z) {
  const hit = new T.Mesh(new T.BoxGeometry(...size),new T.MeshBasicMaterial({visible:false}));
  hit.position.z = z;
  hit.userData.partId = id;
  group.add(hit);
  return hit;
}

export function buildPart(scene, part, standalone = false) {
  const group = new T.Group();
  group.userData.part = part;
  scene.add(group);
  const color = material(part.color,.23,.23,{emissive:part.color,emissiveIntensity:.08});
  const button = part.id === 'start' || part.id === 'stop';
  let display;
  if (part.id.startsWith('led')) {
    box(group,[1.05,.85,.095],[0,0,.055],gunmetal,.1);
    for (const x of [-.11,.11]) cylinder(group,.035,.34,[x,0,.23],brass);
    cylinder(group,.245,.08,[0,0,.41],color);
    cylinder(group,.199,.30,[0,0,.57],color);
    const dome = new T.Mesh(new T.SphereGeometry(.199,32,16,0,Math.PI*2,0,Math.PI/2),color);
    dome.rotation.x = Math.PI/2;
    dome.position.z = .72;
    dome.castShadow = true;
    group.add(dome);
    if(!standalone) {
      box(group,[.32,.111,.078],[.31,.22,.14],material('#b99063',.25),.035);
      for(const [x,c] of [[.22,'#c45131'],[.30,'#c45131'],[.39,'#221616']]) box(group,[.024,.116,.082],[x,.22,.14],material(c),.005);
    }
    lettering(group,part.name.split(' ')[0].toUpperCase(),1.05,0,.30,.106);
  } else if (button) {
    box(group,[1.12,1.00,.14],[0,0,.08],steel,.1);
    for(const x of [-.43,.43]) for(const y of [-.36,.36]) screw(group,x,y,.167,.068);
    cylinder(group,.365,.16,[0,0,.205],black);
    cylinder(group,.29,.16,[0,0,.32],color,.31);
    if(!standalone) {
      box(group,[.083,.21,.075],[.475,0,.184],material('#b99063',.25),.025);
      for (const [y,c] of [[-.059,'#775038'],[0,'#171819'],[.059,'#f07b35']]) {
        box(group,[.087,.017,.079],[.475,y,.184],material(c),.004);
      }
    }
    lettering(group,part.id.toUpperCase(),.55,0,0,.405,{color:'#19232b',bold:true});
  } else if (part.id === 'buzzer') {
    box(group,[1.21,1.03,.11],[0,0,.07],gunmetal,.1);
    cylinder(group,.415,.37,[0,0,.255],black);
    cylinder(group,.382,.018,[0,0,.45],gunmetal);
    cylinder(group,.086,.019,[0,0,.464],material('#05060a'));
    for(const x of [-.44,.44]) screw(group,x,.35,.138,.07);
  } else {
    box(group,[4.23,1.04,.11],[0,0,.075],material('#175e45',.41),.075);
    box(group,[3.74,.87,.17],[0,0,.195],black,.086);
    box(group,[3.45,.67,.025],[0,0,.287],material('#8baa48',.14,.28),.045);
    for(const x of [-1.94,1.94]) for(const y of [-.36,.36]) screw(group,x,y,.147,.064);
    display = label(group,3.35,.63,0,0,.302,null,205);
  }
  const hit = addHit(group,part.id,[part.id === 'lcd' ? 4.3 : 1.28,1.15,1],.44);
  return { group, color, hit, display };
}

export function buildLibraryPart(scene, part, id, invalidate) {
  let group, hit, color, display, actuator, indicator;
  const kind = getDevice(part.id).kind;
  if(kind==='modulino'||kind==='levelShifter') return buildModularHardware(scene,part,id);
  if(kind==='board'&&part.id!=='uno') return buildDigitalBoard(scene,part,id);
  if (part.id === 'uno') {
    group = buildArduino(scene,invalidate);
    hit = addHit(group,id,[5.48,3.6,.6],.27);
  } else if (['resistor','diode','capacitor'].includes(kind)) {
    group = new T.Group();
    scene.add(group);
    box(group,[1.42,.055,.055],[0,0,.12],steel,.02);
    box(group,[.74,.27,.24],[0,0,.13],material(kind==='capacitor'?'#326d9c':kind==='diode'?'#a55d49':'#d5ab7e'),.1);
    const bands = part.id === 'resistor220' ? ['#b84230','#b84230','#603f2e','#c4a34e'] : ['#74442d','#20202a','#de7235','#c4a34e'];
    bands.forEach((color,i) => box(group,[.039,.274,.244],[-.23+i*.14,0,.13],material(color),.014));
    hit = addHit(group,id,[1.46,.48,.35],.16);
  } else if (part.id === 'breadboard') {
    group = new T.Group();
    scene.add(group);
    box(group,[4.25,2.25,.20],[0,0,.11],material('#d0dbe2',.05,.55),.075);
    label(group,4.12,2.13,0,0,.213,(ctx,w,h)=>{
      ctx.fillStyle='#8b9aa5'; ctx.fillRect(15,h/2-4,w-30,8);
      for(const y of [.11,.17,.29,.36,.41,.59,.64,.71,.83,.89]) for(let i=0;i<26;i++) {
        ctx.fillStyle='#4c5a67'; ctx.fillRect(23+i*(w-46)/25,h*y,4,4);
      }
      ctx.fillStyle='#e06c65'; ctx.fillRect(15,h*.065,w-30,2);
      ctx.fillStyle='#5284c4'; ctx.fillRect(15,h*.94,w-30,2);
    });
    hit = addHit(group,id,[4.25,2.25,.35],.16);
  } else if (part.id === 'jumper') {
    group = new T.Group();
    scene.add(group);
    wire(group,[[-1.08,-.15,.15],[-.53,-.29,.28],[.32,.30,.33],[1.08,.15,.15]],part.color,.065);
    for(const x of [-1.08,1.08]) {
      box(group,[.24,.17,.15],[x,x>0?.15:-.15,.14],black,.022);
      box(group,[.2,.05,.05],[x+Math.sign(x)*.16,x>0?.15:-.15,.14],brass,.012);
    }
    hit = addHit(group,id,[2.5,.72,.45],.20);
  } else if (['led','rgb','buzzer','button','switch','i2c'].includes(kind)) {
    const base = kind==='rgb'?'led0':kind==='buzzer'?'buzzer':kind==='button'||kind==='switch'?'start':kind==='i2c'?'lcd':part.id;
    const item = buildPart(scene,{...part,id:part.id==='stop'?'stop':base},true);
    if (item.display) item.display((ctx,w,h)=>{ctx.fillStyle='#8eaf57';ctx.fillRect(0,0,w,h);});
    group = item.group;
    hit = item.hit;
    hit.userData.partId = id;
    color=item.color; display=item.display;
  } else {
    group=new T.Group();
    scene.add(group);
    box(group,[1.25,.98,.12],[0,0,.068],material('#1e5368'),.07);
    for(const x of [-.52,.52]) for(const y of [-.36,.36]) screw(group,x,y,.14,.046);
    if(kind==='servo'||kind==='motor'||kind==='pwm') {
      cylinder(group,.32,.31,[0,0,.26],kind==='pwm'?material('#4285c2'):steel);
      actuator=box(group,[.63,.10,.07],[0,0,.44],steel,.03);
    } else if(kind==='ultrasonic') {
      for(const x of [-.29,.29]) {
        cylinder(group,.22,.23,[x,.08,.25],steel);
        cylinder(group,.157,.019,[x,.08,.38],black);
      }
    } else if(kind==='joystick'||kind==='pot') {
      cylinder(group,.30,.24,[0,.035,.25],gunmetal);
      cylinder(group,.18,.14,[0,.035,.42],steel);
    } else {
      box(group,[.66,.48,.21],[0,.065,.23],material(part.color,.24),.054);
    }
    const lamp=material('#6cffa4',.1,.35,{emissive:'#42ff82',emissiveIntensity:0});
    indicator=cylinder(group,.039,.019,[.4,-.21,.18],lamp);
    lettering(group,part.name.toUpperCase(),1.16,0,-.30,.132);
    hit=addHit(group,id,[1.3,1,.65],.27);
  }
  return {group,hit,color,display,actuator,indicator};
}

function chip(parent,width,height,x,y) {
  box(parent,[width,height,.12],[x,y,.19],black,.027);
  for(const sign of [-1,1]) for(let i=0;i<8;i++) {
    box(parent,[.031,.12,.026],[x+(i-3.5)*width/8,y+sign*(height/2+.045),.126],solder,.004);
  }
}
function hardwareLamp(group,x,y,z,color,radius=.055) {
  const surface=material(color,.07,.32,{emissive:color,emissiveIntensity:0});
  return cylinder(group,radius,.031,[x,y,z],surface);
}
function contactPads(group,pins,height=.16) {
  for(const {x,y} of pins) box(group,[.094,.092,.022],[x,y,height],brass,.013);
}
function buildDigitalBoard(scene,part,id) {
  const group=new T.Group();
  scene.add(group);
  const nano=part.id==='arduinoNano';
  const wifi=part.id==='unoR4Wifi';
  const size=nano?[3.64,1.56]:[5.12,3.52];
  box(group,[...size,.13],[0,0,.055],material(nano?'#105780':'#0e5071',.34),.10);
  box(group,nano?[.45,.60,.25]:[.60,.70,.29],[-size[0]/2+.12,.05,.22],steel,.063);
  box(group,[.034,nano?.37:.53,.083],[-size[0]/2-.14,.05,.24],black,.016);
  const pins=getDevice(part.id).pins;
  const bands=nano?[-.64,.64]:[-1.46,1.62];
  for(const y of bands) {
    const side=pins.filter(pin=>pin.y===y);
    const xs=side.map(pin=>pin.x);
    box(group,[Math.max(...xs)-Math.min(...xs)+.20,.21,.11],[(Math.min(...xs)+Math.max(...xs))/2,y,.18],black,.025);
  }
  contactPads(group,pins,nano?.212:.255);
  if(nano) {
    chip(group,.49,.47,-.32,.04);
    box(group,[.25,.23,.10],[.6,.15,.17],gunmetal,.03);
    lettering(group,'NANO',1.08,.72,-.26,.133,{bold:true,color:'#d7ebe9'});
  } else {
    for(const x of [-2.24,2.29]) for(const y of [-1.16,1.24]) screw(group,x,y,.14,.073);
    box(group,[.69,.62,.36],[-2.25,-.93,.27],black,.066);
    chip(group,.66,.67,-.44,.12);
    lettering(group,wifi?'UNO R4 WiFi':'UNO R4 MINIMA',2.16,.70,-1.08,.135,{bold:true,color:'#d7eeed'});
    if(wifi) {
      box(group,[.84,.68,.19],[1.65,-.48,.25],steel,.038);
      box(group,[.25,.89,.12],[2.43,.04,.17],material('#e1ddd1',.04),.037);
      contactPads(group,pins.filter(pin=>pin.id.startsWith('Q_')),.25);
      box(group,[1.6,1.12,.07],[.82,.64,.16],black,.036);
      const matrixSurface=material('#742b30',.10,.35);
      for(let row=0;row<8;row++) for(let col=0;col<12;col++) {
        box(group,[.046,.046,.024],[.15+col*.122,.22+row*.122,.208],matrixSurface,.004);
      }
    }
  }
  hardwareLamp(group,-.85,nano?.37:.79,.14,'#aaff68');
  const indicator=hardwareLamp(group,nano?1.32:-.73,nano?-.34:.66,.14,'#ffc353');
  return {group,hit:addHit(group,id,[size[0]+.18,size[1],.57],.24),indicator};
}
function buildModularHardware(scene,part,id) {
  const group=new T.Group();
  scene.add(group);
  const adapter=part.id==='i2cLevelShifter';
  const width=adapter?1.39:1.83;
  const pins=getDevice(part.id).pins;
  box(group,[width,1.46,.11],[0,0,.065],material(adapter?'#174475':'#126477',.30),.105);
  for(const x of [-width/2+.12,width/2-.12]) {
    screw(group,x,.54,.13,.055);
    if(!adapter) box(group,[.19,.83,.11],[Math.sign(x)*.77,0,.15],material('#dfded6',.05),.031);
  }
  contactPads(group,pins,.216);
  const lights=[];
  let actuator;
  if(part.module==='pixels') {
    for(let i=0;i<8;i++) lights.push(hardwareLamp(group,(i%4-1.5)*.252,.20-.36*Math.floor(i/4),.18,'#eff3ff',.075));
  } else if(part.module==='buttons') {
    for(let i=0;i<3;i++) {
      const x=(i-1)*.37;
      box(group,[.27,.30,.10],[x,.03,.17],steel,.041);
      cylinder(group,.087,.11,[x,.03,.265],black);
      lights.push(hardwareLamp(group,x,.34,.15,'#ffcc56',.041));
    }
  } else if(part.module==='knob') {
    cylinder(group,.28,.18,[0,.06,.22],steel);
    actuator=box(group,[.22,.047,.024],[0,.06,.324],black,.013);
  } else if(part.module==='buzzer') {
    cylinder(group,.28,.18,[0,.06,.22],black);
    cylinder(group,.035,.015,[0,.06,.318],material('#070809'));
  } else {
    chip(group,adapter?.43:.57,.39,0,.05);
    if(part.module==='distance') for(const x of [-.15,.15]) box(group,[.12,.17,.03],[x,.05,.273],steel,.017);
    if(part.module==='light') box(group,[.18,.18,.032],[0,.05,.273],material('#b0cc9f',.20),.03);
    if(part.module==='movement') actuator=box(group,[.25,.05,.03],[0,.05,.273],steel,.01);
  }
  lettering(group,adapter?'I²C LEVEL SHIFT':part.name.replace('Modulino ','').toUpperCase(),1.2,0,-.51,.13,{bold:true,color:'#deeee6'});
  const indicator=hardwareLamp(group,.48,-.39,.14,'#80ff9e',.032);
  return {group,hit:addHit(group,id,[width,1.46,.48],.20),lights,actuator,indicator};
}
