import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Cable, Play, Square, Trash2 } from 'lucide-react';
import { catalogById } from './library';
import { digitalPins, getDevice } from './components';
import { defaultProgram, evaluateCircuit } from './electrical';
import { formatTime } from './simulation';

export const noWires = [];

export function useCustomCircuit(enabled,model,sim) {
  const program=model.program??defaultProgram;
  const wires=model.wires??noWires;
  const [running,setRunning]=useState(false);
  const [high,setHigh]=useState(true);
  const [closed,setClosed]=useState({});
  const [modules,setModules]=useState({});
  const [checked,setChecked]=useState(false);
  const timers=useRef(new Map());
  const audio=useRef(null);
  const tone=useRef(null);
  const previousInput=useRef({start:false,stop:false});
  const birthday=program.mode==='birthday';
  const result=useMemo(()=>enabled?evaluateCircuit(model.parts,wires,program,{
    high:!running||high,led:birthday?(running?sim.state.led:0):-1,buzzer:birthday&&running&&sim.state.buzzer,
    frequency:sim.state.buzzerHz,closed,modules,
  }):null,[enabled,model.parts,wires,program,running,high,birthday,sim.state.led,sim.state.buzzer,sim.state.buzzerHz,closed,modules]);
  const errorCount=result?.faults.filter(fault=>fault.severity==='error').length??0;
  const safelyRunning=running&&!errorCount;
  const activeBuzzer=safelyRunning&&Object.values(result.powered).find(device=>device.tone);
  const frequency=activeBuzzer?(activeBuzzer.frequency??(birthday?sim.state.buzzerHz??0:660)):0;
  function stopTone() {
    tone.current?.stop();
    tone.current=null;
  }
  function run() {
    setChecked(true);
    if(errorCount) return;
    if(window.AudioContext) {
      audio.current??=new AudioContext();
      if(audio.current.state==='suspended') audio.current.resume().catch(()=>{});
    }
    setHigh(true);
    setRunning(true);
    if(birthday) sim.start();
  }
  function stop() {
    setRunning(false);
    setHigh(true);
    sim.stop();
    stopTone();
  }
  function press(id) {
    const part=model.parts.find(part=>part.id===id);
    const kind=getDevice(part?.type)?.kind;
    const module=catalogById[part?.type]?.module;
    if(module==='buttons') {setModuleInput(id,'button',modules[id]?.button?'':'A');return;}
    if(module==='knob') {setModuleInput(id,'pressed',!modules[id]?.pressed);return;}
    if(kind!=='button'&&kind!=='switch'&&part?.type!=='pir') return;
    if(kind==='switch'||part.type==='pir') {setClosed(current=>({...current,[id]:!current[id]}));return;}
    clearTimeout(timers.current.get(id));
    setClosed(current=>({...current,[id]:true}));
    timers.current.set(id,setTimeout(()=>{
      setClosed(current=>({...current,[id]:false}));
      timers.current.delete(id);
    },240));
  }
  function setModuleInput(id,key,value) {
    setModules(current=>({...current,[id]:{...current[id],[key]:value}}));
  }
  useEffect(()=>{
    if(!running||!['blink','modulino'].includes(program.mode)) return;
    const id=setInterval(()=>setHigh(value=>!value),550);
    return ()=>clearInterval(id);
  },[running,program.mode]);
  useEffect(()=>{
    if(running&&errorCount) stop();
  },[running,errorCount]);
  useEffect(()=>{
    if(!safelyRunning||!birthday) return;
    if(result.stopHigh&&!previousInput.current.stop) sim.stop();
    else if(result.startHigh&&!previousInput.current.start) sim.start();
    previousInput.current={start:result.startHigh,stop:result.stopHigh};
  },[safelyRunning,birthday,result?.startHigh,result?.stopHigh]);
  useEffect(()=>{
    stopTone();
    if(!frequency||!audio.current) return;
    const context=audio.current;
    const oscillator=context.createOscillator();
    const gain=context.createGain();
    oscillator.type='triangle';
    oscillator.frequency.value=frequency;
    gain.gain.setValueAtTime(0,context.currentTime);
    gain.gain.linearRampToValueAtTime(.048,context.currentTime+.014);
    oscillator.connect(gain).connect(context.destination);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
    oscillator.start();
    tone.current=oscillator;
    return stopTone;
  },[frequency]);
  useEffect(()=>()=>{timers.current.forEach(clearTimeout);stopTone();audio.current?.close().catch(()=>{});},[]);
  const line=birthday?(sim.state.phase==='birthday'?'HAPPY BIRTHDAY':sim.state.phase==='countdown'?'Countdown  '+formatTime(sim.state.remaining)+'s':'Press Start'):'Circuit online';
  const visual=useMemo(()=>({
    result:safelyRunning?result:{wireSignal:Object.fromEntries(Object.entries(result?.wireSignal??{}).map(([id,state])=>[id,{fault:state.fault,high:false}]))},
    line,
  }),[safelyRunning,result,line]);
  return {program,wires,result,errorCount,running:safelyRunning,checked,visual,run,stop,press,modules,setModuleInput};
}

export function WireList({wires,parts,removeWire}) {
  const names=Object.fromEntries(parts.map(part=>[part.id,catalogById[part.type]?.name??'Component']));
  const endpoint=point=>(names[point.part]??'Missing part')+' '+point.pin;
  if(!wires.length) return <p className="circuit-hint">No wires added yet.</p>;
  return <ul className="wire-list">{wires.map(wire=><li key={wire.id}><Cable size={13}/><span>{endpoint(wire.from)} <b>→</b> {endpoint(wire.to)}</span><button type="button" className="icon-button" aria-label={'Remove wire '+endpoint(wire.from)+' to '+endpoint(wire.to)} title="Remove wire" onClick={()=>removeWire(wire.id)}><Trash2 size={14}/></button></li>)}</ul>;
}

export function CircuitControls({circuit,updateProgram,wireMode,toggleWires,onDiagnostics}) {
  const {program,errorCount,running}=circuit;
  function run() {
    circuit.run();
    if(errorCount) onDiagnostics();
  }
  function change(fields) {
    circuit.stop();
    updateProgram({...program,...fields});
  }
  return <div className="circuit-toolbar">
      <button type="button" className="tool-button" aria-pressed={wireMode} title="Wire parts" onClick={toggleWires}><Cable size={16}/><span>Wire</span></button>
      <label className="program-picker"><span>Program</span><select aria-label="Circuit program" value={program.mode} onChange={e=>change({mode:e.target.value})}><option value="blink">Blink</option><option value="steady">Digital HIGH</option><option value="birthday">Birthday Lights</option><option value="modulino">Modulino</option></select></label>
      {program.mode!=='birthday'&&<label className="program-picker pin-picker"><span>Output</span><select aria-label="Output pin" value={program.pin} onChange={e=>change({pin:e.target.value})}>{digitalPins.map(pin=><option key={pin}>{pin}</option>)}</select></label>}
      <button type="button" className="run-button start" onClick={run} disabled={running}><Play size={13} fill="currentColor"/>Run</button>
      <button type="button" className="run-button stop" disabled={!running} onClick={circuit.stop}><Square size={11} fill="currentColor"/>Stop</button>
      <button type="button" className="tool-button inspect-toggle" aria-label="Circuit diagnostics and wires" title="Diagnostics and wires" onClick={onDiagnostics}><AlertTriangle size={16}/>{errorCount>0&&<b>{errorCount}</b>}</button>
  </div>;
}
