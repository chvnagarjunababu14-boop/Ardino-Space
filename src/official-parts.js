const product = (id,slug,name,family,spec,about,meta={}) => ({
  id,name,family,spec,about,doc:'https://docs.arduino.cc/hardware/'+slug+'/',
  legacyFavorite:'reference-'+slug,color:family==='Controller'?'#8ecda3':'#a9b9f6',...meta,
});

export const officialBoards = [
  product('unoR4Wifi','uno-r4-wifi','Arduino UNO R4 WiFi','Controller','RA4M1 · 5 V GPIO · 3.3 V Qwiic',
    'Runs the workbench programs on its main GPIO and I²C buses. Connect Modulino nodes to the separate 3.3 V Qwiic port.',
    {pinout:'https://docs.arduino.cc/resources/pinouts/ABX00087-full-pinout.pdf',facts:[['Digital I/O','14 pins · 6 PWM'],['Analog inputs','A0–A5'],['I²C','Wire + Qwiic Wire1']]}),
  product('unoR4Minima','uno-r4-minima','Arduino UNO R4 Minima','Controller','RA4M1 · 5 V GPIO',
    'The USB-C Uno with the RA4M1 processor. Use its A4/A5 I²C bus for 5 V devices, or a level shifter for a 3.3 V bus.',
    {pinout:'https://docs.arduino.cc/resources/pinouts/ABX00080-full-pinout.pdf',facts:[['Digital I/O','14 pins · 6 PWM'],['Analog inputs','A0–A5'],['I²C','SDA A4 · SCL A5']]}),
  product('arduinoNano','nano','Arduino Nano','Controller','ATmega328P · 5 V GPIO · Mini-B USB',
    'A compact board with two breadboard-friendly headers. A6 and A7 are analog-only inputs.',
    {pinout:'https://docs.arduino.cc/resources/pinouts/A000005-full-pinout.pdf',facts:[['Digital I/O','D0–D13'],['Analog inputs','A0–A7'],['I²C','SDA A4 · SCL A5']]}),
];

const module = (type,name,address,about,controls=[]) => product('modulino'+type[0].toUpperCase()+type.slice(1),'modulino-'+type,
  'Modulino '+name,'Modulino','3.3 V Qwiic · '+address,about,{module:type,address,controls});
const range = (id,label,min,max,value,unit='',step=1) => ({id,label,min,max,value,unit,step});
export const modulinoParts = [
  module('buttons','Buttons','0x3E','Three tactile inputs and three yellow indicators. Press A, B or C in the Inspector to select a color and play a tone in the Modulino program.'),
  module('knob','Knob','0x3B','A rotary encoder with a push switch. Set its simulated position to change the brightness of Pixels on the same bus.',[range('position','Encoder position',0,100,65,'%')]),
  module('pixels','Pixels','0x36','Eight RGB LEDs. In the Modulino program they respond to controls and sensors on the same I²C bus.'),
  module('buzzer','Buzzer','0x1E','An I²C audio actuator. The Modulino program plays a tone on a button press or when a connected sensor trips its threshold.'),
  module('distance','Distance','0x29','A time-of-flight sensor. Move the virtual target closer than 150 mm to trigger the Modulino proximity alert.',[range('distance','Target distance',10,1200,400,' mm')]),
  module('thermo','Thermo','0x45','The GXHT30C hardware revision. Set simulated temperature and humidity. A reading of 30 °C or more triggers the Modulino alarm.',[range('temperature','Temperature',0,50,22,' °C'),range('humidity','Relative humidity',0,100,48,'%')]),
  module('movement','Movement','0x6A','A six-axis inertial sensor. Tilt the virtual board to change the gravity vector and shift the Pixels position.',[range('tilt','Tilt angle',-90,90,0,'°')]),
  module('light','Light','0x53','An optical sensor. Ambient light changes the simulated reading and Pixels brightness.',[range('light','Ambient light',0,1000,320,' lx')]),
];

export const moduleDefaults = part => Object.fromEntries(part.controls.map(control=>[control.id,control.value]));
export const qwiicPins = ['GND','3V3','SDA','SCL'];
export const qwiicBoardPins = ['Q_GND','Q_3V3','Q_SDA','Q_SCL'];
export const qwiicOutPins = ['GND2','3V3_2','SDA2','SCL2'];
