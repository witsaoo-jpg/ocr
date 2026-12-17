const fs=require('fs');
const ort=require(process.argv[3] || 'onnxruntime-web/wasm');
const {buildGraph,predict,features}=new Function(fs.readFileSync('./chord-worker.js','utf8')+';return {buildGraph,predict,features}')();
(async()=>{
 const m=require('../chordnet.json');
 const graph=await buildGraph(m,new Uint8Array(fs.readFileSync(process.argv[2])));
 console.log('verified',graph.length);
 ort.env.wasm.numThreads=1;
 const session=await ort.InferenceSession.create(graph,{executionProviders:['wasm']});
const assert=require('node:assert/strict');
function make(progression,bpm=120,rate=11025,drum=true){
 const samples=new Float32Array(Math.ceil(rate*progression.length*240/bpm));
 for(let i=0;i<samples.length;i++){
  const b=i/rate*bpm/60,notes=progression[Math.floor(b/4)],t=b%1*60/bpm;
  for(let m of notes||[]){
   let a=2*Math.PI*440*2**((m-69)/12)*t;
   samples[i]+=.11*(Math.sin(a)+.35*Math.sin(2*a)+.2*Math.sin(3*a))*Math.exp(-t*3)
  }
  if(notes&&drum)samples[i]+=.24*Math.sin(t*2*Math.PI*82)*Math.exp(-70*t)
 }
 return {sampleRate:rate,duration:samples.length/rate,length:samples.length,numberOfChannels:1,getChannelData:()=>samples}
}
const seq=[[40,47,52,55,59,64],[45,52,57,61,64],[47,54,59,62,66],[43,47,50,55,59,67],[50,57,62,66],[42,49,54,57,61,66]];
const expected=['Em','A','Bm','G','D','F#m'];
for(const bpm of [84,120,122,140]){
 const b=make(seq,bpm);
 const x=b.getChannelData(0);
 for(let i=0;i<x.length;i++){
  const t=i/11025,k=Math.floor(t*bpm/240)%6;
  const bass=seq[k][0]-12,melody=seq[k][2+(Math.floor(t*4)%2)];
  x[i]+=.17*Math.sin(2*Math.PI*t*440*2**((bass-69)/12))+.065*Math.sin(2*Math.PI*t*440*2**((melody-69)/12));
 }
 const res=await predict(x,session,m,ort,()=>{});
 const ids=expected.map((c,i)=>res.find(e=>e.t<=(i+.5)*240/bpm&&e.end>(i+.5)*240/bpm)?.c);
 assert.deepEqual(ids,expected);console.log(bpm,ids)
}
for(const [x,answer] of [[make([null,null,null]),[]],[make([seq[0]]),['Em']],[make([seq[4]]),['D']]]){
 const r=await predict(x.getChannelData(0),session,m,ort,()=>{});
 assert.deepEqual(r.map(e=>e.c),answer); console.log(answer)
}
const fake=m.chunks[0][1],data=new Uint8Array(fs.readFileSync(process.argv[2]));data[fake]^=1;
await assert.rejects(buildGraph(m,data),/Digest mismatch/);console.log('tamper check OK');
})().catch(e=>{console.error(e.message.slice(0,450));process.exitCode=1})
