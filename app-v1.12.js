'use strict';
const $=id=>document.getElementById(id);
const A=[[['B',2],['s',1],['s',1]],[['S',2],['s',1],['s',1]],[['B',2],['s',1],['s',1]],[['S',2],['B',2]]];
const B=[[['B',4]],[['S',4]],[['B',4]],[['S',2],['B',2]]];
const reps=[8,8,8,8,8,8,8,24,8],patterns=[A,B,A,B,A,B,A,B,A];
let bpm=75,line=0,rep=0,step=0,complete=0,state='idle',ctx=null,stream=null,source=null,analyser=null,buffer=null;
let timer=null,visual=null,listenFrame=null,nextAt=0,pending=[],countIn=0,session=0,lastMic=0,startedAt=0;
let soloAt=0,soloBpm=75,soloFrame=null;
function clearSolo(){cancelAnimationFrame(soloFrame);soloFrame=null;$('soloClock').hidden=true;}
function updateSolo(){
 if(state!=='solo')return;
 const elapsed=Math.max(0,ctx.currentTime-soloAt);
 const seconds=Math.floor(elapsed),beats=Math.floor(elapsed*soloBpm/60+1e-7);
 $('soloTime').textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
 $('soloBeats').textContent=beats;
 $('soloBar').textContent=Math.floor(beats/4)+' 小节 + '+beats%4+' 拍';
 soloFrame=requestAnimationFrame(updateSolo);
}
function beginSolo(at){
 stopPlayback();state='solo';soloAt=at;soloBpm=bpm;selectLine(7);
 $('soloClock').hidden=false;status('独奏计拍 · 等待鼓声');$('hint').textContent='独奏中 · 第一声鼓自动进入第 8 行';
 $('manual').textContent='▶ 手动进入第 8 行';$('next').textContent='节奏 B ×'+reps[7]+' → 节奏 A ×'+reps[8];updateSolo();enableSoloMic();
}
async function enableSoloMic(){
 const token=session;
 try{
 if(!analyser)await openMic(token);
 if(state!=='solo'||token!==session)return;
 cancelAnimationFrame(listenFrame);startedAt=performance.now();lastMic=0;
 $('level').textContent='独奏监听中';$('arm').textContent='取消独奏监听';listen();
 }catch(e){if(state==='solo'&&token===session){$('level').textContent='麦克风不可用';$('hint').textContent='仍在计拍 · 可手动进入第 8 行';}}
}
async function openMic(token){
 if(!navigator.mediaDevices?.getUserMedia)throw new Error('请允许麦克风权限');
 const acquired=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
 if(token!==session){acquired.getTracks().forEach(t=>t.stop());throw new Error('已取消');}
 stream=acquired;source=ctx.createMediaStreamSource(stream);analyser=ctx.createAnalyser();analyser.fftSize=1024;source.connect(analyser);buffer=new Float32Array(analyser.fftSize);
}
function finishSolo(){
 updateSolo();cancelAnimationFrame(soloFrame);soloFrame=null;stopMic();state='soloStopped';
 status('独奏计时已停止');$('hint').textContent='已保留独奏时长与拍数';$('manual').textContent='▶ 手动进入第 8 行';
}
const totalReps=()=>reps.reduce((a,b)=>a+b,0);
const noteName=l=>patterns[l]===A?'A':'B';
function status(t){$('status').textContent=t;lockRepeats(['playing','ending','armed','arming','solo'].includes(state));}
function draw(l=line,r=rep,s=step,c=complete){
 $('lineLabel').textContent='第 '+(l+1)+' / '+reps.length+' 行';$('patternLabel').textContent='节奏 '+noteName(l);
 $('repeat').textContent=r+1;$('repeatTotal').textContent=reps[l];
 $('repeat').style.color=r===reps[l]-1?'#fb9388':r===reps[l]-2?'#edc46b':'#fff';
 $('progressText').textContent=c+' / '+totalReps()+' 遍';$('progress').style.width=c/totalReps()*100+'%';
 $('next').textContent=l===6?'独奏休止 → B ×'+reps[7]:l===8?'全曲结束':(patterns[l+1]===A?'Bss Sss Bss S B':'B S B SB')+' ×'+reps[l+1];
 $('score').replaceChildren(...patterns[l].map((beat,i)=>{
 const box=document.createElement('div');box.className='beat'+(s>=0&&Math.floor(s/4)===i?' current':'');
 const number=document.createElement('div');number.className='muted';number.textContent=i+1;box.append(number);
 const notes=document.createElement('div');notes.className='notes';let offset=i*4;
 beat.forEach(([n,d])=>{const el=document.createElement('div');el.className='note '+(n==='B'?'b':'s')+(n==='s'?' little':'')+(s>=offset&&s<offset+d?' on':'');el.style.flex=d;el.textContent=n;notes.append(el);offset+=d;});
 box.append(notes);return box;}));
 const approachingSolo=l===6&&$('solo').checked&&['playing','ending'].includes(state)&&s>=0&&r>=reps[l]-2;
 const lastBeforeSolo=approachingSolo&&r===reps[l]-1;
 $('stopWarning').hidden=!approachingSolo;
 $('stopWarning').className=lastBeforeSolo?'stop-warning final':'stop-warning';
 $('stopWarning').textContent=lastBeforeSolo?'最后一遍！打完这一小节停鼓':'下一遍打完就停鼓 · 准备独奏';
 if(['playing','ending'].includes(state))$('hint').textContent=lastBeforeSolo?'最后一遍 · 打完停鼓':approachingSolo?'倒数第二遍 · 准备停鼓':r===reps[l]-1?'最后一遍 · 准备切换':r===reps[l]-2?'倒数第二遍':'跟着亮起的鼓点敲';
}
function selectLine(l){line=l;rep=0;step=0;complete=reps.slice(0,l).reduce((a,b)=>a+b,0);draw(l,0,-1,complete);}
function stopPlayback(){$('stopWarning').hidden=true;clearSolo();session++;clearInterval(timer);timer=null;cancelAnimationFrame(visual);visual=null;pending=[];if(['playing','ending','solo','soloStopped'].includes(state))state='idle';$('manual').textContent='▶ 手动开始';}
function stopMic(){cancelAnimationFrame(listenFrame);listenFrame=null;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}try{source?.disconnect();}catch{}source=null;analyser=null;buffer=null;$('level').textContent='未开启';$('meter').style.width='0%';$('arm').textContent='🎙 等待第一声鼓';}
function reset(){stopPlayback();stopMic();state='idle';selectLine(0);status('准备就绪');$('hint').textContent='等待鼓声或手动开始';$('lineSelect').value=0;}
async function audio(){if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw new Error('不支持音频');ctx=new AC();}await ctx.resume();if(ctx.state!=='running')throw new Error('无法启动音频');}
function beep(name,t,click){
 if(!ctx||t<ctx.currentTime-.015)return;
 t=Math.max(t,ctx.currentTime);let o=ctx.createOscillator(),g=ctx.createGain(),d=click?.035:name==='B'?.13:.055;
 o.connect(g);g.connect(ctx.destination);o.type=click?'sine':name==='B'?'sine':'triangle';
 o.frequency.setValueAtTime(click?name==='B'?1400:900:name==='B'?110:650,t);
 if(!click)o.frequency.exponentialRampToValueAtTime(name==='B'?50:220,t+d);
 g.gain.setValueAtTime(click?.08:name==='B'?.32:name==='s'?.10:.22,t);
 g.gain.exponentialRampToValueAtTime(.001,t+d);o.start(t);o.stop(t+d+.005);
}
function schedule(){
 if(state!=='playing')return;
 while(nextAt<ctx.currentTime+.08&&state==='playing'){
 const t=nextAt;
 if(countIn){if($('metro').checked||$('demo').checked)beep(countIn===4?'B':'S',t,true);pending.push({t,pre:5-countIn});countIn--;nextAt+=60/bpm;continue;}
 const beat=Math.floor(step/4),sub=step%4;
 if(sub===0&&$('metro').checked)beep(beat===0?'B':'S',t,true);
 let p=0;patterns[line][beat].forEach(([n,d])=>{if(p===sub&&$('demo').checked)beep(n,t,false);p+=d;});
 pending.push({t,l:line,r:rep,s:step,c:complete});step++;nextAt+=60/bpm/4;
 if(step===16){step=0;rep++;complete++;if(rep===reps[line]){if(line===6&&$('solo').checked){pending.push({t:nextAt,solo:true});state='ending';break;}if(line===8){pending.push({t:nextAt,end:true});state='ending';break;}line++;rep=0;}}
 }
}
function display(){
 if(state!=='playing'&&state!=='ending')return;
 while(pending.length&&pending[0].t<=ctx.currentTime){
 const e=pending.shift();
 if(e.solo){beginSolo(e.t);return;}
 if(e.end){stopPlayback();stopMic();complete=totalReps();draw(8,reps[8]-1,-1,totalReps());state='done';status('已完成');$('hint').textContent='全部九行演奏完成';return;}
 if(e.pre){$('hint').textContent='预备 '+e.pre+' / 4';continue;}
 draw(e.l,e.r,e.s,e.c);
 }
 visual=requestAnimationFrame(display);
}
async function start(triggered=false,hitTime=0){
 const startFromSolo=['solo','soloStopped'].includes(state);const wasDone=state==='done';
 stopPlayback();
 if(triggered){cancelAnimationFrame(listenFrame);listenFrame=null;$('level').textContent='已触发';$('arm').textContent='🎙 等待第一声鼓';}else{stopMic();try{await audio();}catch(e){status('音频错误');$('hint').textContent=e.message;return;}}
 if(startFromSolo){selectLine(7);}else if(wasDone){selectLine(+$('lineSelect').value);}
 state='playing';countIn=triggered||startFromSolo?0:$('countIn').checked?4:0;
 nextAt=triggered?hitTime-Number($('offset').value)/1000:ctx.currentTime+.035;status('演奏中');$('manual').textContent='Ⅱ 暂停';schedule();timer=setInterval(schedule,20);display();
}
function pause(){if(state!=='playing'&&state!=='ending')return;const current=pending.find(e=>!e.pre&&!e.end&&!e.solo);if(current){line=current.l;rep=current.r;step=current.s;complete=current.c;}stopPlayback();stopMic();status('已暂停');$('hint').textContent='点击手动开始继续';}
async function arm(){
 if(state==='solo'){if(analyser){stopMic();$('hint').textContent='仍在计拍 · 点击监听可恢复';}else{enableSoloMic();}return;}
 if(state==='soloStopped'){beginSolo(soloAt);return;}
 if(state==='done'){selectLine(+$('lineSelect').value);state='idle';}
 if(state==='armed'){stopMic();state='idle';status('取消监听');return;}
 if(state==='playing'||state==='ending')pause();
 stopMic();
 try{
 await audio();
 await openMic(session);
 state='armed';startedAt=performance.now();lastMic=0;$('level').textContent='监听中';$('arm').textContent='取消监听';status('等待鼓声');$('hint').textContent='敲第一声 B 自动启动';listen();
 }catch(e){stopMic();state='idle';status('麦克风不可用');$('hint').textContent=e.name==='NotAllowedError'?'请在 Safari 允许麦克风权限':e.message;}
}
function listen(){
 if(!['armed','solo'].includes(state)||!analyser)return;
 analyser.getFloatTimeDomainData(buffer);let energy=0,peak=0;
 for(const v of buffer){energy+=v*v;peak=Math.max(peak,Math.abs(v));}
 const rms=Math.sqrt(energy/buffer.length);
 $('meter').style.width=Math.min(100,peak*160)+'%';
 const threshold=.018+(1-Number($('sens').value)/100)*.16;
 if(performance.now()-startedAt>800&&rms>threshold&&peak>threshold*1.6&&rms>lastMic*1.25){start(true,ctx.currentTime);return;}
 lastMic=.75*lastMic+.25*rms;listenFrame=requestAnimationFrame(listen);
}
function refreshLineOptions(selected=0){
 $('lineSelect').replaceChildren();
 reps.forEach((n,i)=>{const o=document.createElement('option');o.value=i;o.textContent='第 '+(i+1)+' 行 ×'+n;$('lineSelect').append(o);});
 $('lineSelect').value=String(selected);
}
function changeRepeats(i,v){
 if(['playing','ending','armed','arming','solo'].includes(state)){ $('repeats'+i).value=String(reps[i]);return; }
 const n=Math.max(1,Math.min(32,Math.round(Number(v)||8)));
 if(i!==0)return;reps[i]=n;$('repeats'+i).value=String(n);
 try{localStorage.setItem('djembe-line-repeats',JSON.stringify(reps.slice(0,1)));}catch{}
 const selected=Number($('lineSelect').value)||0;
 stopPlayback();stopMic();state='idle';selectLine(selected);refreshLineOptions(selected);status('重复次数已更新');$('hint').textContent='等待鼓声或手动开始';
}
function lockRepeats(locked){for(let i=0;i<1;i++)for(const prefix of ['repeats','repMinus','repPlus'])$(prefix+i).disabled=locked;}
try{
 const saved=JSON.parse(localStorage.getItem('djembe-line-repeats'));
 if(Array.isArray(saved)){for(let i=0;i<1;i++)if(Number.isInteger(saved[i])&&saved[i]>=1&&saved[i]<=32)reps[i]=saved[i];}
 else{const first=Number(localStorage.getItem('djembe-first-repeats'));if(Number.isInteger(first)&&first>=1&&first<=32)reps[0]=first;}
}catch{}
for(let i=0;i<1;i++){
 $('repeats'+i).value=String(reps[i]);
 $('repeats'+i).onchange=e=>changeRepeats(i,e.target.value);
 $('repMinus'+i).onclick=()=>changeRepeats(i,reps[i]-1);
 $('repPlus'+i).onclick=()=>changeRepeats(i,reps[i]+1);
}
refreshLineOptions();
$('lineSelect').onchange=()=>{stopPlayback();stopMic();state='idle';selectLine(+$('lineSelect').value);status('起始行已更改');};
function changeBpm(n){bpm=Math.max(40,Math.min(180,Math.round(n)));$('bpm').value=bpm;$('bpmText').textContent=bpm+' BPM';}
$('bpm').oninput=e=>changeBpm(+e.target.value);$('minus').onclick=()=>changeBpm(bpm-1);$('plus').onclick=()=>changeBpm(bpm+1);
$('sens').oninput=e=>$('sensText').textContent=e.target.value+'%';
function updateOffset(v){const n=Math.max(0,Math.min(250,Math.round(Number(v)/10)*10));$('offset').value=String(n);$('offsetText').textContent=n+' ms';}
$('offset').addEventListener('input',e=>updateOffset(e.target.value));
$('offset').addEventListener('change',e=>updateOffset(e.target.value));
$('offsetMinus').onclick=()=>updateOffset(Number($('offset').value)-10);
$('offsetPlus').onclick=()=>updateOffset(Number($('offset').value)+10);
updateOffset($('offset').value);
$('restart').onclick=()=>{reset();arm();};
$('arm').onclick=arm;$('manual').onclick=()=>state==='playing'||state==='ending'?pause():start();$('reset').onclick=reset;$('stopSolo').onclick=()=>{if(state==='solo')finishSolo();};
$('wait').onclick=async()=>{stopPlayback();stopMic();try{await audio();draw(line,Math.min(rep,reps[line]-1),-1,complete);beginSolo(ctx.currentTime);}catch(e){status('音频错误');$('hint').textContent=e.message;}};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(state==='playing'||state==='ending'))pause();});
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
reset();