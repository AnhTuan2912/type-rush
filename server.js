const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;
app.use(express.static('public'));
app.get('/health', (_req, res) => res.json({ ok: true }));

const rooms = new Map();
const maps={swiss:'winter',tokyo:'night',dubai:'sunset',california:'day',japan:'autumn',saigon:'night'};
const modes=['classic','time','team'];
function rank(a,b){return b.wordCount-a.wordCount||b.progress-a.progress||b.accuracy-a.accuracy||a.id.localeCompare(b.id)}
function endRace(r){if(r.status!=='racing')return;clearInterval(r.timer);r.status='results';if(r.mode!=='classic'){const ps=[...r.players.values()].sort(rank);ps.forEach((p,i)=>{p.finished=true;p.place=i+1;p.finishMs=r.duration*1000;});if(r.mode==='team'){const scores=Array.from(new Set(ps.map(p=>p.team))).map(team=>({team,score:ps.filter(p=>p.team===team).reduce((a,p)=>a+p.wordCount,0)})).sort((a,b)=>b.score-a.score);r.winner=scores.length>1&&scores[0].score===scores[1].score?'draw':scores[0]?.team;}}emitRoom(r);}
function checkEnd(r){if(r.mode==='classic'&&[...r.players.values()].every(p=>p.finished))endRace(r);}

const MAX_PLAYERS = 10;
const phrases = [
  'The best way to learn is to build something and keep improving it every day.',
  'Small steps every day can take you much further than one giant leap.',
  'A fast car is exciting, but a focused mind can cross the finish line first.',
  'Practice makes progress, and progress makes every new challenge easier.',
  'Friends make every race more exciting, especially when everyone starts together.'
];
const words = [...new Set(('world travel speed morning light garden road music water river mountain ocean forest friend happy summer winter spring autumn house city village train plane window paper pencil school teacher student learn practice race finish start dream cloud rain sunshine night star moon earth planet green blue red yellow orange purple silver gold fast slow quiet bright strong soft fresh clean warm cold open close walk run jump swim dance sing play read write build create think speak listen watch look find help make take give bring carry move turn drive ride smile laugh enjoy time day week month year today tomorrow yesterday family people child story book table chair door room beach island lake tree flower grass bird fish horse dog cat food bread fruit apple banana coffee tea milk sugar salt wind storm snow fire stone sand field path bridge street park game team challenge focus progress effort success energy power space future past present simple better great small large long short early late right left first last next together always never sometimes often again around above below inside outside near far clear sound color shape number letter word sentence picture camera phone computer keyboard screen').split(' '))];
const vietnamese = [...new Set('bầu trời xanh những con đường thành phố ánh nắng mùa hè dòng sông biển núi rừng cây hoa lá gió mưa bạn bè gia đình trường học sách vở tiếng nhạc cuộc sống niềm vui hạnh phúc bình yên buổi sáng chiều tối đêm ngày tháng năm thời gian tương lai hiện tại quá khứ ước mơ hy vọng cố gắng thành công thử thách tốc độ chiếc xe đua chạy nhanh chậm về đích xuất phát chiến thắng đồng đội cùng nhau khám phá thế giới quê hương đất nước Việt Nam cà phê bánh mì trái cây nước uống cửa hàng công viên hồ cá chim én cánh đồng vàng đỏ tím trắng đen đẹp tốt mới cũ lớn nhỏ dài ngắn cao thấp gần xa trước sau trái phải trên dưới trong ngoài đi đứng ngồi nhìn nghe nói đọc viết làm chơi nghỉ yêu thương nhớ nghĩ hiểu biết giúp đỡ chia sẻ sáng tạo kiên trì chăm chỉ khỏe mạnh dịu dàng vui vẻ'.toLowerCase().split(' '))];
function raceText(room){const pool=room.language==='vi'?vietnamese:words;return Array.from({length:room.wordLimit},()=>pool[crypto.randomInt(pool.length)]).join(' ').normalize('NFC');}
const paints=["original","red","blue","gold","silver","black"];
const models = ["aventador","sf90","chiron","720s","gt3","jesko"];
const colors = ['#ff5b5b','#39a9ff','#ffd447','#9b75ff','#36d69a','#ff8a3d','#ff70c5','#a8d94d','#58d5d5','#d4d4e8'];
const cleanName = (v) => String(v || '').trim().replace(/[<>]/g, '').slice(0, 16);
const makeCode = () => crypto.randomBytes(3).toString('hex').toUpperCase();
function publicRoom(room) {
  return { code: room.code, hostId: room.hostId, status: room.status, text: room.text, wordLimit:room.wordLimit, language:room.language, weather:room.weather||null, map:room.map, mapChoice:room.mapChoice, mode:room.mode, duration:room.duration, capacity:room.capacity, winner:room.winner, deadline:room.deadline,
    players: [...room.players.values()].map(p => ({ id:p.id, name:p.name, color:p.color, team:p.team, model:p.model||"aventador", paint:p.paint||"original", progress:p.progress, wordCount:p.wordCount||0, wpm:p.wpm, accuracy:p.accuracy, finished:p.finished, place:p.place, finishMs:p.finishMs||0, nitroUntil:p.nitroUntil||0 })) };
}
function emitRoom(room) { io.to(room.code).emit('room:update', publicRoom(room)); }
function leaveRoom(socket) {
  const code = socket.data.roomCode;
  if (!code) return;
  const room = rooms.get(code);
  socket.leave(code); socket.data.roomCode = null;
  if (!room) return;
  room.players.delete(socket.id);
  if(room.status==='racing' && room.players.size) checkEnd(room);
  if (!room.players.size) { clearInterval(room.timer); rooms.delete(code); return; }
  if (room.hostId === socket.id) room.hostId = room.players.keys().next().value;
  if (room.status === 'countdown' || room.status === 'racing') {
    // A disconnected player is removed; remaining racers continue.
  }
  emitRoom(room);
}

