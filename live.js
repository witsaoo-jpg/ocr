'use strict';
// Fast on-device triad estimation for uncharted clips. No iframe media access.
function liveMerge(list,item){
 const i=list.findIndex(e=>e.t>item.t),pos=i<0?list.length:i;
 const prev=list[pos-1],next=list[pos];
 if(prev&&prev.c===item.c&&prev.end>=item.t-.35){
  prev.end=Math.min(Math.max(prev.end,item.end),next?.t??Infinity);return
 }
 if(prev&&prev.end>item.t)prev.end=item.t;
 if(prev&&prev.t===item.t)list.splice(pos-1,1);
 if(next)item.end=Math.min(item.end,next.t);
 if(item.end>item.t)list.splice(next?list.indexOf(next):list.length,0,item)
}
async function liveEstimate(samples,sampleRate,stale){
 let energy=0;
 for(const x of samples)energy+=x*x;
 if(Math.sqrt(energy/samples.length)<.001)return null;
 const data={sampleRate,numberOfChannels:1,length:samples.length,duration:samples.length/sampleRate,getChannelData:()=>samples};
 const r=await transcribe(data,()=>{},stale);
 if(!r)return null;
 const top=r.events.at(-1);
 return top&&top.end-top.t>=.24&&top.end>=data.duration-.22?top:null
}
(()=>{
 const canTab=!!navigator.mediaDevices?.getDisplayMedia,canMic=!!navigator.mediaDevices?.getUserMedia;
 let job=null;
 const text=s=>$('liveText').textContent=s;
 function render(){
  const show=source==='yt'&&mode===0&&custom()&&!builtIn()&&(!manual.length||analysisType==='ฟังสด');
  $('livePanel').hidden=!show;
  $('listenTab').hidden=!!job||!canTab;$('listenMic').hidden=!!job||!canMic;$('endLive').hidden=!job;
  $('listenTab').disabled=$('listenMic').disabled=busy;
  if(!job)text(canTab?'เลือกแท็บ OYA นี้และเปิด “แชร์เสียงแท็บ” หรือใช้ไมค์ฟังจากลำโพง ระบบเก็บเฉพาะคอร์ดและเวลา':canMic?'เปิดลำโพงแล้วกดฟังผ่านไมค์ ระบบเก็บเฉพาะคอร์ดและเวลา':'เบราว์เซอร์นี้ไม่รองรับการฟังสด เลือกไฟล์คู่คลิปด้านล่างได้');
 }
 function stop(message){
  const j=job;if(!j)return;
  job=null;clearInterval(j.timer);clearTimeout(j.expiry);
  j.stream?.getTracks().forEach(t=>t.stop());j.node?.disconnect();j.ctx?.close().catch(()=>{});
  if(j.changed){storeYT();answers()}
  render();if(message)text(message)
 }
 function onPause(){
  if(job?.started)stop('พักการฟังแล้ว กดฟังอีกครั้งเมื่ออยากแกะต่อ')
 }
 async function sample(j){
  if(j!==job||j.running)return;
  if(!playing||!ready||!Number.isFinite(position))return;
  const now=position,rate=player.getPlaybackRate?.()||1;
  if(j.last!=null&&(now<j.last-.1||now-j.last>1.45)){
   j.candidate=null;j.since=performance.now()
  }
  if(now===j.last)return;
  j.started=true;j.last=now;
  if(performance.now()-j.since<550)return;
  j.running=true;
  try{
   const hz=j.ctx.sampleRate,values=new Float32Array(j.meter.fftSize);
   j.meter.getFloatTimeDomainData(values);
   const frame=values.subarray(Math.max(0,values.length-Math.floor(hz*.68)));
   const hit=await liveEstimate(frame,hz,()=>job!==j);
   if(job!==j||Math.abs(position-now)>1)return;
   if(!hit){
    j.candidate=null;
    if(++j.quiet>=5)text('เสียงยังไม่ชัด ลองเปิดเสียงเพลงให้ดังขึ้น หรือตรวจว่าแชร์เสียงแท็บแล้ว');
    return
   }
   j.quiet=0;
   const start=Math.max(0,now-.38*rate);
   if(j.candidate?.c!==hit.c){
    j.candidate={c:hit.c,t:start};text('กำลังฟังคอร์ด…');return
   }
   const firstHit=!manual.length;
   liveMerge(manual,{t:j.candidate.t,c:hit.c,end:now+.65*rate,uncertain:true});
   j.candidate.t=start;
   j.changed=true;analysisType='ฟังสด';inferred=true;bpmFound=false;
   if(firstHit)layout();else paint(true);
   $('sourceLabel').textContent='ฟังสด · คอร์ดโดยประมาณ '+manual.length+' จุด';
   text('กำลังฟัง · '+hit.c+' · คอร์ดอาจตามเสียงช้าเล็กน้อย');
   if(!j.saved||performance.now()-j.saved>4000){storeYT();j.saved=performance.now()}
  }catch{if(job===j)stop('วิเคราะห์เสียงไม่ได้ ลองเลือกไฟล์คู่คลิปแทน')}
  finally{j.running=false}
 }
 async function start(tab){
  if(job||busy||!ready||!player){text('รอให้คลิปพร้อมแล้วกดเล่นก่อน หากคลิปเปิดไม่ได้ ให้เลือกไฟล์เสียงแทน');return}
  if(!playing)play();
  const j=job={started:false,quiet:0,changed:false};render();
  text(tab?'เลือกเฉพาะแท็บ OYA นี้ พร้อมแชร์เสียงแท็บ':'กดอนุญาตไมค์ แล้วเปิดเพลงผ่านลำโพง');
  try{
   const AC=window.AudioContext||window.webkitAudioContext;
   j.ctx=new AC({sampleRate:44100});j.ctx.resume().catch(()=>{});
   const media=await (tab?navigator.mediaDevices.getDisplayMedia({
    video:{displaySurface:'browser'},audio:{suppressLocalAudioPlayback:false},
    preferCurrentTab:true,selfBrowserSurface:'include',systemAudio:'exclude',surfaceSwitching:'exclude',monitorTypeSurfaces:'exclude'
   }):navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}}));
   if(j!==job){media.getTracks().forEach(t=>t.stop());return}
   j.stream=media;
   const surface=media.getVideoTracks()[0]?.getSettings?.().displaySurface;
   if(tab&&surface&&surface!=='browser'){stop('กรุณาเลือกเฉพาะแท็บ OYA พร้อมเสียง');return}
   if(!media.getAudioTracks().length){stop('ไม่ได้รับเสียง เลือกแท็บ OYA แล้วติ๊กแชร์เสียงแท็บ หรือใช้ไมค์');return}
   // Discard video immediately. No recorder or upload, only a rolling audio window.
   media.getVideoTracks().forEach(t=>t.stop());
   const track=media.getAudioTracks()[0];
   track.onended=()=>{if(job===j)stop('หยุดรับเสียงแล้ว')};
   j.node=j.ctx.createMediaStreamSource(new MediaStream([track]));
   j.meter=j.ctx.createAnalyser();j.meter.fftSize=32768;j.node.connect(j.meter);
   j.since=performance.now();text('กำลังฟัง… คอร์ดจะขึ้นเมื่อได้ยินดนตรีชัด');
   if(!playing)play();
   j.timer=setInterval(()=>sample(j),290);
   j.expiry=setTimeout(()=>{if(job===j&&!j.started)stop('ยังไม่ได้เริ่มเพลง ลองกดเล่นแล้วเปิดฟังอีกครั้ง')},12000)
  }catch(e){
   if(j===job)stop(e.name==='NotAllowedError'?'ยังไม่อนุญาตเสียง เลือกฟังอีกครั้งหรือใช้ไฟล์คู่คลิป':'เปิดรับเสียงไม่ได้ ลองใช้ Chrome บนคอมพิวเตอร์ หรือเลือกไฟล์คู่คลิป')
  }
 }
 $('listenTab').onclick=()=>start(true);$('listenMic').onclick=()=>start(false);
 $('endLive').onclick=()=>stop('หยุดฟังแล้ว · เล่นย้อนเพื่อฝึกจากคอร์ดที่บันทึกไว้');
 for(const id of ['add','mark','remove','offset','early','late','tutorMode','bind','resetMarks']){
  $(id).addEventListener('click',()=>stop(),true)
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 window.addEventListener('pagehide',()=>stop());
 window.oyaLive={stop,onPause,render};render()
})();
