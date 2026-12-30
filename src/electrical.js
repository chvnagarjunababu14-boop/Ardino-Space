import { analogPins, digitalPins, endpointKey, getDevice, pwmPins } from './components';
import { catalogById } from './library';
import { evaluateI2C } from './i2c';
import { qwiicOutPins, qwiicPins } from './official-parts';

export const defaultProgram = { mode:'blink', pin:'D13' };
export const birthdayOutputs = ['D3','D5','D6','D9','D10'];

function solveVoltages(nodes, sources, elements) {
  const unknown = [...nodes].filter(node=>!sources.has(node));
  const index = new Map(unknown.map((node,i)=>[node,i]));
  const matrix = unknown.map((_,i)=>{
    const row=new Float64Array(unknown.length+1);
    row[i]=1e-9;
    return row;
  });
  for (const {a,b,ohms,drop=0} of elements) {
    if (a===b) continue;
    const g=1/ohms, ia=index.get(a), ib=index.get(b);
    if (ia!==undefined) {
      matrix[ia][ia]+=g;
      if (ib!==undefined) matrix[ia][ib]-=g;
      matrix[ia][unknown.length]+=g*(drop+(sources.get(b)??0));
    }
    if (ib!==undefined) {
      matrix[ib][ib]+=g;
      if (ia!==undefined) matrix[ib][ia]-=g;
      matrix[ib][unknown.length]+=g*((sources.get(a)??0)-drop);
    }
  }
  for (let col=0;col<unknown.length;col++) {
    let pivot=col;
    for(let row=col+1;row<unknown.length;row++) if(Math.abs(matrix[row][col])>Math.abs(matrix[pivot][col])) pivot=row;
    [matrix[col],matrix[pivot]]=[matrix[pivot],matrix[col]];
    for(let row=col+1;row<unknown.length;row++) {
      if(Math.abs(matrix[row][col])<1e-15) continue;
      const factor=matrix[row][col]/matrix[col][col];
      for(let j=col;j<=unknown.length;j++) matrix[row][j]-=factor*matrix[col][j];
    }
  }
  const voltages=new Map(sources);
  for(let i=unknown.length-1;i>=0;i--) {
    let value=matrix[i][unknown.length];
    for(let j=i+1;j<unknown.length;j++) value-=matrix[i][j]*voltages.get(unknown[j]);
    voltages.set(unknown[i],value/matrix[i][i]);
  }
  return voltages;
}

