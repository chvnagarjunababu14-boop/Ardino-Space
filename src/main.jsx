import { useEffect, useRef, useState } from 'react';
import { Aperture, BookOpen, Box, ChevronRight, Cpu, Crosshair, ExternalLink, Grid2X2, PanelLeftOpen, PanelRightOpen, Play, RotateCw, Square, Trash2, X } from 'lucide-react';
import { createRoot } from 'react-dom/client';
import { catalogById } from './library';
import { hardwareById } from './hardware';
import { Sidebar } from './sidebar';
import { Inspector } from './inspector';
import { nextPart, readModels, saveModels, starter } from './projects';
import { clampDuration, formatTime, useSimulation } from './simulation';
import { createWorkbench } from './workbench';
import { CircuitControls, useCustomCircuit } from './custom-circuit';
import { endpointKey } from './components';
import { qwiicBoardPins, qwiicPins } from './official-parts';
import './styles.css';

function ComponentDetails({part, slot}) {
  return <>
    <div className="part-category"><i style={{background:part.color}}/>{part.family}</div>
    <strong className="part-name">{part.name}</strong>
    <code className="part-spec">{part.spec}</code>
    <p>{part.about}</p>
    {slot && <small className="part-slot">Current connection <b>{slot}</b></small>}
  </>;
}

