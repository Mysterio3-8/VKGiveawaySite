/* КонкурсКлик: статический клиент. VK-токены сюда никогда не передаются. */
'use strict';
(() => {
const $ = id=>document.getElementById(id);
const qa = s=>Array.from(document.querySelectorAll(s));
const el = (tag,txt,cls)=>{const a=document.createElement(tag);if(txt!=null)a.textContent=String(txt);if(cls)a.className=cls;return a;};
const link=(text,url)=>{const a=el('a',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};
const btn=(text,fn,cls='linkbtn')=>{const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b;};
const say=(id,msg='')=>{$(id).textContent=msg;};
const show=(id,v=true)=>{$(id).hidden=!v;};
const go=id=>$(id).scrollIntoView({block:'start',behavior:'instant'});
const keyStore='tirazh.vkGiveawaySite.rounds.v1';
const modeName={live:'Проверка через VK',manual:'Ручной список · заверен организатором',demo:'Демо · вымышленные данные'};
const statuses={pass:'Допущен',fail:'Не прошёл',unknown:'Без подтверждения'};
const verdict={yes:'Да',no:'Нет',unknown:'Не подтверждено'};
const labels={like:'Лайк',repost:'Репост',member:'Подписка',comment:'Комментарий',text:'Фраза',extra1:'Подписка №1',extra2:'Подписка №2',manualExtra:'Доп. условие'};
const S={mode:'',post:null,preview:null,snap:null,busy:false,limit:40,remote:[],pending:null,touched:new Set(),publicStats:null};
const source=(()=>{try{const u=new URL(String(window.VK_GIVEAWAY_CONFIG?.apiBase||''));return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash?u.href.replace(/\/$/,''):'';}catch{return '';}})();
const hostOK=h=>/^(?:(?:www|m)\.)?vk\.(?:ru|com)$/.test(h);
const validId=n=>Number.isSafeInteger(n)&&n>0;
function parsePost(raw){
  const s=raw.trim();let u;
  try{u=new URL(/^[a-z][a-z0-9+.-]*:/i.test(s)?s:'https://'+s);}catch{}
  if(!u||!hostOK(u.hostname)||!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port)throw Error('Нужна ссылка на запись сообщества на vk.ru или vk.com.');
  const candidates=[u.pathname.replace(/^\/|\/$/g,''),...u.searchParams.getAll('w')].filter(s=>s.startsWith('wall'));
  const unique=[...new Set(candidates)];const m=unique.length===1&&/^wall-([1-9]\d*)_([1-9]\d*)$/.exec(unique[0]);
  if(!m||!validId(+m[1])||!validId(+m[2]))throw Error('Здесь нужна конкретная запись сообщества, например https://vk.ru/wall-123_456.');
  return {post:unique[0],group:+m[1],pid:+m[2],url:'https://vk.ru/'+unique[0]};
}
function listHistory(){const r=JSON.parse(localStorage.getItem(keyStore)||'[]');if(!Array.isArray(r)||r.some(x=>!validRecord(x)))throw Error('Не удалось прочитать историю браузера. Выбор заблокирован, чтобы не повторить победителей.');return r;}
function validRecord(r){return r&&typeof r.id==='string'&&['live','manual','demo'].includes(r.mode)&&typeof r.post==='string'&&Array.isArray(r.winners)&&r.winners.every(w=>validId(w.id)&&typeof w.name==='string');}
function stats(rows){const out={total:rows.length,pass:0,fail:0,unknown:0};for(const r of rows)out[r.status]++;return out;}
function safeCounts(c={}){return Object.fromEntries(['total','pass','fail','unknown'].map(k=>[k,Number.isSafeInteger(c[k])&&c[k]>=0?c[k]:0]));}
function ruleTitles(r={}){return Object.keys(labels).filter(k=>r[k]===true).map(k=>labels[k]);}
function ruleDetails(r={}){return {checks:ruleTitles(r),phrase:r.text&&typeof r.phrase==='string'?r.phrase.slice(0,500):'',extra_group_ids:Array.isArray(r.extra_group_ids)?r.extra_group_ids.filter(validId).slice(0,2):[],manual_condition:r.manualExtra&&typeof r.manual_label==='string'?r.manual_label.slice(0,500):''};}
function auditDigests(r){return Object.fromEntries(['pool_sha256','snapshot_sha256','record_sha256'].filter(k=>typeof r[k]==='string'&&/^[a-f0-9]{64}$/.test(r[k])).map(k=>[k,r[k]]));}
function sanitized(r,mode){if(!r||!Array.isArray(r.winners)||!r.winners.length||!r.winners.every(w=>validId(w.id)))throw Error('Сервер прислал неполный итог. Проверьте историю перед повтором.');
  return {id:String(r.id),post:String(r.post),mode,date:String(r.date),pool_size:Number(r.pool_size),counts:safeCounts(r.counts),rules:ruleTitles(r.rules),detail:ruleDetails(r.rules),audit:mode==='live'?auditDigests(r):{},winners:r.winners.map(w=>({id:w.id,name:String(w.name||'id'+w.id).slice(0,200)}))};}
function working(v){S.busy=v;for(const id of ['start','setup','roster'])$(id).inert=v;document.body.setAttribute('aria-busy',String(v));}
async function run(msgid,func){if(S.busy)return;working(true);try{await func();}catch(e){say(msgid,e instanceof Error?e.message:'Действие не завершено.');}finally{working(false);}}
async function api(path,body){
  if(!source)throw Error('Сервер проверки VK не подключён.');
  const key=$('key').value.trim();if(!key)throw Error('Введите ключ организатора этого сервиса, не пароль или токен VK.');
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),240000);
  try{
    let res;try{res=await fetch(source+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},body:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:ctrl.signal});}
    catch(e){throw Error(e.name==='AbortError'?'Время ожидания сервера истекло. Проверьте историю перед повтором.':'Сервер проверки недоступен. Данные не подменены демопримером.');}
    const data=await res.json().catch(()=>({}));if(!res.ok){const err=Error(typeof data.error==='string'?data.error:'Ошибка сервера проверки: '+res.status);err.httpStatus=res.status;throw err;}return data;
  }finally{clearTimeout(timer);}
}
function clearRoster(){S.snap=null;S.pending=null;show('roster',false);show('collect');$('result').replaceChildren();say('draw-status');}
function resetRules(){S.touched.clear();qa('[data-rule]').forEach(x=>x.checked=false);['phrase','extra1','extra2','manual-condition'].forEach(id=>$(id).value='');show('phrase-wrap',false);show('extra-groups');$('extras').open=false;$('manual-condition').required=false;}
function summaryRules(){const r=Object.fromEntries(qa('[data-rule]').map(c=>[c.dataset.rule,c.checked]));const v=ruleTitles(r);if(r.text&&$('phrase').value.trim())v.push('«'+$('phrase').value.trim()+'»');if($('extra1').value.trim()||$('extra2').value.trim())v.push('другие сообщества');if($('manual-condition').value.trim())v.push('ручная проверка');return v.join(', ');}
function choose(p,mode){if(mode==='demo')resetRules();S.post=p;S.mode=mode;S.preview=null;S.remote=[];clearRoster();show('setup');show('prepare',false);show('access',mode!=='demo'&&!!source);show('rules-block',false);show('manual',mode!=='demo');$('manual').open=false;$('manual-confirm').checked=false;$('manual-rules').value=mode==='demo'?'':summaryRules();$('ids').value='';$('confirm').checked=false;say('setup-msg');say('feedback');say('mode-label',mode==='demo'?'Учебный розыгрыш':'Конкурсная запись');renderPost();renderHistory();go('setup');}
function renderPost(){const box=$('post-card');box.replaceChildren();if(S.mode==='demo'){box.append(el('b','Учебная запись · Демо-клуб'));}else{
  box.append(el('b',S.preview?.group_name||'Сообщество №'+S.post.group),el('p','Запись №'+S.post.pid+' · Сообщество №'+S.post.group),link('Открыть оригинал в VK ↗',S.post.url));
}if(S.preview?.post_text)box.append(el('p',S.preview.post_text,'longtext'));}
function rulesView(){show('rules-block');show('access',false);renderPost();
  const r=S.preview.suggested_rules||{};qa('[data-rule]').forEach(x=>{if(!S.touched.has(x.dataset.rule))x.checked=r[x.dataset.rule]===true;});if(!S.touched.has('phrase'))$('phrase').value=typeof r.phrase==='string'?r.phrase:'';if(qa('[data-rule=text]')[0].checked)qa('[data-rule=comment]')[0].checked=true;show('phrase-wrap',qa('[data-rule=text]')[0].checked);$('confirm').checked=false;$('manual-condition').required=S.preview.needs_manual===true;
  say('rules-note',[...(S.preview.warnings||[]),S.preview.manual_hint||''].filter(Boolean).join(' '));show('extra-groups',S.mode!=='demo');if(S.preview.needs_manual)$('extras').open=true;say('current-rules','Выбрано: '+(summaryRules()||'пока ничего')+'.');}
