import worker from '../worker.mjs';
class MockDB {
  constructor(){this.rooms=new Map();this.limits=new Map();}
  prepare(sql){const db=this;return {bind(...args){return {
    async first(){
      if(sql.includes('SELECT state,version FROM rooms')){const x=db.rooms.get(args[0]);return x?{state:x.state,version:x.version}:null;}
      if(sql.includes('INSERT INTO hs_create_limit')){const [k,slot]=args;const old=db.limits.get(k);const hits=old&&old.slot===slot?old.hits+1:1;db.limits.set(k,{slot,hits});return {hits};}
      return null;
    },
    async run(){
      if(sql.startsWith('CREATE TABLE'))return {meta:{changes:0}};
      if(sql.includes('INSERT INTO rooms')){const [code,state]=args;if(db.rooms.has(code))throw Error('duplicate');db.rooms.set(code,{state,version:0});return {meta:{changes:1}};}
      if(sql.includes('UPDATE rooms SET state')){const [state,code,version]=args;const old=db.rooms.get(code);if(!old||old.version!==version)return {meta:{changes:0}};db.rooms.set(code,{state,version:version+1});return {meta:{changes:1}};}
      return {meta:{changes:1}};
    }
  };},async run(){return {meta:{changes:0}};}};}
}
const DB=new MockDB(), room='AUDIT65', host='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', ka='11111111111111111111111111111111', kb='22222222222222222222222222222222';
let seq=0;
async function call(key,action,value=null,round=0){
 const body={room,key,action,value,round,protocol:51,op:(++seq).toString(16).padStart(32,'0')};
 const res=await worker.fetch(new Request('https://local/api',{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'127.0.0.1'},body:JSON.stringify(body)}),{DB});
 const data=await res.json();if(!res.ok)throw new Error(action+': '+(data.error||res.status));return data;
}
function state(){return JSON.parse(DB.rooms.get(room).state)}
function save(s){const old=DB.rooms.get(room);DB.rooms.set(room,{state:JSON.stringify(s),version:old.version+1});}
function p(key){return state().players.find(x=>x.key===key)}
const checks=[];function ok(name,pass,detail=''){checks.push({name,pass:!!pass,detail});if(!pass)throw new Error('FAIL '+name+' '+detail)}
const realRandom=Math.random;let rand=[];Math.random=()=>rand.length?rand.shift():0.5;
try{
 await call(host,'create',{version:65,trial:false});
 await call(ka,'prepare',{name:'甲',originalPower:10,extraMoney:5});
 // Repeated prepare should update extra cash without rerolling.
 let st=state();let roll=st.pending.find(x=>x.key===ka).power;
 await call(ka,'prepare',{name:'甲',originalPower:10,extraMoney:25});
 st=state();ok('repeat prepare updates extra money without reroll',st.pending.find(x=>x.key===ka).extraMoney===25&&st.pending.find(x=>x.key===ka).power===roll);
 await call(ka,'join','甲');
 await call(kb,'prepare',{name:'乙',originalPower:9,extraMoney:0});await call(kb,'join','乙');
 await call(host,'start');
 let v=await call(ka,'read',null,1);ok('V65 room flags and 24 rounds',v.v65&&v.v64&&v.mapVersion===2&&v.maxRounds===24);
 ok('entry cash and starting water',v.me.money===225&&v.me.waterCount===1&&v.me.bag['水囊']===1);
 // Shop dividend from water purchase at Zheng's inn.
 st=state();let a=st.players.find(x=>x.key===ka),b=st.players.find(x=>x.key===kb);a.pos=0;a.money=100;a.investPos=0;a.done=false;b.pos=0;b.money=100;b.done=false;save(st);
 await call(kb,'buyWater',null,1);st=state();a=st.players.find(x=>x.key===ka);b=st.players.find(x=>x.key===kb);
 ok('water purchase triggers shop dividend',b.money===92&&a.money===101&&a.divTotal===1);
 // Correct fallback drop in V65 uses new scrap table, not legacy arrowheads.
 st=state();a=st.players.find(x=>x.key===ka);a.pos=7;a.done=false;a.roll=6;a.steps=0;a.used=['7:6'];a.bag['旧军箭镞']=0;delete a.bag['旧军箭镞'];a.bag['废铁']=0;save(st);
 rand=[0.999];await call(ka,'explore',null,1);st=state();a=st.players.find(x=>x.key===ka);
 ok('repeated high roll fallback uses V65 scrap drop',a.bag['废铁']===2&&!a.bag['旧军箭镞']);
 // Repeated high roll cash cap maps fallback to die-3 reward, not die-6 reward.
 st=state();a=st.players.find(x=>x.key===ka);a.pos=5;a.money=0;a.done=false;a.roll=6;a.steps=0;a.used=['5:6'];a.bag['废铁']=0;save(st);
 rand=[0.999];await call(ka,'explore',null,1);let cash1=p(ka).money;
 st=state();a=st.players.find(x=>x.key===ka);a.done=false;a.roll=6;a.steps=0;save(st);rand=[0.999];await call(ka,'explore',null,1);let cash2=p(ka).money;
 st=state();a=st.players.find(x=>x.key===ka);a.done=false;a.roll=6;a.steps=0;save(st);rand=[0.999];await call(ka,'explore',null,1);let cash3=p(ka).money;
 ok('cash cap on repeated fallback',cash1===10&&cash2===15&&cash3===15,`${cash1},${cash2},${cash3}`);
 // Fake sale that gets through should not disclose true/fake to player.
 st=state();a=st.players.find(x=>x.key===ka);a.pos=1;a.done=false;a.battle=null;a.fakeSalePending=null;a.money=0;a.bag['废铁']=1;a.fakeItems={'废铁':1};save(st);
 rand=[0.1,0.99];await call(ka,'sell','废铁',1);v=await call(ka,'read',null,1);
 const ownSale=v.feed.find(x=>x.name==='甲'&&x.text.includes('售出废铁'));
 ok('successful fake sale does not reveal truth',!!ownSale&&!ownSale.text.includes('赝品')&&!ownSale.text.includes('真品')&&v.me.fakeItems===undefined);
 // Player response must not leak fakeN in overflow or archived result.
 st=state();a=st.players.find(x=>x.key===ka);a.overflow=[{name:'西域古币',n:1,fakeN:1}];save(st);v=await call(ka,'read',null,1);
 ok('active overflow hides fake metadata',Object.keys(v.me.overflow[0]).sort().join(',')==='n,name');
 // Guard battle allows the retained one-use combat bonus.
 st=state();a=st.players.find(x=>x.key===ka);a.pos=1;a.done=false;a.bag['护脉丹']=1;a.fakeSalePending={item:'废铁',price:6,detectedAt:Date.now()};a.bag['废铁']=1;a.fakeItems={'废铁':1};a.battle={name:'商队护卫',w:0,l:0,log:[],buff:0,buffUsed:false,guardSale:true,guardStrength:4};save(st);
 await call(ka,'use','护脉丹',1);st=state();a=st.players.find(x=>x.key===ka);
 ok('护脉丹 usable during guard battle',a.battle.buff===1&&a.battle.buffUsed===true&&!a.bag['护脉丹']);
 // Request counter then seller moves: status should become left and buyer cannot confirm stale counter.
 st=state();a=st.players.find(x=>x.key===ka);b=st.players.find(x=>x.key===kb);a.fakeSalePending=null;a.battle=null;a.done=false;a.pos=1;a.money=100;a.bag['废铁']=0;a.fakeItems={};b.fakeSalePending=null;b.battle=null;b.done=false;b.pos=1;b.money=100;b.bag['废铁']=1;b.fakeItems={};b.roll=2;b.steps=1;save(st);
 await call(ka,'requestCreate',{item:'废铁',qty:1,offer:6},1);v=await call(kb,'read',null,1);let req=v.me.buyRequests.find(x=>x.side==='seller');
 await call(kb,'requestCounter',{id:req.id,price:8},1);
 st=state();b=st.players.find(x=>x.key===kb);b.done=false;b.roll=2;b.steps=1;b.pos=1;save(st);await call(kb,'move',6,1);
 v=await call(ka,'read',null,1);let buyerReq=v.me.buyRequests.find(x=>x.side==='buyer');
 ok('seller leaving closes counter offer',buyerReq.responses.some(x=>x.status==='left'));
 // Management grant list contains retained story items, and legacy junk is absent.
 v=await call(host,'read',null,1);
 ok('management can grant retained plot items',v.admin.rewards.includes('旧寺铜钥')&&v.admin.rewards.includes('无名戍卒遗物')&&v.admin.rewards.includes('破阵十三式残篇·其一'));
 ok('management reward list removes old junk',!v.admin.rewards.includes('旧军箭镞')&&!v.admin.rewards.includes('驼商遗货')&&!v.admin.rewards.includes('甘草'));
 // End-of-final-round unresolved dispute is cleared while retaining the item.
 st=state();st.round=24;st.ended=false;st.phase='running';st.players.forEach(x=>{x.done=false;x.battle=null;x.fakeSalePending={item:'废铁',price:6,detectedAt:Date.now()};x.bag['废铁']=1;x.fakeItems={'废铁':1};});save(st);
 await call(host,'force',null,24);st=state();a=st.players.find(x=>x.key===ka);
 ok('final round clears unresolved fake sale but retains fake',st.ended&&a.fakeSalePending==null&&a.bag['废铁']===1&&a.fakeItems['废铁']===1);
 console.log(JSON.stringify({all:checks.every(x=>x.pass),checks},null,2));
} finally {Math.random=realRandom;}
