/* Delete only this app's local round history. All writers in app.js take
   the same Web Lock, including the optional local cache of a server result. */
(() => {
  'use strict';
  const key = 'tirazh.vkGiveawaySite.rounds.v1';
  const button = document.getElementById('clear-history');
  const status = document.getElementById('clear-status');
  const say = text => { status.textContent = text; };
  if (!navigator.locks?.request) {
    say('Безопасное удаление между вкладками недоступно. Откройте эту страницу по HTTPS в актуальной версии этого браузера.');
    return;
  }
  button.hidden = false;
  button.addEventListener('click', async () => {
    if (button.disabled) return;
    button.disabled = true;
    try {
      if (localStorage.getItem(key) === null) {
        say('В этом браузере нет сохранённой истории КонкурсКлика.');
        return;
      }
      if (!window.confirm('Удалить все сохранённые раунды КонкурсКлика в этом браузере? Это нельзя отменить. Прежние победители снова смогут выпасть при ручной жеребьёвке.')) {
        say('Удаление отменено. История сохранена.');
        return;
      }
      await navigator.locks.request(key, () => { localStorage.removeItem(key); });
      say('История КонкурсКлика в этом браузере удалена.');
    } catch {
      say('Не удалось получить доступ к истории. Проверьте разрешения этого браузера на локальное хранение данных.');
    } finally { button.disabled = false; }
  });
})();
