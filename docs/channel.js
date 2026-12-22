/* A missing or malformed address is a noninteractive placeholder, not a dead link. */
'use strict';
(() => {
  const value = window.VK_GIVEAWAY_CONFIG?.vkChannelUrl;
  if (typeof value !== 'string' || value.length > 180) return;
  const good = /^https:\/\/vk\.(?:ru|com)\/[A-Za-z0-9_][A-Za-z0-9_.-]{0,99}\/?$/.test(value);
  if (!good) return;
  const replace = (old, text, cls) => {
    if (!old) return;
    const link=document.createElement('a');
    link.textContent=text; link.href=value; link.target='_blank'; link.rel='noopener noreferrer';
    if (cls) link.className=cls;
    old.replaceWith(link);
  };
  document.querySelectorAll('header .nav-pending').forEach(n => {
    const link=document.createElement('a');
    link.className='vk-square'; link.href=value; link.target='_blank'; link.rel='noopener noreferrer';
    link.setAttribute('aria-label','VK-канал «КонкурсКлик»'); link.title='Канал «КонкурсКлик» во ВКонтакте';
    while(n.firstChild)link.append(n.firstChild);
    n.replaceWith(link);
  });
  document.querySelectorAll('[data-vk-channel]').forEach(n=>replace(n, 'Открыть канал ВКонтакте', 'channel-active'));
  document.querySelectorAll('.footer-row .muted').forEach(n => { if (n.textContent.trim()==='VK-канал пока не открыт') replace(n,'Канал ВКонтакте'); });
  const info=document.getElementById('channel-info'); if(info) info.textContent='Новости сервиса публикуются в нашем канале ВКонтакте.';
  const intro=document.querySelector('[data-channel-intro]'); if(intro) intro.textContent='Официальный канал «КонкурсКлик» во ВКонтакте.';
})();

/* Progressive enhancement: navigation stays visible if scripts are unavailable. */
(() => {
  const nav = document.querySelector('.sitebar-inner');
  const toggle = nav?.querySelector('.menu-toggle');
  const menu = nav?.querySelector('#site-menu');
  if (!toggle || !menu) return;
  const mobile = window.matchMedia('(max-width:820px)');
  const close = () => toggle.setAttribute('aria-expanded', 'false');
  toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true')));
  nav.addEventListener('keydown', event => {
    if (event.key === 'Escape' && mobile.matches && toggle.getAttribute('aria-expanded') === 'true') {
      close(); toggle.focus();
    }
  });
  document.addEventListener('click', event => { if (!nav.contains(event.target)) close(); });
  mobile.addEventListener('change', close);
  toggle.hidden = false;
})();
