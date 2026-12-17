'use strict';
let cancelJob=null,modelWorker=null;
function stopInference(){
 if(cancelJob)cancelJob();
}
function neuralEvents(buffer,progress){
 return new Promise((resolve,reject)=>{
  if(cancelJob)stopInference();
  const worker=modelWorker??=new Worker('chord-worker.js');
  let watchdog;
  function finish(error,events){
   clearTimeout(watchdog);
   cancelJob=null;
   worker.onmessage=worker.onerror=null;
   if(error){worker.terminate();modelWorker=null;reject(error)}else resolve(events)
  }
  cancelJob=()=>finish(Error('cancelled'));
  const arm=()=>{clearTimeout(watchdog);watchdog=setTimeout(()=>finish(Error('timeout')),150000)};
  arm();
  worker.onerror=()=>finish(Error('worker failed'));
  worker.onmessage=({data})=>{
   if(data.error)finish(Error(data.error));
   else if(data.events)finish(null,data.events);
   else{arm();progress(data.status||'ChordMini · กำลังแกะคอร์ด '+data.n+'%')}
  };
  const pcm=new Float32Array(buffer.length);
  for(let i=0;i<buffer.numberOfChannels;i++){
   const ch=buffer.getChannelData(i);
   for(let j=0;j<pcm.length;j++)pcm[j]+=ch[j]/buffer.numberOfChannels
  }
  worker.postMessage({pcm},[pcm.buffer])
 })
}
async function analyzeAudio(buffer,mini,progress,stale){
 const localResult=await transcribe(buffer,n=>progress('กำลังหาจังหวะ · '+n+'%'),stale);
 if(stale())return;
 localResult.engine='วิเคราะห์พื้นฐาน';
 if(!mini)return localResult;
 let peak=0;
 for(let c=0;c<buffer.numberOfChannels;c++){
  const channel=buffer.getChannelData(c);
  for(const v of channel)peak=Math.max(peak,Math.abs(v))
 }
 if(peak<.0001)return localResult;
 try{
  progress(modelWorker?'กำลังอ่านคอร์ดด้วย ChordMini…':'กำลังเตรียม ChordMini · ครั้งแรกโหลดประมาณ 39 MB…');
  const events=await neuralEvents(buffer,progress);
  if(stale())return;
  const usable=[];
  for(const e of events){
   // Preserve full labels and only use available guitar shapes for practice.
   if(Object.hasOwn(chords,e.label.replace(':','')))e.c=e.label.replace(':','');
   if(!Object.hasOwn(chords,e.c)){
    const estimate=localResult.events.find(x=>x.t<=(e.t+e.end)/2&&x.end>(e.t+e.end)/2);
    e.c=estimate?.c||e.c.match(/^[A-G]#?/)[0];e.uncertain=true
   }
   const last=usable.at(-1);
   if(last&&last.label===e.label&&last.c===e.c&&e.t-last.end<.25)last.end=e.end;
   else usable.push(e)
  }
  if(usable.length)return {...localResult,engine:'ChordMini AI',events:usable};
  localResult.warning='ChordMini ไม่พบคอร์ดชัดเจน ใช้ผลพื้นฐานแทน'
 }catch(error){
  if(stale())return;
  console.warn('ChordMini',error.message);
  localResult.warning='โหลดหรือรัน ChordMini ไม่สำเร็จ ใช้ผลพื้นฐานแทน'
 }
 return localResult
}
