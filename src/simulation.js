import { useEffect, useRef, useState } from 'react';

// Melody from Mildred J. Hill's “Good Morning to All”, Song Stories for the Kindergarten (1893).
// https://commons.wikimedia.org/wiki/File:GoodMorningToAll_1893_song.jpg
const phrases = [
  [[62,1],[64,1],[62,1],[67,1],[66,2]],
  [[62,1],[64,1],[62,1],[69,1],[67,2]],
  [[62,1],[74,1],[71,1],[67,1],[66,1],[64,1]],
  [[72,1],[71,1],[67,1],[69,1],[67,3]],
];
const beat = 390;
let offset = 0;
const score = phrases.flat().map(([note, length]) => {
  const duration = beat * length;
  const event = { note, duration, at: offset };
  offset += duration;
  return event;
});
const loopLength = offset + 650;
const idle = { phase: 'idle', remaining: 0, led: -1, buzzer: false };
export const clampDuration = (value) => Math.min(5999, Math.max(1, Math.round(Number(value) || 1)));
export const formatTime = (seconds) => [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');

export function useSimulation(initialSound = true) {
  const [duration, setDuration] = useState(12);
  const [sound, setSound] = useState(initialSound);
  const [state, setState] = useState(idle);
  const active = useRef(null);
  const frame = useRef(0);
  const output = useRef(null);
  const voice = useRef(null);
  const enabled = useRef(initialSound);
  const enableAudio = () => {
    if (!enabled.current || !window.AudioContext) return;
    output.current ??= new AudioContext();
    if (output.current.state === 'suspended') output.current.resume().catch(() => {});
  };
  const silence = () => {
    voice.current?.stop();
    voice.current = null;
  };
  const play = (frequency, ms, wave = 'triangle') => {
    silence();
    const context = output.current;
    if (!enabled.current || !context || context.state !== 'running') return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    const length = ms / 1000;
    oscillator.type = wave;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(.001, now);
    gain.gain.exponentialRampToValueAtTime(.095, now + .01);
    gain.gain.exponentialRampToValueAtTime(.001, now + length);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + length + .01);
    voice.current = oscillator;
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
      if (voice.current === oscillator) voice.current = null;
    };
  };
  const tick = (now) => {
    const run = active.current;
    if (!run) return;
    const elapsed = now - run.start;
    let next;
    if (elapsed < run.length) {
      const remaining = Math.ceil((run.length - elapsed) / 1000);
      const beep = remaining <= 5 && elapsed % 1000 < 155;
      next = { phase: 'countdown', remaining, led: Math.floor(elapsed / 170) % 5, buzzer: beep, buzzerHz:beep ? (remaining===1?1320:970) : 0 };
      if (beep && run.event !== remaining) {
        run.event = remaining;
        play(remaining === 1 ? 1320 : 970, 145, 'sine');
      }
    } else {
      const birthdayTime = elapsed - run.length;
      const cycleTime = birthdayTime % loopLength;
      const index = score.findIndex(item => cycleTime >= item.at && cycleTime < item.at + item.duration * .86);
      const item = score[index];
      const event = Math.floor(birthdayTime / loopLength) * score.length + index;
      if (item && run.event !== 'note' + event) {
        run.event = 'note' + event;
        play(440 * 2 ** ((item.note - 69) / 12), item.at + item.duration * .86 - cycleTime + 15);
      }
      next = { phase: 'birthday', remaining: 0, led: item ? index % 5 : -1, buzzer: !!item, buzzerHz:item ? 440*2**((item.note-69)/12) : 0 };
    }
    setState(previous => Object.keys(next).every(key => previous[key] === next[key]) ? previous : next);
    frame.current = requestAnimationFrame(tick);
  };
  const start = (seconds = duration) => {
    if (active.current) return;
    enableAudio();
    active.current = { start: performance.now(), length: seconds * 1000, event: null };
    setState({ phase: 'countdown', remaining: seconds, led: 0, buzzer: false });
    frame.current = requestAnimationFrame(tick);
  };
  const stop = () => {
    active.current = null;
    cancelAnimationFrame(frame.current);
    silence();
    setState(idle);
  };
  const toggleSound = () => {
    enabled.current = !enabled.current;
    setSound(enabled.current);
    if (enabled.current) {
      enableAudio();
      if (active.current) active.current.event = null;
    } else silence();
  };
  useEffect(() => () => {
    cancelAnimationFrame(frame.current);
    if (output.current) output.current.close().catch(() => {});
  }, []);
  return { duration, setDuration, sound, toggleSound, state, start, stop };
}
