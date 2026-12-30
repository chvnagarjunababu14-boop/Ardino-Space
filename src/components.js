import { modulinoParts, qwiicBoardPins, qwiicOutPins, qwiicPins } from './official-parts';

export const pwmPins = ['D3','D5','D6','D9','D10','D11'];
export const digitalPins = Array.from({length:14},(_,i)=>'D'+i);
export const analogPins = Array.from({length:6},(_,i)=>'A'+i);
const pin = (id,x,y,z=.28,description='') => ({id,x,y,z,description});
const row = (names,left,right,y,z,description) => names.map((name,i)=>pin(name,left+(right-left)*i/Math.max(1,names.length-1),y,z,description));
const terminals = (names,y=-.44,width=.83,z=.21) => row(names,-width/2,width/2,y,z);
const two = (a,b,width=1.25,z=.20) => [pin(a,-width/2,0,z),pin(b,width/2,0,z)];
const digitalDescription = id => id==='D0'?'UART RX':id==='D1'?'UART TX':pwmPins.includes(id)?'Digital I/O · PWM':id==='D13'?'Digital I/O · SPI SCK · onboard LED':'Digital I/O';
const uno = [
  ...row(['AREF','GND1','D13','D12','D11','D10','D9','D8'],-.69,.64,1.62,.29).map(p=>({...p,description:p.id.startsWith('D')?digitalDescription(p.id):p.id==='AREF'?'Analog reference':'Ground'})),
  ...row(['D7','D6','D5','D4','D3','D2','D1','D0'],.87,2.24,1.62,.29).map(p=>({...p,description:digitalDescription(p.id)})),
  ...row(['SDA','SCL'],-1.17,-.97,1.62,.29,'I²C header alias'),
  pin('NC',-.74,-1.46,.29,'Reserved · no connection'),
  ...row(['IOREF','RESET','3V3','5V','GND2','GND3','VIN'],-.51,.88,-1.46,.29).map(p=>({...p,description:({IOREF:'I/O voltage reference',RESET:'Active-low reset','3V3':'3.3 V output','5V':'5 V rail',GND2:'Ground',GND3:'Ground',VIN:'External supply input'})[p.id]})),
  ...row(analogPins,1.30,2.35,-1.46,.29,'Analog input'),
  ...row(['MISO','5V_ICSP','SCK'],1.84,2.21,.73,.25,'ATmega328P ICSP'),
  ...row(['MOSI','RESET_ICSP','GND_ICSP'],1.84,2.21,.54,.25,'ATmega328P ICSP'),
];
const column = (ids,x,top,bottom,z,description) => ids.map((id,i)=>pin(id,x,top+(bottom-top)*i/Math.max(1,ids.length-1),z,description));
const nanoAnalog = [...analogPins,'A6','A7'];
const nano = [
  ...row(['D1','D0','RESET','GND1',...digitalPins.slice(2,13)],-1.63,1.63,.64,.22,'Nano digital header'),
  ...row(['VIN','GND2','RESET2','5V',...nanoAnalog.slice().reverse(),'AREF','3V3','D13'],-1.63,1.63,-.64,.22,'Nano power and analog header'),
];
const unoR4 = uno.map(p=>p.description==='ATmega328P ICSP'?{...p,description:'RA4M1 SPI header'}:p.id==='A0'?{...p,description:'Analog input / DAC'}:p);
const qwiicHeader = column(qwiicBoardPins,2.43,.42,-.33,.29,'Qwiic Wire1 · 3.3 V');
const qwiicModulePins = [
  ...column(qwiicPins,-.77,.32,-.33,.22,'Qwiic input connector · 3.3 V'),
  ...column(qwiicOutPins,.77,.32,-.33,.22,'Parallel Qwiic connector · 3.3 V'),
];
const commonBoard = {kind:'board',analog:analogPins,groundPins:['GND1','GND2','GND3','GND_ICSP']};
const mainBoard = {...commonBoard,links:[['SDA','A4'],['SCL','A5'],['MISO','D12'],['MOSI','D11'],['SCK','D13'],['5V_ICSP','5V'],['IOREF','5V'],['RESET_ICSP','RESET']]};
const breadboard = [
  ...Array.from({length:26},(_,i)=>['A','B','C','D','E','F','G','H','I','J'].map((letter,j)=>pin(letter+(i+1),-1.91+i*.153,.945-[.11,.17,.29,.36,.41,.59,.64,.71,.83,.89][j]*1.89,.235,letter<'F'?'Upper terminal strip':'Lower terminal strip'))).flat(),
  ...[-1,1].flatMap(sign=>['+','-'].map((rail,i)=>pin((sign>0?'TOP':'BOT')+rail,-2.04,sign*(i?.95:1.05),.26,'Shared power rail'))),
];
export const deviceSpecs = {
  uno:{...mainBoard,pins:uno},
  unoR4Minima:{...mainBoard,pins:unoR4},
  unoR4Wifi:{...mainBoard,pins:[...unoR4,...qwiicHeader],groundPins:[...mainBoard.groundPins,'Q_GND'],qwiic:true},
  arduinoNano:{kind:'board',pins:nano,analog:nanoAnalog,groundPins:['GND1','GND2'],links:[['RESET','RESET2']]},
  i2cLevelShifter:{kind:'levelShifter',pins:[
    ...column(['HV','HV_SDA','HV_SCL','GND'],-.56,.32,-.32,.22,'High-voltage side · 5 V'),
    ...column(['LV','LV_SDA','LV_SCL','GND2'],.56,.32,-.32,.22,'Low-voltage side · 3.3 V'),
  ]},
  breadboard:{kind:'breadboard',pins:breadboard},
  jumper:{kind:'jumper',pins:two('1','2',2.47)},
  resistor220:{kind:'resistor',ohms:220,pins:two('1','2')},
  resistor10k:{kind:'resistor',ohms:10000,pins:two('1','2')},
  resistor330:{kind:'resistor',ohms:330,pins:two('1','2')},
  resistor1k:{kind:'resistor',ohms:1000,pins:two('1','2')},
  resistor100k:{kind:'resistor',ohms:100000,pins:two('1','2')},
  capacitor:{kind:'capacitor',pins:two('+','-')},
  ceramic:{kind:'capacitor',pins:two('1','2')},
  diode:{kind:'diode',pins:two('A','K')},
  ldr:{kind:'resistor',ohms:5000,pins:two('1','2')},
  thermistor:{kind:'resistor',ohms:10000,pins:two('1','2')},
  pot:{kind:'pot',pins:terminals(['5V','WIPER','GND'])},
  start:{kind:'button',pins:terminals(['1','2'])},
  stop:{kind:'button',pins:terminals(['1','2'])},
  button:{kind:'button',pins:terminals(['1','2'])},
  switch:{kind:'switch',pins:terminals(['COM','ON'])},
  buzzer:{kind:'buzzer',pins:terminals(['+','-'])},
  activeBuzzer:{kind:'buzzer',pins:terminals(['+','-'])},
  lcd:{kind:'i2c',pins:row(['GND','VCC','SDA','SCL'],1.00,1.9,-.49,.23)},
  oled:{kind:'i2c',pins:terminals(['GND','VCC','SDA','SCL'])},
  servo:{kind:'pwm',pins:terminals(['GND','VCC','SIG'])},
  relay:{kind:'relay',pins:[...terminals(['GND','VCC','IN']),...row(['NC','COM','NO'],-.41,.41,.45,.21)]},
  motor:{kind:'motor',pins:two('+','-')},
  ultrasonic:{kind:'ultrasonic',pins:terminals(['VCC','TRIG','ECHO','GND'])},
  dht:{kind:'digitalSensor',pins:terminals(['VCC','DATA','GND'])},
  pir:{kind:'digitalSensor',pins:terminals(['VCC','DATA','GND'])},
  soil:{kind:'analogSensor',pins:terminals(['VCC','AO','GND'])},
  joystick:{kind:'joystick',pins:terminals(['VCC','X','Y','SW','GND'], -.44,1.12)},
  rgb:{kind:'rgb',pins:terminals(['R','K','G','B'])},
  transistor:{kind:'transistor',pins:terminals(['C','B','E'])},
  supply:{kind:'supply',pins:terminals(['5V','GND'])},
};
for(const part of modulinoParts) deviceSpecs[part.id]={kind:'modulino',pins:qwiicModulePins};
for(let i=0;i<5;i++) deviceSpecs['led'+i]={kind:'led',pins:terminals(['A','K']),forward:[1.9,2.1,2.2,3.1,2][i]};
export function getDevice(type) { return deviceSpecs[type]; }
export const endpointKey = ({part,pin})=>part+'/'+pin;
