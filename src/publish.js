/* Integrated flowing template. It uses the same draft, canvas, hit testing,
   history and account-local persistence as every other template. */
const chronicleMeasure=document.createElement('canvas').getContext('2d');
const chronicleThemes=[['雾蓝','#faf8f4','#333b46','#526f91','#e9edf1'],['蔷薇','#fbf7f5','#40383c','#a75c70','#f3e6e9'],['暮紫','#faf8f5','#393441','#77618e','#eee9f2'],['绛霞','#f8eeeb','#293441','#a53e40','#fff9f6'],['青瓷','#f2f2e9','#283c35','#3c6b5c','#fafaf4'],['琥珀','#f6eee0','#39332c','#a36a38','#fff9ef'],['远山','#edf1f5','#283b4c','#3d688b','#f8fbfd']];
function chronicleStyle(){return style(flowKey());}
function chronicleLocal(kind,i,create=false){
 const root=Number.isInteger(i)?state.entries[i]:state,k=flowKey()==='editorial'?'editorialText':'chronicleText';
 return create?((root[k]??={})[kind]??={}):(root[k]?.[kind]||{});
}
function chronicleLines(text,w,size,ff,bold){
 font(chronicleMeasure,ff,size,bold);const lines=[],widths=new Map();
 for(const p of String(text??'').replace(/\r\n?/g,'\n').split('\n')){
  let row='',width=0;for(const c of Array.from(p)){let cw=widths.get(c);if(cw===undefined){cw=chronicleMeasure.measureText(c).width;widths.set(c,cw);}if(row&&width+cw>w){if(/^[，。！？；：、）》」』】”’]/u.test(c)){lines.push(row+c);row='';width=0;continue;}lines.push(row);row='';width=0;}row+=c;width+=cw;}if(row||!p)lines.push(row);
 }return lines;
}
function editorialParagraphs(body){
 const chunks=[];
 for(const para of String(body??'').split(/\r\n|\n|\r/)){
  if(para.length<=155){chunks.push(para);continue;}
  let part='';const chars=Array.from(para);for(let i=0;i<chars.length;i++){const ch=chars[i];part+=ch;if(part.length>=100&&(/[。！？；”’」』】]/u.test(ch)||part.length>=240)&&!/[，。！？；：、）》」』】”’]/u.test(chars[i+1]||'')){chunks.push(part);part='';}}
  if(part)chunks.push(part);
 }
 return chunks.length?chunks:[''];
}
function chroniclePlan(mode,i=index,editing=false,ids=null){
 const s=chronicleStyle(),f=face(flowKey()),ops=[],hits=[],breaks=[],M=flowKey()==='editorial'?112:82,R=W-M,X=238,CW=R-X;
 const editorial=flowKey()==='editorial',scope=flowKey()+'|'+mode+'|'+(mode==='chapter'?i:'all');let y=60;
 const rect=(x,yy,w,h,color)=>ops.push({kind:'rect',x,y:yy,w,h,color});
 const line=(x,yy,w,color=s.accent,h=2)=>rect(x,yy,w,h,color);
 const txt=(t,x,yy,size,ff,color,bold=false,align='left')=>{if(t)ops.push({kind:'text',t,x,y:yy,size,ff,color,bold,align});};
 const gap=n=>{y+=n;breaks.push(y);};
 function label(id,t,x,yy,w,size,color=s.accent,bold=false,align='left',ff=f.heading,classification=null){
  const key=scope+'|'+id+'|0',r=classification?classificationStyle(classification):(state.editableLabels?.[key]||{}),value=classification?String(t??''):(Object.hasOwn(r,'text')?r.text:String(t??'')),z=r.size||size,faceName=r.font?family(r.font):ff;
  const a=area(x+(r.x||0),yy+(r.y||0),w,Math.max(z*1.4,28));
  const ls=chronicleLines(value,w,z,faceName,bold);ls.forEach((l,j)=>txt(l,a.x+(align==='right'?w:align==='center'?w/2:0),a.y+j*z*1.25,z,faceName,r.color||color,bold,align));a.h=Math.max(a.h,ls.length*z*1.25);
  if(editing)hits.push(classification?classificationHit(classification,a,[1,0,0,1],{size,color,font:ff,bold},value):{kind:'marginLabel',labelKey:key,original:String(t??''),text:value,defaultText:String(t??''),labelStyle:{size,color,font:ff,bold},matrix:[1,0,0,1],a,movable:!!value,...(['author','footer-author'].includes(id)?{summaryAction:'signature'}:{})});
  return a.h;
 }
 function flow(kind,value,x,w,base,ii,opts={}){
  const r=chronicleLocal(kind,ii),role=kind==='title'||kind==='collection'?'heading':'body',ss=Number.isInteger(ii)?face(flowKey(),ii):globalTextFace(f,kind,flowKey());
  const z=clamp(Number(r.size)||fsTarget(base,ss,value,{role},false),14,180),ff=r.font?family(r.font):ss[role],align=r.align||opts.align||s.chronicleAlign||'left',bold=role==='heading',color=r.color||opts.color||s.ink,leading=clamp(Number(r.leading)||Number(s.chronicleLeading)||1.65,1.1,2.5),lh=Math.ceil(z*leading);
  const placeholder=editing&&!value?(kind==='body'?'点击填写正文':kind==='collection'?'文集标题':kind==='quote'?'点击填写引言':'点击编辑标题'):'';
  const ls=chronicleLines(value||placeholder,w,z,ff,bold),dx=Number(r.x)||0,dy=Number(r.y)||0,start=y;
  if(opts.card)rect(x-22,y-15,w+44,ls.length*lh+30,s.chroniclePaper||'#fff9f6');
  for(const [j,l] of ls.entries()){
   const ax=x+dx+(align==='right'?w:align==='center'?w/2:0),yy=y+dy;
   if(kind==='collection'&&align==='left'&&!r.color&&!placeholder){const cs=Array.from(l),a=cs.slice(0,Math.ceil(cs.length*.55)).join(''),b=cs.slice(Math.ceil(cs.length*.55)).join('');font(chronicleMeasure,ff,z,bold);txt(a,ax,yy,z,ff,color,bold);txt(b,ax+chronicleMeasure.measureText(a).width,yy,z,ff,s.accent,bold);}
   else txt(l,ax,yy,z,ff,placeholder?opacity(s.ink,.45):color,bold,align);
   y+=lh;breaks.push(y);
  }
  if(editing)hits.push({kind,i:ii,a:area(x+dx,start+dy,w,Math.max(lh,y-start)),chronicle:true});
  gap(opts.pad??12);
 }

 function photo(p,j,ii,x,w,forced=false,defaults={}){
  const hidden=p.hiddenIn?.[flowKey()+'-'+mode];if(hidden)return;
  const local=p[flowKey()]||{},im=getImage(local.view?.original&&p.cropOriginal?p.cropOriginal:p.src).image,ratio=(im.naturalWidth||1)/(im.naturalHeight||1);
  const width=local.frameW??(w*clamp(Number(local.width??defaults.width??100),15,100)/100);
  const ww=clamp(width,Math.min(40,w),w),hh=clamp(local.frameH>0?local.frameH:ww/ratio,32,6000);
  const align=local.align||defaults.align||'center',base=x+(align==='left'?0:align==='right'?w-ww:(w-ww)/2);
  const ax=clamp(base+(Number(local.offsetX)||0),x,x+w-ww);
  gap(clamp(Number(local.spaceBefore??defaults.before??0),0,1200));
  const a=area(ax,y,ww,hh),q={...p,...(local.view||{}),editorialTone:local.tone||'original'};
  if(local.view?.original&&p.cropOriginal)q.src=p.cropOriginal;
  ops.push({kind:'photo',p:q,a});
  if(editing)hits.push({kind:forced?'title':'photo',i:ii,photo:j,a,chronicle:true,flowBase:{x,w},flowAnchor:defaults.anchor??0});
  gap(hh+clamp(Number(local.spaceAfter??defaults.after??28),0,1200));
 }
 function cover(){
  label('edition','YEARLY  /  CHRONICLE',M,y,500,18,s.ink,true);label('year',String(state.year),R-220,y,220,24,s.accent,true,'right');gap(42);line(M,y,R-M,s.ink,2);gap(34);
  label('archive','PERSONAL  ARCHIVE',M,y,700,17,s.accent,true);gap(36);
  flow('collection',state.title||'',M,R-M,Number(s.chronicleHeading)||88,undefined,{align:'left',pad:4});line(M,y,105,s.accent,4);gap(28);
  {const h=label('author',signatureName(),M,y,R-M,32,s.ink,true);gap(h+16);}
  line(M,y,R-M,opacity(s.accent,.35));gap(34);
  {label('preface','引言  /  PREFACE',M+22,y,700,18,s.accent,true);gap(48);flow('quote',state.quote||'',M+22,R-M-44,Number(s.chronicleBody)||34,undefined,{card:true,pad:36});}
  gap(30);
 }
 function chapter(ii,n){
  const e=state.entries[ii];if(!e)return;
  line(M,y,R-M,opacity(s.accent,.4));gap(34);
  label('number-'+ii,num(n),M,y,130,68,opacity(s.accent,.35),true);const gh=label('month-'+ii,chapterCaption(ii),M,y+92,140,24,s.ink,true,'left',f.heading,classificationMeta(ii,'flow-classification'));let sidebarBottom=y+92+gh;if(grouping!=='role')sidebarBottom+=10+label('category-'+ii,e.role||'',M,sidebarBottom+10,140,20,s.accent);
  label('chapter-'+ii,'RECORD  /  '+num(n),X,y,CW,17,s.accent,true);gap(36);
  if(e.titlePng?.src)photo(e.titlePng,-1,ii,X,CW,true);else if(!e.noTitle&&!e.hideTitle)flow('title',titleFor(ii),X,CW,54,ii,{align:'left',pad:14});
  line(X,y,82,s.accent,3);label('part-'+ii,'TEXT  /  RECORD',X+100,y-8,CW-100,16,s.accent);gap(37);
  const photos=()=>e.photos.forEach((p,j)=>photo(p,j,ii,X,CW));
  if(s.chroniclePhotoOrder==='before')photos();
  if(!e.hideBody)flow('body',e.body||'',X,CW,Number(s.chronicleBody)||34,ii,{pad:24});
  if(s.chroniclePhotoOrder!=='before')photos();
  // Existing note layers keep their coordinates; render them as independent text.
  if(mode==='long')for(const [j,note] of (e.notes||[]).entries()){if(!note.text)continue;const start=y,z=27,ff=noteFace(f,note,flowKey()).body;for(const l of chronicleLines(note.text,CW,z,ff,false)){txt(l,X,y,z,ff,s.ink);gap(z*1.55);}if(editing)hits.push({kind:'note',i:ii,note:j,a:area(X,start,CW,y-start)});gap(18);}
  if(mode==='chapter')for(const [j,note] of (e.notes||[]).entries()){
   const a=area(note.x,note.y,Math.min(352,W-note.x-18),130);ops.push({kind:'note',note,a,i:ii});if(editing)hits.push({kind:'note',i:ii,note:j,a,movable:true});
  }
  if(y<sidebarBottom)gap(sidebarBottom-y);
  gap(42);
 }


 function editorialCover(){
  const L=100,WW=W-200,poetic=s.editorialVariant==='poetic';
  gap(20);
  label('edition','岁末手帖  /  '+(poetic?'PAPER & VERSE':'READING NOTES'),L,y,700,19,s.accent,true);
  label('year',String(state.year),W-L-180,y,180,23,s.ink,false,'right');gap(44);
  line(L,y,WW,opacity(s.ink,.48),2);gap(poetic?84:64);
  if(!poetic){rect(L,y,8,100,s.accent);flow('collection',state.title||'',L+32,WW-32,Number(s.chronicleHeading)||108,undefined,{align:'left',pad:20});}
  else flow('collection',state.title||'',L,WW,Number(s.chronicleHeading)||108,undefined,{align:'center',pad:20});
  if(signatureName()){const h=label('author',signatureName(),L,y,WW,30,s.ink,false,poetic?'center':'left');gap(h+22);}
  else gap(14);
  if(poetic){line(W/2-42,y,84,s.accent,3);}else line(L+32,y,128,s.accent,4);
  gap(56);
  if(state.quote||editing){
   const qx=poetic?L+85:L+32,qw=poetic?WW-170:WW-64;
   label('preface','序  /  PREFACE',qx,y,qw,20,s.accent,true,poetic?'center':'left');gap(45);
   flow('quote',state.quote||'',qx,qw,Math.round((s.chronicleBody||38)*1.13),undefined,{color:s.accent,align:poetic?'center':'left',card:!poetic,pad:32});
  }
  gap(64);
 }
 function editorialChapter(ii,n){
  const e=state.entries[ii];if(!e)return;
  const L=100,WW=W-200,poetic=s.editorialVariant==='poetic';
  const BX=poetic?L+60:L+32,BW=poetic?WW-120:WW-64;
  line(L,y,WW,opacity(s.ink,.26),1);gap(46);
  const name=chapterCaption(ii),h=label('number-'+ii,name?num(n)+'  /  '+name:'',L,y,WW,24,s.accent,true,poetic?'center':'left',f.heading,classificationMeta(ii,'flow-classification'));gap(h+20);
  if(e.role&&grouping!=='role'){const h=label('category-'+ii,e.role,L,y,WW,21,s.accent,false,poetic?'center':'right');gap(h+15);}
  if(e.titlePng?.src)photo(e.titlePng,-1,ii,L,WW,true);
  else if(!e.noTitle&&!e.hideTitle)flow('title',titleFor(ii),L,WW,poetic?76:68,ii,{color:s.accent,align:poetic?'center':'left',pad:24});
  if(poetic){line(W/2-35,y,70,s.accent,3);gap(38);}else{line(L,y,105,s.accent,4);gap(40);}
  const visible=e.photos.map((p,j)=>({p,j})).filter(({p})=>!p.hiddenIn?.[flowKey()+'-'+mode]);
  // Preserve the actual text; break long paragraphs only at punctuation when possible.
  const chunks=editorialParagraphs(e.body||'');
  const total=e.hideBody?0:chunks.length,order=s.chroniclePhotoOrder||'auto',buckets=Array.from({length:total+1},()=>[]);
  visible.forEach((q,j)=>{
   const local=q.p[flowKey()]||{};
   const fallback=order==='before'?0:order==='after'?total:poetic&&visible.length>1?Math.min(total,1+Math.floor(j/2)*Math.max(1,Math.floor(total/2))):Math.round(j*total/Math.max(1,visible.length-1));
   const at=clamp(Number.isInteger(local.anchor)?local.anchor:fallback,0,total);buckets[at].push(q);
  });
  let serial=0;
  function photoGroup(group,anchor){
   for(let k=0;k<group.length;k++){
    const {p,j}=group[k],local=p[flowKey()]||{},im=getImage(p.src).image,ar=(im.naturalWidth||1)/(im.naturalHeight||1);
    // A deliberately varied rhythm: wide landscapes, narrower portraits, alternating offsets.
    const width=ar<.88?(poetic?50:55):ar<1.25?(poetic?60:76):(poetic?76:serial%3===0?100:83);
    const align=width===100?'center':(serial%2?'right':'left');
    const before=poetic?32:20,after=poetic?58:42;
    // Pair two uncustomized images at the same anchor, with independent aspect ratios.
    const next=group[k+1],custom=q=>Object.keys(q.p[flowKey()]||{}).some(key=>!['anchor','tone','view'].includes(key));
    if(next&&!custom(group[k])&&!custom(next)){
     const gapX=32,col=(WW-gapX)/2,base=y;gap(before);const top=y;
     const pair=[group[k],next],heights=[];
     pair.forEach(({p:pp,j:jj},n)=>{
      y=top+(poetic&&n===1?90:0);photo(pp,jj,ii,L+n*(col+gapX),col,false,{width:100,align:'center',after:0,anchor});heights.push(y);
     });
     y=Math.max(...heights);if(poetic){rect(L+col+10,top+32,12,12,s.accent);rect(L+col+10,top+55,12,2,s.accent);}gap(after);k++;serial+=2;
    }else{
     photo(p,j,ii,L,WW,false,{width,align,before,after,anchor});serial++;
    }
   }
  }
  photoGroup(buckets[0],0);
  if(!e.hideBody){
   for(let j=0;j<chunks.length;j++){
    const text=chunks[j];
    if(text||!e.body){
     if(j===0&&chunks.length>1&&!poetic){const start=y;flow('body',text,BX+28,BW-28,Number(s.chronicleBody)||38,ii,{color:s.accent,pad:26});rect(BX,start,4,Math.max(24,y-start-26),s.accent);}else flow('body',text,BX,BW,Number(s.chronicleBody)||38,ii,{pad:poetic?34:25});
    }else gap(25);
    photoGroup(buckets[j+1],j+1);
   }
  }
  for(const [j,note] of (e.notes||[]).entries()){
   if(!note.text)continue;
   const start=y,z=32,ff=noteFace(f,note,flowKey()).body,ls=chronicleLines(note.text,BW-70,z,ff,false),h=ls.length*z*1.6+64;
   if(poetic){line(BX+BW*.35,y,BW*.3,s.accent,2);}else{rect(BX,y,BW,h,s.chroniclePaper||'#e9edf1');rect(BX,y,5,h,s.accent);}
   ls.forEach((l,k)=>txt(l,poetic?BX+BW/2:BX+35,y+30+k*z*1.6,z,ff,s.accent,false,poetic?'center':'left'));
   if(editing)hits.push({kind:'note',i:ii,note:j,a:area(BX,start,BW,h)});
   gap(h+44);
  }
  gap(poetic?76:58);
 }

 if(mode==='cover')(editorial?editorialCover:cover)();
 else if(mode==='chapter')(editorial?editorialChapter:chapter)(i,Math.max(0,order().indexOf(i)));
 else {(editorial?editorialCover:cover)();const list=ids||order().filter(j=>entryHasContent(state.entries[j]));const draw=editorial?editorialChapter:chapter;if(!list.length)draw(i,0);else list.forEach((j,n)=>draw(j,n));}
 y=Math.max(y,mode==='cover'?W*4/3:520);
 if(mode==='long')for(const [j,note] of yearNotes().entries()){
  const a=area(note.x,note.y,Math.min(360,W-note.x-18),130);ops.push({kind:'note',note,a});if(editing)hits.push({kind:'yearNote',note:j,a,movable:true});y=Math.max(y,a.y+a.h+25);
 }
 line(M,y,R-M,s.ink,2);gap(22);label('footer','年度文集  /  PROJECT',M,y,620,23,s.ink,true);label('footer-year',String(state.year),R-200,y,200,23,s.accent,true,'right');gap(65);if(signatureName()){label('footer-author',signatureName(),M,y,R-M,20,opacity(s.ink,(state.watermarkOpacity??35)/100),false,'right');gap(42);}
 return {h:Math.ceil(y),ops,hits,breaks,bg:s.background};
}
function chronicleDraw(g,plan){
 const s=face(flowKey());watermarkPaints++;fill(g,0,0,W,plan.h,plan.bg);
 for(const o of plan.ops){if(o.kind==='rect')fill(g,o.x,o.y,o.w,o.h,o.color);else if(o.kind==='text'){font(g,o.ff,o.size,o.bold);g.fillStyle=o.color;g.textAlign=o.align;g.fillText(o.t,o.x,o.y);}else if(o.kind==='photo')drawPhoto(g,o.p,o.a,s,flowKey(),false);else if(o.kind==='note')horizontal(g,o.note.text,o.a,noteFace(s,o.note,flowKey()),{size:25});}
}
function chronicleTextDialog(hit){
 const kind=hit.kind,ii=hit.i,r=chronicleLocal(kind,ii),s=chronicleStyle();
 dialog('文字微调','<p class="muted">仅调整当前版式中的此处文字，原稿及其他模板不变。</p><div class="twocol"><label>字号 px（留空跟随模板）<input id="ch-size" type="number" min="14" max="180" value="'+(r.size||'')+'"></label><label>对齐<select id="ch-align">'+options([['','跟随模板'],['left','左对齐'],['center','居中'],['right','右对齐']],r.align||'')+'</select></label></div><label>行距<input id="ch-leading" type="number" min="1.1" max="2.5" step=".05" value="'+(r.leading||s.chronicleLeading||1.65)+'"></label><div class="twocol"><label>横向偏移 px<input id="ch-x" type="number" value="'+(r.x||0)+'"></label><label>纵向偏移 px<input id="ch-y" type="number" value="'+(r.y||0)+'"></label></div><label><input id="ch-custom" type="checkbox" '+(r.color?'checked':'')+'> 自定义文字颜色</label><input id="ch-color" type="color" value="'+(r.color||s.ink)+'"><button id="ch-reset" type="button">恢复此处自动排版</button>','应用',()=>{Object.assign(chronicleLocal(kind,ii,true),{size:Number($('ch-size').value)||0,align:$('ch-align').value,leading:clamp(Number($('ch-leading').value)||1.65,1.1,2.5),x:clamp(Number($('ch-x').value)||0,-W/2,W/2),y:clamp(Number($('ch-y').value)||0,-500,500),color:$('ch-custom').checked?$('ch-color').value:''});commit();});
 $('ch-reset').onclick=()=>{delete (Number.isInteger(ii)?state.entries[ii]:state)[flowKey()==='editorial'?'editorialText':'chronicleText']?.[kind];$('dialog').close();commit();};
}
function chroniclePhotoDialog(hit){
 activateSample();const p=state.entries[hit.i]?.photos[hit.photo];if(!p)return;const r=p[flowKey()]||{};
 dialog('图片自动排版','<p class="muted">按原图宽高比重算图框，后续正文自动下移。</p><label>图片宽度（占内容栏 %）<input id="ch-pw" type="number" min="15" max="100" value="'+(r.width||100)+'"></label><label>对齐<select id="ch-pa">'+options([['left','左'],['center','居中'],['right','右']],r.align||'center')+'</select></label>','应用',()=>{p[flowKey()]={width:clamp(Number($('ch-pw').value)||100,15,100),align:$('ch-pa').value};commit();});
}
function chronicleControls(){
 const panel=$('chronicle-controls');panel.hidden=!isFlowTemplate();if(panel.hidden)return;panel.querySelector('h2').textContent=templateLabel(state.template)+' · 排版设置';const s=chronicleStyle();$('ch-variant-row').hidden=state.template!=='editorial';$('ch-variant').value=s.editorialVariant||'reading';$('ch-photo-order').querySelector('[value=auto]').disabled=state.template!=='editorial';
 for(const [id,k,v] of [['ch-heading','chronicleHeading',88],['ch-body','chronicleBody',34],['ch-line','chronicleLeading',1.65],['ch-alignment','chronicleAlign','left'],['ch-photo-order','chroniclePhotoOrder','after'],['ch-paper','chroniclePaper','#fff9f6']])$(id).value=s[k]??v;
}
for(const [id,k] of [['ch-heading','chronicleHeading'],['ch-body','chronicleBody'],['ch-line','chronicleLeading'],['ch-alignment','chronicleAlign'],['ch-photo-order','chroniclePhotoOrder'],['ch-paper','chroniclePaper']])$(id).onchange=e=>styling({[k]:e.target.type==='number'?Number(e.target.value):e.target.value});
$('ch-variant').onchange=e=>{
 const poetic=e.target.value==='poetic';
 styling({editorialVariant:e.target.value,background:poetic?'#fbf7f4':'#faf9f6',ink:poetic?'#493b48':'#303b45',accent:poetic?'#a45b70':'#3e7095',chroniclePaper:poetic?'#f1e5eb':'#e8eef3'});
};
for(const [name,bg,ink,accent,paper] of chronicleThemes){const b=document.createElement('button');b.type='button';b.innerHTML='<i style="background:'+accent+'"></i>'+name;b.onclick=()=>styling({background:bg,ink,accent,chroniclePaper:paper,pair:-1,autoInk:false});$('chronicle-themes').append(b);}
function chronicleExportDialog(){
 const mode=view,ii=index,preview=sampleFor('long'),ids=order().filter(j=>entryHasContent(state.entries[j]));
 dialog('导出发布','<p class="muted">使用当前已编辑的版面。长图和分篇保留全部文字；3:4 分页优先在正文行与图片之间分页。</p><label>导出方式<select id="ch-export"><option value="long">完整长图 PNG · 1440px</option><option value="current">当前版面 PNG</option><option value="pages">3:4 分页 PNG ZIP</option><option value="modules">选择篇目 PNG ZIP</option><option value="svg">可编辑长图 SVG</option><option value="editable">可编辑文集 HTML（可导入恢复）</option></select></label><div id="ch-select" hidden><p>选择篇目</p><div class="ch-checks">'+(preview?example.entries.map((e,j)=>[j,e]):ids.map(j=>[j,state.entries[j]])).map(([j,e])=>'<label><input type="checkbox" name="ch-module" value="'+j+'" checked> '+esc(calendarMonths[e.month]+' · '+(e.title||'未命名'))+'</label>').join('')+'</div></div><a id="publication-file" hidden></a><button id="ch-other" type="button">其他原有导出选项</button>','生成文件',async()=>{
  await prime();await document.fonts.ready;const type=$('ch-export').value,name=filename(state.title||'岁末手帖');$('publication-file').hidden=true;$('dialog-status').textContent='正在生成文件…';
  const run=fn=>preview?withExample(fn):fn();
  const plan=run(()=>chroniclePlan('long',ii));
  const pngOf=(m,j,width=1440)=>{const [w,h]=dimensions(m,j),r=width/w;if(h*r>120000)throw Error('长图超过 120000px，请使用 3:4 分页或 SVG 导出。');return renderPng(width,Math.round(h*r),g=>{g.scale(r,r);paintBoard(g,m,j);});};
  if(type==='editable')setExportLink(editableFile(),name+'-可编辑文集.html');
  else if(type==='long'||type==='current')setExportLink(await pngOf(type==='long'?'long':mode,ii),name+'-'+(type==='long'?'完整长图':'当前版面')+'.png');
  else if(type==='modules'){
   const chosen=[...document.querySelectorAll('[name=ch-module]:checked')].map(b=>Number(b.value));if(!chosen.length)throw Error('请至少选择一篇');const files=[];for(const [n,j] of chosen.entries())files.push([num(n)+'-'+filename((preview?example.entries:state.entries)[j].title||calendarMonths[(preview?example.entries:state.entries)[j].month])+'.png',new Uint8Array(await (await pngOf('chapter',j)).arrayBuffer())]);setExportLink(zip(files),name+'-分篇.zip');
  }else if(type==='pages'){
   const files=[],H=1440,r=1080/W,limit=H/r-64;let start=0,n=0;
   while(start<plan.h){let end=Math.min(plan.h,start+limit);if(end<plan.h){const candidates=plan.breaks.filter(y=>y>start+80&&y<=end);if(candidates.length)end=candidates.at(-1);}const top=start,span=end-start;const c=canvas(1080,1440),g=c.getContext('2d');fill(g,0,0,1080,1440,plan.bg);g.save();g.scale(r,r);g.beginPath();g.rect(0,32,W,span);g.clip();g.translate(0,32-top);paintBoard(g,'long',ii);g.restore();files.push([num(n++)+'.png',new Uint8Array(await (await png(c)).arrayBuffer())]);start=end;}
   setExportLink(zip(files),name+'-3x4分页.zip');
  }else if(type==='svg'){
   // Core text is real SVG text. Each treated photo is embedded as its own image.
   const xml=['<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="'+Math.round(plan.h*1440/W)+'" viewBox="0 0 '+W+' '+plan.h+'" xml:space="preserve">','<rect width="'+W+'" height="'+plan.h+'" fill="'+esc(plan.bg)+'"/>'];
   for(const o of plan.ops){if(o.kind==='rect')xml.push(`<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${esc(o.color)}"/>`);else if(o.kind==='text')xml.push(`<text x="${o.x}" y="${o.y}" dominant-baseline="text-before-edge" font-family="${esc(o.ff)}" font-size="${o.size}" font-weight="${o.bold?700:400}" fill="${esc(o.color)}" text-anchor="${o.align==='center'?'middle':o.align==='right'?'end':'start'}">${esc(o.t)}</text>`);else if(o.kind==='note'){const a=o.a,z=25,ff=noteFace(face(flowKey()),o.note,flowKey()).body;chronicleLines(o.note.text,a.w,z,ff,false).forEach((l,j)=>xml.push(`<text x="${a.x}" y="${a.y+j*z*1.55}" dominant-baseline="text-before-edge" font-family="${esc(ff)}" font-size="${z}" fill="${esc(chronicleStyle().ink)}">${esc(l)}</text>`));}else if(o.kind==='photo'){const a=o.a,c=canvas(Math.max(1,Math.ceil(a.w)),Math.max(1,Math.ceil(a.h))),g=c.getContext('2d');g.translate(-a.x,-a.y);if(o.kind==='photo')drawPhoto(g,o.p,a,face(flowKey()),flowKey(),false);else horizontal(g,o.note.text,a,noteFace(face(flowKey()),o.note),{size:25});xml.push(`<image x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" href="${c.toDataURL('image/png')}"/>`);}}
   for(const p of freeLayers('long',ii,flowKey())){const a=freeLayerArea(p,W,plan.h),c=canvas(Math.ceil(a.w),Math.ceil(a.h)),g=c.getContext('2d');g.translate(-a.x,-a.y);if(p.frame&&p.frame!=='auto')collageFrame(g,p,a,face(flowKey()),'plain',0,'');else drawPhoto(g,p,a,face(flowKey()),flowKey(),false);xml.push(`<image x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" href="${c.toDataURL('image/png')}"/>`);}
   xml.splice(1,0,'<defs><style>'+textfallXml(textfallFontCss(Object.values(state.fonts||{})))+'</style></defs>');xml.push(textfallSvgGroup(textfallBoardObjects('long',ii),textfallArt));
   xml.push('</svg>');setExportLink(new Blob([xml.join('\n')],{type:'image/svg+xml;charset=utf-8'}),name+'-可编辑长图.svg');
  }$('dialog-status').textContent='文件已生成。';return false;
 });
 $('ch-export').onchange=()=>{$('ch-select').hidden=$('ch-export').value!=='modules';};$('ch-other').onclick=()=>exportDialog('legacy');
}


