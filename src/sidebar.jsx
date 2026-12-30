import { useState } from 'react';
import { BookOpen, Box, Cable, CircuitBoard, Cpu, ExternalLink, Layers3, PanelLeftClose, Plus, Search, Star } from 'lucide-react';
import { catalog } from './library';
import { hardwareIndex, hardwareReferences } from './hardware';
import { readFavorites, saveFavorites, starter } from './projects';

const runnable= catalog.filter(part=>part.doc);
const promoted=new Set(runnable.map(part=>part.legacyFavorite));
const official = [...runnable,...hardwareReferences.filter(part=>!promoted.has(part.id))];
const groups = {parts:['All','Controller','LED','Input','Output','Display','Passive','Sensor','Power','Prototyping','Modulino'],hardware:['All','Boards','UNO R3 internals','Shields','Modules','Kits']};

function familyOf(part,mode) {
  if(mode!=='hardware') return part.family;
  return part.family==='Controller'?'Boards':part.family==='Modulino'?'Modules':part.family;
}
function PartIcon({part}) {
  const Icon=part.family==='UNO R3 internals'||part.family==='Controller'||part.family==='Boards'?Cpu:['Shields','Modules','Modulino'].includes(part.family)?Layers3:part.family==='Prototyping'?Cable:null;
  return <span className="part-swatch" style={{'--part-color':part.color}}>{Icon?<Icon size={16}/>:<i/>}</span>;
}
export function Sidebar({model,models,switchModel,createModel,rename,collapsed,close,editable,addPart,preview,inspect,view}) {
  const [query,setQuery]=useState('');
  const [mode,setMode]=useState('parts');
  const [family,setFamily]=useState('All');
  const [favorites,setFavorites]=useState(readFavorites);
  const [favoritesOnly,setFavoritesOnly]=useState(false);
  const [shelfError,setShelfError]=useState('');
  const isFavorite=part=>favorites.includes(part.id)||favorites.includes(part.legacyFavorite);
  const list=(mode==='parts'?catalog:official).filter(part=>
    (!favoritesOnly||isFavorite(part))&&
    (family==='All'||familyOf(part,mode)===family)&&
    (part.name+' '+part.family+' '+part.spec).toLowerCase().includes(query.trim().toLowerCase())
  );
  function toggleFavorite(part) {
    const next=isFavorite(part)?favorites.filter(item=>item!==part.id&&item!==part.legacyFavorite):[...favorites,part.id];
    setFavorites(next);
    try {saveFavorites(next);setShelfError('');}
    catch {setShelfError('Favorites could not be saved.');}
  }
  function switchLibrary(next) {setMode(next);setFamily('All');}
  return <aside id="component-sidebar" className={'sidebar '+(collapsed?'sidebar-hidden':'')} inert={collapsed||undefined}>
    <section className="project-section">
      <div className="section-heading"><h2>Models</h2><button className="icon-button sidebar-close" type="button" aria-label="Close component library" title="Close library" onClick={close}><PanelLeftClose size={16}/></button></div>
      <button type="button" className="create-model" onClick={()=>{switchLibrary('parts');setQuery('');setFavoritesOnly(false);createModel();}}><Plus size={16}/>Create a new model</button>
      <div className="project-list">{[starter,...models].map(project=><button type="button" className={'project-link '+(project.id===model.id?'active':'')} key={project.id} aria-current={project.id===model.id?'true':undefined} onClick={()=>switchModel(project.id)}>
        {project.id===starter.id?<CircuitBoard size={16}/>:<Box size={15}/>}
        <span>{project.name||'Untitled model'}</span><small>{project.id===starter.id?'Demo':project.parts.length}</small>
      </button>)}</div>
      {editable&&<label className="rename-label">Model name<input maxLength={40} value={model.name} onChange={event=>rename(event.target.value)} onBlur={()=>{if(!model.name.trim())rename('Untitled model');}}/></label>}
    </section>
    <section className="library-section" aria-label="Hardware library">
      <div className="section-heading"><h2>Hardware library</h2><small>{list.length}</small></div>
      <div className="library-tabs" aria-label="Library collections">
        <button type="button" aria-pressed={mode==='parts'} onClick={()=>switchLibrary('parts')}>Parts</button>
        <button type="button" aria-pressed={mode==='hardware'} onClick={()=>switchLibrary('hardware')}>Arduino hardware</button>
      </div>
      <div className="search-row">
        <label className="search-field"><Search size={15}/><input type="search" aria-label="Search components" placeholder="Search components" value={query} onChange={event=>setQuery(event.target.value)}/></label>
        <button type="button" className="icon-button filter" aria-pressed={favoritesOnly} aria-label="Show favorite components" title="Favorites" onClick={()=>setFavoritesOnly(!favoritesOnly)}><Star size={15}/></button>
      </div>
      <label className="family-filter"><span>Category</span><select value={family} onChange={event=>setFamily(event.target.value)}>{groups[mode].map(group=><option key={group} value={group}>{group==='All'?'All categories':group}</option>)}</select></label>
      <div className="catalog-list">
        {!list.length&&<p className="no-results">No matching components.</p>}
        {list.map(part=>{
          const favorite=isFavorite(part);
          return <div className={'catalog-row '+(preview===part.id?'previewing':'')} key={part.id} onMouseEnter={()=>{if(!part.reference)view.current?.highlight(part.id);}} onMouseLeave={()=>view.current?.highlight(null)}>
            <button type="button" className="catalog-main" aria-pressed={preview===part.id} onClick={()=>inspect(part.id)}><PartIcon part={part}/><span><b>{part.name}</b><small>{part.reference?part.family:part.spec}</small></span></button>
            <button type="button" className={'icon-button favorite '+(favorite?'starred':'')} aria-pressed={favorite} aria-label={'Favorite '+part.name} title="Favorite" onClick={()=>toggleFavorite(part)}><Star size={13}/></button>
            {editable&&!part.reference&&<button type="button" className="icon-button add-part" aria-label={'Add '+part.name} title={'Add '+part.name} onClick={()=>addPart(part.id)}><Plus size={16}/></button>}
          </div>;
        })}
        {shelfError&&<p className="no-results" role="status">{shelfError}</p>}
      </div>
    </section>
    <a className="sidebar-source" href={hardwareIndex} target="_blank" rel="noreferrer"><BookOpen size={14}/> Arduino hardware index <ExternalLink size={12}/></a>
  </aside>;
}
