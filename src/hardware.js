const hardwareUrl = slug => 'https://docs.arduino.cc/hardware/'+slug+'/';
export const hardwareIndex = 'https://docs.arduino.cc/hardware/';
export const unoDocs = {
  doc:hardwareUrl('uno-rev3'),
  pinout:'https://docs.arduino.cc/resources/pinouts/A000066-full-pinout.pdf',
  schematic:'https://docs.arduino.cc/resources/schematics/A000066-schematics.pdf',
};

const products = [
  ['uno-r4-minima','UNO R4 Minima','Boards','UNO family','A 32-bit Renesas RA4M1 board in the UNO form factor.'],
  ['uno-r4-wifi','UNO R4 WiFi','Boards','UNO family','Combines the RA4M1 controller with an ESP32 wireless module and an onboard LED matrix.'],
  ['uno-q','UNO Q','Boards','UNO family','Pairs a Linux-capable processor with a microcontroller for computing and real-time I/O.'],
  ['uno-wifi-rev2','UNO WiFi Rev2','Boards','UNO family','An ATmega4809-based UNO with wireless connectivity.'],
  ['uno-mini-limited-edition','UNO Mini Limited Edition','Boards','UNO family','A compact version of the classic UNO design.'],
  ['nano','Nano','Boards','Nano family','A breadboard-friendly classic board with a Mini-B USB connector.'],
  ['nano-every','Nano Every','Boards','Nano family','A small ATmega4809 board designed around the familiar Nano footprint.'],
  ['nano-esp32','Nano ESP32','Boards','Nano family','An ESP32-S3-based Nano with Wi-Fi, Bluetooth and USB-C.'],
  ['nano-33-iot','Nano 33 IoT','Boards','Nano family','A compact board for connected sensing and IoT projects.'],
  ['nano-33-ble-sense-rev2','Nano 33 BLE Sense Rev2','Boards','Nano family','Includes Bluetooth Low Energy and sensors for motion, audio and environmental measurements.'],
  ['nano-r4','Nano R4','Boards','Nano family','An RA4M1-based board in the Nano form factor.'],
  ['mega-2560','Mega 2560 Rev3','Boards','Mega family','An ATmega2560 board with 54 digital I/O, 16 analog inputs and four UARTs.'],
  ['giga-r1-wifi','GIGA R1 WiFi','Boards','GIGA family','A high-performance development board with wireless connectivity and a large I/O layout.'],
  ['due','Due','Boards','Classic','A 32-bit SAM3X-based board with 3.3 V logic.'],
  ['leonardo','Leonardo','Boards','Classic','An ATmega32U4 board with native USB capabilities.'],
  ['micro','Micro','Boards','Classic','A compact ATmega32U4 board for breadboard and USB projects.'],
  ['mkr-wifi-1010','MKR WiFi 1010','Boards','MKR family','A connected development board in the compact MKR form factor.'],
  ['portenta-h7','Portenta H7','Boards','Portenta family','A dual-core board for demanding embedded and industrial applications.'],
  ['nicla-sense-me','Nicla Sense ME','Boards','Nicla family','A small sensor board for motion and environmental data.'],
  ['motor-shield-rev3','Motor Shield Rev3','Shields','UNO accessory','Uses an L298 dual bridge for external motor loads.'],
  ['ethernet-shield-rev2','Ethernet Shield Rev2','Shields','UNO accessory','Adds wired Ethernet and microSD storage.'],
  ['4-relays-shield','4 Relays Shield','Shields','UNO accessory','Adds four digitally controlled relay channels.'],
  ['modulino-knob','Modulino Knob','Modules','Modulino','A rotary encoder module with a push-button input.'],
  ['modulino-buttons','Modulino Buttons','Modules','Modulino','A module with three buttons and matching status LEDs.'],
  ['modulino-pixels','Modulino Pixels','Modules','Modulino','A module of individually addressable RGB pixels.'],
  ['modulino-distance','Modulino Distance','Modules','Modulino','A time-of-flight module for measuring nearby objects.'],
  ['starter-kit-r4','Starter Kit R4','Kits','Education','A set of project materials and electronics for learning with the UNO R4.'],
];
const onboard = [
  ['atmega328p','ATmega328P','Main microcontroller','Runs the sketch and controls GPIO, serial buses, timers and analog conversion.'],
  ['atmega16u2','ATmega16U2','USB-to-serial bridge','Connects the Uno’s USB interface to the main controller’s UART.'],
  ['resonator','16 MHz ceramic resonator','Clock','Provides the main ATmega328P clock signal.'],
  ['usb-b','USB Type-B connector','USB and power','Connects the board to a host computer for serial communication, uploads and USB power.'],
  ['barrel','DC barrel jack','External power input','Provides an external input path to the board’s power circuit.'],
  ['regulator','NCP1117 5 V regulator','Power','Regulates external supply voltage to the board’s 5 V rail.'],
  ['polyfuse','USB resettable fuse','Protection','Limits excessive current drawn through the USB power path.'],
  ['power-select','Automatic power selection','Power','Uses a comparator and MOSFET to manage USB and external power paths.'],
  ['reset','Reset push button','Control','Restarts the main controller by asserting its reset input.'],
  ['icsp','ICSP headers','Programming','The two six-pin headers provide in-circuit programming access for the main and USB controllers.'],
  ['digital','Digital and PWM header','14 digital I/O · 6 PWM','Digital pins are D0–D13. The PWM-capable pins are D3, D5, D6, D9, D10 and D11.'],
  ['analog','Analog input header','A0–A5 · I²C aliases','Six analog inputs. A4 carries SDA and A5 carries SCL. The separate I²C header repeats those signals.'],
  ['power','Power and reference header','5V · 3V3 · VIN · GND · IOREF','Exposes the supply rails, ground and the board’s I/O voltage reference. The reserved NC position is unconnected.'],
  ['indicators','Onboard status LEDs','ON · L · TX · RX','Indicate board power, activity on D13, and serial transmit or receive activity.'],
];
const colors={Boards:'#9cda96',Shields:'#efbc7a',Modules:'#a9b9f6',Kits:'#d8c595','UNO R3 internals':'#83cae1'};
export const hardwareReferences = [
  ...products.map(([slug,name,family,spec,about])=>({id:'reference-'+slug,name,family,spec,about,doc:hardwareUrl(slug)})),
  ...onboard.map(([slug,name,spec,about])=>({id:'onboard-'+slug,name,family:'UNO R3 internals',spec,about,doc:unoDocs.doc,pinout:unoDocs.pinout,schematic:unoDocs.schematic})),
].map(item=>({...item,color:colors[item.family],reference:true}));
export const hardwareById = Object.fromEntries(hardwareReferences.map(part=>[part.id,part]));