// Unified canvas-first workbench navigation.
for(const b of document.querySelectorAll('[data-studio-action]'))b.onclick=()=>{
 const action=b.dataset.studioAction;const was=b.getAttribute('aria-expanded')==='true';mobileClose();if(was)return;
 if(action==='export'){exportDialog();return;}
 if(action==='directory')mobileOpen('directory');
 else if(action==='library'||action==='theme'){$('mobile-style').dataset.studioSection=action;$('mobile-style').querySelector('.mobile-drawer-head b').textContent=action==='library'?'选择版式':'主题与样式';mobileOpen('style');}
 else {$('mobile-tools').dataset.studioSection=action;$('mobile-tools').querySelector('.mobile-drawer-head b').textContent=action==='content'?'录入文集':'添加与编辑';mobileOpen('tools');}
 b.setAttribute('aria-expanded','true');
};
const studioHeaderObserver=new ResizeObserver(()=>{document.documentElement.style.setProperty('--studio-header',(document.querySelector('.mast').offsetHeight+document.querySelector('.noncommercial-notice').offsetHeight)+'px');});studioHeaderObserver.observe(document.querySelector('.mast'));studioHeaderObserver.observe(document.querySelector('.noncommercial-notice'));
$('studio-info').onclick=()=>{mobileClose();dialog('文集信息',field('studio-title','文集标题',state.title,'input',1000)+field('studio-year','年份',String(state.year),'input',4)+field('studio-author','个人署名',state.watermark,'input',60)+field('studio-quote','引言 / 年度寄语',state.quote,'textarea',50000),'保存',()=>{const q=$('studio-quote').value;bodyOK(q,'引言');activateSample();state.title=$('studio-title').value;state.year=clamp(Number($('studio-year').value)||new Date().getFullYear(),1,9999);state.watermark=$('studio-author').value;state.quote=q;commit();});};
$('studio-photos').onclick=()=>{mobileClose();const i=index;dialog('批量添加本篇照片','<p>照片保存在本机。岁末长刊根据每张原图的宽高比自动排版。</p><label>选择图片<input id="studio-files" type="file" accept="image/*" multiple required></label>','添加',async()=>{const files=[...$('studio-files').files];if(!files.length)return;const photos=[];for(const file of files){const p=await photoFrom(file);p.fit='contain';p.effect='original';await getImage(p.src).ready;photos.push(p);}activateSample();state.entries[i].photos.push(...photos);index=i;view='chapter';commit();});};
$('studio-insights').onclick=()=>{mobileClose();$('insights').classList.toggle('studio-insights-open');if($('insights').classList.contains('studio-insights-open'))$('insights').scrollIntoView({block:'nearest'});};

