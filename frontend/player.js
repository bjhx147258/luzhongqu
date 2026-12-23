
'use strict';
const $=id=>document.getElementById(id),app=$('app'),loginHTML=app.innerHTML;
let current=null,busy=false,toastTimer,dirty=false,searchTimer,clockOffset=0;
const entryURL=new URL(location.href);
if(entryURL.searchParams.has('invite')||new URLSearchParams(entryURL.hash.slice(1)).has('invite')){
 entryURL.searchParams.delete('invite');entryURL.hash='';history.replaceState(null,'',entryURL.pathname+entryURL.search);
}
function toast(t){$('toast').textContent=t||'';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').textContent='',4500)}
async function api(path,body){
 let r=await fetch(path,{credentials:'same-origin',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
 let x;try{x=await r.json()}catch{let e=Error('服务器未返回有效数据（HTTP '+r.status+'），请稍后重试。');e.status=r.status;throw e}
 if(!r.ok){let e=Error(x.error||'请求失败');e.status=r.status;throw e}return x;
}
function download(text,name){let url=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/plain;charset=utf-8'}));let a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function copy(text){try{await navigator.clipboard.writeText(text);toast('已复制群记录。')}catch{window.prompt('复制以下内容',text)}}
function paint(x,focus){
 let old=current;current=x;clockOffset=x.serverNow-Date.now();dirty=false;
 document.body.classList.toggle('game-ui',x.classes.includes('game-ui'));document.body.classList.toggle('reading',x.classes.includes('reading'));
 $('top').innerHTML=x.top;app.innerHTML=x.html;
 if(focus){let e=$(focus.id);if(e){e.focus();e.setSelectionRange?.(focus.start,focus.end)}}
 if(x.toast)toast(x.toast);if(x.copy)copy(x.copy);if(x.download)download(x.download,x.name+'-群人物记录.txt');
 if(old&&old.stage!==x.stage){toast('本轮已推进，请查看当前阶段。');window.scrollTo(0,0)}
 updateClock();
}
async function showLogin(message){
 current=null;dirty=false;document.body.classList.remove('game-ui','reading');$('top').innerHTML='';app.innerHTML=loginHTML;
 $('entryMessage').textContent=message||'请选择你在群里的姓名。';
 const select=$('joinSeat'),button=$('joinButton');
 try{
  const roster=await api('/api/roster');
  if($('joinSeat')!==select)return;
  select.replaceChildren(new Option('请选择姓名',''));
  for(const r of roster){const option=new Option(r.name+' · '+r.id.padStart(2,'0')+'号房'+(r.claimed?'（已入席）':''),r.id);option.disabled=!!r.claimed;select.add(option)}
  select.disabled=!roster.some(r=>!r.claimed);
  button.disabled=true;
  if(select.disabled&&!message)$('entryMessage').textContent='当前开放席位均已入席。';
 }catch(e){if($('entryMessage'))$('entryMessage').textContent=e.message+' 请刷新名单重试。'}
}
async function enterSeat(id){
 if(busy||!id)return;
 busy=true;const button=$('joinButton');if(button)button.disabled=true;
 try{await api('/api/join',{id});paint(await api('/api/view'))}
 catch(e){await showLogin(e.message)}
 finally{busy=false}
}
async function refresh(){if(busy)return;busy=true;try{paint(await api('/api/view'))}catch(e){if(e.status===401)await showLogin();else {if(!current)await showLogin(e.message);toast(e.message)}}finally{busy=false}}
async function send(body,focus){
 if(busy)return;busy=true;app.classList.add('pending');
 try{let x=await api('/api/action',body);paint(x,focus);if(body.kind==='action'&&body.a==='chapter')window.scrollTo(0,0);if(body.kind==='action'&&body.a==='target'&&innerWidth<=720)document.querySelector('.layout > .sheet,.layout > .card')?.scrollIntoView({block:'start'})}
 catch(e){toast(e.message);if(e.status===401)await showLogin();else if(e.message.includes('已不可用')){try{paint(await api('/api/view'))}catch{}}}
 finally{busy=false;app.classList.remove('pending')}
}
document.addEventListener('click',async e=>{
 if(e.target.closest('#joinButton')){await enterSeat($('joinSeat').value);return}
 if(e.target.closest('#refreshEntry')){await refresh();return}
 if(e.target.closest('#logout')){if(!confirm('退出后席位仍保留，需要主持人释放才能重新入席。直接关闭网页即可下次续玩。确定退出？'))return;try{await api('/api/logout',{});await showLogin()}catch(err){toast(err.message)}return}
 let b=e.target.closest('[data-a]');if(!b||b.disabled||!current)return;
 if(b.dataset.a==='finish'&&!confirm('提前结束本轮探查？剩余时间不会保留。'))return;
 send({kind:'action',a:b.dataset.a,v:b.dataset.v||''});
});
document.addEventListener('submit',async e=>{
 let f=e.target;
 if(f.id==='joinForm'){e.preventDefault();await enterSeat($('joinSeat').value);return}
 if(!f.dataset.form||!current)return;e.preventDefault();let fields={};for(let [k,v] of new FormData(f)){if(Object.hasOwn(fields,k))fields[k]=[].concat(fields[k],v);else fields[k]=v}
 send({kind:'form',form:f.dataset.form,id:f.dataset.id||'',fields,mode:e.submitter?.value||''});
});
document.addEventListener('input',e=>{
 if(!current)return;
 if(['search','roomQuery'].includes(e.target.id)){
  clearTimeout(searchTimer);let el=e.target;searchTimer=setTimeout(()=>send({kind:'input',field:el.id,value:el.value},{id:el.id,start:el.selectionStart,end:el.selectionEnd}),350);
 }else if(e.target.closest('form'))dirty=true;
});
document.addEventListener('change',e=>{if(e.target.id==='joinSeat'&&$('joinButton'))$('joinButton').disabled=!e.target.value;if(current&&e.target.closest('form'))dirty=true});
function updateClock(){
 if(!current||!current.deadline)return;let el=$('clockDisplay'),bar=$('timerBar');
 if(!el||el.closest('.timer-line')?.textContent.includes('本轮已结束'))return;
 let ms=Math.max(0,current.deadline-(Date.now()+clockOffset)),s=Math.ceil(ms/1000);el.textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
 if(bar)bar.style.width=Math.min(100,ms/(current.roundSeconds*10))+'%';
}
setInterval(updateClock,250);
setInterval(async()=>{
 if(!current||busy)return;
 try{let x=await api('/api/status');clockOffset=x.serverNow-Date.now();if(x.stage!==current.stage||x.rev!==current.rev&&!dirty&&!document.activeElement?.matches('input,textarea,select'))await refresh()}
 catch(e){if(e.status===401)await showLogin()}
},1500);
refresh();