io.on('connection', socket => {
  socket.on('room:create', ({ name, wordLimit=200, language='en', model, paint, mapChoice='random', mode='classic', duration=60, capacity=10 }, cb = () => {}) => {
    if (!Number.isInteger(wordLimit)||wordLimit<10||wordLimit>5000||!['vi','en'].includes(language)) return cb({ok:false,error:'Chọn ngôn ngữ và số từ từ 10 đến 5000.'});
    if(!modes.includes(mode)||!['random','original',...Object.keys(maps)].includes(mapChoice)||![30,60,90,120,180].includes(duration)||!Number.isInteger(capacity)||capacity<2||capacity>10||mode==='team'&&(capacity<4||capacity%2)) return cb({ok:false,error:'Cấu hình không hợp lệ.'});
    if(mode!=='classic')wordLimit=5000;
    leaveRoom(socket);
    const playerName = cleanName(name) || 'Racer';
    let code; do { code = makeCode(); } while (rooms.has(code));
    const room = { code, hostId: socket.id, status: 'waiting', text: '', wordLimit, language, players: new Map(), finishCount: 0, countdownAt: 0, mapChoice, mode, duration, capacity };
    room.players.set(socket.id, { id:socket.id, name:playerName, color:colors[0], model:models.includes(model)?model:models[0], paint:paints.includes(paint)?paint:"original", progress:0, wordCount:0, typed:'', startedAt:0, wpm:0, accuracy:100, finished:false, place:null, finishMs:0 });
    rooms.set(code, room); socket.join(code); socket.data.roomCode = code;
    cb({ ok:true, room:publicRoom(room) }); emitRoom(room);
  });
  socket.on('room:join', ({ code, name, model, paint }, cb = () => {}) => {
    leaveRoom(socket);
    code = String(code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return cb({ ok:false, error:'Không tìm thấy phòng. Hãy kiểm tra lại mã phòng.' });
    if (room.status !== 'waiting') return cb({ ok:false, error:'Cuộc đua đã bắt đầu, không thể tham gia lúc này.' });
    if (room.players.size >= room.capacity) return cb({ ok:false, error:'Phòng đã đầy.' });
    const player = { id:socket.id, name:cleanName(name)||'Racer', color:colors[room.players.size % colors.length], model:models.includes(model)?model:models[0], paint:paints.includes(paint)?paint:"original", progress:0, wordCount:0, typed:'', startedAt:0, wpm:0, accuracy:100, finished:false, place:null };
    room.players.set(socket.id, player); socket.join(code); socket.data.roomCode = code;
    cb({ ok:true, room:publicRoom(room) }); emitRoom(room);
  });
  socket.on('car:select', ({model,paint}={}, cb=()=>{}) => { const room=rooms.get(socket.data.roomCode), p=room?.players.get(socket.id); if(!p||room.status!=='waiting'||!models.includes(model)) return cb({ok:false}); p.model=model; p.paint=paints.includes(paint)?paint:"original"; emitRoom(room); cb({ok:true}); });
  socket.on('chat:send', (data, cb=()=>{}) => {
    const room=rooms.get(socket.data.roomCode), p=room?.players.get(socket.id);
    if(!p || typeof data?.text !== 'string') return;
    const text=data.text.trim().slice(0,300); if(!text)return;
    if(Date.now()-(socket.data.lastChat||0)<700) return cb({ok:false});
    socket.data.lastChat=Date.now();
    io.to(room.code).emit('chat:message',{name:p.name,text,id:p.id,time:Date.now()}); cb({ok:true});
  });
  socket.on('race:start' , () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id || room.status !== 'waiting' || room.players.size < 2) return;
    if(room.mode==='team'&&(room.players.size<4||room.players.size%2))return; room.winner=null; room.map=room.mapChoice==='random'?['original',...Object.keys(maps)][crypto.randomInt(7)]:room.mapChoice; room.weather = maps[room.map] || ['day','night','sunset','rain','autumn','winter'][crypto.randomInt(6)]; room.text = raceText(room); room.status = 'countdown'; room.finishCount = 0;
    for (const p of room.players.values()) Object.assign(p, { progress:0, wordCount:0, typed:'', startedAt:0, wpm:0, accuracy:100, finished:false, place:null, finishMs:0, nitroUntil:0, lastWordAt:0, highWord:0 });
    [...room.players.values()].forEach((p,i)=>p.team=room.mode==='team'?('team'+(Math.floor(i/2)+1)):null);
    emitRoom(room);
    let count = 3;
    io.to(room.code).emit('race:countdown', count);
    const timer = setInterval(() => {
      if(!rooms.has(room.code)||room.status!=='countdown'){clearInterval(timer);return;} count--;
      if (count > 0) io.to(room.code).emit('race:countdown', count);
      else {
        clearInterval(timer); room.status = 'racing';
        const now = Date.now(); for (const p of room.players.values()) p.startedAt = now;
        room.deadline=now+room.duration*1000;
        room.timer=setInterval(()=>{if(room.status!=='racing'){clearInterval(room.timer);return;}const t=Date.now();if(room.mode!=='classic'&&t>=room.deadline)return endRace(room);},200);
        io.to(room.code).emit('race:go', { startedAt:now }); emitRoom(room);
      }
    }, 1000);
  });
  socket.on('race:typing', ({ typed }) => {
    const room = rooms.get(socket.data.roomCode); if (!room || room.status !== 'racing') return;
    const p = room.players.get(socket.id); if (!p || p.finished) return; if(room.mode!=='classic'&&Date.now()>=room.deadline)return endRace(room);
    const input = String(typed || '').normalize('NFC').slice(0, room.text.length);
    let correct = 0, errors = 0;
    for (let i=0;i<input.length;i++) { if (input[i] === room.text[i]) correct++; else errors++; }
    // Progress is the longest correctly typed prefix; errors do not advance the car.
    let prefix = 0; while (prefix < input.length && input[prefix] === room.text[prefix]) prefix++;
    p.typed = input; p.wordCount = prefix === room.text.length ? room.wordLimit : (room.text.slice(0,prefix).match(/ /g)||[]).length; const tail = room.text.slice(prefix).split(' ')[0];
    const now = Date.now();
    if (errors) { p.nitroUntil=0; p.lastWordAt=0; }
    if (p.wordCount > (p.highWord||0)) {
      const delta=p.wordCount-(p.highWord||0);
      p.highWord=p.wordCount;
      if (!errors && delta===1 && p.lastWordAt && now-p.lastWordAt<=1500) p.nitroUntil=now+2000;
      p.lastWordAt=!errors && delta===1 ? now : 0;
    }
    const partial = room.text.slice(0,prefix).split(' ').pop().length;
    const fraction = prefix === room.text.length ? 0 : partial / Math.max(1,partial+tail.length+1);
    p.progress = Math.min(100,(p.wordCount+fraction)/room.wordLimit*100);
    const elapsed = Math.max(1/60, (Date.now()-p.startedAt)/60000);
    p.wpm = Math.round((correct/5)/elapsed);
    p.accuracy = input.length ? Math.round(correct/input.length*100) : 100;
    if (prefix === room.text.length) {
      p.finishMs=Date.now()-p.startedAt; p.finished = true; p.nitroUntil=0; p.progress = 100; p.place = ++room.finishCount;
      io.to(room.code).emit('race:finished', { playerId:p.id, place:p.place, name:p.name });
      checkEnd(room);
    }
    emitRoom(room);
  });
  socket.on('race:back-to-lobby', () => {
    const room = rooms.get(socket.data.roomCode); if (!room || room.hostId !== socket.id || !['results','racing'].includes(room.status)) return;
    clearInterval(room.timer); room.status = 'waiting'; room.text = ''; room.winner=null;
    for (const p of room.players.values()) Object.assign(p, { progress:0, wordCount:0, typed:'', wpm:0, accuracy:100, finished:false, place:null, finishMs:0, startedAt:0 });
    emitRoom(room);
  });
  socket.on('disconnect', () => leaveRoom(socket));
});

server.listen(PORT, () => console.log(`Typing Racing running on http://localhost:${PORT}`));