async function loadPreview(){say('setup-msg','Читаем конкурсную запись…');S.preview=await api('preview',{url:S.post.url});if(S.preview.post!==S.post.post||S.preview.group_id!==S.post.group||!S.preview.revision)throw Error('Запись не совпала с исходной ссылкой. Сбор остановлен.');rulesView();say('setup-msg');
  try{const h=await api('history',{url:S.post.url});S.remote=(h.draws||[]).map(r=>sanitized(r,'live'));renderHistory();}catch(e){say('setup-msg','Пост прочитан. История сервера недоступна: '+e.message);}}
$('post-form').addEventListener('submit',e=>{e.preventDefault();run('feedback',async()=>{const p=parsePost($('post-url').value),n=Number($('quantity').value);if(!Number.isInteger(n)||n<1||n>100)throw Error('Укажите от 1 до 100 победителей.');if(S.post&&S.post.post===p.post){go('setup');return;}choose(p,'live');if(source){if($('key').value.trim())await loadPreview();else $('key').focus();}else {say('setup-msg','Ссылка распознана. Для этой записи доступен только ручной список: сервер VK не подключён.');}});});
$('post-url').addEventListener('input',()=>{if(S.busy)return;if(S.post)resetRules();S.post=null;S.preview=null;clearRoster();show('prepare');show('setup',false);say('feedback');S.remote=[];renderHistory();});
$('connect').addEventListener('click',()=>run('setup-msg',loadPreview));
$('demo').addEventListener('click',()=>{if(S.busy)return;$('post-url').value='';choose({post:'demo:tirazh:1'},'demo');S.preview={post_text:'Чтобы участвовать, поставь лайк учебной записи и вступи в Демо-клуб. Среди выполнивших оба условия выберем победителя.',suggested_rules:{like:true,member:true},warnings:['Это учебный пример. Никто из списка не является участником реального конкурса.']};rulesView();say('setup-msg');});
function invalidateRules(){clearRoster();$('confirm').checked=false;say('setup-msg');if(S.preview)say('current-rules','Выбрано: '+(summaryRules()||'пока ничего')+'.');}
qa('[data-rule]').forEach(x=>x.addEventListener('change',()=>{S.touched.add(x.dataset.rule);if(x.dataset.rule==='text'&&x.checked){S.touched.add('comment');qa('[data-rule=comment]')[0].checked=true;}if(x.dataset.rule==='comment'&&!x.checked){S.touched.add('text');qa('[data-rule=text]')[0].checked=false;}show('phrase-wrap',qa('[data-rule=text]')[0].checked);invalidateRules();}));
['phrase','extra1','extra2','manual-condition'].forEach(id=>$(id).addEventListener('input',()=>{S.touched.add(id);invalidateRules();}));
['ids','manual-rules'].forEach(id=>$(id).addEventListener('input',()=>{$('manual-confirm').checked=false;if(S.mode==='manual')clearRoster();}));
$('confirm').addEventListener('change',()=>{if(!$('confirm').checked)clearRoster();});$('manual-confirm').addEventListener('change',()=>{if(!$('manual-confirm').checked&&S.mode==='manual')clearRoster();});
function getRules(){const r=Object.fromEntries(qa('[data-rule]').map(c=>[c.dataset.rule,c.checked]));r.phrase=r.text?$('phrase').value.trim():'';if(r.text&&!r.phrase)throw Error('Укажите обязательную фразу.');return r;}
function demoRows(r,custom){
  const comments=['Участвую','Спасибо','Участвую!','Хочу билет','Участвую','Мой билет','Участвую','Участвую'];
  return comments.map((comment,i)=>{const all={member:i!==6,like:i!==4,repost:i%3===0,comment:i!==7,text:i!==7&&comment.toLocaleLowerCase('ru').includes((r.phrase||'').toLocaleLowerCase('ru'))};
    const checks=Object.fromEntries(Object.keys(all).filter(k=>r[k]).map(k=>[k,all[k]?'yes':'no']));if(custom)checks.manualExtra='unknown';
    return {id:i+1,name:'Демо-участник '+String(i+1).padStart(2,'0'),status:Object.values(checks).includes('no')?'fail':Object.values(checks).includes('unknown')?'unknown':'pass',checks,reasons:{}};});
}
function importIds(s){if(!s.trim())throw Error('Добавьте хотя бы один VK ID.');const list=new Set();s.trim().split(/\r?\n/).forEach((raw,i)=>{const line=raw.trim();if(!line)return;const m=/^(?:(?:(?:https?:\/\/)?(?:(?:www|m)\.)?vk\.(?:com|ru)\/)?id)?([1-9]\d*)\/?$/i.exec(line);if(!m||!validId(+m[1]))throw Error('Строка '+(i+1)+': нужен числовой VK ID или ссылка vk.ru/id123.');list.add(+m[1]);});return [...list];}
$('collect').addEventListener('click',()=>run('setup-msg',async()=>{const r=getRules(),extras=[$('extra1').value.trim(),$('extra2').value.trim()].filter(Boolean),custom=$('manual-condition').value.trim();if(!$('confirm').checked)throw Error('Сначала сверьте и подтвердите условия.');if(!Object.values(r).some(x=>x===true)&&!extras.length&&!custom)throw Error('Выберите необходимые условия.');if(!S.preview)throw Error('Сначала прочитайте пост.');if(S.preview.needs_manual&&!custom)throw Error('Опишите, как вручную проверить неоднозначное или дополнительное условие.');say('setup-msg','Собираем и проверяем участников…');clearRoster();
  if(S.post.post==='demo:tirazh:1'){S.mode='demo';const rows=demoRows(r,custom);S.snap={post:S.post.post,participants:rows,complete:true,rules:{...r,manualExtra:!!custom,manual_label:custom},counts:stats(rows),warnings:[]};}
  else {S.mode='live';S.snap=await api('collect',{url:S.post.url,revision:S.preview.revision,rules:r,extra_group_urls:extras,manual_condition:custom,confirmed:true});validateSnap();}
  paintRoster();say('setup-msg');go('roster');}));
