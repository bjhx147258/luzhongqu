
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
const db=new DB(),room='INIT654',host='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',key='bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';let seq=0;
async function call(k,a,v=null,round=0){
 const body={room,key:k,action:a,value:v,round,protocol:51,op:(++seq).toString(16).padStart(32,'0')};
 const res=await worker.fetch(new Request('https://local/api',{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'127.0.0.1'},body:JSON.stringify(body)}),{DB:db});
 const data=await res.json();if(!res.ok)throw Error(a+': '+(data.error||res.status));return data;
}
const checks=[];
await call(host,'create',{version:65,trial:false},0);
await call(key,'prepare',{name:'初始测试',originalPower:10,extraMoney:0},0);
await call(key,'join','初始测试',0);
await call(host,'start',null,0);
let v=await call(key,'read',null,1);
const bag=v.me.bag;
checks.push(['舆图始终发放',bag['舆图']===1]);
checks.push(['初始干粮一份',bag['干粮']===1]);
checks.push(['初始满水囊一只',bag['水囊']===1&&v.me.waterCount===1]);
checks.push(['舆图不占普通行囊格',v.me.bagSlots===2&&v.me.bagCapacity===6]);
let blocked=false;try{await call(key,'discard','舆图',1);}catch(e){blocked=String(e).includes('不可弃置');}
checks.push(['舆图不可弃置',blocked]);
let s=JSON.parse(db.rooms.get(room).state),p=s.players.find(x=>x.key===key);p.hp=50;db.rooms.set(room,{state:JSON.stringify(s),version:db.rooms.get(room).version+1});
await call(key,'use','水囊',1);
v=await call(key,'read',null,1);
checks.push(['初始满水囊可直接饮用+5',v.me.hp===55&&!v.me.bag['水囊']&&v.me.bag['空水囊']===1]);
checks.push(['饮水后舆图仍不占格',v.me.bagSlots===2]);
console.log(JSON.stringify({checks,all:checks.every(x=>x[1])},null,2));
