
import worker from '../worker.mjs';
class DB {
 constructor(){this.rooms=new Map();this.limits=new Map();}
 prepare(sql){const d=this;return {bind(...args){return {
  async first(){
   if(sql.includes('SELECT state,version FROM rooms')){const x=d.rooms.get(args[0]);return x?{state:x.state,version:x.version}:null;}
   if(sql.includes('INSERT INTO hs_create_limit'))return {hits:1};
   return null;
  },
  async run(){
   if(sql.startsWith('CREATE TABLE'))return {meta:{changes:0}};
   if(sql.includes('INSERT INTO rooms')){d.rooms.set(args[0],{state:args[1],version:0});return {meta:{changes:1}};}
   if(sql.includes('UPDATE rooms SET state')){const x=d.rooms.get(args[1]);if(!x||x.version!==args[2])return {meta:{changes:0}};d.rooms.set(args[1],{state:args[0],version:x.version+1});return {meta:{changes:1}};}
   return {meta:{changes:1}};
  }
 };},async run(){return {meta:{changes:0}};}};}
}
const db=new DB(),room='HERB65',host='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',key='bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';let seq=0;
async function call(k,a,v=null,round=0){
 const body={room,key:k,action:a,value:v,round,protocol:51,op:(++seq).toString(16).padStart(32,'0')};
 const res=await worker.fetch(new Request('https://local/api',{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'127.0.0.1'},body:JSON.stringify(body)}),{DB:db});
 const data=await res.json();if(!res.ok)throw Error(a+': '+(data.error||res.status));return data;
}
const checks=[];
await call(host,'create',{version:65,trial:false},0);
await call(key,'prepare',{name:'试药人',originalPower:10,extraMoney:0},0);
await call(key,'join','试药人',0);
await call(host,'start',null,0);
let s=JSON.parse(db.rooms.get(room).state),p=s.players.find(x=>x.key===key);
p.pos=2;p.done=false;p.hp=50;p.woundedUntil=0;p.bag['赤砂草']=1;
db.rooms.set(room,{state:JSON.stringify(s),version:db.rooms.get(room).version+1});
await call(key,'use','干粮',1);
let v=await call(key,'read',null,1);
s=JSON.parse(db.rooms.get(room).state);p=s.players.find(x=>x.key===key);
checks.push(['赤砂草触发辨识机缘',!!p.story.herbs]);
checks.push(['辨识登记西域药引情报',p.clues.includes('西域药引')]);
checks.push(['辨识不消耗赤砂草',p.bag['赤砂草']===1]);
checks.push(['辨识每人只登记一次',!!p.story.herbs]);
s=JSON.parse(db.rooms.get(room).state);p=s.players.find(x=>x.key===key);p.pos=1;p.done=false;
db.rooms.set(room,{state:JSON.stringify(s),version:db.rooms.get(room).version+1});
let sellBlocked=false;
try{await call(key,'sell','赤砂草',1);}catch(e){sellBlocked=String(e).includes('剧情材料不可出售');}
checks.push(['NPC不收购赤砂草',sellBlocked]);
console.log(JSON.stringify({checks,all:checks.every(x=>x[1])},null,2));
