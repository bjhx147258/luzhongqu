import worker from '../worker.mjs';
class MockDB {
  constructor(){this.rooms=new Map();this.limits=new Map();}
  prepare(sql){
    const db=this;
    return {bind(...args){
      return {
        async first(){
          if(sql.includes('SELECT state,version FROM rooms')){const x=db.rooms.get(args[0]);return x?{state:x.state,version:x.version}:null;}
          if(sql.includes('INSERT INTO hs_create_limit')) return {hits:1};
          return null;
        },
        async run(){
          if(sql.startsWith('CREATE TABLE')) return {meta:{changes:0}};
          if(sql.includes('INSERT INTO rooms')){db.rooms.set(args[0],{state:args[1],version:0});return {meta:{changes:1}};}
          if(sql.includes('UPDATE rooms SET state')){const x=db.rooms.get(args[1]);if(!x||x.version!==args[2])return {meta:{changes:0}};db.rooms.set(args[1],{state:args[0],version:x.version+1});return {meta:{changes:1}};}
          return {meta:{changes:1}};
        }
      };
    },async run(){return {meta:{changes:0}};}};
  }
}
const DB=new MockDB();let seq=0;const host='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',aKey='11111111111111111111111111111111',bKey='22222222222222222222222222222222';
async function call(room,key,action,value=null,round=0){const body={room,key,action,value,round,protocol:51,op:(++seq).toString(16).padStart(32,'0')};const res=await worker.fetch(new Request('https://local/api',{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'127.0.0.2'},body:JSON.stringify(body)}),{DB});const data=await res.json();if(!res.ok)throw Error(action+': '+(data.error||res.status));return data}
function state(room){return JSON.parse(DB.rooms.get(room).state)}function save(room,s){const old=DB.rooms.get(room);DB.rooms.set(room,{state:JSON.stringify(s),version:old.version+1})}
const checks=[];function ok(n,v,d=''){checks.push({name:n,pass:!!v,detail:d});if(!v)throw Error('FAIL '+n+' '+d)}
const oldRandom=Math.random;let seqRandom=[];Math.random=()=>seqRandom.length?seqRandom.shift():0.5;
try{
 const room='EXT650';
 await call(room,host,'create',{version:65,trial:false});
 await call(room,aKey,'prepare',{name:'甲',originalPower:10,extraMoney:0});await call(room,aKey,'join','甲');
 await call(room,bKey,'prepare',{name:'乙',originalPower:10,extraMoney:0});await call(room,bKey,'join','乙');await call(room,host,'start');
 // Water container actions and cap.
 let s=state(room),a=s.players.find(x=>x.key===aKey),b=s.players.find(x=>x.key===bKey);
 a.pos=12;a.done=false;a.hp=60;a.money=100;a.bag['空水囊']=1;a.bag['水囊']=1;save(room,s);
 await call(room,aKey,'fillWater',null,1);let v=await call(room,aKey,'read',null,1);ok('free oasis fill',v.me.money===100&&v.me.bag['水囊']===2&&!v.me.bag['空水囊']);
 await call(room,aKey,'use','水囊',1);v=await call(room,aKey,'read',null,1);ok('drink water +5 and convert',v.me.hp===65&&v.me.bag['水囊']===1&&v.me.bag['空水囊']===1);
 await call(room,aKey,'sellWater',null,1);v=await call(room,aKey,'read',null,1);ok('sell water +2 and keep empty',v.me.money===102&&v.me.bag['空水囊']===2&&!v.me.bag['水囊']);
 s=state(room);a=s.players.find(x=>x.key===aKey);a.pos=13;a.done=false;a.hp=40;a.money=10;save(room,s);await call(room,aKey,'restPaid',null,1);v=await call(room,aKey,'read',null,1);ok('both oasis rest cost 10 and restore 30',v.me.hp===70&&v.me.money===0&&v.me.done===true);
 // Water max includes both full and empty containers; 4th rejected.
 s=state(room);a=s.players.find(x=>x.key===aKey);a.pos=0;a.done=false;a.hp=100;a.money=100;a.bag={'舆图':1,'干粮':1,'水囊':2,'空水囊':1};a.overflow=[];save(room,s);let blocked=false;try{await call(room,aKey,'buyWater',null,1)}catch(e){blocked=String(e).includes('最多携带3只水囊')};ok('water hard cap counts full and empty',blocked);
 // Smithy: repair and exchange.
 s=state(room);a=s.players.find(x=>x.key===aKey);a.pos=1;a.done=false;a.hp=100;a.weapon='短棍';a.bag={'舆图':1,'短棍':1,'废铁':20,'水囊':1};a.weaponWear={'短棍':7};a.fakeItems={};save(room,s);
 await call(room,aKey,'repairWeapon',null,1);v=await call(room,aKey,'read',null,1);ok('smithy repair +2 durability',v.me.weaponWear['短棍']===9&&v.me.bag['废铁']===19);
 await call(room,aKey,'forgeExchange','横刀',1);v=await call(room,aKey,'read',null,1);ok('smithy 10 scrap +2 weapon',v.me.bag['横刀']===1&&v.me.weaponWear['横刀']===10&&v.me.bag['废铁']===9);
 // PVE combat wear once after a complete encounter.
 s=state(room);a=s.players.find(x=>x.key===aKey);a.pos=5;a.done=false;a.hp=100;a.weapon='横刀';a.weaponWear['横刀']=10;a.battle={name:'碛中盗匪',w:0,l:0,log:[],buff:0,damage:0};save(room,s);
 seqRandom=[0.999,0.0,0.999,0.0];await call(room,aKey,'fight',null,1);await call(room,aKey,'fight',null,1);v=await call(room,aKey,'read',null,1);ok('PVE weapon wear only once at encounter end',v.me.weaponWear['横刀']===9);
 // Public request: no-item auto-decline and five-minute expiry.
 s=state(room);a=s.players.find(x=>x.key===aKey);b=s.players.find(x=>x.key===bKey);a.pos=b.pos=1;a.done=b.done=false;a.hp=b.hp=100;a.money=b.money=100;a.bag['枯枝']=0;b.bag['枯枝']=0;save(room,s);
 await call(room,aKey,'requestCreate',{item:'枯枝',qty:1,offer:2},1);v=await call(room,aKey,'read',null,1);let q=v.me.buyRequests.find(x=>x.side==='buyer');ok('no-item seller auto declines',q.responses.some(x=>x.status==='noItem'));
 // Make buyer request another item and force wall-clock past 5 minutes.
 await call(room,aKey,'requestCreate',{item:'废铁',qty:1,offer:6},1);const realNow=Date.now;Date.now=()=>realNow()+300001;v=await call(room,aKey,'read',null,1);Date.now=realNow;ok('public request expires at five minutes',!v.me.buyRequests.some(x=>x.item==='废铁'));
 // V65 manager grant rejects retired legacy items.
 let rejected=false;try{await call(room,host,'grant',{name:'甲',reward:'旧军箭镞'},state(room).round)}catch(e){console.log('grant error',String(e));rejected=String(e).includes('已停用此物资')};ok('V65 manager cannot reintroduce old junk',rejected);
 // Snow lotus copy is subtle and accurate; it does not falsely promise sale or healing.
 v=await call(room,aKey,'read',null,state(room).round);s=state(room);a=s.players.find(x=>x.key===aKey);a.bag['西域雪莲']=1;save(room,s);v=await call(room,aKey,'read',null,state(room).round);ok('snow lotus description states sale and Su Mo choice',v.me.itemDescriptions['西域雪莲'].includes('苏摩似乎认得')&&v.me.itemDescriptions['西域雪莲'].includes('12文')&&v.me.itemDescriptions['西域雪莲'].includes('不能直接食用恢复体力'));
 // Old room compatibility stays 12 rounds and old map.
 const oldRoom='OLD630';await call(oldRoom,host,'create',{version:63,trial:false});await call(oldRoom,aKey,'prepare',{name:'旧甲',originalPower:10});await call(oldRoom,aKey,'join','旧甲');await call(oldRoom,host,'start');v=await call(oldRoom,aKey,'read',null,1);ok('V63 old room remains 12 rounds and map v1',v.maxRounds===12&&v.mapVersion===1&&!v.v65);
 // Probability ratios used by Worker source are explicit and distinct.
 const workerText=await (await import('node:fs/promises')).readFile('./worker.js','utf8');ok('fake generation is 30%, not one-third',workerText.includes('Math.random()<(p.v65?0.3:1/3)'));
 console.log(JSON.stringify({all:checks.every(x=>x.pass),checks},null,1));
}finally{Math.random=oldRandom;Date.now=Date.now}
