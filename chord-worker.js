// ChordMini 2E1D, browser port. See THIRD_PARTY.md for attribution.
'use strict';
const upstream='https://raw.githubusercontent.com/ptnghia-j/ChordMini/aa6e3a8d7b017f082fd2aaff9329d5c26af49c03/checkpoints/2e1d_model_best.pth';
const dist='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
async function verified(bytes,hash){
 const h=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 if(Array.from(h,x=>x.toString(16).padStart(2,'0')).join('')!==hash)throw Error('Digest mismatch');
 return bytes
}
async function buildGraph(meta,checkpoint){
 // Only copy byte ranges. Never execute or deserialize Python pickles.
 const bytes=await verified(checkpoint,meta.checkpoint);
 const compressed=Uint8Array.from(atob(meta.data),c=>c.charCodeAt(0));
 const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
 const parts=new Uint8Array(await new Response(stream).arrayBuffer());
 const graph=new Uint8Array(meta.length);
 let pos=0,p=0;
 for(const [start,src,length] of meta.chunks){
  const n=start-pos;
  graph.set(parts.subarray(p,p+n),pos);p+=n;
  graph.set(bytes.subarray(src,src+length),start);pos=start+length
 }
 graph.set(parts.subarray(p),pos);
 return verified(graph,meta.graph)
}
async function downloadAssets(){
 let total=0,mark=-1;
 async function download(url,size,sha384){
  const r=await fetch(url,{cache:'force-cache',credentials:'omit'});
  if(!r.ok)throw Error('HTTP '+r.status);
  const reader=r.body.getReader(),bytes=new Uint8Array(size);
  let pos=0;
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   bytes.set(value,pos);pos+=value.length;total+=value.length;
   const mb=Math.floor(total/1000000);
   if(mb!==mark){mark=mb;postMessage({status:'กำลังโหลด ChordMini · '+mb+' / 39 MB'})}
  }
  if(pos!==size)throw Error('Incomplete model download');
  if(sha384){
   const hash=await crypto.subtle.digest('SHA-384',bytes);
   if(btoa(String.fromCharCode(...new Uint8Array(hash)))!==sha384)throw Error('Runtime digest mismatch')
  }
  return bytes
 }
 return Promise.all([
  fetch('chordnet.json').then(r=>r.json()),download(upstream,27523646),
  fetch(dist+'ort.wasm.min.js',{integrity:'sha384-epp8GDQUoLKx5qHa6SoDHKv7fSHILsEYk4uEsHdPRBztXEIVWCe/lhhrQJUBMZcf',cache:'force-cache'}).then(r=>r.blob()),
  download('https://unpkg.com/onnxruntime-web@1.22.0/dist/ort-wasm-simd-threaded.wasm',11210254,'Eu/XUdOA62yl+TueG792KtrQlAGAMW3g10sY4G3LBYyYZUtM126Z4Gr3ljTlXUGG'),
  fetch(dist+'ort-wasm-simd-threaded.mjs',{integrity:'sha384-LXMGGJ76ujT3yGw+OWQZVB6vBmJ7lqTO957Fh6ov3385aw3EncleBNFfYFAl3vXW',cache:'force-cache'}).then(r=>r.blob())
 ])
}
async function init(){
 const [meta,weights,script,wasm,glue]=await downloadAssets();
 postMessage({status:'ตรวจสอบโมเดลและเริ่ม ChordMini…'});

 const graph=await buildGraph(meta,new Uint8Array(weights));
 postMessage({status:'เตรียมตัวรัน ONNX…'});
 const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
 try{importScripts(url)}finally{URL.revokeObjectURL(url)}
 postMessage({status:'ตั้งค่า WebAssembly…'});
 ort.env.wasm.numThreads=1;ort.env.wasm.initTimeout=20000;
 const wasmUrl=URL.createObjectURL(new Blob([wasm],{type:'application/wasm'}));
 const moduleUrl=URL.createObjectURL(new Blob([glue],{type:'text/javascript'}));
 ort.env.wasm.wasmPaths={mjs:moduleUrl,wasm:wasmUrl};
 postMessage({status:'เริ่มประมวลผล ChordMini…'});
 const session=await ort.InferenceSession.create(graph,{executionProviders:['wasm']});
 URL.revokeObjectURL(moduleUrl);URL.revokeObjectURL(wasmUrl);return {session,meta}
}
// Constant-Q filter bank. Six octaves at 24 bins/octave, hop 2048 at 22.05 kHz.
// Move each octave to the same bandwidth using cascaded half-band filters.
function features(pcm,meta){
 const frames=1+Math.floor(pcm.length/1024),out=new Float32Array(frames*144);
 const q=1/Math.tanh(Math.log(2)/24);
 for(let octave=5;octave>=0;octave--){
  const decimation=2**(5-octave),hop=1024/decimation;
  for(let k=0;k<24;k++){
   const f=32.7031956626*2**(octave+k/24),w=2*Math.PI*f*decimation/11025;
   const exact=q*22050/f,half=Math.ceil(exact/(4*decimation));
   const a=new Float32Array(half*2),b=new Float32Array(half*2);
   for(let i=-half;i<half;i++){
    const h=(1+Math.cos(Math.PI*i/half))*Math.sqrt(exact)/(2*half);
    a[i+half]=h*Math.cos(i*w);b[i+half]=h*Math.sin(i*w)
   }
   for(let t=0;t<frames;t++){
    const first=t*hop-half,end=Math.min(pcm.length,first+2*half);
    let re=0,im=0;
    for(let i=Math.max(0,first);i<end;i++){re+=pcm[i]*a[i-first];im+=pcm[i]*b[i-first]}
    out[t*144+24*octave+k]=(Math.log(Math.hypot(re,im)+1e-6)-meta.mean)/meta.std
   }
  }
  if(octave){
   const y=new Float32Array(Math.ceil(pcm.length/2));
   for(let j=0;j<y.length;j++){
    const i=j*2;
    y[j]=.5*pcm[i]+.295*((pcm[i-1]||0)+(pcm[i+1]||0))-.052*((pcm[i-3]||0)+(pcm[i+3]||0))+.007*((pcm[i-5]||0)+(pcm[i+5]||0))
   }
   pcm=y
  }
 }
 return out
}
async function predict(pcm,session,meta,runtime,progress){
 const x=features(pcm,meta),count=x.length/144,scores=new Float32Array(count*170);
 const last=Math.max(0,count-108),windows=Math.ceil(last/84)+1;
 for(let w=0;w<windows;w++){
  const start=Math.round(w*last/Math.max(1,windows-1)),size=Math.min(108,count-start);
  const block=new Float32Array(108*144);
  for(let t=0;t<108;t++){
   const index=(start+t%size)*144;
   block.set(x.subarray(index,index+144),t*144)
  }
  const {logits}=await session.run({features:new runtime.Tensor('float32',block,[1,108,144])});
  for(let t=0;t<size;t++){
   const weight=Math.min(1,(t+1)/13,(size-t)/13);
   for(let j=0;j<170;j++)scores[(start+t)*170+j]+=logits.data[t*170+j]*weight
  }
  progress(Math.round(100*(w+1)/windows))
 }
 const path=[],hop=1024/11025;
 for(let t=0;t<count;t++){
  let top=-Infinity,runner=-Infinity,best=169;
  for(let j=0;j<170;j++){
   let s=0;
   for(let d=-3;d<=3;d++)if(t+d>=0&&t+d<count)s+=(4-Math.abs(d))*scores[(t+d)*170+j];
   if(s>top){runner=top;top=s;best=j}else if(s>runner)runner=s
  }
  path.push({best,gap:(top-runner)/16})
 }
 const events=[];
 for(let i=0;i<count;){
  let j=i,gap=0;
  while(j<count&&path[j].best===path[i].best)gap+=path[j++].gap;
  if(path[i].best<168&&j-i>=3){
   const label=meta.vocab[path[i].best].replace(/^([A-G])b/,(_,n)=>({D:'C#',E:'D#',G:'F#',A:'G#',B:'A#'})[n]||n);
   const c=simplifyChord(label.replace(':minmaj7',':min'));
   events.push({t:i*hop,end:Math.min(j*hop,pcm.length/11025),label,c,uncertain:gap/(j-i)<1})
  }
  i=j
 }
 return events
}
let ready;
if(typeof self!=='undefined')self.onmessage=async({data:{pcm}})=>{
 try{
  const {session,meta}=await (ready??=init());
  postMessage({status:'วิเคราะห์เสียงเพลงด้วย ChordMini…'});
  const events=await predict(pcm,session,meta,ort,n=>postMessage({n}));
  postMessage({events})
 }catch(e){ready=null;postMessage({error:String(e)})}
};
// Parsing and simplification adapted from ChordMiniApp/src/utils/chordSimplification.ts (MIT).
/**
 * Chord Simplification Utility
 * 
 * This module provides functionality to simplify chord labels to only 5 basic types:
 * - Major (C, F#, Bb)
 * - Minor (Cm, F#m, Bbm) 
 * - Augmented (Caug, F#aug, Bbaug)
 * - Diminished (Cdim, F#dim, Bbdim)
 * - Suspended (Csus, F#sus, Bbsus)
 * 
 * All inversions (e.g., C/E → C) and seventh chords (e.g., Cmaj7 → C, Dm7 → Dm) are removed.
 * This simplification is for display purposes only and does not affect underlying analysis.
 */