$('import').addEventListener('click',()=>run('setup-msg',async()=>{if(!S.post||S.post.post==='demo:tirazh:1')throw Error('Сначала укажите ссылку на настоящий пост.');if(!$('manual-confirm').checked||!$('manual-rules').value.trim())throw Error('Опишите проверенные условия и подтвердите полноту списка.');const ids=importIds($('ids').value);const rows=ids.map(id=>({id,name:'id'+id,status:'pass',checks:{manualExtra:'yes'},reasons:{manualExtra:'Подтверждено организатором, не VK API.'}}));clearRoster();S.mode='manual';S.snap={post:S.post.post,complete:true,participants:rows,counts:stats(rows),rules:{manualExtra:true,manual_label:$('manual-rules').value.trim()},warnings:['Повторы внутри списка удалены. Реальный состав участников и соблюдение условий сайт не проверял.']};paintRoster();say('setup-msg');go('roster');}));
function validateSnap(){const s=S.snap;if(!s||s.post!==S.post.post||!Array.isArray(s.participants)||!s.session_id||!s.participants.every(x=>validId(x.id)&&Object.hasOwn(statuses,x.status))||new Set(s.participants.map(x=>x.id)).size!==s.participants.length){clearRoster();throw Error('Сервер вернул неполные или противоречивые данные участников.');}s.counts=stats(s.participants);}

