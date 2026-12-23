import worker from '../worker.mjs';
class DB{constructor(){this.rooms=new Map()}prepare(sql){const d=this;return{bind(...a){return{first:async()=>{if(sql.includes('SELECT state,version FROM rooms')){const x=d.rooms.get(a[0]);return x?{state:x.state,version:x.version}:null}if(sql.includes('INSERT INTO hs_create_limit'))return{hits:1};return null},run:async()=>{if(sql.includes('INSERT INTO rooms')){d.rooms.set(a[0],{state:a[1],version:0});return{meta:{changes:1}}}if(sql.includes('UPDATE rooms SET state')){const x=d.rooms.get(a[1]);d.rooms.set(a[1],{state:a[0],version:x.version+1});return{meta:{changes:1}}}return{meta:{changes:1}}}}},run:async()=>({meta:{changes:0}})}}}
const db=new DB(),room='DROPS65',key='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const body={room,key,action:'create',value:{version:65},protocol:51,op:'00000000000000000000000000000001'};
let r=await worker.fetch(new Request('https://x/api',{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'1.1.1.1'},body:JSON.stringify(body)}),{DB:db});await r.json();
const read={room,key,action:'read',protocol:51};r=await worker.fetch(new Request('https://x/api',{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'1.1.1.1'},body:JSON.stringify(read)}),{DB:db});const v=await r.json();
const drops=JSON.stringify(v.admin.drops)+JSON.stringify(v.admin.enemyDrops);
const banned=['旧军箭镞','驼商遗货','废弃军械','残破经卷','甘草','旧军铁甲','西域通行文书','武学心得'];
const found=banned.filter(x=>drops.includes(x));
console.log(JSON.stringify({dropLocations:v.admin.drops.length,enemyTypes:v.admin.enemyDrops.length,retiredItemsFound:found},null,2));
if(found.length)process.exit(1);
