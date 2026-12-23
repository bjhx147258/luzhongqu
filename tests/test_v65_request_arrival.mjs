import worker from '../worker.mjs';
class DB {
 constructor(){this.rooms=new Map()}
 prepare(sql){const d=this;return {bind(...args){return {
  first:async()=>{if(sql.includes('SELECT state,version FROM rooms')){const x=d.rooms.get(args[0]);return x?{state:x.state,version:x.version}:null;}if(sql.includes('INSERT INTO hs_create_limit'))return {hits:1};return null;},
  run:async()=>{if(sql.includes('INSERT INTO rooms')){d.rooms.set(args[0],{state:args[1],version:0});return {meta:{changes:1}};}if(sql.includes('UPDATE rooms SET state')){const x=d.rooms.get(args[1]);d.rooms.set(args[1],{state:args[0],version:x.version+1});return {meta:{changes:1}};}return {meta:{changes:1}};}
 };},async run(){return {meta:{changes:0}};}};}
}
const db=new DB(),room='ARRIVE65',host='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',a='11111111111111111111111111111111',b='22222222222222222222222222222222';let i=0;
async function call(key,action,value=null,round=0){const body={room,key,action,value,round,protocol:51,op:(++i).toString(16).padStart(32,'0')};const r=await worker.fetch(new Request('https://x/api',{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'1.1.1.1'},body:JSON.stringify(body)}),{DB:db});const x=await r.json();if(!r.ok)throw Error(x.error);return x}
await call(host,'create',{version:65});await call(a,'prepare',{name:'买家',originalPower:10});await call(a,'join','买家');await call(b,'prepare',{name:'卖家',originalPower:10});await call(b,'join','卖家');await call(host,'start');
let s=JSON.parse(db.rooms.get(room).state);s.players.find(p=>p.key===a).pos=1;s.players.find(p=>p.key===b).pos=0;s.players.find(p=>p.key===b).roll=2;s.players.find(p=>p.key===b).steps=1;s.players.find(p=>p.key===b).bag['废铁']=1;db.rooms.set(room,{state:JSON.stringify(s),version:1});
await call(a,'requestCreate',{item:'废铁',qty:1,offer:6},1);await call(b,'move',1,1);const v=await call(b,'read',null,1);const req=v.me.buyRequests.find(x=>x.side==='seller');console.log(JSON.stringify({received:!!req,status:req?.response},null,2));if(!req||req.response!=='pending')process.exit(1);
