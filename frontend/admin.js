
'use strict';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let G=null,tab='overview',selected='',busy=false,toastTimer,dirty=false,gmClockOffset=0;
const stageNames=['开场阅读','第一轮·雪夜','第一轮·交涉','天明阅读','第二轮·探索','第二轮·交涉','呈断'];
function toast(t){$('toast').textContent=t;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').textContent='',5000)}
async function api(path,body){let r=await fetch(path,{credentials:'same-origin',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});let x=await r.json();if(!r.ok){let e=Error(x.error||'请求失败');e.status=r.status;throw e}return x}
function dl(text,name,type='text/plain'){let u=URL.createObjectURL(new Blob(['\ufeff',text],{type:type+';charset=utf-8'}));let a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
async function copy(t){try{await navigator.clipboard.writeText(t);toast('已复制。')}catch{prompt('复制',t)}}
const button=(action,label,value='',cls='')=>`<button type="button" data-act="${action}" data-val="${esc(value)}" class="${cls}">${esc(label)}</button>`;
const input=(label,name,value,type='text')=>`<label>${esc(label)}<input name="${name}" type="${type}" value="${esc(value)}" ${type==='number'?'step="1"':''}></label>`;
const area=(label,name,value,rows=3)=>`<label>${esc(label)}<textarea name="${name}" rows="${rows}">${esc(value)}</textarea></label>`;
function login(){G=null;dirty=false;$('gmTop').innerHTML='';$('gmApp').innerHTML='<div class="sheet stack login"><h2>主持人登录</h2><form class="form" id="gmLogin"><label>主持人口令<input type="password" name="code" required autocomplete="current-password"></label><button class="primary">登录后台</button></form><p class="small">请输入 Cloudflare 中设置的主持人密码（ADMIN_CODE）。</p></div>'}

let gmPerson='',gmLocation='',gmResetScroll=false;
const gmPlaceNames={hall:'酒堂',porch:'门廊',yard:'后院',east:'东厢',rooms:'客房区',store:'库房',stable:'马厩',corridor:'回廊',stairs:'楼梯',arena:'擂台',rest:'回房',cat:'客栈狸奴','tree:1':'一层发财树','tree:2':'二层发财树'};
const gmPlace=k=>!k?'—':String(k).startsWith('room:')?String(k).slice(5).padStart(2,'0')+'号房':gmPlaceNames[k]||String(k);
const gmTime=t=>Number.isFinite(t)?new Date(t).toLocaleTimeString('zh-CN',{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'}):'';
const gmColors=['#a64b3c','#377b78','#406e9e','#9063a0','#94722e','#527b4b','#565f75','#a16d49','#327a93','#9d5b75','#6e8251','#8a704f','#5d6895','#7b5051','#496b7a','#92744c','#63558c','#6a784a','#9a6245','#476d65'];
const gmColor=id=>gmColors[(Math.max(1,Number(id)||1)-1)%gmColors.length];
const gmCircle=(id,name)=>`<span class="gm-circle" style="--person-color:${gmColor(id)}">${esc(name)}</span>`;
function monitor(S,players){
 const active=players.filter(p=>!p.bot),present=active.filter(p=>p.registered);
 if(gmPerson&&!S.players[gmPerson])gmPerson='';
 const recent=Array.isArray(S.gmActivity)?S.gmActivity:[];
 const last=p=>recent.find(r=>r.id===p.id);
 const by=k=>present.filter(p=>p.place===k);
 const latest=p=>{let r=last(p);return !r?'已登记':r.to!==p.place?'位置已调整':r.action+(r.target&&r.target!==p.place?' · '+gmPlace(r.target):'')};
 const marker=(p,list=false)=>`<button type="button" class="gm-marker ${gmPerson===p.id?'gm-marker-focus':''} ${gmPerson&&gmPerson!==p.id?'gm-marker-dim':''}" data-act="gmPerson" data-val="${esc(p.id)}" title="${esc(p.name+' · '+gmPlace(p.place)+' · '+latest(p))}">${gmCircle(p.id,p.name)}<span class="gm-marker-action">${esc(list?gmPlace(p.place):latest(p))}</span></button>`;
 const chips=k=>by(k).map(p=>marker(p)).join('');
 const cell=(k,label,sub='',cls='')=>`<div class="gm-cell ${cls} ${gmLocation===k?'gm-cell-focus':''} ${by(k).length?'gm-occupied':''}"><button type="button" class="gm-cell-title" data-act="gmPlace" data-val="${esc(k)}" aria-pressed="${gmLocation===k}"><span class="gm-cell-label">${esc(label)}</span>${sub?`<small>${esc(sub)}</small>`:''}</button><div class="gm-chips">${chips(k)}</div></div>`;
 const room=n=>{const q=S.players[String(n)];return cell('room:'+n,String(n).padStart(2,'0')+'号房',q?(q.name+(q.bot?' · 停用':S.door[n]?' · 门锁':' · 门开')):'空房',q?'':'gm-vacant')};
 const floor=f=>{
  const ids=Array.from({length:10},(_,i)=>(f-1)*10+i+1);
  const facilities=f===1?['hall','porch','east','yard','store','stable']:['corridor','stairs','rooms'];
  return `<section class="gm-floor ${f===2?'gm-floor-two':''}"><div class="gm-floor-head"><h3>${f===1?'一层':'二层'}</h3><span class="small">${String(ids[0]).padStart(2,'0')}—${ids[9]}号房</span></div><div class="gm-roof">北廊客房</div><div class="gm-rooms">${ids.slice(0,5).map(room).join('')}</div><div class="gm-court"><div class="gm-court-center">${f===1?cell('arena','院中擂台'):cell('corridor','二层回廊')}${cell('tree:'+f,'发财树')}${f===1?'<span class="small">客栈狸奴 · 后院</span>':''}</div><div class="gm-facilities">${facilities.filter(k=>f===1||k!=='corridor').map(k=>cell(k,gmPlace(k))).join('')}</div></div><div class="gm-roof">南廊客房</div><div class="gm-rooms">${ids.slice(5).map(room).join('')}</div><div class="gm-entrance">${f===1?'大门 · 落闩':'木梯 · 下楼'}</div></section>`;
 };
 const matched=recent.filter(r=>(!gmPerson||r.id===gmPerson)&&(!gmLocation||[r.from,r.to,r.target].includes(gmLocation)));
 const currentPlace=p=>p.bot?'停用':p.registered?gmPlace(p.place):'待登记';
 const current=gmLocation?by(gmLocation):present;
 const selected=S.players[gmPerson];
 const fallback=selected?(selected.journal||[]).slice(0,80):[];
 const stage=Number(S.stage),ph=stage<3?1:2;
 const locOpts=[...Object.keys(gmPlaceNames).filter(k=>!['rest','cat'].includes(k)),...Array.from({length:20},(_,i)=>'room:'+(i+1))];
 if(gmLocation&&!locOpts.includes(gmLocation))locOpts.push(gmLocation);
 const row=r=>`<article class="gm-event">${gmCircle(r.id,r.name)}<div class="gm-event-content"><div class="gm-event-meta"><time>${esc(gmTime(r.at)||'—')}</time><span>${esc(stageNames[r.stage]||'')}</span></div><div><b>${esc(r.name)}</b> · ${esc(r.action)}</div><div class="gm-event-location">${r.from!==r.to?`${esc(gmPlace(r.from))} → ${esc(gmPlace(r.to))}`:`所在：${esc(gmPlace(r.to))}`}${r.target&&r.target!==r.to?' · 目标：'+esc(gmPlace(r.target)):''}</div>${r.detail?`<p class="gm-event-detail">${esc(r.detail)}</p>`:''}</div></article>`;
 return `<section class="sheet stack gm-monitor"><div class="titleline"><h2>郑氏逆旅 · 行动监看</h2><span class="small">每2秒检查 · 更新 ${esc(gmTime(G.serverNow))}</span></div><div class="gm-monitor-status"><b>${esc(stageNames[S.stage])}</b><span>已登记 ${present.length}/${active.length}</span><span>行动 ${recent.length} 条</span><span class="gm-countdown">${S.deadline?'剩余 <strong data-gm-clock>--:--</strong>':'非计时阶段'}</span></div><p class="small">彩色姓名圆牌＝玩家实际所在；旁边显示最近一次行动。房主姓名仅表示客房归属。点击圆牌看个人行动，点击地点标题筛选；行动目标与实际位置分别记录。</p>
 <div class="gm-monitor-layout"><div class="stack"><div class="gm-floors">${floor(1)}${floor(2)}</div>${present.some(p=>!['hall','porch','yard','east','rooms','store','stable','corridor','stairs','arena','tree:1','tree:2',...Array.from({length:20},(_,i)=>'room:'+(i+1))].includes(p.place))?`<div class="gm-presence"><b>其他位置</b><div class="gm-presence-list">${present.filter(p=>!['hall','porch','yard','east','rooms','store','stable','corridor','stairs','arena','tree:1','tree:2',...Array.from({length:20},(_,i)=>'room:'+(i+1))].includes(p.place)).map(p=>marker(p,true)).join('')}</div></div>`:''}<div class="gm-presence"><b>${gmLocation?esc(gmPlace(gmLocation))+' · 当前在场':'当前已登记'}</b> · ${current.length} 人<div class="gm-presence-list">${current.map(p=>marker(p,true)).join('')||'<span class="small">无人</span>'}</div>${!gmLocation?`<p class="small">待登记 ${active.length-present.length} 人${active.filter(p=>!p.registered).length?'：'+esc(active.filter(p=>!p.registered).map(p=>p.name).join('、')):''}</p>`:''}</div></div>
 <div class="gm-activity stack"><div class="titleline"><h3>实时行动流水</h3><span class="small">${matched.length} 条</span></div><div class="gm-filters"><label>人物<select id="gmPersonFilter"><option value="">全员</option>${players.map(p=>`<option value="${esc(p.id)}" ${gmPerson===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label><label>地点<select id="gmPlaceFilter"><option value="">全部地点</option>${locOpts.map(k=>`<option value="${esc(k)}" ${gmLocation===k?'selected':''}>${esc(gmPlace(k))}</option>`).join('')}</select></label>${button('gmClear','清除筛选')}</div>
 <div class="gm-feed" id="gmFeed" aria-label="行动流水">${matched.map(row).join('')||'<p class="small gm-empty">暂无符合筛选条件的新行动。</p>'}</div><p class="small">最近120条服务器确认的行动；包含实际骰点、结果及物品变化。旧存卷原有记录不补造时间。</p>
 ${selected?`<details class="gm-history" open><summary>${esc(selected.name)} · 个人原有行动记录（${selected.journal?.length||0}条）</summary><div class="gm-history-feed">${fallback.map(j=>`<article><small>${esc(stageNames[j.stage]||'')}</small><p>${esc(j.t)}</p></article>`).join('')||'<p class="small">暂无记录。</p>'}</div></details>`:''}</div></div>
 <div class="gm-table-wrap"><table class="gm-table gm-position-table"><thead><tr><th>姓名</th><th>当前所在</th><th>本轮状态</th><th>最近行动</th><th>查看</th></tr></thead><tbody>${players.map(p=>{let l=last(p),c=p.clocks?.[ph];return `<tr><td>${esc(p.name)}</td><td>${esc(currentPlace(p))}</td><td>${p.bot?'停用':!p.registered?'待登记':[1,4].includes(stage)?c?.done?'已结束':'探查中':p.verdict?.submitted?'已呈断':'已登记'}</td><td>${l?esc(gmTime(l.at)+' · '+l.action):'—'}</td><td>${button('gmPerson','行动',p.id)} ${button('edit','人物',p.id)}</td></tr>`}).join('')}</tbody></table></div></section>`;
}

function render(){
 if(!G)return login();const scroll=gmResetScroll?0:($('gmFeed')?.scrollTop||0);gmResetScroll=false;dirty=false;let S=G.state,players=Object.values(S.players);
 if(!S.players[selected])selected=players[0]?.id||'';
 $('gmTop').innerHTML=button('copyEntry','复制统一入店链接','','primary')+button('refresh','刷新')+button('backup','导出完整备份')+button('logout','退出');
 let nav=[['overview','总控'],['monitor','行动监看'],['drops','掉落对照表'],['players','人物与行囊'],['records','群格式导出'],['review','呈断复核'],['state','全量存卷'],['data','剧本与规则']];
 let html=`<nav class="tabs">${nav.map(([k,t])=>button('tab',t,k,tab===k?'active':'')).join('')}</nav>`;
 if(tab==='overview'){
  html+=`<div class="sheet stack"><div class="titleline"><h2>${esc(stageNames[S.stage])}</h2><span class="small">版本 ${G.rev} · ${S.settled?'已结案':'进行中'}</span></div><p>启用席位 ${players.filter(p=>!p.bot).length} / ${players.length} · 已登记 ${players.filter(p=>!p.bot&&p.registered).length} · 已呈断 ${players.filter(p=>!p.bot&&p.verdict?.submitted).length}</p>${S.swordAward?`<div class="card"><h3>结案彩头 · 顾横秋佩剑</h3><p>${esc(S.swordAward.winner)} · RD${esc(S.swordAward.die)} = ${esc(S.swordAward.bonus)} · 武力＋${esc(S.swordAward.bonus)}</p></div>`:''}<div class="card"><h3>全场计时</h3><h2 id="gmClock">${S.deadline?'计算中':'未计时'}</h2><p class="small">探索阶段默认五分钟，到时服务器自动进入交涉；所有人提前结束也会推进。开场、天明阅读和交涉结束由主持人确认。</p>${S.deadline?`<form id="timer" class="form"><label>重新设置剩余秒数<input name="seconds" type="number" min="1" max="86400" value="${Math.max(1,Math.ceil((S.deadline-Date.now()-gmClockOffset)/1000))}"></label><button>调整截止时间</button></form>`:''}</div><div class="actions">${S.stage<6&&!S.settled?([1,4].includes(S.stage)?'<button type="button" disabled>自动计时中</button>':button('advance',['开启第一轮','','发布天明','开启第二轮','','发布风雪将尽'][S.stage],'','primary'))+button('force','强制推进'):''}${S.stage===6&&!S.settled?button('tab','呈断复核','review')+button('settle','结案并发奖','','primary'):''}</div><p class="small">强制推进可以跳过阅读确认或提前结束探查，但不会替未登记玩家编造武力。结算仅执行一次。</p></div>${monitor(S,players)}
  <div class="sheet stack"><h2>问证核准</h2><p class="small">第二轮交涉后核准韩照身世、私有物证，或无人保管且无人取得认罪书线索时的补充短摘。已归玩家保管的油布包不得绕过持有人。未核准不发线索、不转移实物。</p>${(S.npcRequests||[]).filter(r=>r.status==='待核准'&&S.players[r.player]&&!S.players[r.player].bot).map(r=>`<div class="card"><b>${esc(S.players[r.player].name)} · ${esc(G.data.clues[r.topic]?.title||r.topic)}</b><div class="actions">${button('npcApprove','核准',String(r.id))}${button('npcRefuse','拒绝',String(r.id))}</div></div>`).join('')||'<p>暂无待核准问证。</p>'}</div>
  <div class="sheet stack"><h2>席位状态</h2><div class="gm-table-wrap"><table class="gm-table"><thead><tr><th>房号</th><th>姓名</th><th>状态</th><th>入席</th><th>武力</th><th>行资</th><th>操作</th></tr></thead><tbody>${players.map(p=>`<tr><td>${esc(p.id)}</td><td>${esc(p.name)}</td><td>${p.bot?'停用':p.registered?'已登记':'待登记'}${p.verdict?.submitted?' · 已呈断':''}</td><td>${p.bot?'—':G.access.claimed?.[p.id]?'已入席':'未入席'}</td><td>${esc(p.martial??'—')}</td><td>${esc(p.coins)}</td><td>${button('edit','编辑',p.id)} ${G.access.claimed?.[p.id]?button('rotate','释放席位',p.id):''} ${button('deletePlayer','删除玩家',p.id,'gm-danger')}</td></tr>`).join('')}</tbody></table></div><p class="small">全员使用同一入店链接。释放席位用于更换设备；删除玩家用于退群，移除名单及房间，自动备份原存卷，重开本局也不再出现。</p></div><div class="sheet stack"><h3>重开本局</h3><p class="small">清空本局运行记录，保留当前剧本配置和统一入店链接，释放全部席位；自动留存旧存卷备份。</p><div class="actions">${button('reset','重开本局')}${button('rotate','重置主持人口令','admin')}</div></div>`;
 }else if(tab==='monitor'){
  html+=monitor(S,players);
 }else if(tab==='drops'){
  const rows=G.dropReference||[];
  html+=`<section class="sheet stack"><div class="titleline"><h2>特殊掉落对照表</h2><span class="small">主持专用 · 含私密线索</span></div><p>基本见闻与骰点无关。RD6＝1—3无额外财物，4得10文，5得20文，6按地点顺序发放；2—5按下方配置附加原文见闻（无原稿依据的骰面不新增）。特殊掉落取尽后再掷6得20文。每轮查探与成功偷听共享当地一次掉落机会。两轮共用掉落池。</p><p class="small">下表直接读取当前剧本配置，与玩家实际所得文案使用同一生成函数。原文条漫和公共见闻照旧；东厢佩剑已从特殊掉落池移除；未出鞘的佩剑属于基本见闻。油布包仅自动发韩朔冤屈的认罪书短摘；账册由持有人另行查阅。旧案指控、军资去向另有独立调查来源。原文已公开的事实仍可由所有人读到。旧版已经发放的共同原文不撤销。</p>${[1,2].map(round=>`<h3>${round===1?'第一轮 · 雪夜':'第二轮 · 天明（新增地点）'}</h3><div class="gm-table-wrap"><table class="gm-table" style="min-width:780px"><thead><tr><th>地点／顺序</th><th>所得／状态</th><th>性质及用途</th><th>玩家实际看到的掉落文案（RD6 6）</th></tr></thead><tbody>${rows.filter(r=>r.round===round).map(r=>`<tr><td>${esc(gmPlace(r.place))}<br>第${r.index}次掷6</td><td><b>${esc(r.label)}</b><p class="small">${r.claimed?'已发放':'未发放'}</p></td><td>${esc(r.kind)}<p>${esc(r.description)}</p>${r.host?`<p class="small">主持备注：${esc(r.host)}</p>`:''}</td><td style="min-width:300px"><div style="white-space:pre-wrap;line-height:1.65">${esc('RD6 6 · '+r.text)}</div></td></tr>`).join('')}</tbody></table></div>`).join('')}<div class="card"><h3>RD2—5 补充见闻</h3><p class="small">以下为玩家按骰点取得的独立原稿短摘；未列出的骰面只有基本见闻及相应财物。交涉时尚无人取得的旧案见闻可在对应NPC处补问，已有玩家取得的情报在群内交流。</p>${Object.entries(G.data.settings.rdClues||{}).map(([k,faces])=>`<h4>${esc(gmPlace(k))}</h4>${Object.entries(faces).map(([face,id])=>`<p style="white-space:pre-wrap"><b>RD6 ${esc(face)} · ${esc(G.data.clues[id].title)}</b>\n${esc(G.data.clues[id].text)}</p>`).join('')||'<p>无额外原文见闻。</p>'}`).join('')}</div><div class="card"><h3>结案彩头</h3><p>顾横秋佩剑：装备武力＋RD${esc(G.data.settings.verdictSwordDice??10)}，只在发放时掷一次。</p><p>参与奖励：${esc(G.data.settings.participationCoins)}文＋RD${esc(G.data.settings.participationDice)}武力。</p><p>会武彩头：${G.data.settings.arenaPrizes.map((r,i)=>esc('第'+(i+1)+'名 '+r.coins+'文＋'+r.name+'（武力＋'+r.bonus+'）')).join('；')}</p></div></section>`;
 }else if(tab==='players'){
  let p=S.players[selected],r=p.record||{},items=Object.values(S.items).filter(i=>i.holder===p.id||i.loc==='room:'+p.id||i.original===p.id);
  html+=`<div class="sheet stack"><div class="titleline"><h2>人物面板</h2><span class="small">可修正原群记录、武力、成长及状态</span></div><label>选择人物<select id="person">${players.map(q=>`<option value="${esc(q.id)}" ${q.id===selected?'selected':''}>${esc(q.name)} · ${esc(q.id)}号房</option>`).join('')}</select></label>
  <form class="form" id="patchPlayer"><div class="grid">${input('第一折结算武力','base',p.base,'number')}${input('当前武力（不含装备）','martial',p.martial,'number')}${input('行资（文）','coins',p.coins,'number')}${input('第二折擂台净成长','arenaGrowth',p.arenaGrowth,'number')}${input('正式胜场','wins',p.wins,'number')}${input('驼乳已饮次数','milkDrunk',p.milkDrunk||0,'number')}${input('挤奶次数','milkAttempts',p.milkAttempts||0,'number')}</div>
  <label><input type="checkbox" name="active" ${!p.bot?'checked':''}> 启用席位</label><label><input type="checkbox" name="registered" ${p.registered?'checked':''}> 已登记</label>
  ${input('群记录武功左值','leftMartial',r.leftMartial,'number')}${area('第一折机缘','firstFortune',r.firstFortune)}${area('第二折机缘','secondFortune',r.secondFortune)}${input('后续资格','eligibility',r.eligibility)}${area('已习得武学','martialArts',r.martialArts)}${area('原有本事（每行一项）','skills',(p.skills||[]).join('\n'))}${input('新习本事','newSkill',p.newSkill)}<button class="primary">保存人物</button></form><div class="gm-remove"><b>退群 / 删除玩家</b><p class="small">删除后释放房间，取消未完成的互动，保留其他玩家已取得的物品、线索及已结算的比武成长。操作前自动备份。</p>${button('deletePlayer','删除此玩家',p.id,'gm-danger')}</div></div>
  <div class="sheet stack"><h2>物件与包裹</h2><p class="small">新增或修正实际物件。第一折来源标为 fold: 1，第二折标为 fold: 2；人设原文物件默认不计入群所得包裹。所有权、位置、加成、来源均可编辑。完整物件、装备、线索、消息、门帖、骰记可在全量存卷中编辑。</p><form id="items" class="form"><label>此人物相关物件（JSON 数组）<textarea class="gm-editor" name="json">${esc(JSON.stringify(items,null,2))}</textarea></label><button>保存物件列表</button></form><form id="addItem" class="form"><div class="grid">${input('物件名称','name','')}${input('数量','count',1,'number')}<label>所得折次<select name="fold"><option value="1">第一折</option><option value="2">第二折</option></select></label>${input('兵刃加成','bonus',0,'number')}</div><button>补录至行囊</button></form></div>
  <div class="sheet stack"><h3>当前群记录</h3><pre>${esc(G.records.find(x=>x.id===p.id)?.text||'停用席位不参加批量导出')}</pre><h3>调查与呈断</h3><p>线索 ${Object.keys(p.notes).length} · 骰记 ${p.history.length} · 行动记录 ${p.journal.length}</p><pre>${esc(JSON.stringify(p.verdict,null,2))}</pre>${button('tab','编辑完整存卷','state')}</div>`;
 }else if(tab==='review'){
   const candidates=players.filter(p=>!p.bot&&p.registered&&p.verdict?.submitted&&!p.verdict.abstain&&p.verdict.rows?.length===G.data.settings.answers.length&&p.verdict.rows.every((r,i)=>r.answer===G.data.settings.answers[i]));
   html+=`<div class="sheet stack"><h2>呈断复核</h2><p>仅主持可见。四问判断由系统核对；有多位全对者时，按四问推理的完整程度评分（每问有合理解释及依据得1分，合计0—4）。群聊引用与个人案卷同等，不按卡片数量加分。同分由RD100决定。</p><p class="small">四问全对 ${candidates.length} 人 · 已复核 ${candidates.filter(p=>Number.isInteger(p.verdict.review?.score)).length} 人</p>${players.filter(p=>!p.bot&&p.verdict?.submitted).map(p=>`<article class="card stack"><h3>${esc(p.name)} · ${p.verdict.abstain?'自愿不作答':p.verdict.rows.filter((r,i)=>r.answer===G.data.settings.answers[i]).length+' / '+G.data.settings.answers.length+' 问正确'}</h3>${p.verdict.abstain?'':p.verdict.rows.map((r,i)=>`<div class="rule"><b>${esc(G.data.questions[i])}</b><p>判断：${esc(r.answer||'未填')}</p><p style="white-space:pre-wrap">${esc(r.text||'未填写推理')}</p><p class="small">本人附卡：${esc((r.proof||[]).map(id=>G.data.clues[id]?.title||S.cards[id]?.title||id).join('、')||'无')}</p></div>`).join('')}${candidates.includes(p)&&!S.settled?`<form class="form" data-review="${esc(p.id)}"><label>完整度（0—4）<input type="number" name="score" min="0" max="4" step="1" value="${esc(p.verdict.review?.score??'')}" required></label><label>复核备注<textarea name="comment" rows="2">${esc(p.verdict.review?.comment||'')}</textarea></label><button class="primary">保存复核</button></form>`:p.verdict.review?`<p>复核：${esc(p.verdict.review.score)} 分 · ${esc(p.verdict.review.comment||'')}</p>`:''}</article>`).join('')||'<p>暂无已提交呈断。</p>'}</div>`;
  }else if(tab==='records'){
  html+=`<div class="sheet stack"><h2>群内人物记录</h2><p class="small">按群内字段顺序导出纯文本，不包含私密线索或主持人数据。仅启用席位参与批量导出。</p><div class="actions">${button('copyAll','复制全部','','primary')}${button('exportAll','导出全部 TXT')}</div>${G.records.map(r=>`<article class="card"><pre class="group-record">${esc(r.text)}</pre><div class="actions">${button('copyOne','复制',r.id)}${button('exportOne','导出 TXT',r.id)}</div></article>`).join('')}</div>`;
 }else if(tab==='state'||tab==='data'){
  let isData=tab==='data';html+=`<div class="sheet stack"><h2>${isData?'剧本与规则数据':'全量运行存卷'}</h2><p class="small">${isData?'可编辑原文、人物、NPC、线索、掉落池、答案、奖励和计时等配置。':'可编辑全部玩家、行囊、线索、位置、消息、门帖、骰记、呈断、计时及结算记录。'}保存前自动备份；如期间有玩家操作，需刷新后重新合并。请勿删除必需字段。</p><form id="raw" class="form"><label>JSON<textarea class="gm-editor" name="json" spellcheck="false">${esc(JSON.stringify(isData?G.data:S,null,2))}</textarea></label><button class="primary">保存${isData?'剧本':'存卷'}</button></form><details><summary>同时编辑剧本与存卷（增删席位、改名等）</summary><form id="both" class="form">${area('剧本 JSON','data',JSON.stringify(G.data,null,2),12)}${area('存卷 JSON','state',JSON.stringify(S,null,2),12)}<button>同时保存</button></form></details><details><summary>恢复完整备份</summary><form id="restore" class="form"><label>选择之前导出的 JSON<input name="file" type="file" accept=".json,application/json" required></label><button>恢复（覆盖当前局）</button></form></details></div>`;
 }

 $('gmApp').innerHTML=html;if($('gmFeed'))$('gmFeed').scrollTop=scroll;clock();
}
function clock(){if(!G?.state.deadline)return;let s=Math.max(0,Math.ceil((G.state.deadline-Date.now()-gmClockOffset)/1000)),t=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');for(let e of document.querySelectorAll('#gmClock,[data-gm-clock]'))e.textContent=t}
async function refresh(){if(busy)return;busy=true;try{G=await api('/api/admin');gmClockOffset=G.serverNow-Date.now();render()}catch(e){if(e.status===401)login();else toast(e.message)}finally{busy=false}}
async function mutate(op,params={}){if(busy)return;busy=true;try{G=await api('/api/admin',{op,rev:G.rev,...params});gmClockOffset=G.serverNow-Date.now();render();toast('已保存。')}catch(e){toast(e.message);if(e.status===401)login()}finally{busy=false}}
function leave(){return !dirty||confirm('当前有未保存的编辑，确定离开？')}
document.addEventListener('input',e=>{if(G&&e.target.closest('form'))dirty=true});
document.addEventListener('change',e=>{if(['gmPersonFilter','gmPlaceFilter'].includes(e.target.id)){if(!leave()){e.target.value=e.target.id==='gmPersonFilter'?gmPerson:gmLocation;return}if(e.target.id==='gmPersonFilter')gmPerson=e.target.value;else gmLocation=e.target.value;gmResetScroll=true;render();return}if(e.target.id==='person'){if(!leave()){e.target.value=selected;return}selected=e.target.value;render()}else if(G&&e.target.closest('form'))dirty=true});
document.addEventListener('click',async e=>{
 let b=e.target.closest('[data-act]');if(!b||!G)return;let a=b.dataset.act,v=b.dataset.val;
 if(['gmPlace','gmPerson','gmClear'].includes(a)){
  if(!leave())return;
  if(a==='gmPlace')gmLocation=gmLocation===v?'':v;
  if(a==='gmPerson')gmPerson=gmPerson===v?'':v;
  if(a==='gmClear'){gmPerson='';gmLocation=''}
  gmResetScroll=true;render();return;
 }
 if(a==='tab'||a==='edit'){if(!leave())return;tab=a==='edit'?'players':v;if(a==='edit')selected=v;render()}
 else if(a==='refresh'){if(leave())refresh()}
 else if(a==='logout'){if(leave()){await api('/api/admin/logout',{});login()}}
 else if(a==='backup')dl(JSON.stringify({data:G.data,state:G.state},null,2),'芦中曲-完整存卷.json','application/json');
 else if(a==='copyAll'||a==='exportAll'){let t=G.records.map(r=>r.text).join('\n\n');a==='copyAll'?copy(t):dl(t,'芦中曲-全员群记录.txt')}
 else if(a==='copyOne'||a==='exportOne'){let r=G.records.find(r=>r.id===v);a==='copyOne'?copy(r.text):dl(r.text,r.name+'-群记录.txt')}
 else if(a==='copyEntry'){copy(new URL('/',location.origin).href)}
 else if(a==='rotate'){if(confirm(v==='admin'?'重置主持人口令并使旧会话失效？':'释放此席位？旧设备将退出，人物资料与行动记录保留。请让对应玩家重新选择自己的姓名。')){await mutate('rotate',{id:v});if(v==='admin'&&G){alert('新主持人口令：'+G.access.admin);login()}}}
 else if(a==='npcApprove'||a==='npcRefuse'){if(leave())await mutate('npcDecision',{id:v,decision:a==='npcApprove'?'approve':'refuse'})}
 else if(a==='deletePlayer'){
  if(!leave())return;let person=G.state.players[v];if(!person)return;
  if(confirm('确定删除「'+person.name+'」？\\n此人将从入店名单、客房、计时和结算中移除，旧设备退出。重开本局也不会恢复。\\n系统将自动备份删除前存卷；其他玩家已获得的物件与线索保留。'))await mutate('deletePlayer',{id:v,confirm:person.name});
 }
 else if(a==='advance'||a==='force'||a==='settle'){if(confirm(a==='settle'?'确认结案并发放奖励？':a==='force'?'确认强制推进？':'确认推进到下一阶段？'))mutate(a)}
 else if(a==='reset'){let t=prompt('请输入：重开本局');if(t==='重开本局')mutate('reset',{confirm:t})}
});
document.addEventListener('submit',async e=>{
 e.preventDefault();let f=e.target,x=Object.fromEntries(new FormData(f));
 try{
 if(f.id==='gmLogin'){await api('/api/login',{role:'admin',code:x.code});await refresh();return}
 if(!G)return;
 if(f.dataset.review)mutate('reviewVerdict',{id:f.dataset.review,score:Number(x.score),comment:x.comment});
 else if(f.id==='timer')mutate('timer',{seconds:Number(x.seconds)});
 else if(f.id==='patchPlayer'){
  let patch={};for(let k of ['base','martial','coins','arenaGrowth','wins','milkDrunk','milkAttempts'])patch[k]=x[k]===''&&['base','martial'].includes(k)?null:Number(x[k]||0);
  patch.bot=!x.active;patch.registered=!!x.registered;patch.skills=x.skills.split('\n').map(s=>s.trim()).filter(Boolean);patch.newSkill=x.newSkill;
  patch.record={leftMartial:x.leftMartial===''?null:Number(x.leftMartial),firstFortune:x.firstFortune,secondFortune:x.secondFortune,eligibility:x.eligibility,martialArts:x.martialArts};
  mutate('patchPlayer',{id:selected,patch});
 }else if(f.id==='raw')mutate(tab==='data'?'saveData':'saveState',{[tab==='data'?'data':'state']:JSON.parse(x.json)});
 else if(f.id==='both')mutate('saveAll',{data:JSON.parse(x.data),state:JSON.parse(x.state)});
 else if(f.id==='restore'){if(!confirm('覆盖当前存卷与剧本？'))return;let b=JSON.parse((await x.file.text()).replace(/^\uFEFF/,''));mutate('saveAll',{data:b.data,state:b.state})}
 else if(f.id==='items'){
  let list=JSON.parse(x.json);if(!Array.isArray(list))throw Error('物件必须为数组');let state=JSON.parse(JSON.stringify(G.state));
  for(let [id,i] of Object.entries(state.items))if(i.holder===selected||i.loc==='room:'+selected||i.original===selected)delete state.items[id];
  for(let i of list){if(!i.id)i.id='i'+(++state.seq);if(state.items[i.id])throw Error('物件编号重复');state.items[i.id]=i}
  for(let p of Object.values(state.players))if(p.weapon&&!state.items[p.weapon])p.weapon=null;
  mutate('saveState',{state});
 }else if(f.id==='addItem'){
  let n=Number(x.count),bonus=Number(x.bonus),name=x.name.trim();if(!name||!Number.isInteger(n)||n<1||n>500||!Number.isInteger(bonus)||bonus<0)throw Error('请核对名称、数量和加成');
  let state=JSON.parse(JSON.stringify(G.state)),fold=Number(x.fold);
  for(let j=0;j<n;j++){let id='i'+(++state.seq);state.items[id]={id,name,original:selected,holder:selected,custodian:selected,loc:'carry',source:fold===1?'第一折所得':'第二折所得',fold,bonus}}
  mutate('saveState',{state});
 }
 }catch(err){toast(err.message)}
});
setInterval(clock,250);
setInterval(async()=>{if(!G||busy||dirty||!['overview','monitor','drops'].includes(tab))return;try{let x=await api('/api/admin/status');gmClockOffset=x.serverNow-Date.now();if(x.rev!==G.rev)refresh()}catch(e){if(e.status===401)login()}},2000);
refresh();
