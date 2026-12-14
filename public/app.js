import {settings,detail,track,stripe as drawStripe,car as drawCar,smoke,rain,preloadPaint} from './graphics.js';
import {tr,applyLanguage} from './i18n.js';
const socket = io();
const $ = id => document.getElementById(id);
let currentRoom = null, myId = null, typed = '', scene, camera, renderer, cars = new Map(), animationId, toastTimer;
const homeView=$('homeView'), roomView=$('roomView');
function toast(message){message=tr(message);const el=$('toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2300)}
function showHome(){document.body.classList.remove("race-active");spectId=null;$('spectatorPanel').classList.add('hidden');clearTimeout(resultTimer);resultTimer=null;finishDrifts.clear();homeView.classList.remove('hidden');roomView.classList.add('hidden');currentRoom=null;typed='';completed='';$('typingInput').value='';$('homeError').textContent='';if(animationId)cancelAnimationFrame(animationId);}
function showRoom(room){homeView.classList.add('hidden');roomView.classList.remove('hidden');$('roomCodeLabel').textContent=room.code;$('chatLog').replaceChildren(); previousGaps.clear(); syncRoom(room);initScene();}
const mapNames={random:tr('Random'),original:tr('Classic Track'),swiss:'Swiss Alps',tokyo:'Tokyo Night',dubai:'Dubai Desert',california:'California Coast',japan:'Japan Autumn',saigon:'Saigon Midnight'};
const modeNames={classic:'Classic Race',time:'Time Attack',team:'Team Race'};
const guides={
 classic:['🏁','Đua về đích','Gõ đúng từng từ rồi nhấn Space; từ cuối không cần Space. Người hoàn thành toàn bộ số từ đầu tiên thắng.'],
 time:['⏱','Đua tính giờ','Gõ càng nhiều từ đúng càng tốt trước khi hết giờ. Xếp hạng theo số từ đúng và tiêu chí phụ của server. Không cần cán vạch đích.'],
 team:['⚑','Đua đồng đội','Mỗi đội gồm đúng 2 người, tự động ghép theo thứ tự vào phòng. Gõ đúng rồi nhấn Space để cộng điểm cho đội. Khi hết giờ, đội có tổng số từ đúng cao nhất thắng; bằng điểm là hòa. Cần 4, 6, 8 hoặc 10 người.']};
function guideText(m){return tr(guides[m]?.[2]||guides.classic[2])}
function modeConfig(r){return r.mode!=='classic'?r.duration+tr(' giây'):r.wordLimit+tr(' từ')}
for(const [m,g] of Object.entries(guides)){const b=document.createElement('button');b.type='button';b.dataset.mode=m;const icon=document.createElement('span');icon.className='mode-icon';icon.textContent=g[0];icon.setAttribute('aria-hidden','true');const title=document.createElement('strong');title.textContent=tr(modeNames[m]);const sub=document.createElement('small');sub.textContent=tr(g[1]);b.append(icon,title,sub);b.onclick=()=>{$('gameMode').value=m;$('gameMode').onchange()};$('modePicker').append(b)}
$('gameMode').onchange=()=>{const m=$('gameMode').value;$('durationField').classList.toggle('hidden',m==='classic');$('wordField').classList.toggle('hidden',m!=='classic');for(const o of $('capacity').options)o.disabled=m==='team'&&(Number(o.value)<4||Number(o.value)%2===1);if(m==='team'&&(Number($('capacity').value)<4||Number($('capacity').value)%2))$('capacity').value='10';for(const b of $('modePicker').children)b.setAttribute('aria-pressed',String(b.dataset.mode===m));$('modeGuide').replaceChildren();const heading=document.createElement('strong');heading.textContent=tr('Cách chơi · ')+tr(modeNames[m]);const body=document.createElement('p');body.textContent=guideText(m);$('modeGuide').append(heading,body);};$('gameMode').onchange();

function name(){return $('playerName').value.trim().slice(0,16)||'Racer'}
$('createBtn').onclick=()=>{socket.emit('room:create',{name:name(),model:$('carChoice').value,paint:$('paintChoice').value,mapChoice:$('mapChoice').value,mode:$('gameMode').value,capacity:Number($('capacity').value),duration:Number($('duration').value),wordLimit:Number($('wordLimit').value),language:$('language').value},res=>{if(res?.ok){currentRoom=res.room;showRoom(res.room)}else $('homeError').textContent=tr(res?.error)||tr('Không thể tạo phòng.')})};
document.querySelectorAll('[data-words]').forEach(b=>b.onclick=()=>{$('wordLimit').value=b.dataset.words});
$('joinBtn').onclick=()=>{socket.emit('room:join',{name:name(),model:$('carChoice').value,paint:$('paintChoice').value,code:$('roomCode').value},res=>{if(res?.ok){currentRoom=res.room;showRoom(res.room)}else $('homeError').textContent=tr(res?.error)||tr('Không thể vào phòng.')})};
$('roomCode').addEventListener('input',e=>e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6));
$('copyCodeBtn').onclick=async()=>{try{await navigator.clipboard.writeText(currentRoom?.code||'');toast(tr('Đã sao chép mã phòng!'))}catch{toast(tr('Mã phòng: ')+(currentRoom?.code||''))}};
$('leaveBtn').onclick=()=>{socket.disconnect();socket.connect();showHome()};
$('startBtn').onclick=()=>socket.emit('race:start');
$('playAgainBtn').onclick=()=>socket.emit('race:back-to-lobby');
let completed = '';
let composing=false;
$('typingInput').addEventListener('compositionstart',()=>{composing=true});
$('typingInput').addEventListener('compositionend',e=>{composing=false;handleTyping(e)});
$('typingInput').addEventListener('input',handleTyping);
function handleTyping(e){
 if(composing||e.isComposing)return;
 if(!currentRoom||currentRoom.status!=='racing')return;
 const target=currentRoom.text;
 let value=e.target.value.normalize('NFC').replace(/\s/g,' ');
 const next=target.slice(completed.length).split(' ')[0];
 if(value===next+' ' && completed.length+next.length<target.length){completed+=value;value='';}
 if(e.target.value!==value)e.target.value=value;
 typed=completed+value;
 socket.emit('race:typing',{typed});renderPrompt();
}
$('typingInput').addEventListener('paste',e=>e.preventDefault());
socket.on('connect',()=>{myId=socket.id});
socket.on('room:update',room=>{if(currentRoom&&room.code===currentRoom.code){currentRoom=room;syncRoom(room)}});
socket.on('race:countdown',n=>{$('countdown').textContent=n;$('countdown').classList.remove('hidden');$('raceStatus').textContent=tr('CHUẨN BỊ');playTone(520,.15)});
socket.on('race:go',()=>{raceStart=performance.now();playTone(1040,.45);$('countdown').textContent='GO!';setTimeout(()=>$('countdown').classList.add('hidden'),650);$('typingArea').classList.remove('hidden');$('waitingMessage').classList.add('hidden');$('typingInput').disabled=false;$('typingInput').focus({preventScroll:true});$('raceStatus').textContent=tr('ĐANG ĐUA');toast(tr('BẮT ĐẦU! Gõ thật nhanh!'))});
socket.on('race:finished',data=>{if(data.playerId===myId)toast(tr('🏁 Bạn đã về đích! Hạng ')+data.place)});
socket.on('disconnect',()=>{if(currentRoom)toast(tr('Mất kết nối. Đang thử kết nối lại...'))});
const weatherNames={day:'☀ Ban ngày',night:'☾ Ban đêm',sunset:'◐ Hoàng hôn',rain:'☂ Trời mưa',autumn:'🍂 Mùa thu',winter:'❄ Mùa đông'};
let spectId=null, spectListKey='';
function renderSpectList(list){
 const key=JSON.stringify([spectId,currentRoom.wordLimit,list.map(p=>[p.id,p.name,p.wpm,p.wordCount])]);
 if(key===spectListKey)return; spectListKey=key;
 const root=$('spectList'), existing=new Map(Array.from(root.children,b=>[b.dataset.id,b]));
 for(const p of list){let b=existing.get(p.id);if(!b){b=document.createElement('button');b.type='button';b.dataset.id=p.id;const name=document.createElement('strong'),stats=document.createElement('span'),bar=document.createElement('progress');b.append(name,stats,bar);b.onclick=()=>{if(spectCandidates().some(x=>x.id===p.id)){spectId=p.id;renderSpectList(spectCandidates());}};root.append(b);}existing.delete(p.id);b.children[0].textContent=p.name;b.children[1].textContent=p.wpm+' WPM · '+p.wordCount+'/'+currentRoom.wordLimit+tr(' từ');b.children[2].max=currentRoom.wordLimit;b.children[2].value=p.wordCount;b.setAttribute('aria-pressed',String(p.id===spectId));}
 for(const b of existing.values())b.remove();
}

function spectCandidates(){return currentRoom?.players.filter(p=>!p.finished&&p.id!==myId)||[];}
function switchSpect(dir){const list=spectCandidates();if(!list.length)return;const i=list.findIndex(p=>p.id===spectId);spectId=list[(i+dir+list.length)%list.length].id;}
$('spectPrev').onclick=()=>switchSpect(-1);$('spectNext').onclick=()=>switchSpect(1);
function syncRoom(room){const active=["countdown","racing"].includes(room.status);const entering=active&&!document.body.classList.contains("race-active");document.body.classList.toggle("race-active",active);if(entering)requestAnimationFrame(()=>window.scrollTo(0,0));$('garageRoom').classList.toggle('hidden',room.status!=='waiting');$('roomCarChoice').value=room.players.find(p=>p.id===myId)?.model||'aventador';$('roomPaintChoice').value=room.players.find(p=>p.id===myId)?.paint||'original';previewCar(true);settings.map=room.map;settings.weather=weatherNames[room.weather]?room.weather:'day';$('weatherLabel').textContent=mapNames[room.status==='waiting'?room.mapChoice:room.map]+' · '+(room.status==='waiting'?'':tr(weatherNames[settings.weather]));if(room.status!=='racing'){spectId=null;$('spectatorPanel').classList.add('hidden');}updateUltimate(room);$('roomSettings').textContent=(room.language==='vi'?'Tiếng Việt':'English')+' · '+modeConfig(room)+' · '+tr(modeNames[room.mode]);$('raceGoal').textContent=tr(modeNames[room.mode])+' · '+modeConfig(room);$('roomGuideBody').textContent=modeConfig(room)+' — '+guideText(room.mode);$('raceGuide').classList.toggle('hidden',room.status!=='countdown');$('raceGuide').textContent=tr(modeNames[room.mode])+' · '+modeConfig(room)+' — '+guideText(room.mode);$('playerCount').textContent=room.players.length+'/'+room.capacity;$('crewCount').textContent='('+room.players.length+')';const isHost=room.hostId===myId;
 $('hostControls').classList.toggle('hidden',!isHost);$('guestHint').classList.toggle('hidden',isHost||room.status!=='waiting');$('startBtn').disabled=room.players.length<2||room.status!=='waiting'||(room.mode==='team'&&(room.players.length<4||room.players.length%2!==0));$('startHint').textContent=room.mode==='team'&&(room.players.length<4||room.players.length%2)?tr('Cần 4–10 người, số người chẵn'):room.players.length<2?tr('Cần ít nhất 2 người chơi'):tr('Bạn là chủ phòng · Sẵn sàng xuất phát');
 $('playersList').innerHTML=room.players.map((p,i)=>`<div class="player-item"><div class="player-avatar" style="background:${p.color}22;color:${p.color}">🏎</div><div class="player-info"><div class="player-name">${escapeHtml(p.name)} ${p.id===myId?('<span style="color:#48e0ce">'+tr('(Bạn)')+'</span>'):''}</div><div class="player-role">${p.id===room.hostId?tr('👑 CHỦ PHÒNG'):p.finished?tr('🏁 ĐÃ VỀ ĐÍCH'):tr('ĐANG SẴN SÀNG')} · ${carNames[p.model]||carNames.aventador} ${p.team? teamName(p.team):''}</div></div><div class="player-progress">${Math.round(p.progress)}%</div></div>`).join('');
 if(room.status==='waiting'){clearTimeout(resultTimer);resultTimer=null;finishDrifts.clear();raceStart=0;elapsed=0;$('promptText').dataset.text='';$('raceStatus').textContent=tr('ĐANG CHỜ');$('waitingMessage').classList.remove('hidden');$('typingArea').classList.add('hidden');$('resultsPanel').classList.add('hidden');$('countdown').classList.add('hidden');$('typingInput').disabled=true;}
 if(room.status==='countdown'){$('waitingMessage').classList.add('hidden');$('typingArea').classList.remove('hidden');$('resultsPanel').classList.add('hidden');$('typingInput').disabled=true;typed='';completed='';$('typingInput').value='';$('promptText').dataset.text=room.text;renderPrompt();}
 if(room.status==='racing'){$('waitingMessage').classList.add('hidden');$('typingArea').classList.toggle('hidden',!!spectId);$('resultsPanel').classList.add('hidden');$('typingInput').disabled=!!room.players.find(p=>p.id===myId)?.finished;if($('promptText').dataset.text!==room.text){typed='';completed='';$('typingInput').value='';$('promptText').dataset.text=room.text;renderPrompt()}}
 if(room.status==='results'){$('typingArea').classList.add('hidden');$('waitingMessage').classList.add('hidden');if(!resultTimer){resultTimer=setTimeout(()=>{if(currentRoom?.status==='results')$('resultsPanel').classList.remove('hidden');},2200);}$('playAgainBtn').classList.toggle('hidden',!isHost);const sorted=[...room.players].sort((a,b)=>(a.place||99)-(b.place||99));renderResults(sorted);$('resultsList').querySelectorAll('th').forEach(el=>el.textContent=tr(el.textContent));$('raceStatus').textContent=tr('KẾT THÚC')}
 $('wpmValue').textContent=room.players.find(p=>p.id===myId)?.wpm||0;$('accuracyValue').textContent=room.players.find(p=>p.id===myId)?.accuracy??100;$('typingProgress').textContent=(room.players.find(p=>p.id===myId)?.wordCount||0)+'/'+room.wordLimit+tr(' từ');
 updateCars(room.players);
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function renderPrompt(){if(!currentRoom?.text)return;const target=currentRoom.text;const start=completed.length;const end=start+target.slice(start).split(' ').slice(0,12).join(' ').length;let html='';for(let i=start;i<end;i++){let cls='';if(i<typed.length)cls=typed[i]===target[i]?'correct':'wrong';else if(i===typed.length)cls='current';html+=`<span class="${cls}">${escapeHtml(target[i])}</span>`}$('promptText').innerHTML=html;}
let raceStart=0,elapsed=0, racers=[], positions=new Map(), cameraWorld=0, lastFrame=0, visualSpeed=0, wheelAngle=0;
const finishDrifts=new Map(); let resultTimer;
const nitroEnds=new Map(), nitroStamps=new Map();let wasNitro=false;
function updateCars(players){racers=players;for(const p of players){if(p.finished&&!finishDrifts.has(p.id)){finishDrifts.set(p.id,{start:null});}}for(const p of players){const stamp=p.nitroUntil||0;if(currentRoom?.status!=='racing'||p.finished||!stamp){nitroEnds.delete(p.id);nitroStamps.delete(p.id);}else if(nitroStamps.get(p.id)!==stamp){nitroStamps.set(p.id,stamp);nitroEnds.set(p.id,performance.now()+2000);}}}
function initScene(){cancelAnimationFrame(animationId);positions.clear();finishDrifts.clear();cameraWorld=0;visualSpeed=0;wheelAngle=0;lastFrame=0;const canvas=$('raceCanvas'),ctx=canvas.getContext('2d');function frame(t){animationId=requestAnimationFrame(frame);const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio,[1,1.25,1.75,2][detail()]);if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}ctx.setTransform(d,0,0,d,0,0);const top=112, lane=(h-top-12)/Math.max(4,racers.length), start=w*.38, scale=Math.max(220,w/2.4), distance=(currentRoom?.wordLimit||200)*scale;const running=currentRoom?.status==='racing';if(running&&raceStart)elapsed=(performance.now()-raceStart)/1000;
const dt=Math.min(0.1,Math.max(0,(t-lastFrame)/1000));lastFrame=t;
if(currentRoom?.status==='waiting'||currentRoom?.status==='countdown'){positions.clear();cameraWorld=0;}
for(const p of racers){let target=p.progress/100*distance;const old=positions.get(p.id)??0;const drift=finishDrifts.get(p.id);if(drift&&p.finished){if(currentRoom.mode!=='classic'||p.progress<100){if(drift.start===null)drift.start=t-1800;}else{if(drift.start===null&&old>=distance-12){drift.start=t;if(p.id===myId)playSkid();}if(drift.start!==null){const u=Math.min(1,Math.max(0,(t-drift.start)/1800));target=distance+Math.min(240,w*.32)*(1-(1-u)**3);}}}positions.set(p.id,old+(target-old)*(1-Math.exp(-dt*9)));}
const previousCamera=cameraWorld;
const me=racers.find(p=>p.id===myId), myDrift=finishDrifts.get(myId);const candidates=spectCandidates();const spectating=running&&me?.finished&&myDrift?.start!=null&&t-myDrift.start>=1800&&candidates.length>0;
if(spectating&&!candidates.some(p=>p.id===spectId))spectId=candidates[0].id;
const watched=spectating?candidates.find(p=>p.id===spectId):me;const focusId=watched?.id||myId;
const oldFocus=frame.focusId;frame.focusId=focusId;cameraWorld=positions.get(focusId)??0;
$('spectatorPanel').classList.toggle('hidden',!spectating);if(spectating){renderSpectList(candidates);$('typingArea').classList.add('hidden');$('spectName').textContent=watched.name;$('spectStats').textContent=watched.wpm+' WPM · '+watched.wordCount+'/'+currentRoom.wordLimit+tr(' từ');$('raceStatus').textContent='ĐANG THEO DÕI';}
const velocity=dt>0&&oldFocus===focusId?Math.max(0,(cameraWorld-previousCamera)/dt):0;
visualSpeed+=(Math.min(380,velocity*0.34)-visualSpeed)*(1-Math.exp(-dt*7));
wheelAngle+=velocity*dt/9;
const nitro=running && (nitroEnds.get(focusId)||0)>performance.now();
$('nitroHud').classList.toggle('active',nitro);
if(nitro&&!wasNitro)playTone(760,.22,true);wasNitro=nitro;
const displaySpeed=nitro?Math.min(450,visualSpeed*1.2+35):visualSpeed;
const shake=running?Math.min(nitro?5:3.2,displaySpeed/115):0;
ctx.save();if(nitro){ctx.translate(w*.38,h*.5);ctx.scale(.96,.96);ctx.translate(-w*.38,-h*.5);}ctx.translate(0,Math.sin(t*.065)*shake);
const finish=start+distance-cameraWorld;
const offset=(period,factor=1)=>((cameraWorld*factor)%period+period)%period;
function rect(x,y,a,b,c){ctx.fillStyle=c;ctx.fillRect(x,y,a,b)}function poly(points,c){ctx.fillStyle=c;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill()}function line(x,y,x2,y2,c,width=1){ctx.strokeStyle=c;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke()}
track(ctx,w,h,top,lane,Math.max(4,racers.length),cameraWorld,t);drawStripe(ctx,start+48-cameraWorld,'START',w,h,top);drawStripe(ctx,finish,'FINISH',w,h,top);
if(running&&visualSpeed>30){for(let i=0;i<(nitro?[25,45,65,85][detail()]:[12,22,32,42][detail()]);i++){const x=((i*137-cameraWorld*2.1)%w+w)%w;const y=top+((i*53)%(Math.max(1,h-top)));line(x,y,x+displaySpeed*(nitro?1.8:.95),y,`rgba(220,245,255,${Math.min(.38,visualSpeed/850)})`,1.5);}}
for(let i=0;i<racers.length;i++){const p=racers[i],v=positions.get(p.id)??0;const size=Math.min(1,lane/43,w/420),x=start+v-cameraWorld,y=top+lane*(i+.5);if(x < -50*size || x > w+50*size)continue;ctx.save();ctx.translate(x,y);ctx.scale(size,size);const drift=finishDrifts.get(p.id);if(drift?.start!=null&&currentRoom.mode==='classic'){const u=Math.min(1,Math.max(0,(t-drift.start)/1800)),fade=1-u;for(let k=0;k<2;k++){line(-30-u*150,12+k*7,-12,12+k*7,'rgba(10,15,20,.55)',2);}if(u<1)smoke(ctx,u,t);ctx.translate(0,Math.sin(Math.PI*u)*7);ctx.rotate(-Math.sin(Math.PI*u)*.24);}drawCar(ctx,p.paint||'original',wheelAngle,t,running&&(nitroEnds.get(p.id)||0)>performance.now(),visualSpeed,p.model,p.finished);ctx.restore();ctx.font='bold 11px Arial';ctx.textAlign='right';ctx.fillStyle=p.id===myId?'#72ffae':'#fff';ctx.fillText(p.id===myId?tr('YOU'):p.name,x-45*size,y+4,90);}
rain(ctx,w,h,t);
ctx.restore();
rect(w/2-56,9,112,38,'#10233de8');ctx.font='bold 19px Arial';ctx.textAlign='center';ctx.fillStyle='#fff';ctx.fillText(Math.round(displaySpeed)+' km/h',w/2,34);rect(w/2-50,40,100,3,'#263b4b');rect(w/2-50,40,100*displaySpeed/450,3,visualSpeed>300?'#ff4949':'#55e7ba');
const r=currentRoom; if(r){const remaining=x=>Math.max(0,Math.ceil((x-Date.now())/1000));const teams=teamScores(r);const items=r.mode==='time'?[[tr('CÒN LẠI'),remaining(r.deadline)+'s'],[tr('TỪ ĐÚNG'),watched?.wordCount||0]]:r.mode==='team'?[[tr('CÒN LẠI'),remaining(r.deadline)+'s'],...teams.map(t=>[teamName(t.id),t.score])]:[[tr('TIẾN ĐỘ'),(watched?.wordCount||0)+'/'+r.wordLimit]];const html='<b>'+tr(modeNames[r.mode])+'</b>'+items.map(([k,v])=>'<span><small>'+k+'</small> <strong>'+v+'</strong></span>').join('');if($('modeHud').dataset.key!==html){$('modeHud').dataset.key=html;$('modeHud').innerHTML=html;}}updateEngine(running); $('hudWpm').textContent=(watched?.wpm||0)+' WPM';$('hudTime').textContent=Math.floor(elapsed/60)+':'+(elapsed%60).toFixed(1).padStart(4,'0');}frame(0)}

