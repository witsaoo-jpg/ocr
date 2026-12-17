'use strict';
(()=>{
 const courses={
  kids:[56,['Em','Am'],'ดีดลงช้า ๆ นับหนึ่งถึงสี่ พอเสียงใสครบแล้วค่อยลองคอร์ดถัดไป'],
  open:[68,['G','D','Em','C','Am','A','E','Dm'],'ดีดลงให้ดังเท่ากันทั้งสี่ครั้ง ผ่อนแรงนิ้วก่อนเปลี่ยนคอร์ด'],
  changes:[82,['C','Am','Dm','G7','Em','A7','D7'],'ขยับมือขึ้นลงสม่ำเสมอ ขีดสั้นคือผ่านสายโดยไม่ดีด เปลี่ยนคอร์ดเมื่อขึ้นห้องใหม่'],
  barre:[92,['Bm','F#m','Gm','Cm','Fm','F#'],'ทาบนิ้วชี้ใกล้เฟรต ฟังทีละสายก่อนดีดสลับ หยุดพักถ้าเจ็บมือ'],
  song:[70,[],'เลือกคอร์ดที่ยังเปลี่ยนไม่ทัน ฝึกช้า ๆ แล้วกลับไปวนท่อนเดิมที่ความเร็ว 0.75×']
 };
 const history=read('practice2',{})||{};
 let targets=[],goal='',course='kids',bpm,steps,epoch=0,timers=[],stream,recorder,checking=false;
 const stats=c=>history[c]||{p:.2,n:0,wins:0};
 function stop(){
  epoch++;timers.forEach(clearTimeout);timers=[];
  if(recorder?.state==='recording')recorder.stop();
  stream?.getTracks().forEach(t=>t.stop());stream=recorder=null;
  if(checking)stopInference();
  checking=false;$('mic').classList.remove('listening');$('mic').textContent='ฟังฉันเล่น · 3 วิ';
  $('demo').lastChild.textContent='ฟังตัวอย่าง';
  all('#rhythm span').forEach(x=>x.classList.remove('lit'));quiet()
 }
 function page(learn,fromSong=false){
  if(learn&&busy)return;
  stop();pause();$('classroom').hidden=!learn;$('songStudio').hidden=learn;
  $('tutorMode').setAttribute('aria-pressed',learn);$('songsMode').setAttribute('aria-pressed',!learn);
  $('add').hidden=learn;
  if(learn){
   const available=Array.from(new Set(marks().map(m=>m.c))).filter(c=>Object.hasOwn(chords,c));
   courses.song[1]=available;
   $('course').querySelector('[value="song"]').disabled=!available.length;
   if(fromSong&&available.length)$('course').value='song';
   if(!available.length&&$('course').value==='song')$('course').value='kids';
   choose()
  }else layout();
  window.scrollTo(0,0)
 }
 function choose(){
  course=$('course').value;targets=courses[course][1];
  select(targets.reduce((a,b)=>stats(b).p<stats(a).p?b:a))
 }
 function next(){return targets[(targets.indexOf(goal)+1)%targets.length]}
 function select(c){
  stop();goal=c;
  $('targets').replaceChildren();
  for(const item of targets)button(item,()=>select(item),'targets').setAttribute('aria-pressed',goal===item);
  $('goal').textContent=goal;$('tutorDiagram').innerHTML=diagram(goal);
  const [frets,fingers]=chords[goal],names=['','ชี้','กลาง','นาง','ก้อย'];
  $('grip').replaceChildren();
  [...frets].forEach((f,i)=>{
   if(+f){const line=document.createElement('div');line.textContent='นิ้ว'+names[fingers[i]]+' · สาย '+(6-i)+' ช่อง '+f;$('grip').append(line)}
  });
  $('tip').textContent=course==='song'&&local()?'ลองเปลี่ยนคอร์ดช้า ๆ แล้วกลับไปเล่นตามเพลงที่ความเร็วต่ำก่อน':courses[course][2];
  $('advance').textContent=targets.length>1?'ต่อไป '+next()+' →':'ฝึกซ้ำ';
  $('task').textContent='เริ่มสาย '+(6-frets.search(/[^x]/))+' ดีดลงถึงสาย 1';
  $('advice').textContent=stats(c).n?'ลอง '+goal+' อีกครั้ง ดีดค้างให้ครูฟังหนึ่งคอร์ด แล้วค่อยฝึกทั้งห้อง':'ฟังตัวอย่างก่อน จากนั้นลองจับ '+goal+' แล้วดีดค้างให้ครูฟัง หรือบอกว่าเล่นได้แค่ไหน';
  refresh()
 }
 function refresh(){
  const a=stats(goal);
  bpm=courses[course][0]+Math.round((a.p-.2)*16/4)*4-(a.n&&a.p<.32?4:0);
  steps=['changes','barre'].includes(course)||course==='song'&&$('pattern').value==='pop'?['↓','–','↓','↑','–','↑','↓','↑']:['↓','↓','↓','↓'];
  $('pace').textContent=bpm+' BPM';$('rhythm').replaceChildren();
  steps.forEach((d,i)=>{
   const cell=document.createElement('span'),label=document.createElement('small');
   label.textContent=steps.length===8&&i%2?'&':1+Math.floor(i*4/steps.length);
   cell.textContent=d;cell.append(label);$('rhythm').append(cell)
  });
  $('record').textContent=goal+' · ทำได้ '+a.wins+' จาก '+a.n+' ครั้ง'
 }
 // Bayesian knowledge tracing. Heuristic priors personalize practice, not an exam score.
 function record(ok,feedback){
  stop();const a=stats(goal);
  const yes=ok ? .88 : .12,no=ok ? .2 : .8;
  const posterior=a.p*yes/(a.p*yes+(1-a.p)*no);
  a.p=posterior+.12*(1-posterior);a.n++;a.wins+=Number(ok);history[goal]=a;
  save('practice2',history);refresh();
  const tip=ok?(a.p>.8&&targets.length>1?'ลองสลับ '+goal+' กับ '+next()+' ทุก 4 จังหวะ':'ลองดีดอีกหนึ่งรอบที่ '+bpm+' BPM'):'กดใกล้เฟรตแล้วฟังทีละสาย ลองอีกครั้งที่ '+bpm+' BPM';
  $('advice').textContent=feedback+' · '+tip
 }
 function demonstrate(){
  const active=timers.length;stop();if(active)return;
  sound();const dt=60/bpm*4/steps.length,at=ctx.currentTime+.07;
  $('demo').lastChild.textContent='หยุดตัวอย่าง';
  const cells=all('#rhythm span');
  for(let i=0;i<steps.length*2;i++){
   const d=steps[i%steps.length];
   if(d!=='–')strum(goal,at+i*dt,.017,d==='↑'?.75:1,d==='↑');
   timers.push(setTimeout(()=>cells.forEach((x,j)=>x.classList.toggle('lit',j===i%steps.length)),70+1000*i*dt))
  }
  timers.push(setTimeout(stop,250+steps.length*2*dt*1000))
 }
 function judge(result){
  const votes={};
  for(const e of result.events)if(!e.uncertain)votes[e.c]=(votes[e.c]||0)+e.end-e.t;
  const [found,n]=Object.entries(votes).sort((a,b)=>b[1]-a[1])[0]||[];
  const total=Object.values(votes).reduce((a,b)=>a+b,0);
  const sameTriad=found&&found.replace(/7$/,'')===goal.replace(/7$/,'');
  if(!found||n<.52||n<total*.65||sameTriad&&found!==goal){
   stop();$('advice').textContent='ยังแยกเสียงคอร์ดไม่ชัด ลองดีดช้า ๆ ให้เสียงค้าง 2 วินาที รอบนี้ไม่นับผล';return
  }
  record(found===goal,result.engine+' ได้ยินคล้าย '+found+(goal===found?' ตรงกับคอร์ดที่ฝึก':' ลองเทียบกับ '+goal+' อีกครั้ง'))
 }
 async function listen(){
  if(checking){stop();$('advice').textContent='หยุดฟังแล้ว รอบนี้ไม่นับผล';return}
  stop();const id=epoch;checking=true;
  $('mic').classList.add('listening');$('mic').textContent='ยกเลิก';
  $('advice').textContent='รอเปิดไมค์…';
  try{
   if(!window.MediaRecorder||!navigator.mediaDevices?.getUserMedia)throw Error('mic');
   const input=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
   if(id!==epoch){input.getTracks().forEach(t=>t.stop());return}
   stream=input;
   const r=recorder=new MediaRecorder(input),chunks=[];
   r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   const finished=new Promise((resolve,reject)=>{r.onstop=resolve;r.onerror=reject});
   r.start();$('mic').textContent='หยุดฟัง';$('advice').textContent='ดีด '+goal+' ตอนนี้ แล้วปล่อยเสียงค้างไว้';
   timers.push(setTimeout(()=>{if(r.state==='recording')r.stop()},3000));
   await finished;
   input.getTracks().forEach(t=>t.stop());if(id!==epoch)return;
   $('mic').textContent='ยกเลิก';
   const decoder=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,1,11025);
   const b=await decoder.decodeAudioData(await new Blob(chunks,{type:r.mimeType}).arrayBuffer());
   if(id!==epoch)return;
   const result=await analyzeAudio(b,true,msg=>{if(epoch===id)$('advice').textContent=msg},()=>epoch!==id);
   if(id===epoch)judge(result)
  }catch(e){
   if(id===epoch){stop();$('advice').textContent='ใช้ไมค์ไม่ได้ ลองอนุญาตไมค์ในเบราว์เซอร์ หรือใช้ปุ่มประเมินเองได้เลย'}
  }
 }
 $('songsMode').onclick=()=>$('classroom').hidden?$('add').click():page(false);$('tutorMode').onclick=()=>page(true);
 $('back').onclick=()=>page(false);$('studySong').onclick=()=>page(true,true);
 $('course').onchange=choose;$('advance').onclick=()=>select(next());
 $('retry').onclick=()=>record(false,'ค่อย ๆ ฝึกทีละสายได้เลย');
 $('gotIt').onclick=()=>record(true,'ทำได้แล้ว');
 $('hear').onclick=()=>{stop();audition(goal,true)};$('demo').onclick=demonstrate;$('mic').onclick=listen;
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&!$('classroom').hidden){stop();$('advice').textContent='พักแล้ว กลับมาฝึกต่อได้เลย'}});
 window.addEventListener('pagehide',()=>{if(checking)stop()});
 $('downloadChart').onclick=()=>{
  const rows=marks().map(e=>[e.t.toFixed(3),e.end?.toFixed(3)??'',e.c,String(e.label||'').replace(/[^A-Za-z0-9:#]/g,''),e.uncertain?'?':''].join(','));
  const file=new Blob(['\uFEFFเริ่ม (วินาที),จบ (วินาที),คอร์ดฝึก,ChordMini,ตรวจซ้ำ\n'+rows.join('\n')],{type:'text/csv;charset=utf-8'});
  const link=document.createElement('a');link.download='OYA-chords.csv';link.href=URL.createObjectURL(file);link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000)
 }
})();