function paintRoster(){show('collect',false);show('roster');S.limit=40;$('filter').value='';$('find').value='';say('roster-source',modeName[S.mode]);say('draw-status');$('result').replaceChildren();refreshCounts();renderPeople();renderHistory();}
function refreshCounts(){if(!S.snap)return;const s=S.snap,c=s.counts;const box=$('metrics');box.replaceChildren();for(const [k,text] of [['total','В списке'],['pass','Допущены'],['fail','Не прошли'],['unknown','Без подтверждения']]){const n=el('div',null,'metric');n.append(el('b',c[k]),el('span',text));box.append(n);}const can=s.complete===true&&!c.unknown&&c.pass>0;$('draw').disabled=!can;say('warnings',[...(s.warnings||[]),s.complete===true?'':'Полный список не подтверждён: выбор заблокирован.',c.unknown?'До выбора нужно проверить участников со статусом «Без подтверждения».':''].filter(Boolean).join(' '));}
function renderPeople(){if(!S.snap)return;const s=S.snap,container=$('participants');container.replaceChildren();const q=$('find').value.trim().toLocaleLowerCase('ru'),f=$('filter').value;
 const all=s.participants.filter(p=>(!f||p.status===f)&&(!q||String(p.id).includes(q)||String(p.name).toLocaleLowerCase('ru').includes(q)));
 for(const p of all.slice(0,S.limit)){const row=el('details',null,'person');row.append(el('summary',String(p.name||('id'+p.id))+' · '+statuses[p.status]));
  if(S.mode!=='demo')row.append(link('Профиль id'+p.id+' ↗','https://vk.ru/id'+p.id));
  if(S.mode==='live')row.append(btn('Проверить заново через VK',()=>run('draw-status',async()=>{say('draw-status','Обновляем проверки участника…');S.snap=await api('recheck',{session_id:S.snap.session_id,user_id:p.id});validateSnap();S.pending=null;refreshCounts();renderPeople();say('draw-status','Проверки участника обновлены.');})));
  for(const k of Object.keys(labels).filter(k=>s.rules?.[k]===true)){const v=['yes','no'].includes(p.checks?.[k])?p.checks[k]:'unknown';const line=el('div',null,'checkline');line.append(el('small',(k==='manualExtra'?s.rules.manual_label||labels[k]:labels[k])+': '+verdict[v]));
   if(v==='unknown'&&S.mode!=='manual'){for(const [key,text] of [['yes','Подтвердить'],['no','Отклонить']])line.append(btn(text,()=>review(p,k,key)));}row.append(line);if(p.reasons?.[k])row.append(el('p',p.reasons[k]));}container.append(row);}
 if(!all.length)container.append(el('p','Никого не найдено.','small'));show('more',all.length>S.limit);}
