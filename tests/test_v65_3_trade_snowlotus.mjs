
import worker from '../worker.mjs';
class DB {
 constructor(){this.rooms=new Map();this.limits=new Map();}
 prepare(sql){const d=this;return {bind(...args){return {
  async first(){
   if(sql.includes('SELECT state,version FROM rooms')){const x=d.rooms.get(args[0]);return x?{state:x.state,version:x.version}:null;}
   if(sql.includes('INSERT INTO hs_create_limit')){const [k,slot]=args;const old=d.limits.get(k);const hits=old&&old.slot===slot?old.hits+1:1;d.limits.set(k,{slot,hits});return {hits};}
   return null;
  },
  async run(){
   if(sql.startsWith('CREATE TABLE'))return {meta:{changes:0}};
   if(sql.includes('INSERT INTO rooms')){const [code,state]=args;d.rooms.set(code,{state,version:0});return {meta:{changes:1}};}
   if(sql.includes('UPDATE rooms SET state')){const [state,code,version]=args;const old=d.rooms.get(code);if(!old||old.version!==version)return {meta:{changes:0}};d.rooms.set(code,{state,version:version+1});return {meta:{changes:1}};}
   return {meta:{changes:1}};
  }
 };},async run(){return {meta:{changes:0}};}};}
}
const db=new DB(),room='TRADE653',host='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',ka='11111111111111111111111111111111',kb='22222222222222222222222222222222';let seq=0;
async function call(key,action,value=null,round=1){const body={room,key,action,value,round,protocol:51,op:(++seq).toString(16).padStart(32,'0')};const res=await worker.fetch(new Request('https://local/api',{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'127.0.0.1'},body:JSON.stringify(body)}),{DB:db});const data=await res.json();if(!res.ok)throw new Error(action+': '+(data.error||res.status));return data;}
function state(){return JSON.parse(db.rooms.get(room).state)}
function save(s){const old=db.rooms.get(room);db.rooms.set(room,{state:JSON.stringify(s),version:old.version+1});}
function ok(name,pass,detail=''){if(!pass)throw new Error('FAIL '+name+' '+detail);checks.push({name,pass:true,detail});}
const checks=[];
await call(host,'create',{version:65,trial:false},0);
await call(ka,'prepare',{name:'甲',originalPower:10,extraMoney:0},0);await call(ka,'join','甲',0);
await call(kb,'prepare',{name:'乙',originalPower:10,extraMoney:0},0);await call(kb,'join','乙',0);
await call(host,'start',null,0);

// Snow lotus NPC purchase price is modest and identical at all four sale points.
for(const pos of [1,6,12,13]){
 let s=state(),p=s.players.find(x=>x.key===ka);p.pos=pos;p.done=false;p.battle=null;p.hp=100;p.money=0;p.bag['西域雪莲']=1;save(s);
 await call(ka,'sell','西域雪莲',1);
 s=state();p=s.players.find(x=>x.key===ka);
 ok('snow lotus sells for 12 at location '+pos,p.money===12&&!p.bag['西域雪莲'],'one snow lotus -> 12 coins');
}

// Same-location rule applies to direct player-to-player transfer of a story/rare item.
let s=state(),a=s.players.find(x=>x.key===ka),b=s.players.find(x=>x.key===kb);
a.pos=0;b.pos=1;a.done=b.done=false;a.bag['西域雪莲']=1;b.bag['西域雪莲']=0;save(s);
let remoteRejected=false;
try{await call(ka,'tradeOffer',{to:'乙',give:{money:0,item:'西域雪莲',qty:1},want:{money:0,item:'',qty:0}},1);}catch(e){remoteRejected=String(e).includes('同处一地');}
ok('remote trade rejected for snow lotus',remoteRejected,'different locations cannot exchange any item');

s=state();a=s.players.find(x=>x.key===ka);b=s.players.find(x=>x.key===kb);a.pos=b.pos=1;a.done=b.done=false;save(s);
await call(ka,'tradeOffer',{to:'乙',give:{money:0,item:'西域雪莲',qty:1},want:{money:0,item:'',qty:0}},1);
s=state();const direct=s.trades.find(t=>t.from==='甲'&&t.to==='乙'&&t.status!=='completed');
await call(kb,'tradeAccept',direct.id,1);
s=state();a=s.players.find(x=>x.key===ka);b=s.players.find(x=>x.key===kb);
ok('same-location trade transfers snow lotus',!a.bag['西域雪莲']&&b.bag['西域雪莲']===1,'same-place transfer works');

// Public request: seller can raise three times; fourth increase is blocked.
s=state();a=s.players.find(x=>x.key===ka);b=s.players.find(x=>x.key===kb);
a.pos=b.pos=1;a.done=b.done=false;a.money=100;b.money=100;a.bag['废铁']=0;b.bag['废铁']=1;a.fakeItems={};b.fakeItems={};save(s);
await call(ka,'requestCreate',{item:'废铁',qty:1,offer:6},1);
let v=await call(kb,'read',null,1),req=v.me.buyRequests.find(x=>x.side==='seller');
for(const price of [8,9,10]) await call(kb,'requestCounter',{id:req.id,price},1);
v=await call(ka,'read',null,1);let buyerReq=v.me.buyRequests.find(x=>x.side==='buyer');
ok('three successive price increases allowed',buyerReq.responses.some(x=>x.counterCount===3&&x.counterPrice===10),'counter count reaches 3');
let fourthBlocked=false;try{await call(kb,'requestCounter',{id:req.id,price:11},1);}catch(e){fourthBlocked=String(e).includes('最多加价三次');}
ok('fourth price increase blocked',fourthBlocked,'seller cannot raise more than three times');

// Buyer may refuse the final one-price offer; no money or item changes.
await call(ka,'requestRejectCounter',{id:req.id,seller:'乙'},1);
s=state();a=s.players.find(x=>x.key===ka);b=s.players.find(x=>x.key===kb);
ok('buyer can refuse and walk away',a.money===100&&b.money===100&&b.bag['废铁']===1,'no money or item transferred');
v=await call(kb,'read',null,1);let sellerReq=v.me.buyRequests.find(x=>x.id===req.id);
ok('refused counter closes seller quote',sellerReq?.response==='rejected','seller quote closed');

// New request: buyer accepts the seller's current one-price quote.
s=state();a=s.players.find(x=>x.key===ka);b=s.players.find(x=>x.key===kb);a.done=b.done=false;a.money=100;b.money=100;b.bag['废铁']=1;save(s);
await call(ka,'requestCreate',{item:'废铁',qty:1,offer:6},1);
v=await call(kb,'read',null,1);req=v.me.buyRequests.find(x=>x.side==='seller'&&x.response==='pending');
await call(kb,'requestCounter',{id:req.id,price:8},1);
await call(ka,'requestConfirmCounter',{id:req.id,seller:'乙'},1);
s=state();a=s.players.find(x=>x.key===ka);b=s.players.find(x=>x.key===kb);
ok('buyer accepts latest one-price quote',a.money===92&&b.money===108&&a.bag['废铁']===1,'one fixed counter-price settles exactly');

console.log(JSON.stringify({all:true,checks},null,2));
