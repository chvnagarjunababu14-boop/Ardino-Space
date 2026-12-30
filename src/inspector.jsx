import { AlertTriangle, BookOpen, Cable, Check, Cpu, ExternalLink, X } from 'lucide-react';
import { WireList } from './custom-circuit';
import { getDevice } from './components';

const wireCheckParts=new Set(['capacitor','ceramic','transistor','dht','relay','servo','ultrasonic']);
function PartReference({part,slot,children}) {
  const drawing=part.id==='uno'||part.family==='UNO R3 internals';
  const device=getDevice(part.id);
  const connections=device?.kind==='board'?device.pins.filter(pin=>pin.id.startsWith('Q_')):device?.pins;
  return <section className="inspector-part">
    <div className={'reference-visual '+(drawing?'has-board':'')}>
      {drawing?<img src={import.meta.env.BASE_URL+'uno-r3.webp'} alt="Arduino Uno R3"/>:<Cpu size={37} style={{color:part.color}}/>}
    </div>
    <span className="part-category"><i style={{background:part.color}}/>{part.family}</span>
    <h3>{part.name}</h3>
    <span className={'support-label '+(part.reference?'reference-only':'')}>{part.reference?'Reference only':wireCheckParts.has(part.id)?'Simplified model':'Simulated part'}</span>
    <p className="part-about">{part.about}</p>
    {part.facts?<dl className="part-facts">{part.facts.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>:<p className="part-specification">{part.spec}</p>}
    {slot&&<p className="part-specification">Current connection <strong>{slot}</strong></p>}
    {connections?.length>0&&part.id!=='breadboard'&&<div className="pin-summary" aria-label="Component terminals">{connections.map(pin=><code key={pin.id}>{pin.id}</code>)}</div>}
    {children}
    {part.doc&&<div className="reference-links"><a href={part.doc} target="_blank" rel="noreferrer"><BookOpen size={14}/> Arduino documentation <ExternalLink size={12}/></a>
      {part.pinout&&<a href={part.pinout} target="_blank" rel="noreferrer">Pinout PDF <ExternalLink size={11}/></a>}
      {part.schematic&&<a href={part.schematic} target="_blank" rel="noreferrer">Schematic PDF <ExternalLink size={11}/></a>}
    </div>}
  </section>;
}

function ModulePanel({part,instance,circuit,connectQwiic}) {
  const values=circuit.modules[instance.id]??{};
  const node=circuit.running?circuit.result.modules.find(item=>item.id===instance.id):null;
  const set=(key,value)=>circuit.setModuleInput(instance.id,key,value);
  return <div className="module-panel">
    {connectQwiic&&<button className="tool-button qwiic-connect" type="button" onClick={connectQwiic}><Cable size={15}/>Connect Qwiic</button>}
    {node&&<p className="module-reading"><b>{node.reading}</b><code>{node.bus} · {node.address}</code></p>}
    {part.controls.map(control=><label className="module-control" key={control.id}>
      <span>{control.label} <output>{values[control.id]??control.value}{control.unit}</output></span>
      <input type="range" min={control.min} max={control.max} step={control.step} value={values[control.id]??control.value} onChange={event=>set(control.id,Number(event.target.value))} aria-label={control.label}/>
    </label>)}
    {part.module==='buttons'&&<div className="module-buttons" aria-label="Modulino button inputs">
      {['A','B','C'].map(button=><button className="tool-button" type="button" key={button} aria-pressed={values.button===button} onClick={()=>set('button',values.button===button?'':button)}>Button {button}</button>)}
    </div>}
    {part.module==='knob'&&<button className="tool-button" type="button" aria-pressed={!!values.pressed} onClick={()=>set('pressed',!values.pressed)}>Encoder switch</button>}
  </div>;
}

export function Inspector({open,close,tab,setTab,part,slot,editable,model,circuit,faults,status,removeWire,selectPart,instance,connectQwiic}) {
  const problems=editable?circuit.result?.faults??[]:faults.map(message=>({message,severity:'error'}));
  const count=editable?circuit.wires.length:10;
  const showState=(!editable||circuit.checked||count>0);
  return <aside className={'inspector '+(open?'inspector-open':'')} aria-label="Inspector">
    <div className="inspector-header"><h2>Inspector</h2><button className="icon-button inspector-close" type="button" aria-label="Close inspector" title="Close inspector" onClick={close}><X size={17}/></button></div>
    <div className="inspector-tabs" aria-label="Inspector views">
      <button type="button" aria-pressed={tab==='details'} onClick={()=>setTab('details')}>Details</button>
      <button type="button" aria-pressed={tab==='diagnostics'} onClick={()=>setTab('diagnostics')}>Checks{showState&&problems.length>0&&<b>{problems.length}</b>}</button>
      {editable&&<button type="button" aria-pressed={tab==='wires'} onClick={()=>setTab('wires')}>Wires <b>{count}</b></button>}
    </div>
    <div className="inspector-scroll">
      {tab==='details'&&<PartReference part={part} slot={slot}>
        {editable&&part.module&&instance&&<ModulePanel part={part} instance={instance} circuit={circuit} connectQwiic={connectQwiic}/>}
      </PartReference>}
      {tab==='diagnostics'&&<section className="inspector-diagnostics"><h3>Wiring checks</h3>
        {problems.length?<ul className="diagnostic-list">{problems.map((problem,i)=><li key={problem.part+problem.message+i} className={problem.severity}><AlertTriangle size={15}/>{problem.part?<button type="button" onClick={()=>selectPart(problem.part)}>{problem.message}</button>:<span>{problem.message}</span>}</li>)}</ul>:<p className="circuit-hint"><Check size={15}/> No wiring faults detected.</p>}
        {editable&&circuit.running&&Object.entries(circuit.result?.analog??{}).length>0&&<div className="analog-readout">{Object.entries(circuit.result.analog).map(([pin,value])=><code key={pin}>{pin} {value}</code>)}</div>}
        {editable&&circuit.running&&circuit.result.modules.length>0&&<div className="live-modules"><h3>I²C readings</h3><ul>
          {circuit.result.modules.map(node=><li key={node.id}><button type="button" onClick={()=>{selectPart(node.id);setTab('details');}}>{node.name}</button><code>{node.address}</code><span>{node.reading}</span></li>)}
        </ul></div>}
      </section>}
      {tab==='wires'&&editable&&<section className="inspector-diagnostics"><h3>Connections</h3><WireList wires={circuit.wires} parts={model.parts} removeWire={removeWire}/></section>}
    <div className="inspector-status"><h3>Circuit status</h3><div className={'status-line '+(showState&&problems.length?'status-fault':'')}><i/>{showState&&problems.length?problems.length+' wiring '+(problems.length===1?'issue':'issues'):status}</div>
      {editable&&<small>{model.parts.length} parts · {count} wires</small>}
      {!editable&&tab==='details'&&<dl className="part-facts circuit-pinout">
        <div><dt>LED outputs</dt><dd>D3 · D5 · D6 · D9 · D10</dd></div>
        <div><dt>Start / Stop</dt><dd>D2 / D4</dd></div>
        <div><dt>Buzzer</dt><dd>D8</dd></div>
        <div><dt>LCD</dt><dd>A4 / A5</dd></div>
      </dl>}
    </div>
    </div>
  </aside>;
}
