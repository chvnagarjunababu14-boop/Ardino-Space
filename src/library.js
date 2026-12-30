import { inputs, lcd, leds } from './circuit';
import { unoDocs } from './hardware';
import { officialBoards, modulinoParts } from './official-parts';

const extras = [
  ['button','Push button','Input','Momentary · normally open','Closes its two terminals while pressed.'],
  ['switch','Toggle switch','Input','SPST · latching','Connects COM and ON when switched on.'],
  ['resistor330','330 Ω resistor','Passive','330 Ω · through-hole','Limits current through a light or other load.'],
  ['resistor1k','1 kΩ resistor','Passive','1 kΩ · through-hole','Limits current in a signal or transistor base circuit.'],
  ['resistor100k','100 kΩ resistor','Passive','100 kΩ · through-hole','Provides a low-current pull-up, pull-down, or divider.'],
  ['pot','10 kΩ potentiometer','Input','5V · wiper · GND','Acts as an adjustable divider. The circuit check uses a centered wiper.'],
  ['capacitor','Electrolytic capacitor','Passive','100 µF · polarized','Stores charge. Connect positive and negative with the correct polarity.'],
  ['ceramic','Ceramic capacitor','Passive','100 nF · nonpolar','Bypasses high-frequency supply noise.'],
  ['diode','1N4148 diode','Passive','Anode · cathode','Conducts primarily from anode to cathode.'],
  ['transistor','2N2222 transistor','Passive','Collector · base · emitter','A common NPN transistor for driving loads with a base resistor.'],
  ['rgb','RGB LED','LED','Red · common cathode · green · blue','Drive each color through its own resistor.'],
  ['activeBuzzer','Active buzzer','Output','5 V · positive and negative','Sounds while the positive terminal receives power.'],
  ['servo','SG90 servo','Output','GND · 5 V · PWM signal','Uses PWM control pulses to change shaft position.'],
  ['motor','DC motor','Output','5 V · two terminals','Requires a motor driver and flyback protection when controlled by GPIO.'],
  ['relay','Relay module','Output','5 V · signal · COM/NO/NC','Lets an Arduino signal control an isolated switch.'],
  ['oled','I²C OLED','Display','SSD1306 · SDA A4 · SCL A5','Displays information over the I²C bus.'],
  ['ultrasonic','HC-SR04 ultrasonic','Sensor','5 V · TRIG · ECHO','Checks trigger and echo connections for a distance sensor.'],
  ['dht','DHT11 temperature and humidity','Sensor','5 V · digital data','Checks the wiring of a digital temperature and humidity sensor.'],
  ['pir','PIR motion sensor','Sensor','5 V · digital output','Checks the supply and signal wiring of a motion detector.'],
  ['ldr','Photoresistor','Sensor','Nominal 5 kΩ','Models a light-dependent resistor at a fixed light level.'],
  ['thermistor','10 kΩ thermistor','Sensor','NTC · nominal 10 kΩ','Models a temperature-dependent resistor at its nominal temperature.'],
  ['soil','Soil moisture sensor','Sensor','5 V · analog output','Connect the analog voltage output to A0–A5.'],
  ['joystick','Analog joystick','Input','5 V · X · Y · SW','Two analog axes and a push-button input.'],
  ['supply','5 V power supply','Power','5 V · GND','Adds a regulated source and ground to the circuit.'],
].map(([id,name,family,spec,about])=>({id,name,family,spec,about,color:({Input:'#a8e372',Passive:'#edb77f',LED:'#d2a3fb',Output:'#a590fa',Display:'#68dbc9',Sensor:'#6ebafa',Power:'#ff987b'})[family]}));

const birthdayParts = [
  { id:'uno', name:'Arduino Uno R3', color:'#80cba3', family:'Controller', spec:'ATmega328P · 5 V · 16 MHz', about:'The board that runs the workbench circuits. Its ATmega328P controls the digital pins, reads analog inputs and communicates with modules over I²C, SPI or UART.', facts:[['Digital I/O','14 pins · 6 PWM'],['Analog inputs','6 pins · A0–A5'],['I²C','SDA A4 · SCL A5']], ...unoDocs },
  ...leds.map(led => ({...led, family:'LED', spec:led.pin+' · 220 Ω series resistor', about:'Lights when its output pin is driven. The series resistor limits current. During the countdown the five LEDs chase, then they flash with the melody.'})),
  {...inputs[0], family:'Input', spec:'D2 · 10 kΩ pull-down', about:'Starts the countdown. The pull-down keeps the pin LOW until the button connects it to 5 V.'},
  {...inputs[1], family:'Input', spec:'D4 · 10 kΩ pull-down', about:'Stops the countdown or melody and returns the circuit to idle. The pull-down keeps the input LOW when released.'},
  {...inputs[2], family:'Output', spec:'D8 · passive piezo', about:'Turns voltage pulses into sound for the last-five-second beeps and the birthday melody.'},
  {...lcd, family:'Display', spec:'16 × 2 · SDA A4 · SCL A5', about:'Shows the standby prompt, countdown, birthday message and wiring status. I²C carries data and clock on two signal lines.'},
  {id:'resistor220', name:'220 Ω resistor', color:'#eeb37e', family:'Passive', spec:'220 Ω · through-hole', about:'Limits the current through an LED when connected in series.'},
  {id:'resistor10k', name:'10 kΩ resistor', color:'#d49b64', family:'Passive', spec:'10 kΩ · through-hole', about:'Provides a pull-down path to ground so an unpressed button reads LOW.'},
  {id:'breadboard', name:'Breadboard', color:'#bdc9d9', family:'Prototyping', spec:'Solderless terminal grid', about:'Holds through-hole components and connects groups of sockets internally for prototyping.'},
  {id:'jumper', name:'Jumper wire', color:'#f98662', family:'Prototyping', spec:'Male-to-male', about:'Connects two points on a breadboard or between a breadboard and the Uno headers.'},
];
const adapters = [{id:'i2cLevelShifter',name:'I²C level shifter',family:'Prototyping',color:'#78cee1',spec:'5 V ↔ 3.3 V · bidirectional',about:'Use the high side with a 5 V I²C header and the low side with Modulino nodes. Connect both supply rails and share ground.'}];
export const catalog = [...birthdayParts,...officialBoards,...modulinoParts,...adapters,...extras];
export const catalogById = Object.fromEntries(catalog.map(item=>[item.id,item]));
export const birthdayCatalog = birthdayParts.filter(part => !['breadboard','jumper'].includes(part.id));
