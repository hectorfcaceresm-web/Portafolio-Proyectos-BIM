// v6 viewer with Pointer Events + backdrop close + back button + fit-to-screen
const cards = Array.from(document.querySelectorAll('.card'));
const viewer = document.getElementById('viewer');
const backdrop = document.getElementById('backdrop');
const canvas = document.getElementById('canvas');
const imgFull = document.getElementById('fullImg');
imgFull.setAttribute('draggable','false');

const btnClose = document.getElementById('btnClose');
const btnPrev = document.getElementById('btnPrev');
const btnNext = document.getElementById('btnNext');
const btnReset = document.getElementById('btnReset');

let album = [];
let albumIndex = 0;

let scale = 1, baseScale = 1, minScale = 0.25, maxScale = 12;
let tx = 0, ty = 0;

// Pointer state
const active = new Map();
let startDist = 0;
let startScale = 1;
let anchorX = 0, anchorY = 0;
let dragId = null;
let lastTap = 0;
let openedViaHistory = false;

function apply(){ imgFull.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`; }
function fitToScreen(){
  const r = canvas.getBoundingClientRect();
  const iw = imgFull.naturalWidth || imgFull.width;
  const ih = imgFull.naturalHeight || imgFull.height;
  if(!iw || !ih) { baseScale = 1; }
  else{
    baseScale = Math.min(r.width/iw, r.height/ih);
  }
  minScale = Math.max(0.1, baseScale * 0.5); // permitir alejar un poco más si se quiere
  scale = baseScale;
  // centrar
  const cx = (r.width - iw*scale)/2;
  const cy = (r.height - ih*scale)/2;
  tx = cx; ty = cy;
  apply();
}
function reset(){ scale = baseScale; fitToScreen(); }

function open(){
  if(viewer.classList.contains('hidden')){
    document.body.classList.add('modal-open');
    viewer.classList.remove('hidden'); viewer.setAttribute('aria-hidden','false');
    // push history state so back closes
    openedViaHistory = true;
    try{ history.pushState({viewer:true}, ''); }catch{}
    canvas.focus();
  }
}
function _closeNoHistory(){
  viewer.classList.add('hidden'); viewer.setAttribute('aria-hidden','true');
  document.body.classList.remove('modal-open');
}
function close(){
  if(!viewer.classList.contains('hidden')){
    _closeNoHistory();
    // if we pushed, go back one step to keep history clean
    try{ if(openedViaHistory){ openedViaHistory = false; history.back(); } }catch{}
  }
}

function load(i){
  albumIndex = (i + album.length) % album.length;
  imgFull.onload = ()=> fitToScreen();
  imgFull.src = album[albumIndex];
}

cards.forEach(c=>{
  c.querySelector('.btn.open').addEventListener('click', ()=>{
    album = (c.dataset.images || '').split(',').filter(Boolean);
    if(!album.length) return;
    load(0); open();
  });
});

btnClose.addEventListener('click', close);
btnPrev.addEventListener('click', ()=> load(albumIndex-1));
btnNext.addEventListener('click', ()=> load(albumIndex+1));
btnReset.addEventListener('click', reset);

// Backdrop click closes
backdrop.addEventListener('click', close);

// Handle browser back to close viewer
window.addEventListener('popstate', (e)=>{
  if(!viewer.classList.contains('hidden')){
    _closeNoHistory();
  }
});

// Wheel zoom (desktop)
canvas.addEventListener('wheel', e=>{
  e.preventDefault();
  const r = canvas.getBoundingClientRect();
  const mx = e.clientX - r.left, my = e.clientY - r.top;
  const factor = Math.exp(-e.deltaY * 0.0015);
  let newScale = Math.max(minScale, Math.min(maxScale, scale * factor));
  const ix = (mx - tx) / scale, iy = (my - ty) / scale;
  tx = mx - ix * newScale; ty = my - iy * newScale;
  scale = newScale; apply();
}, {passive:false});

// Unified Pointer Events (mouse/touch)
canvas.addEventListener('pointerdown', (e)=>{
  canvas.setPointerCapture(e.pointerId);
  active.set(e.pointerId, {x:e.clientX, y:e.clientY});

  // Double-tap to reset (touch)
  const now = Date.now();
  if (e.pointerType !== 'mouse' && now - lastTap < 300 && active.size <= 1){
    reset();
    e.preventDefault();
    lastTap = 0;
    return;
  }
  lastTap = now;

  if (active.size === 1){
    dragId = e.pointerId;
  } else if (active.size === 2){
    const pts = Array.from(active.values());
    startDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    startScale = scale;
    const r = canvas.getBoundingClientRect();
    const mx = (pts[0].x + pts[1].x)/2 - r.left;
    const my = (pts[0].y + pts[1].y)/2 - r.top;
    anchorX = (mx - tx) / scale;
    anchorY = (my - ty) / scale;
    dragId = null;
  }
}, {passive:false});

canvas.addEventListener('pointermove', (e)=>{
  if(!active.has(e.pointerId)) return;
  const prev = active.get(e.pointerId);
  const dx = e.clientX - prev.x;
  const dy = e.clientY - prev.y;
  active.set(e.pointerId, {x:e.clientX, y:e.clientY});

  if (active.size === 1 && dragId === e.pointerId){
    tx += dx; ty += dy; apply();
  } else if (active.size >= 2){
    const pts = Array.from(active.values());
    const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    let newScale = startScale * (dist / Math.max(1, startDist));
    newScale = Math.max(minScale, Math.min(maxScale, newScale));
    const r = canvas.getBoundingClientRect();
    const mx = (pts[0].x + pts[1].x)/2 - r.left;
    const my = (pts[0].y + pts[1].y)/2 - r.top;
    tx = mx - anchorX * newScale;
    ty = my - anchorY * newScale;
    scale = newScale;
    apply();
  }
}, {passive:false});

function endPointer(e){
  active.delete(e.pointerId);
  if (active.size < 2) startDist = 0;
  if (dragId === e.pointerId) dragId = null;
}
canvas.addEventListener('pointerup', endPointer, {passive:false});
canvas.addEventListener('pointercancel', endPointer, {passive:false});
canvas.addEventListener('pointerleave', (e)=>{ if(active.has(e.pointerId)) endPointer(e); }, {passive:false});

// Keyboard (desktop)
window.addEventListener('keydown', e=>{
  if(viewer.classList.contains('hidden')) return;
  if(e.key==='Escape') close();
  if(e.key==='ArrowRight') load(albumIndex+1);
  if(e.key==='ArrowLeft') load(albumIndex-1);
  if(e.key==='0') reset();
});

// Refit on resize/orientation change
window.addEventListener('resize', ()=>{
  if(!viewer.classList.contains('hidden')) fitToScreen();
});
