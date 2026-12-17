'use strict';

/* ---------- Вкладка «Чат» ---------- */
function renderChatTab(root, d) {
  root.appendChild(el('<p class="hint">Тьютор знает ваш план и прогресс по этой дисциплине. История сохраняется.</p>'));

  if (pendingChatContext && pendingChatContext.discId === d.id) {
    root.appendChild(el(`<div class="chat-context-note"><span class="icon" data-icon="target"></span>Контекст: этап «${escapeHtml(pendingChatContext.itemTitle)}»</div>`));
  }

  const mem = chatMemoryChat(d, 'chat', { save: () => saveDiscipline(d) });
  const toolbar = el('<div class="chat-toolbar"></div>');
  if (mem.messages.length > CHAT_KEEP_RECENT) {
    toolbar.appendChild(chatMemoryToolbarButton(mem, () => renderDiscipline()));
  }
  if (toolbar.childNodes.length) root.appendChild(toolbar);

  const box = el('<div class="chat-messages"></div>');
  const addMsg = (text, who) => {
    const m = el(`<div class="msg ${who}${who === 'ai' ? ' markdown' : ''}"></div>`);
    if (who === 'ai') m.innerHTML = md(text);
    else m.textContent = text;
    box.appendChild(m);
    box.scrollTop = box.scrollHeight;
    return m;
  };
  const summaryEl = chatSummaryBanner(mem);
  if (summaryEl) box.appendChild(summaryEl);
  for (const m of chatMemoryVisibleMessages(mem)) addMsg(m.content, m.role === 'user' ? 'user' : 'ai');
  if (!mem.messages.length) addMsg('Привет! Я ваш тьютор по дисциплине «' + d.name + '». Спрашивайте что угодно по теме.', 'ai');

  const row = el(`<div class="chat-input-row">
    <input id="chat-input" type="text" placeholder="Ваш вопрос..." data-chat-input>
    <button id="chat-send" class="btn primary" data-chat-send><span class="icon" data-icon="send"></span>Отправить</button>
  </div>`);
  root.appendChild(box);
  const budgetBanner = chatBudgetBanner();
  if (budgetBanner) root.appendChild(budgetBanner);
  root.appendChild(row);

  const input = row.querySelector('#chat-input');
  const ctx = (pendingChatContext && pendingChatContext.discId === d.id) ? pendingChatContext : null;
  if (ctx) input.placeholder = `Вопрос по этапу «${ctx.itemTitle}»...`;

  async function send() {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    addMsg(text, 'user');
    d.chat.push({ role: 'user', content: text });
    saveDiscipline(d);
    bumpCounter('messages');
    const thinking = addMsg('Думаю...', 'ai');
    try {
      let sys = `Ты — дружелюбный AI-тьютор по дисциплине «${d.name}». Объясняй понятно и по делу, на русском.`;
      if (d.plan) {
        const done = d.plan.items.filter(i => i.status === 'done');
        const overdue = d.plan.items.filter(i => i.status !== 'done' && Date.now() > i.dueDate);
        sys += `\nЦель ученика: «${d.plan.goal}», дедлайн ${fmtDate(d.plan.deadline)}. Закрыто ${done.length} из ${d.plan.items.length} этапов.`;
        if (overdue.length) sys += ` Просроченные темы: ${overdue.map(i => '«' + i.title + '»').join(', ')}. Мягко, но настойчиво напомни о них.`;
      }
      if (ctx) sys += `\nУченик спрашивает в контексте этапа «${ctx.itemTitle}».`;
      const { promptMessages } = await chatMemoryPrepare(mem);
      const reply = await callAI([
        { role: 'system', content: sys },
        ...promptMessages
      ], { role: 'chat', onChunk: partial => {
        thinking.innerHTML = md(partial);
        box.scrollTop = box.scrollHeight;
      } });
      thinking.innerHTML = md(reply);
      d.chat.push({ role: 'assistant', content: reply });
      chatMemoryTrim(mem, 60);
      saveDiscipline(d);
      chatMemoryWarm(mem);
    } catch (e) {
      thinking.textContent = 'Ошибка: ' + e.message;
    }
    box.scrollTop = box.scrollHeight;
  }
  row.querySelector('#chat-send').addEventListener('click', send);
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) send(); });
  pendingChatContext = null;
}
