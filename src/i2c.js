import { getDevice } from './components';
import { catalogById } from './library';
import { moduleDefaults, qwiicOutPins, qwiicPins } from './official-parts';

export function evaluateI2C({devices,boards,net,drivers,present,program,signal,add}) {
  const buses=boards.flatMap(board=>{
    const ground=net(board,'GND1');
    const bus=(name,voltage,sda,scl)=>({id:board.id+'/'+name,name,voltage,board,sda:net(board,sda),scl:net(board,scl),ground});
    return [bus('Wire',5,'A4','A5'),...(getDevice(board.type).qwiic?[bus('Qwiic Wire1',3.3,'Q_SDA','Q_SCL')]:[])];
  });
  function busUsed(bus) {
    return devices.some(part=>{
      const kind=getDevice(part.type).kind;
      const pins=kind==='levelShifter'?['HV_SDA','HV_SCL']:kind==='i2c'||kind==='modulino'?['SDA','SCL']:[];
      return pins.some(pin=>[bus.sda,bus.scl].includes(net(part,pin)));
    });
  }
  const validBuses=buses.filter(bus=>{
    if(bus.sda===bus.scl||drivers.has(bus.sda)||drivers.has(bus.scl)) {
      if(busUsed(bus)) add('error',bus.board,catalogById[bus.board.type].name+' '+bus.name+' has shorted or driven I²C lines. Keep SDA and SCL separate from power and GPIO outputs.');
      return false;
    }
    if(bus.voltage===3.3&&buses.some(other=>other.voltage===5&&[other.sda,other.scl].some(line=>line===bus.sda||line===bus.scl))) {
      add('error',bus.board,'The 3.3 V Qwiic lines are tied to a 5 V I²C header. Keep the two buses separate.');
      return false;
    }
    return true;
  });
  const rail=(part,pin,value)=>drivers.get(net(part,pin))?.some(driver=>driver.rail&&driver.value===value);
  const matches=(part,bus,sda='SDA',scl='SCL')=>net(part,sda)===bus.sda&&net(part,scl)===bus.scl;
  const adapters=devices.filter(part=>part.type==='i2cLevelShifter');
  for(const adapter of adapters) {
    const parent=validBuses.find(bus=>bus.voltage===5&&matches(adapter,bus,'HV_SDA','HV_SCL'));
    const groundOk=parent&&net(adapter,'GND')===parent.ground;
    const powerOk=rail(adapter,'HV',5)&&rail(adapter,'LV',3.3);
    const sda=net(adapter,'LV_SDA'), scl=net(adapter,'LV_SCL');
    if(!parent||!groundOk||!powerOk||!present(adapter,'LV_SDA')||!present(adapter,'LV_SCL')) {
      add('error',adapter,'I²C level shifter needs HV → 5V, LV → 3V3, shared GND, and matching SDA/SCL on both sides.');
    } else if(sda===scl||drivers.has(sda)||drivers.has(scl)||validBuses.some(bus=>bus.voltage===5&&[bus.sda,bus.scl].some(line=>line===sda||line===scl))) {
      add('error',adapter,'The level shifter low-side SDA and SCL must be separate 3.3 V signal nets.');
    } else {
      validBuses.push({...parent,name:'Level-shifted Wire',voltage:3.3,sda,scl});
    }
  }
  const modulinos=devices.filter(part=>getDevice(part.type).kind==='modulino');
  const connected=[];
  const assigned=new Map();
  for(const part of modulinos) {
    const item=catalogById[part.type];
    const bus=validBuses.find(bus=>bus.voltage===3.3&&matches(part,bus));
    const wrongBus=validBuses.find(bus=>bus.voltage===5&&matches(part,bus));
    const wired=pin=>present(part,pin)||present(part,qwiicOutPins[qwiicPins.indexOf(pin)]);
    const powerOk=rail(part,'3V3',3.3);
    const gndOk=bus&&net(part,'GND')===bus.ground;
    if(!powerOk) add('error',part,item.name+' needs 3.3 V on 3V3. Use Q_3V3 or a regulated 3V3 rail.');
    if(!wired('GND')||(bus&&!gndOk)) add('error',part,item.name+' needs a common ground with its I²C controller.');
    if(!bus) add('error',part,item.name+(wrongBus?' is connected to a 5 V I²C bus. Use the 3.3 V Qwiic port or an I²C level shifter.':' SDA/SCL do not match a 3.3 V bus. Connect SDA → Q_SDA and SCL → Q_SCL, or use a level shifter.'));
    if(!powerOk||!gndOk||!bus) continue;
    const key=bus.id+'/'+item.address;
    if(assigned.has(key)) {
      add('error',part,item.name+' shares address '+item.address+' on '+bus.name+'. Use a separate bus for this second device.');
      continue;
    }
    assigned.set(key,part.id);
    connected.push({part,item,bus,values:{...moduleDefaults(item),...signal.modules?.[part.id]}});
  }
  if(program.mode==='modulino'&&!modulinos.length) add('error',null,'Add and wire at least one Modulino node to run the Modulino program.');
  const dataNets=new Set(connected.flatMap(({bus})=>[bus.sda,bus.scl]));
  const powered={},modules=[];
  for(const entry of connected) {
    const {part,item,bus,values}=entry;
    const peers=connected.filter(peer=>peer.bus.id===bus.id);
    const valuesOf=type=>peers.find(peer=>peer.item.module===type)?.values;
    const states=valuesOf('buttons')??{}, knob=valuesOf('knob'), light=valuesOf('light');
    const selected=states.button??'';
    const alarm=(valuesOf('distance')?.distance??Infinity)<150||(valuesOf('thermo')?.temperature??0)>=30;
    const tilt=valuesOf('movement')?.tilt??0;
    const brightness=(knob?.position??65)/100 * (light?Math.min(1,.20+light.light/800):1);
    const color=alarm?'#ff514e':({A:'#ef556c',B:'#53eea4',C:'#6abbff'})[selected]??'#a1ec69';
    const active=program.mode==='modulino';
    const birthday=program.mode==='birthday';
    let reading;
    let device={level:.16};
    switch(item.module) {
      case 'buttons':
        reading=values.button?'Button '+values.button+' pressed':'Buttons released';
        device={level:.2,lights:['A','B','C'].map(letter=>letter===values.button?'#ffe263':null)};
        break;
      case 'knob':
        reading=values.position+'%'+(values.pressed?' · switch pressed':'');
        device={level:.25,angle:values.position*Math.PI/50};
        break;
      case 'distance': reading=values.distance+' mm'; break;
      case 'thermo': reading=values.temperature+' °C · '+values.humidity+'% RH'; break;
      case 'movement': {
        const radians=values.tilt*Math.PI/180;
        reading=Math.sin(radians).toFixed(2)+' g X · '+Math.cos(radians).toFixed(2)+' g Z';
        device={level:.25,angle:radians};
        break;
      }
      case 'light': reading=values.light+' lx'; break;
      case 'pixels': {
        const count=active&&!knob?.pressed?Math.round(brightness*8):birthday&&signal.led>=0?signal.led+1:0;
        const starting=active?Math.round((tilt+90)/30)+(signal.high?0:1):0;
        device={level:.22,lights:Array.from({length:8},(_,i)=>(i-starting+16)%8<count?color:null)};
        reading=count+' of 8 pixels lit';
        break;
      }
      case 'buzzer': {
        const activeTone=active&&!knob?.pressed&&signal.high&&(alarm||selected);
        const hz=activeTone?(alarm?880:({A:440,B:523,C:659})[selected]):birthday&&signal.buzzer?signal.frequency:0;
        device={level:hz ? .95 : .16,tone:!!hz,frequency:hz||0};
        reading=hz?Math.round(hz)+' Hz':'Silent';
        break;
      }
    }
    powered[part.id]=device;
    modules.push({id:part.id,name:item.name,address:item.address,bus:bus.name,reading});
  }
  return {powered,modules,dataNets};
}
