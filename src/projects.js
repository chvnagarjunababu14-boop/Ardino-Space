export const starter = { id:'birthday', name:'Birthday Lights', parts:[] };
const storageKey = 'arduino-workbench-models-v1';
const shelfKey = 'arduino-workbench-favorites-v1';

function load(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : fallback;
  } catch {
    return fallback;
  }
}
export function readModels() { return load(storageKey,[]); }
export function readFavorites() { return load(shelfKey,[]); }
export function saveModels(models) { localStorage.setItem(storageKey,JSON.stringify(models)); }
export function saveFavorites(favorites) { localStorage.setItem(shelfKey,JSON.stringify(favorites)); }

const landingSpots = [[0,0],[-3.8,1.8],[3.8,1.8],[-3.8,-1.5],[3.8,-1.5],[0,2.7],[0,-2.7],[-2,-3.8],[2,-3.8]];
export function nextPart(type, parts) {
  const [x,y] = landingSpots.find(([x,y])=>parts.every(part=>Math.hypot(part.x-x,part.y-y)>1.45))
    ?? [((parts.length*7)%18-9)*.55,((parts.length*5)%13-7)*.55];
  return {id:crypto.randomUUID(),type,x,y,rotation:0};
}
