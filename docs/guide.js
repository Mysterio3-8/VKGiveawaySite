// A printable draft of the form's conditions, never a participant verification.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const form = byId('post-form'), panel = byId('rule-guide');
  if (!form || !panel) return;
  const list = byId('guide-list'), count = byId('guide-count'), warning = byId('guide-warning');
  const copy = byId('guide-copy'), status = byId('guide-status'), fallback = byId('guide-fallback');
  const value = id => byId(id).value.trim();
  const checked = rule => form.querySelector('[data-rule="'+rule+'"]').checked;
  // Only a public community address belongs in the text, not search or tracking parameters.
  function communityUrl(raw) {
    const m = /^(?:https?:\/\/)?(?:(?:www|m)\.)?vk\.(?:ru|com)\/([a-z0-9._-]+)\/?$/i.exec(raw);
    return m && m[1] !== '.' && m[1] !== '..' ? 'https://vk.ru/'+m[1] : '';
  }
  function draft() {
    const rows = [], issues = [], hints = [];
    if (checked('like')) rows.push('Поставить лайк конкурсной записи.');
    if (checked('repost')) {
      rows.push('Сделать репост конкурсной записи на свою стену.');
      hints.push('Репост на закрытой стене может быть не виден.');
    }
    if (checked('member')) rows.push('Подписаться на сообщество, в котором опубликован конкурс.');
    if (checked('text')) {
      const phrase = value('phrase');
      if (phrase) rows.push('Оставить под конкурсной записью комментарий с фразой «'+phrase+'».');
      else issues.push('Укажите фразу для комментария.');
    } else if (checked('comment')) rows.push('Оставить комментарий под конкурсной записью.');
    if (!byId('extra-groups').hidden) {
      const groups = new Set();
      for (const id of ['extra1','extra2']) {
        const input = value(id);
        if (!input) continue;
        const url = communityUrl(input);
        if (!url) { if (!issues.includes('Нужна прямая ссылка на дополнительное сообщество VK без параметров.')) issues.push('Нужна прямая ссылка на дополнительное сообщество VK без параметров.'); }
        else groups.add(url);
      }
      for (const url of groups) rows.push('Подписаться на дополнительное сообщество: '+url);
    }
    const manual = value('manual-condition');
    if (manual) {
      rows.push('Дополнительное условие: '+manual);
      hints.push('Дополнительное условие организатор проверяет вручную.');
    }
    const qty = Number(value('quantity'));
    const quantity = Number.isInteger(qty) && qty>=1 && qty<=100 ? 'Количество победителей: '+qty+'.' : '';
    if (!quantity) issues.push('Укажите от 1 до 100 победителей.');
    if (!rows.length && !issues.length) issues.push('Отметьте хотя бы одно условие выше.');
    const demo = !byId('setup').hidden && byId('mode-label').textContent === 'Учебный розыгрыш';
    const title = demo ? 'Учебный пример. Условия розыгрыша:' : 'Условия розыгрыша:';
    const mode = demo ? 'Демо: пример с вымышленными участниками.' : 'Это текст условий, а не результат проверки. В ручном режиме участников проверяет организатор.';
    return {rows, quantity, issues, hints: [...hints,mode], text:[title,...rows.map((r,i)=>(i+1)+'. '+r),quantity].join('\n')};
  }
  let signature = '', version = 0;
  function paint() {
    const data = draft(), key = JSON.stringify(data);
    if (signature !== key) {
      signature=key; version++;
      list.replaceChildren(...data.rows.map(line=>{ const li=document.createElement('li'); li.textContent=line; return li; }));
      count.textContent=data.quantity; warning.textContent=data.issues.join(' '); byId('guide-check').textContent=data.hints.join(' ');
      copy.disabled=!!data.issues.length||!data.rows.length;
      status.textContent=''; fallback.value=''; fallback.hidden=true;
    }
    return data;
  }
  copy.addEventListener('click', async () => {
    const data = paint(), ticket = version;
    if (copy.disabled) return;
    try {
      await navigator.clipboard.writeText(data.text);
      if (version === ticket) status.textContent='Условия скопированы.';
    } catch {
      if (version !== ticket) return;
      fallback.value=data.text; fallback.hidden=false; fallback.focus(); fallback.select();
      status.textContent='Выделили текст. Скопируйте его вручную.';
    }
  });
  form.addEventListener('input',paint); form.addEventListener('change',paint);
  panel.addEventListener('toggle',paint);
  // Preview and demo can suggest rules programmatically, without native input events.
  const observer = new MutationObserver(paint);
  for (const id of ['current-rules','mode-label']) observer.observe(byId(id),{childList:true,subtree:true,characterData:true});
  observer.observe(byId('setup'),{attributes:true,attributeFilter:['hidden']});
  panel.hidden=false; paint();
})();