function Scene({model,updateParts,updateModel,view,selected,setSelected,preview,inspectorOpen,setInspectorOpen,tab,setTab}) {
  const editable = model.id !== starter.id;
  const sim = useSimulation(!editable);
  const circuit = useCustomCircuit(editable,model,sim);
  const canvas = useRef(null);
  const stage = useRef(null);
  const live = useRef(null);
  live.current = {sim,model,updateParts,updateModel,setSelected,circuit};
  const wiring = useRef([]);
  const [faults,setFaults] = useState([]);
  const [error,setError] = useState('');
  const [hover,setHover] = useState(null);
  const [camera,setCamera] = useState('orbit');
  const [wireMode,setWireMode] = useState(false);
  const [pin,setPin] = useState(null);
  const [wireSource,setWireSource] = useState(null);
  function start() { if (!wiring.current.length) live.current.sim.start(); }
  function stop() { live.current.sim.stop(); }
  useEffect(() => {
    try {
      const api = createWorkbench(canvas.current,{
        editable, read:()=>live.current.sim, start, stop,
        getParts:()=>live.current.model.parts,
        onInspect:setHover,
        onSelect:id=>live.current.setSelected(id),
        onMove:(id,x,y)=>live.current.updateParts(parts=>parts.map(part=>part.id===id?{...part,x,y}:part)),
        onRemove:id=>live.current.updateParts(parts=>parts.filter(part=>part.id!==id)),
        onPin:setPin,
        onWireStart:setWireSource,
        onPartPress:id=>live.current.circuit.press(id),
        onConnect(from,to) {
          const a=endpointKey(from),b=endpointKey(to);
          if(a===b) return;
          const id=crypto.randomUUID();
          live.current.updateModel(current=>{
            const wires=current.wires??[];
            if(wires.some(wire=>[a,b].includes(endpointKey(wire.from))&&[a,b].includes(endpointKey(wire.to)))) return current;
            return {...current,wires:[...wires,{id,from,to}]};
          });
        },
        onWiring(problems) {
          wiring.current=problems;
          setFaults(problems);
          if (problems.length) stop();
        },
      });
      view.current=api;
      return ()=>{view.current=null;api.dispose();};
    } catch (caught) {
      console.error(caught);
      setError('The 3D workbench requires WebGL. Enable hardware acceleration and reload.');
    }
  },[editable,view]);
  useEffect(()=>view.current?.syncParts(model.parts),[model.parts,view]);
  useEffect(()=>view.current?.select(selected),[selected,view]);
  useEffect(()=>view.current?.syncWires(circuit.wires),[circuit.wires,view]);
  useEffect(()=>view.current?.setWireMode(wireMode),[wireMode,view]);
  useEffect(()=>{if(editable)view.current?.renderCircuit(circuit.visual);},[editable,circuit.visual,view]);
  function keyboard(event) {
    if (event.key==='Escape') { setHover(null); setSelected(null); if (!editable) stop(); else setWireMode(false); }
    if (editable) {
      if(event.key.toLowerCase()==='w'&&!event.repeat) setWireMode(value=>!value);
      return;
    }
    if (event.key.toLowerCase()==='m') sim.toggleSound();
    if (sim.state.phase==='idle' && (event.key==='+' || event.key==='-')) sim.setDuration(clampDuration(sim.duration+(event.key==='+' ? 1 : -1)));
  }
  const inspected = hover && catalogById[hover.type];
  const picked = model.parts.find(part=>part.id===selected);
  const inspectorPart=hardwareById[preview]??catalogById[preview]??catalogById[picked?.type]??inspected??catalogById.uno;
  const instance=picked?.type===inspectorPart.id?picked:model.parts.find(part=>part.id===hover?.id&&part.type===inspectorPart.id);
  const qwiicBoards=model.parts.filter(part=>part.type==='unoR4Wifi');
  const canConnectQwiic=editable&&inspectorPart.module&&instance&&qwiicBoards.length===1&&!circuit.wires.some(wire=>wire.from.part===instance.id||wire.to.part===instance.id);
  function connectQwiic() {
    if(!canConnectQwiic) return;
    const wires=qwiicPins.map((pin,i)=>({
      id:crypto.randomUUID(),from:{part:qwiicBoards[0].id,pin:qwiicBoardPins[i]},to:{part:instance.id,pin},
    }));
    updateModel(current=>{
      if((current.wires??[]).some(wire=>wire.from.part===instance.id||wire.to.part===instance.id)) return current;
      return {...current,wires:[...(current.wires??[]),...wires]};
    });
  }
  const bounds = stage.current?.getBoundingClientRect();
  const tooltipStyle = bounds && hover ? {
    left:Math.max(12,Math.min(hover.x-bounds.left+15,bounds.width-254)),
    top:Math.max(60,Math.min(hover.y-bounds.top+15,bounds.height-234)),
  } : undefined;
  const status=editable ? circuit.running?'Circuit running':model.parts.length?'Ready to wire':'Blank model' : {idle:'Ready',countdown:'Countdown',birthday:'Birthday mode'}[sim.state.phase];
  function showDiagnostics() {setTab('diagnostics');setInspectorOpen(true);}
  return <><main className="workbench" onKeyDown={keyboard}>
    <div className="viewport-header">
      <h2>Circuit view</h2>
      <div className="view-controls" aria-label="Camera views">
        {[[ 'orbit','Orbit',Aperture ],[ 'top','Top',Grid2X2 ],[ 'close','Detail',Crosshair ]].map(([id,label,Icon])=><button type="button" key={id} className="icon-button" title={label} aria-label={id==='close'?'Close-up view':label+' view'} aria-pressed={camera===id} onClick={()=>{setCamera(id);view.current?.setView(id);}}><Icon size={15}/><span>{label}</span></button>)}
      </div>
    </div>
    <div className="viewport" ref={stage}>
    <p id="workbench-help" className="sr-only">Drag empty space to orbit. Scroll or pinch to zoom. Hover to inspect a component. Drag a component to move it. Select a component and press Delete to remove it. In a custom model, choose Wire or press W to expose terminals, then drag or tap two pins to connect them.</p>
    <canvas ref={canvas} className="workbench-canvas" tabIndex={0} aria-label="Interactive Arduino circuit model" aria-describedby="workbench-help"/>
    {editable && !model.parts.length && !error && <div className="empty-stage"><Box size={30}/><strong>Blank workbench</strong><p>Add a component from the library, then drag it into place.</p></div>}
    {inspected && !wireMode && <div className="hover-detail" style={tooltipStyle} role="tooltip"><ComponentDetails part={inspected} slot={hover.slot}/></div>}
    <div className="model-status" role="status" aria-live="polite">
      {error || (faults.length>0 && <><strong>Wiring fault</strong><span>{faults[0]}{faults.length>1?' +'+(faults.length-1)+' more':''}</span></>)}
    </div>
    {editable&&wireMode&&<div className="wire-guide" role="status">{pin?<><strong>{pin.name} · {pin.pin}</strong>{pin.description&&<span>{pin.description}</span>}</>:wireSource?<strong>From {wireSource.name} {wireSource.pin} · pick the other pin</strong>:<span>Drag from pin to pin, or tap two pins to connect.</span>}</div>}
    {editable && picked && !wireMode && <div className="selection-controls circuit-selection">
      <strong>{catalogById[picked.type]?.name}</strong>
      <button type="button" className="icon-button" title="Rotate part" aria-label="Rotate part" onClick={()=>updateParts(parts=>parts.map(part=>part.id===picked.id?{...part,rotation:((part.rotation??0)+Math.PI/4)%(2*Math.PI)}:part))}><RotateCw size={16}/></button>
      <button type="button" className="icon-button" title="Remove part" aria-label="Remove part" onClick={()=>{updateParts(parts=>parts.filter(part=>part.id!==picked.id));setSelected(null);}}><Trash2 size={16}/></button>
      <button type="button" className="icon-button" title="Clear selection" aria-label="Clear selection" onClick={()=>setSelected(null)}><X size={16}/></button>
    </div>}
    </div>
    <div className="viewport-footer">
      {!editable ? <>
        <div className="sequence-label"><strong>Birthday sequence</strong><code>{formatTime(sim.state.phase==='idle'?sim.duration:sim.state.remaining)}</code></div>
        <div className="run-controls">
          <button type="button" className="run-button start" onClick={start} disabled={!!error||faults.length>0||sim.state.phase!=='idle'}><Play size={14} fill="currentColor"/>Start</button>
          <button type="button" className="run-button stop" onClick={stop}><Square size={12}/>Stop</button>
        </div>
      </>:<CircuitControls circuit={circuit} wireMode={wireMode} toggleWires={()=>setWireMode(value=>!value)} onDiagnostics={showDiagnostics}
        updateProgram={program=>updateModel(current=>({...current,program}))}/>}
    </div>
  </main>
  {inspectorOpen&&<button className="inspector-scrim" type="button" aria-label="Dismiss inspector" onClick={()=>setInspectorOpen(false)}/>}
  <Inspector open={inspectorOpen} close={()=>setInspectorOpen(false)} tab={tab} setTab={setTab} part={inspectorPart} slot={inspected?.id===inspectorPart.id?hover.slot:undefined}
    editable={editable} model={model} circuit={circuit} faults={faults} status={status} selectPart={setSelected} instance={instance}
    connectQwiic={canConnectQwiic?connectQwiic:undefined}
    removeWire={id=>updateModel(current=>({...current,wires:(current.wires??[]).filter(wire=>wire.id!==id)}))}/>
  </>;
}

