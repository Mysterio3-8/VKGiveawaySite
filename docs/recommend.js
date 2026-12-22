/* Only the publisher's aggregate allowlisted data: no VK credentials, profiles, or draw records. */
'use strict';
(async () => {
  const status=document.getElementById('rank-status'),list=document.getElementById('rank-list');
  if (!status || !list) return;
  try {
    const res=await fetch('./recommendations.json', {credentials:'omit',cache:'no-cache',redirect:'error'});
    if (!res.ok) throw Error();
    const data=await res.json();
    if(data?.schema!==1 || !Array.isArray(data.communities) || data.communities.length>15) throw Error();
    const seen=new Set(),rows=[];
    for (const r of data.communities) {
      if (!Number.isSafeInteger(r.id)||r.id<=0||seen.has(r.id)||!Number.isSafeInteger(r.giveaways)||r.giveaways<=0||
        typeof r.name!=='string'||!r.name.trim()||r.name.length>150) throw Error();
      seen.add(r.id); rows.push(r);
    }
    if (!rows.length) {
      status.textContent='В рейтинге пока нет опубликованных сообществ.';
      return;
    }
    rows.sort((a,b)=>b.giveaways-a.giveaways||a.id-b.id);
    for(const r of rows){
      const li=document.createElement('li'),a=document.createElement('a'),count=document.createElement('span');
      a.href='https://vk.ru/club'+r.id; a.target='_blank'; a.rel='noopener noreferrer'; a.textContent=r.name;
      const mark=document.createElement('span'),row=document.createElement('div'),position=document.createElement('span');
      mark.className='rank-initial';mark.setAttribute('aria-hidden','true');mark.textContent=Array.from(r.name.trim())[0].toLocaleUpperCase('ru');
      position.className='rank-place';position.textContent='#'+String(list.childElementCount+1)+' ';
      a.prepend(position);count.className='rank-count';count.textContent='Конкурсов: '+String(r.giveaways);
      row.append(a,count);li.append(mark,row);list.append(li);
    }
    list.hidden=false; status.hidden=true;
  }catch{status.textContent='Не удалось загрузить рейтинг. Попробуйте обновить страницу.';}
})();
