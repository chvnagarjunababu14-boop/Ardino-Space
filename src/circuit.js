export const leds = [
  ['Red', 'D3', '#ff4e63'], ['Yellow', 'D5', '#ffd848'], ['Green', 'D6', '#64ed80'],
  ['Blue', 'D9', '#56a5ff'], ['Orange', 'D10', '#ff9748'],
].map(([name, pin, color], index) => ({ id: 'led' + index, name: name + ' LED', pin, color }));

export const inputs = [
  { id: 'start', name: 'Start button', pin: 'D2', color: '#bbf451' },
  { id: 'stop', name: 'Stop button', pin: 'D4', color: '#ff6075' },
  { id: 'buzzer', name: 'Piezo buzzer', pin: 'D8', color: '#ba8bff' },
];

export const lcd = { id: 'lcd', name: 'I²C LCD', pin: 'A4 / A5', color: '#50dfcf' };
