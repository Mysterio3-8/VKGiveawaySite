/* VK tokens and passwords never enter this page. Only the server exchanges the code.
   A five-minute binding survives the same-tab VK redirect; never persist an account session in JS storage. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const started = 'tirazh:vkid:pending:v1';
  const href = new URL(location.href);
  const callback = ['code','state','device_id','error'].some(k => href.searchParams.has(k));
  if (callback) history.replaceState(null,'',location.pathname);
  const apiOrigin = (() => {
    try {const u = new URL(String(window.VK_GIVEAWAY_CONFIG?.apiBase || ''));
      return u.protocol === 'https:' && !u.username && !u.password && !u.hash && !u.search && u.pathname==='/' ? u.origin : '';
    } catch {return '';}
  })();
  let active='', busy=false;
  const say = s => { $('account-state').textContent=s; };
  const show = (profile=null,enabled=false) => {
    $('profile').hidden=!profile; $('login').hidden=!!profile; $('login').disabled=!enabled;
    if (profile) {
      $('profile-name').textContent=String(profile.name||'Пользователь VK ID');
      $('profile-id').textContent='VK ID: '+String(profile.id);
    } else {
      $('profile-name').textContent=''; $('profile-id').textContent=''; $('session-info').textContent='';
    }
  };
  async function req(path,body,credentials=true) {
    if (!apiOrigin) throw Error('Вход через VK ID пока не подключён.');
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),30000);
    try {
      const o={method:body===undefined?'GET':'POST',credentials:credentials?'include':'omit',cache:'no-store',
        redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal,headers:{'Accept':'application/json'}};
      if (body!==undefined) {o.headers['Content-Type']='application/json';o.body=JSON.stringify(body);}
      if (active) o.headers.Authorization='Session '+active;
      const r=await fetch(apiOrigin+'/api/account/'+path,o);
      const data=await r.json().catch(()=>({}));
      if (!r.ok) throw Error(typeof data.error==='string' ? data.error : 'Сервер кабинета недоступен.');
      return data;
    } catch(e) {if(e instanceof TypeError || e?.name==='AbortError') throw Error('Сервер входа недоступен. Проверьте соединение и попробуйте ещё раз.'); throw e;}
    finally {clearTimeout(timeout);}
  }
  async function click(fn) {
    if(busy)return; busy=true;$('login').disabled=$('logout').disabled=true;
    try{await fn();}catch(e){say(e.message||'Не удалось выполнить действие.');}
    finally {busy=false;$('login').disabled=$('logout').disabled=false;}
  }
  async function load() {
    if (!apiOrigin) {show();say('Вход через VK ID пока не подключён. Кабинет откроется после настройки авторизации.');return;}
    if(callback) {
      let pending;
      try{pending=JSON.parse(sessionStorage.getItem(started)||'null');sessionStorage.removeItem(started);}catch{}
      const params=href.searchParams;
      const fail=s=>{show(null,true);say(s);};
      if(params.has('error')) {fail('Вход отменён или не подтверждён VK ID.');return;}
      if(!pending || pending.expires < Date.now() || pending.state!==params.get('state') ||
          !['code','state','device_id'].every(k=>params.getAll(k).length===1 && params.get(k))) {
        fail('Эта ссылка для входа устарела или открыта в другой вкладке. Начните вход заново.');return;
      }
      show(null,true);say('Подтверждаем профиль через VK ID…');
      const result=await req('finish',{code:params.get('code'),device_id:params.get('device_id'),state:pending.state,tab_proof:pending.proof});
      if(!result.authenticated || !result.profile || !/^[1-9]\d{0,17}$/.test(String(result.profile.id)) || !/^[a-zA-Z0-9_-]{32,100}$/.test(result.site_session)) throw Error('Сервер не подтвердил профиль. Войдите заново.');
      active=result.site_session;show(result.profile);say('Вы вошли через VK ID.');
      $('session-info').textContent='Сеанс действует до 30 минут. Если браузер блокирует сторонние cookie, после ухода с этой страницы потребуется новый вход.';
      return;
    }
    const status=await req('status',{});
    if(status.authenticated && status.profile && status.enabled) {show(status.profile);say('Вы вошли через VK ID.');$('session-info').textContent='Тариф: бесплатный. Сеанс действует не более 30 минут.';}
    else if(status.enabled) {show(null,true);say('Войдите через VK ID, чтобы открыть свой профиль.');}
    else {show();say('Вход через VK ID пока не подключён. Кабинет откроется после настройки авторизации.');}
  }
  $('login').addEventListener('click',()=>click(async()=>{
    const r=await req('start',{});
    const to=new URL(r.authorization_url);
    if(to.origin!=='https://id.vk.ru'||to.pathname!=='/authorize'||to.username||to.password||
      !/^[a-zA-Z0-9_-]{32,100}$/.test(r.state)||!/^[a-zA-Z0-9_-]{32,100}$/.test(r.tab_proof)||
      to.searchParams.get('state')!==r.state || to.searchParams.get('redirect_uri')!==location.origin+location.pathname)
      throw Error('Адрес авторизации не совпал с настройками сайта. Переход отменён.');
    try{sessionStorage.setItem(started,JSON.stringify({state:r.state,proof:r.tab_proof,expires:Date.now()+300000}));}
    catch{throw Error('Для возврата из VK ID разрешите временные данные вкладки и повторите вход.');}
    location.assign(to.href);
  }));
  $('logout').addEventListener('click',()=>click(async()=>{
    await req('logout',{});active='';show(null,true);say('Вы вышли из кабинета. Сеанс на сервере завершён.');
  }));
  load().catch(e=>{say(e.message||'Вход недоступен.');});
})();