function review(p,k,state){if(!S.snap||!confirm((state==='yes'?'Подтвердить':'Отклонить')+' условие «'+labels[k]+'» для '+p.name+'?'))return;
 const evidence=prompt('На чём основано решение? Не указывайте пароли или личную переписку.');if(evidence===null)return;
 run('draw-status',async()=>{if(!evidence.trim()||evidence.length>4000)throw Error('Нужно основание длиной до 4000 символов.');if(S.mode==='live'){S.snap=await api('manual',{session_id:S.snap.session_id,user_id:p.id,key:k,state,evidence:evidence.trim()});validateSnap();}
 else{p.checks[k]=state;p.reasons[k]='Учебное решение: '+evidence.trim();p.status=Object.values(p.checks).includes('no')?'fail':Object.values(p.checks).includes('unknown')?'unknown':'pass';S.snap.counts=stats(S.snap.participants);}S.pending=null;refreshCounts();renderPeople();say('draw-status','Решение учтено.');});}
$('more').addEventListener('click',()=>{S.limit+=40;renderPeople();});$('filter').addEventListener('change',()=>{S.limit=40;renderPeople();});$('find').addEventListener('input',()=>{S.limit=40;renderPeople();});
const randIndex=n=>{if(!Number.isSafeInteger(n)||n<1||n>0x100000000)throw Error('Некорректный диапазон.');const a=new Uint32Array(1),limit=0x100000000-(0x100000000%n);do{crypto.getRandomValues(a);}while(a[0]>=limit);return a[0]%n;};
function uuid(){if(typeof crypto.randomUUID==='function')return crypto.randomUUID();return Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');}
function chooseLocal(count){
 if(!navigator.locks?.request)throw Error('Для безопасной записи истории откройте сайт в актуальном браузере по HTTPS. Эта вкладка не поддерживает блокировку между окнами.');
 return navigator.locks.request(keyStore,()=>{const records=listHistory(),used=new Set(records.filter(r=>r.post===S.post.post&&(r.mode===S.mode||(S.mode==='manual'&&r.mode==='live'))).flatMap(r=>r.winners.map(w=>w.id)));
 const pool=S.snap.participants.filter(p=>p.status==='pass'&&!used.has(p.id)),poolSize=pool.length;if(count>poolSize)throw Error('После исключения прежних победителей осталось '+poolSize+'. Уменьшите число победителей или завершите розыгрыш.');
 const winners=[];for(let i=0;i<count;i++){const j=randIndex(pool.length),p=pool[j];winners.push({id:p.id,name:p.name});pool[j]=pool[pool.length-1];pool.pop();}
 const rec=sanitized({id:uuid(),date:new Date().toISOString(),post:S.post.post,pool_size:poolSize,counts:S.snap.counts,rules:S.snap.rules,winners},S.mode);
 try{localStorage.setItem(keyStore,JSON.stringify([...records,rec]));}catch{throw Error('Нельзя сохранить историю на устройстве. Итог не зафиксирован.');}return rec;});}
async function liveDraw(count){if(!S.pending)S.pending={count,id:uuid()};if(S.pending.count!==count)throw Error('Исход предыдущего запроса ещё не подтверждён. Повторите с тем же количеством: '+S.pending.count+'.');
 let f;try{f=await api('draw',{session_id:S.snap.session_id,count,request_id:S.pending.id});}catch(e){if(e.httpStatus>=400&&e.httpStatus<500)S.pending=null;throw e;}const r=sanitized(f,'live');if(r.post!==S.post.post)throw Error('Итог пришёл для другой записи. Проверьте историю.');S.pending=null;
 const idx=S.remote.findIndex(o=>o.id===r.id);if(idx<0)S.remote.unshift(r);
 // The server is canonical. A local summary copy for convenience is best-effort.
 try{if(navigator.locks?.request)await navigator.locks.request(keyStore,()=>{const h=listHistory();if(!h.some(x=>x.mode===r.mode&&x.post===r.post&&x.id===r.id))localStorage.setItem(keyStore,JSON.stringify([...h,r]));});}catch{}return r;}
$('draw').addEventListener('click',()=>run('draw-status',async()=>{const n=Number($('quantity').value);if(!S.snap||!S.snap.complete||S.snap.counts.unknown)throw Error('Сначала завершите проверку участников.');if(!Number.isInteger(n)||n<1||n>100)throw Error('Укажите от 1 до 100 победителей.');if(n>S.snap.counts.pass)throw Error('Допущено только '+S.snap.counts.pass+' участников.');
 $('result').replaceChildren();say('draw-status','Выбираем случайно, без повторов…');$('draw-status').classList.add('drawing');try{
 const rec=await (S.mode==='live'?liveDraw(n):chooseLocal(n));if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)await new Promise(r=>setTimeout(r,570));
 result(rec);renderHistory();if(S.mode==='live')refreshPublicStats();say('draw-status','Раунд сохранён. В следующем раунде прежние победители не участвуют.');
 }finally{$('draw-status').classList.remove('drawing');}}));
