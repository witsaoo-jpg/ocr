// Generate a 12-second practice recording. Only the WAV audio is passed to the analyzer.
function exampleSong(){
 const rate=11025,count=rate*12;
 const wave=new ArrayBuffer(44+count*2),view=new DataView(wave);
 function tag(i,s){for(let j=0;j<s.length;j++)view.setUint8(i+j,s.charCodeAt(j))}
 tag(0,'RIFF');tag(8,'WAVEfmt ');tag(36,'data');
 for(const [i,value] of [[4,wave.byteLength-8],[16,16],[24,rate],[28,rate*2],[40,count*2]])view.setUint32(i,value,true);
 for(const [i,value] of [[20,1],[22,1],[32,2],[34,16]])view.setUint16(i,value,true);
 const notes=[[40,47,52,55,59,64],[45,52,57,61,64],[47,54,59,62,66],[43,47,50,55,59,67],[50,57,62,66],[42,49,54,57,61,66]];
 for(let i=0;i<count;i++){
  const seconds=i/rate,t=seconds%.5;
  let amplitude=.24*Math.sin(2*Math.PI*82*t)*Math.exp(-70*t);
  for(const midi of notes[Math.floor(seconds/2)]){
   const a=2*Math.PI*440*2**((midi-69)/12)*t;
   amplitude+=.11*(Math.sin(a)+.35*Math.sin(2*a)+.2*Math.sin(3*a))*Math.exp(-3*t)
  }
  view.setInt16(44+2*i,Math.round(32767*Math.min(1,Math.max(-1,amplitude))),true)
 }
 return new File([wave],'ตัวอย่างฝึก 6 คอร์ด.wav',{type:'audio/wav'})
}
$('example').onclick=()=>handleFile({target:{files:[exampleSong()]}},false);