export function evaluateCircuit(parts,wires,program=defaultProgram,signal={}) {
  const devices=parts.filter(part=>getDevice(part.type));
  const boards=devices.filter(part=>getDevice(part.type).kind==='board');
  const known=new Set(devices.flatMap(part=>getDevice(part.type).pins.map(pin=>endpointKey({part:part.id,pin:pin.id}))));
  const parent=new Map();
  const find=key=>{
    let root=key;
    while(parent.has(root)) root=parent.get(root);
    while(parent.has(key) && parent.get(key)!==root) {
      const next=parent.get(key); parent.set(key,root); key=next;
    }
    return root;
  };
  const join=(a,b)=>{const x=find(a),y=find(b);if(x!==y)parent.set(x,y);};
  const key=(part,pin)=>endpointKey({part:part.id,pin});
  const connectionCount=new Map();
  const faults=[];
  const add=(severity,part,message)=>faults.push({severity,part:part?.id??null,message});
  if(!boards.length) add('error',null,'Add a supported Arduino controller from the component library.');
  if(!wires.length) add('error',null,'Connect at least one wire before running the circuit.');
  for(const pair of wires) {
    const a=endpointKey(pair.from),b=endpointKey(pair.to);
    if(!known.has(a)||!known.has(b)) { add('error',null,'A wire has a missing endpoint. Remove it and reconnect.'); continue; }
    if([pair.from,pair.to].some(point=>point.pin==='NC'&&boards.some(board=>board.id===point.part))) {
      add('error',null,'The Arduino NC pin is reserved and has no connection. Move the wire to a suitable pin.');
      continue;
    }
    join(a,b);
    connectionCount.set(a,(connectionCount.get(a)??0)+1);
    connectionCount.set(b,(connectionCount.get(b)??0)+1);
  }
  for(const part of devices) {
    const {kind,links,groundPins}=getDevice(part.type);
    const link=(a,b)=>join(key(part,a),key(part,b));
    if(kind==='board') { groundPins.slice(1).forEach(pin=>link(groundPins[0],pin)); links.forEach(([a,b])=>link(a,b)); }
    if(kind==='modulino') qwiicPins.forEach((pin,i)=>link(pin,qwiicOutPins[i]));
    if(kind==='levelShifter') link('GND','GND2');
    if(kind==='breadboard') {
      for(let i=1;i<=26;i++) {
        for(const letter of 'BCDE') link('A'+i,letter+i);
        for(const letter of 'GHIJ') link('F'+i,letter+i);
      }
    }
    if(kind==='jumper'||((kind==='button'||kind==='switch')&&signal.closed?.[part.id])) link(...getDevice(part.type).pins.map(p=>p.id));
  }
  const net=(part,pin)=>find(key(part,pin));
  const drivers=new Map();
  const drive=(part,pin,value,rail=false)=>{
    const id=net(part,pin);
    const list=drivers.get(id)??[];
    list.push({part,pin,value,rail});
    drivers.set(id,list);
  };
  const outputs=program.mode==='birthday'?[...birthdayOutputs,'D8']:[program.pin];
  for(const board of boards) {
    for(const [pin,value] of [['5V',5],['3V3',3.3],['GND1',0]]) drive(board,pin,value,true);
    if(getDevice(board.type).qwiic) drive(board,'Q_3V3',3.3,true);
    for(const pin of outputs) {
      const high=program.mode==='birthday' ? (pin==='D8'?signal.buzzer:birthdayOutputs[signal.led]===pin) : program.mode==='steady'||!!signal.high;
      drive(board,pin,high?5:0);
    }
  }
  for(const part of devices.filter(part=>part.type==='supply')) { drive(part,'5V',5,true); drive(part,'GND',0,true); }
  const hasRail=(part,pin,value)=>drivers.get(net(part,pin))?.some(driver=>driver.rail&&driver.value===value);
  for(const part of devices) {
    if(!['soil','joystick','pir','ultrasonic'].includes(part.type)||!hasRail(part,'VCC',5)||!hasRail(part,'GND',0)) continue;
    if(part.type==='soil') drive(part,'AO',2.1);
    if(part.type==='joystick') {drive(part,'X',2.5);drive(part,'Y',2.5);}
    if(part.type==='pir') drive(part,'DATA',signal.closed?.[part.id]?5:0);
    if(part.type==='ultrasonic'&&drivers.get(net(part,'TRIG'))?.some(driver=>driver.value>2.8&&!driver.rail)) drive(part,'ECHO',5);
  }
  const badNets=new Set(), sources=new Map();
  for(const [id,list] of drivers) {
    const nums=new Set(list.map(item=>item.value));
    const rails=list.filter(item=>item.rail);
    const gpio=list.filter(item=>!item.rail);
    if(nums.size>1 || (rails.length && gpio.length)) {
      badNets.add(id);
      add('error',list[0].part,'Short or pin contention: '+list.map(item=>item.pin).join(' / ')+' are directly connected. Use a load or resistor between them.');
    }
    if(!badNets.has(id)) sources.set(id,list[0].value);
  }
  const present=(part,pin)=>connectionCount.has(key(part,pin));
  const i2c=evaluateI2C({devices,boards,net,drivers,present,program,signal,add});
  let resistors=[], diodes=[];
  const nodes=new Set([...sources.keys()]);
  const resistor=(part,a,b,ohms)=>{
    if(!present(part,a)||!present(part,b)) return;
    const from=net(part,a),to=net(part,b);
    nodes.add(from);nodes.add(to);
    resistors.push({part,a:from,b:to,ohms});
  };
  const diode=(part,a,b,drop)=>{
    if(!present(part,a)||!present(part,b)) return;
    const from=net(part,a),to=net(part,b);
    nodes.add(from);nodes.add(to);
    diodes.push({part,a:from,b:to,ohms:18,drop,channel:a,pinA:a,pinB:b});
  };
  for(const part of devices) {
    const {kind,ohms,forward}=getDevice(part.type);
    if(kind==='resistor') resistor(part,'1','2',ohms);
    if(kind==='pot') {resistor(part,'5V','WIPER',5000);resistor(part,'WIPER','GND',5000);}
    if(kind==='led'||kind==='diode') diode(part,'A','K',forward??.7);
    if(kind==='rgb') {diode(part,'R','K',1.9);diode(part,'G','K',2.2);diode(part,'B','K',3.1);}
    if(kind==='buzzer') resistor(part,'+','-',1200);
    if(kind==='motor') resistor(part,'+','-',45);
  }
  let voltages=solveVoltages(nodes,sources,resistors);
  let forwardDiodes=[];
  for(let i=0;i<6;i++) {
    forwardDiodes=diodes.filter(d=>(voltages.get(d.a)??0)-(voltages.get(d.b)??0)>d.drop-.0001);
    voltages=solveVoltages(nodes,sources,[...resistors,...forwardDiodes]);
  }
  const powered={...i2c.powered};
  for(const board of boards) {
    if(board.type==='uno') continue;
    powered[board.id]={level:drivers.get(net(board,'D13'))?.some(driver=>driver.part.id===board.id&&driver.pin==='D13'&&driver.value>2)?1:0};
  }
  const v=(part,pin)=>voltages.get(net(part,pin));
  const board=boards[0];
  const onPins=(part,pin,allowed)=>boards.some(board=>allowed.some(candidate=>net(part,pin)===net(board,candidate)));
  const ground=(part,pin)=>drivers.get(net(part,pin))?.some(driver=>driver.rail&&driver.value===0);
  const supply=(part,pin)=>drivers.get(net(part,pin))?.some(driver=>driver.rail&&driver.value===5);
  const output=(part,pin)=>onPins(part,pin,outputs);
  const readingPins=board?getDevice(board.type).analog:analogPins;
  const signalPins=(part,pin)=>onPins(part,pin,[...digitalPins,...readingPins]);
  const neighbors=new Map();
  for(const {a,b} of resistors) {
    if(!neighbors.has(a)) neighbors.set(a,[]);
    if(!neighbors.has(b)) neighbors.set(b,[]);
    neighbors.get(a).push(b);
    neighbors.get(b).push(a);
  }
  function linkedNets(start) {
    const pending=[start], seen=new Set(pending);
    while(pending.length) {
      const current=pending.pop();
      for(const adjacent of neighbors.get(current)??[]) {
        if(!seen.has(adjacent)) {seen.add(adjacent);pending.push(adjacent);}
      }
    }
    return seen;
  }
  function reaches(start,predicate) {
    return [...linkedNets(start)].some(id=>drivers.get(id)?.some(predicate));
  }
  function requirePin(part,pin,valid,advice) {
    if(!present(part,pin)) {add('error',part,catalogById[part.type].name+' '+pin+' is disconnected. '+advice);return false;}
    if(!valid) {add('error',part,catalogById[part.type].name+' '+pin+' is on the wrong net. '+advice);return false;}
    return true;
  }
  function requirePower(part) {
    const power=requirePin(part,'VCC',supply(part,'VCC'),'Connect VCC to 5V.');
    const gnd=requirePin(part,'GND',ground(part,'GND'),'Connect GND to a ground pin.');
    return power&&gnd;
  }
  for(const part of devices) {
    const {kind,pins}=getDevice(part.type);
    if(kind==='board') continue;
    if(kind==='led'||kind==='rgb'||kind==='diode') {
      const name=catalogById[part.type].name;
      const channels=diodes.filter(d=>d.part.id===part.id);
      const usedChannels=kind==='rgb'?['R','G','B'].filter(pin=>present(part,pin)):['A'];
      if(!present(part,'K')||(!usedChannels.length)||usedChannels.some(pin=>!present(part,pin))) add('error',part,name+' needs an anode and cathode connection. Use a series resistor on each LED channel.');
      for(const d of channels) {
        const a=v(part,d.pinA),b=v(part,d.pinB);
        if(ground(part,d.pinA)||supply(part,d.pinB)||(a!==undefined&&b!==undefined&&a+.5<b)) {
          add('error',part,name+' polarity is reversed. Connect the cathode toward ground.');
        } else {
          const directSupply=output(part,d.pinA)||supply(part,d.pinA);
          const directGround=ground(part,d.pinB);
          const current=forwardDiodes.includes(d)?Math.max(0,((a??0)-(b??0)-d.drop)/d.ohms):0;
          if(kind!=='diode'&&((directSupply&&directGround)||current>.028)) add('error',part,name+' needs more current limiting. Place a 220 Ω or 330 Ω resistor in series.');
          if(current>.00025 && current<=.028&&!badNets.has(d.a)&&!badNets.has(d.b)) powered[part.id]={level:Math.min(1,current/.009),channel:d.channel};
          const expected=program.mode==='birthday'&&kind==='led'?[birthdayOutputs[Number(part.type.slice(3))]]:outputs;
          if(kind!=='diode'&&!reaches(d.a,driver=>driver.rail ? driver.value>0 : expected.includes(driver.pin))) {
            const nets=linkedNets(d.a);
            const incorrect=[...new Set(boards.flatMap(board=>[...digitalPins,...analogPins].filter(pin=>nets.has(net(board,pin)))))];
            const connected=incorrect.length ? ' anode is connected to '+incorrect.join(', ')+'.' : ' anode has no valid drive.';
            add('error',part,name+connected+' Connect it through a resistor to '+expected.join(', ')+' or 5V.');
          }
          if(kind!=='diode'&&!reaches(d.b,driver=>driver.rail&&driver.value===0)) add('error',part,name+' cathode has no ground return.');
        }
      }
    } else if(kind==='buzzer'||kind==='motor') {
      const positive=requirePin(part,'+',output(part,'+')||supply(part,'+'),'Use '+outputs.join(', ')+' or a compatible supply.');
      const negative=requirePin(part,'-',ground(part,'-'),'Connect the negative terminal to ground.');
      if(kind==='motor'&&output(part,'+')) add('error',part,'Do not drive a DC motor directly from an Uno I/O pin. Use a motor driver and flyback protection.');
      if(positive&&negative&&(v(part,'+')??0)>2) powered[part.id]={level:1,tone:kind==='buzzer'};
    } else if(kind==='i2c') {
      const power=requirePower(part);
      const sda=requirePin(part,'SDA',onPins(part,'SDA',['SDA','A4']),'Connect SDA to A4 or the SDA header.');
      const scl=requirePin(part,'SCL',onPins(part,'SCL',['SCL','A5']),'Connect SCL to A5 or the SCL header.');
      if(power&&sda&&scl) powered[part.id]={level:1,display:true};
    } else if(kind==='button'||kind==='switch') {
      if(pins.some(pin=>!present(part,pin.id))) add('warning',part,catalogById[part.type].name+' has a disconnected terminal.');
      else if (program.mode==='birthday'&&['start','stop'].includes(part.type)) {
        const expected=part.type==='start'?'D2':'D4';
        if(!pins.some(pin=>onPins(part,pin.id,[expected]))||!pins.some(pin=>supply(part,pin.id))) {
          add('error',part,catalogById[part.type].name+' must connect 5V to '+expected+' when pressed. Use a 10 kΩ pull-down on the input.');
        }
      }
    } else if(kind==='pwm'||kind==='relay') {
      const power=requirePower(part);
      const pin=kind==='pwm'?'SIG':'IN';
      const ok=requirePin(part,pin,onPins(part,pin,kind==='pwm'?pwmPins:outputs),kind==='pwm'?'Use a PWM-capable pin: '+pwmPins.join(', ')+'.':'Use an output configured by the selected program.');
      if(power&&ok) powered[part.id]={level:(v(part,pin)??0)>2?1:.22,servo:kind==='pwm'};
    } else if(['ultrasonic','digitalSensor','analogSensor','joystick','pot','transistor','capacitor'].includes(kind)) {
      if(['ultrasonic','digitalSensor','analogSensor','joystick'].includes(kind)) requirePower(part);
      const expected=kind==='analogSensor'?['AO']:kind==='joystick'?['X','Y']:kind==='pot'?['WIPER']:kind==='digitalSensor'?['DATA']:kind==='ultrasonic'?['TRIG','ECHO']:[];
      for(const pin of expected) requirePin(part,pin,['AO','X','Y','WIPER'].includes(pin)?onPins(part,pin,readingPins):signalPins(part,pin),'Connect to an Arduino '+(['AO','X','Y','WIPER'].includes(pin)?'analog input.':'digital signal pin.'));
      if(kind==='pot') {
        requirePin(part,'5V',supply(part,'5V'),'Connect to 5V.');
        requirePin(part,'GND',ground(part,'GND'),'Connect to ground.');
      }
      if(kind==='transistor'||kind==='capacitor') {
        if(pins.some(pin=>!present(part,pin.id))) add('warning',part,catalogById[part.type].name+' has a disconnected terminal.');
        else add('warning',part,catalogById[part.type].name+' connections can be placed, but its dynamic behavior is not simulated.');
      }
      if(expected.length&&expected.every(pin=>present(part,pin))&&((kind==='pot'&&supply(part,'5V'))||(supply(part,'VCC')&&ground(part,'GND')))) powered[part.id]={level:.45,sensor:true};
    } else if(kind==='resistor'&&pins.some(pin=>!present(part,pin.id))) {
      add('warning',part,catalogById[part.type].name+' has a disconnected terminal.');
    }
  }
  const unique=[...new Map(faults.map(fault=>[fault.part+fault.message,fault])).values()];
  return {
    faults:unique.sort((a,b)=>Number(b.severity==='error')-Number(a.severity==='error')),
    powered,
    modules:i2c.modules,
    wireSignal:Object.fromEntries(wires.map(wire=>{
      const from=find(endpointKey(wire.from));
      return [wire.id,{fault:badNets.has(from),high:(voltages.get(from)??0)>2||i2c.dataNets.has(from)}];
    })),
    startHigh:!!board&&voltageHigh(v(board,'D2')),stopHigh:!!board&&voltageHigh(v(board,'D4')),
    analog:board?Object.fromEntries(readingPins.filter(pin=>!i2c.dataNets.has(net(board,pin))&&(voltageHigh(v(board,pin))||present(board,pin))).map(pin=>[pin,Math.round(Math.max(0,Math.min(5,v(board,pin)??0))*1023/5)])):{},
  };
}
function voltageHigh(value) { return (value??0)>2.8; }