function stamp(v){const d=new Date(v);return Number.isNaN(d.valueOf())?'Дата неизвестна':new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short'}).format(d);}
function protocol(r){return {format:'tirazh-result/1',source:modeName[r.mode],post:r.post,date:r.date,round:r.id,pool_size:r.pool_size,counts:r.counts,conditions:r.detail||r.rules,server_audit:r.mode==='live'?r.audit||{}:undefined,winners:r.winners.map(w=>({id:w.id,name:w.name})),note:r.mode==='live'?'Копия сводки сервера. Это не независимая верификация.':r.mode==='manual'?'Список заверен организатором, VK не проверялся.':'Вымышленный учебный пример.'};}
function downloadFile(text,name,type){const url=URL.createObjectURL(new Blob([text],{type})),a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);}
function saveProtocol(r){downloadFile(JSON.stringify(protocol(r),null,2),'tirazh-'+r.id.replace(/[^A-Za-z0-9_-]/g,'').slice(0,80)+'.json','application/json;charset=utf-8');}
$('export-people').addEventListener('click',()=>{if(!S.snap)return;const encode=x=>{let s=String(x??'').replace(/[\r\n\t]/g,' ');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 const cols=[['VK ID','Имя','Статус','Источник'],...S.snap.participants.map(p=>[p.id,p.name,statuses[p.status],modeName[S.mode]])];
 downloadFile('\uFEFF'+cols.map(row=>row.map(encode).join(';')).join('\r\n'),'tirazh-spisok.csv','text/csv;charset=utf-8');});
function copyResult(r,notice){const txt=[modeName[r.mode],r.mode==='demo'?'Учебная запись':'https://vk.ru/'+r.post,'Итог: '+r.winners.map(w=>r.mode==='demo'?w.name:'https://vk.ru/id'+w.id).join(', '),'Из '+r.pool_size+' кандидатов · '+stamp(r.date)].join('\n');
 if(!navigator.clipboard?.writeText){notice.textContent='Буфер обмена недоступен. Скачайте протокол.';return;}navigator.clipboard.writeText(txt).then(()=>notice.textContent='Итог скопирован.',()=>notice.textContent='Браузер не разрешил копирование. Скачайте протокол.');}
// The poster is generated only on request, from the already saved winners of this
// round. It does not read form fields, credentials, the roster or a network URL.
const cardPageSize=8;
const cardSources={
  demo:['Учебный пример','Участники вымышлены. Это не итог настоящего конкурса.'],
  manual:['Ручной список','Участников подтвердил организатор, а не сервис VK.'],
  live:['Серверный розыгрыш','По данным сервера. Это не независимая проверка итога.']
};
const cardClean=s=>String(s??'').replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim();
const cardRoundId=id=>/^(?:[\da-f]{32}|[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}|(?:round[-_])?\d{1,16})$/i.test(id)?String(id):'';
function renderResultCard(r,page){
  const total=r.winners.length,start=page*cardPageSize,pages=Math.ceil(total/cardPageSize);
  if(!cardSources[r.mode]||!Number.isInteger(page)||page<0||page>=pages)throw Error();
  const c=document.createElement('canvas');c.width=1080;c.height=1080;
  const g=c.getContext('2d');if(!g)throw Error();
  const ink='#182a3d',muted='#465c6a',accent='#205c9d',paper='#fbfcfa';
  const font=(size,weight)=>{g.font=weight+' '+size+'px Arial, sans-serif';};
  const text=(s,x,y,size,weight=400,color=ink)=>{font(size,weight);g.fillStyle=color;g.fillText(s,x,y);};
  const rule=y=>{g.fillStyle='#cedbdc';g.fillRect(64,y,952,2);};
  const names=r.winners.map(w=>cardClean(w.name)||'id'+w.id);
  const clipped=(s,limit)=>{ // Preserve grapheme clusters when shortening display names.
    const chars=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter('ru',{granularity:'grapheme'}).segment(s)].map(v=>v.segment):Array.from(s);
    while(chars.length&&g.measureText(chars.join('')+'…').width>limit)chars.pop();
    return chars.join('')+'…';
  };
  let shortened=false;
  const displayName=(i,x,y,maxSize,width)=>{
    const original=names[i];let size=maxSize; font(size,700);
    while(size>30&&g.measureText(original).width>width){size-=2;font(size,700);}
    const cut=g.measureText(original).width>width;
    const duplicate=names.indexOf(original)!==names.lastIndexOf(original);
    const suffix=(cut||duplicate)&&r.mode!=='demo'?' · id'+r.winners[i].id:'';
    if(suffix&&g.measureText(original+suffix).width>width&&size>30){size=30;font(size,700);}
    const room=width-g.measureText(suffix).width;
    const shown=g.measureText(original).width<=room?original:clipped(original,room);
    if(shown!==original)shortened=true;
    text(shown+suffix,x,y,size,700);
  };
  g.fillStyle=paper;g.fillRect(0,0,1080,1080);
  // Same K/click mark as brand.svg; no image fetch or CORS dependency.
  g.save();g.translate(64,58);g.scale(.0625,.0625);g.fillStyle=accent;
  g.fillRect(0,0,1024,1024);g.fillStyle='#fff';
  g.fill(new Path2D('M262 258h120v507H262zm113 233 229-229h140L511 497l238 268H600L375 535z'));
  g.strokeStyle='#fff';g.lineWidth=22;g.stroke(new Path2D('M711 157v42m88-11-30 30m57 54h-43'));g.restore();
  text('КонкурсКлик',148,104,39,700);
  g.textAlign='right';text(cardSources[r.mode][0],1016,103,30,700,accent);g.textAlign='left';
  rule(157);
  const post=r.mode==='demo'?'Учебная запись':/^wall-\d{1,16}_\d{1,16}$/.test(r.post)?'vk.ru/'+r.post:'';
  text('Итоги розыгрыша',64,252,72,700);
  text('Победителей: '+total+(post?'   /   '+post:''),66,312,30,400,muted);
  if(total===1){
    g.fillStyle='#eaf2f4';g.fillRect(64,400,952,308);
    text('ПОБЕДИТЕЛЬ',94,475,24,700,accent);
    displayName(0,94,596,70,892);
  }else{
    for(let i=start;i<Math.min(start+cardPageSize,total);i++){
      const y=390+(i-start)*61;
      text(String(i+1).padStart(2,'0'),66,y,29,400,accent);
      displayName(i,153,y,39,856);
    }
  }
  rule(861);
  text(cardSources[r.mode][1],64,915,27,400,muted);
  const date=new Date(r.date);
  const when=r.date&&!Number.isNaN(date.valueOf())?new Intl.DateTimeFormat('ru-RU',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'UTC'}).format(date)+' UTC':'Дата неизвестна';
  text(when,64,974,25,400,muted);
  g.textAlign='right';text('Лист '+(page+1)+' из '+pages,1016,974,25,700,accent);g.textAlign='left';
  const round=cardRoundId(r.id);if(round)text('Раунд: '+round,64,1021,24,400,muted);
  if(shortened){g.textAlign='right';text('Полные имена в JSON',1016,1021,23,400,muted);}
  return c;
}
function resultCardControls(r,note){
  const wrapper=el('div',null,'utility'),pages=Math.ceil(r.winners.length/cardPageSize);
  let page;
  if(pages>1){
    const label=el('label','Лист карточки для VK'),selector=el('select');page=selector;
    for(let i=0;i<pages;i++){
      const first=i*cardPageSize+1,last=Math.min(first+cardPageSize-1,r.winners.length);
      const option=el('option',(i+1)+' из '+pages+' · победители '+first+'–'+last);
      option.value=String(i);selector.append(option);
    }
    label.append(selector);wrapper.append(label);
  }
  const save=btn('Скачать карточку PNG',async()=>{
    save.disabled=true;
    try{
      const n=page?Number(page.value):0,c=renderResultCard(r,n);
      const blob=await new Promise((ok,fail)=>c.toBlob(b=>b?ok(b):fail(Error()),'image/png'));
      downloadFile(blob,'konkursklik-'+(cardRoundId(r.id)||'itog')+'-'+(n+1)+'-iz-'+pages+'.png','image/png');
      note.textContent='Карточка готова: лист '+(n+1)+' из '+pages+'.';
    }catch{note.textContent='Не удалось сохранить PNG. Полный список можно скачать в протоколе JSON.';}
    finally{save.disabled=false;}
  });
  wrapper.append(save);
  if(pages>1)wrapper.append(el('span','Скачивайте листы по одному. Весь список также есть в JSON.','small'));
  return wrapper;
}
function actions(r){const box=el('div',null,'utility'),note=el('span',null,'small');note.setAttribute('role','status');if(r.winners.length)box.append(resultCardControls(r,note));box.append(btn('Скачать протокол JSON',()=>saveProtocol(r)),btn('Скопировать итог',()=>copyResult(r,note)),note);return box;}
function result(r){const box=el('div',null,'winner reveal');box.append(el('p',modeName[r.mode],'small'),el('h3',r.winners.length===1?'Победитель раунда':'Победители раунда'));const list=el('ol');for(const w of r.winners){const li=el('li');li.append(r.mode==='demo'?el('span',w.name):link(w.name+' ↗','https://vk.ru/id'+w.id));list.append(li);}box.append(list,el('p','Из '+r.pool_size+' кандидатов · '+stamp(r.date),'small'),actions(r));$('result').replaceChildren(box);}
// Public counts are read separately without any organizer credential or participant fields.
function renderStats(localRows){const v=S.publicStats;const local=localRows&&localRows.filter(r=>r.mode!=='demo'),values=v||local&&{draws:local.length,participants:local.reduce((n,r)=>n+(r.counts?.total||0),0),winners:local.reduce((n,r)=>n+r.winners.length,0),communities:new Set(local.map(r=>/^wall-(\d+)_/.exec(r.post)?.[1]).filter(Boolean)).size};
 for(const [el,k] of [['stat-rounds','draws'],['stat-entries','participants'],['stat-winners','winners'],['stat-groups','communities']])say(el,values?new Intl.NumberFormat('ru-RU').format(values[k]):'—');
 say('stats-note',(v?'По завершённым серверным раундам.':local?'На этом устройстве, без демо.':'Статистика недоступна.')+(values?' Участия и призовые места считаются по раундам.':''));
 say('trust-note',v?(v.communities?'Сообществ с завершённым розыгрышем: '+v.communities+'.':'На сервере пока нет завершённых розыгрышей сообществ.'):'Данные о сообществах появятся, когда будет доступна серверная статистика.');}