const previousGaps=new Map(); let overtakeTimer;
function updateUltimate(room){
 const me=room.players.find(p=>p.id===myId); if(!me)return;
 const sorted=[...room.players].sort((a,b)=>(a.place||999)-(b.place||999)||b.progress-a.progress);
 const teams=teamScores(room); $('rankHud').textContent=room.mode==='team'&&me.team?`${tr("Đội ")}#${teams.findIndex(t=>t.score===teams.find(x=>x.id===me.team)?.score)+1}/${teams.length}`:`P${sorted.findIndex(p=>p.id===myId)+1} / ${sorted.length}`;
 $('distanceLabel').textContent=room.mode==='classic'?`${me.wordCount} / ${room.wordLimit} ${tr("TỪ")}`:`${me.wordCount} ${tr("TỪ ĐÚNG")}`;
 $('distanceFill').style.width=(room.mode==='classic'?me.progress:room.deadline?Math.max(0,Math.min(100,(1-(room.deadline-Date.now())/(room.duration*1000))*100)):0)+'%';
 if(room.status!=='racing'){previousGaps.clear();return;}
 for(const p of room.players){if(p.id===myId)continue;const gap=me.progress-p.progress, old=previousGaps.get(p.id);if(old!==undefined && old<0 && gap>0 && !me.finished){$('overtake').textContent='⚡ OVERTAKE · '+p.name;$('overtake').classList.add('active');clearTimeout(overtakeTimer);overtakeTimer=setTimeout(()=>$('overtake').classList.remove('active'),1800);}if(gap!==0)previousGaps.set(p.id,gap);}
}
function teamName(id){return tr('Đội ')+String(id||'').replace('team','')}
function teamScores(r){return [...new Set(r.players.map(p=>p.team).filter(Boolean))].map(id=>{const players=r.players.filter(p=>p.team===id);return {id,players,score:players.reduce((n,p)=>n+p.wordCount,0)}}).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id))}
function renderResults(sorted){
 const r=currentRoom, timed=r.mode!=='classic';
 if(r.mode==='team'){const teams=teamScores(r);$('resultsList').innerHTML=`<h3>${r.winner==='draw'?tr('HÒA'):teamName(r.winner)+tr(' CHIẾN THẮNG')} · ${r.duration}s</h3><div class="team-results">${teams.map(t=>`<section class="team-result"><header><b>#${teams.findIndex(x=>x.score===t.score)+1} · ${teamName(t.id)}</b><strong>${t.score} ${tr(" từ").trim()}</strong></header>${t.players.map(p=>`<div class="team-member"><span>${escapeHtml(p.name)}${p.id===myId?' (Bạn)':''}</span><b>${p.wordCount} ${tr(" từ").trim()}</b></div><div class="team-share"><i style="width:${t.score?p.wordCount/t.score*100:0}%"></i></div>`).join('')}</section>`).join('')}</div>`;return;}
 if(timed)sorted.sort((a,b)=>b.wordCount-a.wordCount||a.place-b.place);
 const podium=[2,1,3].map(n=>sorted[n-1]).filter(Boolean);
 $('resultsList').innerHTML='<div class="podium">'+podium.map(p=>`<div class="podium-place p${p.place}"><b>${escapeHtml(p.name)}</b><span>${timed?p.wordCount+tr(' từ'):p.wpm+' WPM'}</span><strong>${p.place}</strong></div>`).join('')+'</div><div class="results-scroll"><table class="ultimate-results"><thead><tr><th>Hạng</th><th>Tay đua</th>'+ (timed?'<th>Từ đúng</th>':'')+'<th>WPM</th><th>Chính xác</th>'+(!timed?'<th>Thời gian</th>':'')+'</tr></thead><tbody>'+sorted.map(p=>`<tr class="${p.id===myId?'mine':''}"><td>${p.place||'—'}</td><td>${escapeHtml(p.name)}</td>${timed?`<td>${p.wordCount}</td>`:''}<td>${p.wpm}</td><td>${p.accuracy}%</td>${!timed?`<td>${p.finishMs?(p.finishMs/1000).toFixed(2)+'s':'—'}</td>`:''}</tr>`).join('')+'</tbody></table></div>';
}
$('chatForm').onsubmit=e=>{e.preventDefault();const input=$('chatInput'),text=input.value.trim();if(!text||!currentRoom)return;socket.emit('chat:send',{text},r=>{if(r?.ok){if(input.value.trim()===text)input.value='';}else toast(tr('Gửi chậm lại nhé.'));});};
socket.on('chat:message',m=>{if(!currentRoom)return;const row=document.createElement('div'),name=document.createElement('b'),msg=document.createElement('span');name.textContent=m.name+(m.id===myId?' (Bạn)':'');msg.textContent=m.text;row.append(name,msg);const log=$('chatLog');log.append(row);while(log.children.length>100)log.firstChild.remove();log.scrollTop=log.scrollHeight;});
let audio=null, engineOn=true;
function playTone(freq,duration,sweep=false){if(!audio||!engineOn||audio.ctx.state!=='running')return;const c=audio.ctx,t=c.currentTime,o=c.createOscillator(),g=c.createGain();o.type=sweep?'sawtooth':'sine';o.frequency.setValueAtTime(freq,t);if(sweep)o.frequency.exponentialRampToValueAtTime(freq*1.7,t+duration);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.13,t+.015);g.gain.exponentialRampToValueAtTime(.001,t+duration);o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+duration+.02);}