function App() {
  const [models,setModels] = useState(readModels);
  const [active,setActive] = useState(starter.id);
  const [collapsed,setCollapsed] = useState(()=>matchMedia('(max-width: 720px)').matches);
  const [preview,setPreview] = useState(null);
  const [inspectorOpen,setInspectorOpen]=useState(false);
  const [tab,setTab]=useState('details');
  const [selection,setSelection] = useState(null);
  const [saveError,setSaveError] = useState('');
  const view = useRef(null);
  const model = models.find(item=>item.id===active) ?? starter;
  const editable = model.id!==starter.id;
  useEffect(()=>{
    try { saveModels(models); setSaveError(''); }
    catch { setSaveError('Model changes could not be saved to this browser.'); }
  },[models]);
  function switchModel(id) {
    setActive(id);
    setSelection(null);
    setPreview(null);
    setTab('details');
    if (matchMedia('(max-width: 720px)').matches) setCollapsed(true);
  }
  function createModel() {
    const id=crypto.randomUUID();
    setModels(current=>[...current,{id,name:'Model '+(current.length+1),parts:[],wires:[]}]);
    setActive(id);
    setSelection(null);
    setPreview(null);
    setTab('details');
  }
  function updateParts(update) {
    updateModel(current=>{
      const parts=update(current.parts);
      const ids=new Set(parts.map(part=>part.id));
      return {...current,parts,wires:(current.wires??[]).filter(wire=>ids.has(wire.from.part)&&ids.has(wire.to.part))};
    });
  }
  function updateModel(update) {
    setModels(current=>current.map(item=>item.id===active?update(item):item));
  }
  function addPart(type) {
    const item=nextPart(type,model.parts);
    updateParts(parts=>[...parts,item]);
    setSelection(item.id);
    setPreview(null);
    setTab('details');
    if (matchMedia('(max-width: 720px)').matches) setCollapsed(true);
  }
  function inspect(id) {
    setPreview(id);
    setTab('details');
    setInspectorOpen(true);
    if(matchMedia('(max-width: 720px)').matches) setCollapsed(true);
  }
  return <div className="app">
    <header className="app-header">
      <div className="app-brand"><Cpu size={24}/><span>Circuitbench<span>.</span></span></div>
      <div className="breadcrumb"><span>Workbench</span><ChevronRight size={13}/><h1>{model.name||'Untitled model'}</h1></div>
      <div className="header-tools">
        {collapsed&&<button type="button" className="icon-button header-tool" aria-label="Open component library" title="Open library" onClick={()=>{setInspectorOpen(false);setCollapsed(false);}}><PanelLeftOpen size={17}/><span>Library</span></button>}
        <button type="button" className="icon-button header-tool inspector-trigger" aria-label="Open inspector" title="Open inspector" onClick={()=>{if(matchMedia('(max-width: 720px)').matches)setCollapsed(true);setInspectorOpen(true);}}><PanelRightOpen size={17}/><span>Inspector</span></button>
        <a className="docs-link" href="https://docs.arduino.cc/" aria-label="Arduino Docs" target="_blank" rel="noreferrer"><BookOpen size={16}/><span>Arduino Docs</span><ExternalLink size={12}/></a>
      </div>
    </header>
    <div className={'app-body '+(collapsed?'with-sidebar-closed':'')}>
    <Sidebar model={model} models={models} switchModel={switchModel} createModel={createModel} rename={name=>setModels(current=>current.map(item=>item.id===active?{...item,name}:item))}
      collapsed={collapsed} close={()=>setCollapsed(true)} editable={editable} addPart={addPart} preview={preview} inspect={inspect} view={view}/>
    {!collapsed && <button className="sidebar-scrim" type="button" aria-label="Close component library" onClick={()=>setCollapsed(true)}/>}
    <Scene key={model.id} model={model} updateParts={updateParts} updateModel={updateModel} view={view} selected={selection} setSelected={id=>{setSelection(id);if(id)setPreview(null);}}
      preview={preview} inspectorOpen={inspectorOpen} setInspectorOpen={setInspectorOpen} tab={tab} setTab={setTab}/>
    {saveError && <div className="save-error" role="status">{saveError}</div>}
    </div>
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