/**
 * Parse a chord string to extract root, quality, and bass note
 */
                       
               
                  
                    
                   
 

/**
 * Parse chord notation to extract components
 */
function parseChordForSimplification(chordName        )              {
  if (!chordName || chordName === 'N.C.' || chordName === 'N/C' || chordName === 'N') {
    return { root: chordName, quality: '', isValid: false };
  }

  // Remove inversion (slash notation) - we'll ignore bass notes for simplification
  const chordWithoutInversion = chordName.split('/')[0];
  
  let root = '';
  let quality = '';

  // Handle colon notation (e.g., "C:maj", "F#:min")
  if (chordWithoutInversion.includes(':')) {
    const parts = chordWithoutInversion.split(':');
    root = parts[0];
    quality = parts[1] || '';
  } else {
    // Handle standard notation (e.g., "Cm", "F#dim", "Csus4")
    const rootMatch = chordWithoutInversion.match(/^([A-G][#b]?)/);
    if (rootMatch) {
      root = rootMatch[1];
      quality = chordWithoutInversion.substring(root.length);
    } else {
      return { root: chordName, quality: '', isValid: false };
    }
  }

  return { root, quality, isValid: true };
}

/**
 * Simplify a chord to one of the 5 basic types
 */
function simplifyChord(chordName        )         {
  if (!chordName || chordName === 'N.C.' || chordName === 'N/C' || chordName === 'N') {
    return chordName;
  }

  const parsed = parseChordForSimplification(chordName);
  if (!parsed.isValid) {
    return chordName;
  }

  const { root, quality } = parsed;

  // Preserve original enharmonic spelling exactly as provided (e.g., Gb stays Gb)
  const formattedRoot = root;

  // Determine the basic chord type based on quality
  const lowerQuality = quality.toLowerCase();

  // Check diminished chords FIRST (before minor) since "dim" contains "m"
  if (lowerQuality.includes('dim') || lowerQuality.includes('°') || lowerQuality.includes('hdim')) {
    return `${formattedRoot}dim`;
  }

  // Augmented chords
  if (lowerQuality.includes('aug') || lowerQuality.includes('+')) {
    return `${formattedRoot}aug`;
  }

  // Suspended chords (sus2, sus4, sus)
  if (lowerQuality.includes('sus')) {
    return `${formattedRoot}sus`;
  }

  // Minor chords (any variation of minor) - check AFTER dim/aug/sus
  if ((lowerQuality.includes('min') || lowerQuality.includes('m')) && !lowerQuality.includes('maj')) {
    return `${formattedRoot}m`;
  }

  // Default to major (including maj7, maj9, 7, 9, 11, 13, add9, etc.)
  return formattedRoot;
}