function playSkid(){if(!audio||!engineOn||audio.ctx.state!=='running')return;const c=audio.ctx,t=c.currentTime,b=c.createBuffer(1,Math.floor(c.sampleRate*1.5),c.sampleRate),a=b.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;const src=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();src.buffer=b;f.type='bandpass';f.frequency.setValueAtTime(1800,t);f.frequency.exponentialRampToValueAtTime(650,t+1.5);f.Q.value=1.2;g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(.17,t+.1);g.gain.exponentialRampToValueAtTime(.001,t+1.5);src.connect(f);f.connect(g);g.connect(c.destination);src.start();}
async function unlockAudio(toggle=false){try{if(!audio){const ctx=new (window.AudioContext||window.webkitAudioContext)(), osc=ctx.createOscillator(), sub=ctx.createOscillator(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();osc.type='sawtooth';sub.type='triangle';filter.type='lowpass';gain.gain.value=0;osc.connect(filter);sub.connect(filter);filter.connect(gain);gain.connect(ctx.destination);osc.start();sub.start();audio={ctx,osc,sub,filter,gain};}await audio.ctx.resume();if(toggle)engineOn=!engineOn;$('soundBtn').textContent=engineOn?tr('🔊 Tắt âm thanh'):tr('🔇 Bật âm thanh');}catch{toast(tr('Trình duyệt không hỗ trợ âm thanh.'));}};
$('soundBtn').onclick=()=>unlockAudio(true);document.addEventListener('pointerdown',()=>{if(!audio)unlockAudio();},{capture:true});
function updateEngine(running){const active=running&&(!currentRoom?.players.find(p=>p.id===myId)?.finished||!$('spectatorPanel').classList.contains('hidden'));const gear=visualSpeed<8?0:Math.min(8,Math.ceil(visualSpeed/48));$('gearHud').textContent=gear||'N';if(!audio)return;const t=audio.ctx.currentTime,rpm=gear?visualSpeed-(gear-1)*48:0;audio.osc.frequency.setTargetAtTime(65+rpm*4+gear*12+(wasNitro?95:0),t,.08);audio.sub.frequency.setTargetAtTime(35+rpm*2,t,.08);audio.filter.frequency.setTargetAtTime(180+visualSpeed*8,t,.1);audio.gain.gain.setTargetAtTime(engineOn && active ? .045+visualSpeed/10000 : 0,t,.08);}
$('leaveBtn').addEventListener('click',()=>{if(audio)audio.gain.gain.setTargetAtTime(0,audio.ctx.currentTime,.05);});

const carNames={aventador:'Lamborghini Aventador SVJ',sf90:'Ferrari SF90 Stradale',chiron:'Bugatti Chiron','720s':'McLaren 720S',gt3:'Porsche 911 GT3 RS',jesko:'Koenigsegg Jesko'};
for(const id of ['carChoice','roomCarChoice']) for(const [value,label] of Object.entries(carNames)) $(id).add(new Option(label,value));
const paints={original:'Màu nguyên bản',red:'Đỏ',blue:'Xanh dương',gold:'Vàng',silver:'Bạc',black:'Đen'};
for(const id of ['paintChoice','roomPaintChoice'])for(const [v,l] of Object.entries(paints))$(id).add(new Option(tr(l),v));
function previewCar(room=false,loaded=false){if(!loaded)preloadPaint($(room?'roomCarChoice':'carChoice').value,$(room?'roomPaintChoice':'paintChoice').value,()=>previewCar(room,true));const c=$(room?'roomPreview':'carPreview').getContext('2d');c.clearRect(0,0,600,200);c.save();c.translate(300,100);c.scale(4.5,4.5);drawCar(c,$(room?'roomPaintChoice':'paintChoice').value,0,0,false,0,$(room?'roomCarChoice':'carChoice').value);c.restore();}
$('carChoice').onchange=$('paintChoice').onchange=()=>previewCar();
$('roomCarChoice').onchange=$('roomPaintChoice').onchange=()=>socket.emit('car:select',{model:$('roomCarChoice').value,paint:$('roomPaintChoice').value},r=>{if(!r?.ok)toast(tr('Chỉ đổi xe khi đang chờ.'));});
window.addEventListener('load',()=>{previewCar();previewCar(true)});setTimeout(()=>previewCar(),700);

$('uiLanguage').onchange=()=>{applyLanguage($('uiLanguage').value);for(const b of $('modePicker').children){b.querySelector('small').textContent=tr(guides[b.dataset.mode][1]);b.querySelector('strong').textContent=tr(modeNames[b.dataset.mode]);}$('gameMode').onchange();for(const id of ['paintChoice','roomPaintChoice'])for(const o of $(id).options)o.textContent=tr(paints[o.value]);$('soundBtn').textContent=tr(engineOn?'🔊 Tắt âm thanh':'🔇 Bật âm thanh');if(currentRoom){if(currentRoom.status==='countdown'){ $('raceStatus').textContent=tr('CHUẨN BỊ');$('raceGuide').textContent=tr(modeNames[currentRoom.mode])+' · '+modeConfig(currentRoom)+' — '+guideText(currentRoom.mode);}else{syncRoom(currentRoom);if(currentRoom.status==='racing')$('raceStatus').textContent=tr('ĐANG ĐUA');}spectListKey='';} };

for(const b of document.querySelectorAll("[data-ui-lang]"))b.addEventListener("click",()=>{const select=$("uiLanguage");if(select.value!==b.dataset.uiLang){select.value=b.dataset.uiLang;select.dispatchEvent(new Event("change"));}});