let fetchingStats=false;
async function refreshPublicStats(){if(!source||fetchingStats)return;fetchingStats=true;const c=new AbortController(),t=setTimeout(()=>c.abort(),8000);
 try{const res=await fetch(source+'/api/public-stats',{credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:c.signal});if(!res.ok)throw Error();const v=await res.json();if(!['draws','participants','winners','communities'].every(k=>Number.isSafeInteger(v[k])&&v[k]>=0))throw Error();S.publicStats=v;}catch{S.publicStats=null;}finally{clearTimeout(t);fetchingStats=false;try{renderStats(listHistory());}catch{renderStats(null);}}}
$('share-site').addEventListener('click',async()=>{const url=new URL('./',location.href).href;show('share-url',false);if(navigator.share){try{await navigator.share({title:'КонкурсКлик — розыгрыши ВКонтакте',url});say('share-status','');return;}catch(e){if(e.name==='AbortError')return;}}
 try{await navigator.clipboard.writeText(url);say('share-status','Ссылка скопирована.');}catch{show('share-url');$('share-url').value=url;$('share-url').select();say('share-status','Скопируйте ссылку.');}});
let historyLimit=12;
function renderHistory(){const box=$('history-list');box.replaceChildren();let all=[];try{all=listHistory();renderStats(all);}catch(e){renderStats(null);box.append(el('p','История устройства недоступна. Проверенный список нельзя разыграть без сохранения истории.','small'));}
 const unique=new Map([...all,...S.remote].map(r=>[r.mode+'|'+r.post+'|'+r.id,r]));all=[...unique.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
 if(!all.length){box.append(el('p','Здесь появится результат первого раунда.','small'));return;}
 for(const r of all.slice(0,historyLimit)){const row=el('details',null,'record');row.append(el('summary',modeName[r.mode]+' · '+stamp(r.date)+' · победителей: '+r.winners.length));row.append(el('p',(r.mode==='demo'?'Учебная запись':r.post)+' · '+r.winners.map(w=>w.name).join(', ')));row.append(actions(r));box.append(row);}
 if(all.length>historyLimit)box.append(btn('Показать ещё раунды',()=>{historyLimit+=12;renderHistory();}));}
window.addEventListener('storage',e=>{if(e.key===keyStore)renderHistory();});
say('api-notice',source?'Текст записи сверяется с VK перед розыгрышем.':'Автопроверка VK не подключена. Можно использовать свой проверенный список.');
renderHistory();refreshPublicStats();
})();

