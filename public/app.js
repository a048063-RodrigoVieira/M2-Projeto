const app = document.querySelector('#app');
const notice = document.querySelector('#notice');
const labels = { acusacao: 'Acusação', defesa: 'Defesa', juri: 'Júri' };
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let session;
try { session = JSON.parse(sessionStorage.getItem('tribunal-session')); } catch { session = null; }
let room = null;
let polling = false;
let busy = false;
function message(value) { notice.textContent = value; notice.hidden = !value; }
async function request(path, data) {
  const response = await fetch(path, {
    method: data === undefined ? 'GET' : 'POST',
    headers: { ...(data === undefined ? {} : { 'Content-Type': 'application/json' }), ...(session ? { Authorization: `Bearer ${session.token}` } : {}) },
    body: data === undefined ? undefined : JSON.stringify(data), signal: AbortSignal.timeout(7000)
  });
  const result = await response.json();
  if (!response.ok) { const error = new Error(result.error); error.status = response.status; throw error; }
  return result;
}
function remember(result) {
  session = { code: result.room.code, token: result.token };
  sessionStorage.setItem('tribunal-session', JSON.stringify(session));
  room = null;
  history.replaceState(null, '', '/');
  update(result.room);
}
function home() {
  app.innerHTML = `<section class="home-layout"><div class="intro"><p class="eyebrow">A AUDIÊNCIA É VOSSA</p><h1>Há um caso<br>entre amigos.</h1><p class="lead">O jantar cancelado. A última fatia. A boleia esquecida.<br>Ouve os dois lados e deixa o júri decidir.</p><div class="principles"><span>Salas privadas</span><span>Votos reservados</span><span>Sem dramas a sério</span></div><div class="how"><h2>Da conversa ao veredicto.</h2><p>Cria a sala, apresenta o caso e convida os amigos. Uma pessoa acusa, outra defende-se. As restantes decidem.</p></div></div><div class="entry-stack"><section class="card entry-card"><p class="eyebrow">ABRIR A SESSÃO</p><h2>Leva o caso a tribunal.</h2><p>Quem cria a sala assume a acusação e conduz o julgamento.</p><form id="create"><label for="create-name">O teu nome</label><input id="create-name" name="name" maxlength="40" placeholder="Ex.: Rodrigo" autocomplete="given-name" required><button class="primary" type="submit">Criar tribunal</button></form></section><section class="card entry-card"><p class="eyebrow">JÁ TENS CONVITE?</p><h2>O júri espera por ti.</h2><form id="join"><label for="join-name">O teu nome</label><input id="join-name" name="name" maxlength="40" placeholder="Ex.: Ana" required><label for="join-code">Código da sala</label><input id="join-code" class="code-input" name="code" maxlength="6" minlength="6" placeholder="ABC234" autocapitalize="characters" spellcheck="false" required><button class="secondary" type="submit">Entrar no tribunal</button></form></section></div></section>`;
  const code = new URLSearchParams(location.search).get('sala');
  if (code) document.querySelector('#join-code').value = code.toUpperCase();
}
function participants(r) {
  return `<aside class="card people"><p class="eyebrow">PRESENTES NA SALA</p><h2>Os intervenientes <span class="count">${r.participants.length}</span></h2><ul>${r.participants.map(p => `<li><span class="avatar">${escape(p.name[0].toUpperCase())}</span><div><strong>${escape(p.name)}${p.id === r.me.id ? ' <small>(tu)</small>' : ''}</strong><span>${labels[p.role]}</span></div></li>`).join('')}</ul><p class="small">O código dá acesso à sala. Partilha-o apenas com os participantes.</p></aside>`;
}
function stage(r) {
  const host = r.me.id === r.hostId;
  const phases = ['lobby', 'defense', 'ready', 'voting', 'closed'];
  const phaseNames = ['Preparação', 'Defesa', 'Argumentos', 'Votação', 'Veredicto'];
  const progress = `<ol class="steps" aria-label="Fases do julgamento">${phases.map((p, i) => `<li class="${i <= phases.indexOf(r.phase) ? 'active' : ''}" ${p === r.phase ? 'aria-current="step"' : ''}>${phaseNames[i]}</li>`).join('')}</ol>`;
  let content;
  if (r.phase === 'lobby') {
    content = host ? `<p class="eyebrow">ANTES DE BATER O MARTELO</p><h2>Qual é o caso?</h2><p class="muted">Convida pelo menos duas pessoas. Escolhe quem se vai defender; as restantes formam o júri.</p><form id="case"><label for="case-title">Título do caso</label><input id="case-title" name="title" maxlength="100" placeholder="O jantar cancelado à última hora" required><label for="case-description">O que aconteceu?</label><textarea id="case-description" name="description" maxlength="2000" placeholder="Conta a tua versão dos acontecimentos…" required></textarea><label for="case-consequence">Consequência simbólica proposta</label><input id="case-consequence" name="consequence" maxlength="300" placeholder="Pagar a sobremesa no próximo jantar" required><label for="case-defendant">Quem se vai defender?</label><select id="case-defendant" name="defendantId" required><option value="">Escolher participante</option>${r.participants.filter(p => p.id !== r.hostId).map(p => `<option value="${p.id}">${escape(p.name)}</option>`).join('')}</select><p class="small">${r.participants.length < 3 ? 'Faltam participantes: são necessárias pelo menos três pessoas.' : 'Já há participantes suficientes. Ao apresentar o caso, as entradas ficam encerradas.'}</p><button class="primary" type="submit" ${r.participants.length < 3 ? 'disabled' : ''}>Apresentar acusação</button></form>` : `<p class="eyebrow">SALA DE ESPERA</p><h2>O julgamento está quase a começar.</h2><div class="empty-state"><span aria-hidden="true">⚖</span><h3>Estás no lugar certo.</h3><p>A acusação está a preparar o caso. O teu papel pode passar para defesa quando o caso for apresentado.</p></div>`;
  } else {
    const argumentsHtml = `<div class="argument"><span class="tag">ACUSAÇÃO</span><h2>${escape(r.case.title)}</h2><p class="prose">${escape(r.case.description)}</p><p class="consequence"><strong>Em discussão:</strong> ${escape(r.case.consequence)}</p></div>${r.defense ? `<div class="argument defense"><span class="tag">DEFESA</span><p class="prose">${escape(r.defense)}</p></div>` : ''}`;
    let action;
    if (r.phase === 'defense') action = r.me.role === 'defesa' ? `<form id="defense"><h3>Agora, a tua versão.</h3><label for="defense-text">O que tens a dizer em tua defesa?</label><textarea id="defense-text" name="defense" maxlength="2000" placeholder="O júri está a ouvir…" required></textarea><button type="submit" class="primary">Apresentar defesa</button></form>` : '<div class="status-panel"><h3>A defesa tem a palavra.</h3><p>Assim que a resposta chegar, todos poderão lê-la aqui.</p></div>';
    if (r.phase === 'ready') action = `<div class="status-panel"><h3>Os dois lados foram ouvidos.</h3><p>O júri vai decidir se a acusação tem razão. Os votos só serão apresentados de forma agregada no fim.</p>${host ? '<form id="open-voting"><button type="submit" class="primary">Abrir votação</button></form>' : '<p>Aguarda que a acusação abra a votação.</p>'}</div>`;
    if (r.phase === 'voting') {
      const vote = r.me.role === 'juri' ? r.me.hasVoted ? '<div class="confirmed"><strong>O teu voto foi registado.</strong><p>Aguarda pelo encerramento da votação.</p></div>' : '<form id="vote"><h3>De que lado está a razão?</h3><label class="vote-option"><input id="vote-guilty" type="radio" name="choice" value="guilty" required><span>A acusação tem razão</span></label><label class="vote-option"><input id="vote-innocent" type="radio" name="choice" value="innocent" required><span>A defesa tem razão</span></label><p class="small">O voto é definitivo e fica oculto dos outros participantes.</p><button type="submit" class="primary">Registar o meu voto</button></form>' : '<p>Como fazes parte da acusação ou da defesa, não participas na votação.</p>';
      action = `<div class="status-panel"><div class="voting-heading"><h3>O júri está a decidir.</h3><span class="vote-count">${r.voting.received} / ${r.voting.eligible} votos</span></div>${vote}${host ? `<form id="close-voting"><p class="small">Podes encerrar com os votos recebidos. ${r.voting.received < r.voting.eligible ? 'Ainda há membros do júri por votar.' : 'Todos os membros do júri votaram.'}</p><button type="submit" class="secondary" ${r.voting.received === 0 ? 'disabled' : ''}>Encerrar votação e revelar veredicto</button></form>` : ''}</div>`;
    }
    if (r.phase === 'closed') {
      const verdict = { guilty: 'A acusação convenceu o júri.', innocent: 'A defesa convenceu o júri.', tie: 'O júri ficou dividido.' }[r.result.outcome];
      action = `<section class="verdict"><p class="eyebrow">O JÚRI DECIDIU</p><h2>${verdict}</h2><p>${r.result.outcome === 'tie' ? 'Houve empate. Não há decisão sobre a consequência proposta.' : r.result.outcome === 'guilty' ? `Consequência simbólica aprovada: ${escape(r.case.consequence)}.` : 'A consequência simbólica proposta não foi aprovada.'}</p><div class="results"><div><strong>${r.result.guilty}</strong><span>Pela acusação</span></div><div><strong>${r.result.innocent}</strong><span>Pela defesa</span></div></div><p class="small">${r.result.total} de ${r.result.eligible} membros do júri votaram. Julgamento encerrado.</p></section>`;
    }
    content = argumentsHtml + action;
  }
  return `<section class="card stage">${progress}${content}</section>`;
}
function update(next) {
  if (room && next.revision <= room.revision) return;
  const drafts = new Map([...app.querySelectorAll('input,textarea,select')].filter(e => e.id).map(e => [e.id, { value: e.value, checked: e.checked }]));
  const focused = document.activeElement?.id;
  const selection = document.activeElement?.selectionStart;
  room = next;
  app.innerHTML = `<div class="room-heading"><div><p class="eyebrow">TRIBUNAL EM SESSÃO</p><h1>A sala dos pequenos dramas.</h1><p>O teu papel: <strong>${labels[room.me.role]}</strong></p></div><div class="room-code"><span>CÓDIGO DA SALA</span><strong>${room.code}</strong><button type="button" class="text-button" data-action="copy">Copiar convite</button></div></div><div class="session-meta"><span id="connection">Ligação ativa · atualização a cada segundo</span><button type="button" class="text-button" data-action="leave">Sair neste separador</button></div><div class="room-grid">${stage(room)}${participants(room)}</div>`;
  for (const [id, draft] of drafts) { const field = document.getElementById(id); if (field) { field.value = draft.value; if (field.type === 'radio') field.checked = draft.checked; } }
  const field = focused && document.getElementById(focused);
  if (field) { field.focus({ preventScroll: true }); if (typeof selection === 'number' && ['INPUT', 'TEXTAREA'].includes(field.tagName)) field.setSelectionRange(selection, selection); }
}
app.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  busy = true;
  const form = event.target;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  message('');
  const data = Object.fromEntries(new FormData(form));
  try {
    if (form.id === 'create') remember(await request('/api/rooms', { name: data.name }));
    else if (form.id === 'join') remember(await request(`/api/rooms/${data.code.trim().toUpperCase()}/join`, { name: data.name }));
    else {
      const actions = { case: 'case', defense: 'defense', 'open-voting': 'open-voting', vote: 'vote', 'close-voting': 'close-voting' };
      const result = await request(`/api/rooms/${session.code}/${actions[form.id]}`, data);
      update(result.room);
    }
  } catch (error) { message(error.status ? error.message : 'Sem ligação ao servidor. Verifica a ligação e tenta novamente.'); }
  finally { busy = false; button.disabled = false; }
});
app.addEventListener('click', async event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.dataset.action === 'leave') {
    sessionStorage.removeItem('tribunal-session'); session = null; room = null; message(''); home();
  }
  if (button.dataset.action === 'copy') {
    try { await navigator.clipboard.writeText(`${location.origin}/?sala=${room.code}`); message('Convite copiado. Abre-o noutro separador e entra com outro nome.'); }
    catch { message(`Código da sala: ${room.code}`); }
  }
});
async function refresh() {
  if (!session || polling || busy) return;
  polling = true;
  try {
    const result = await request(`/api/rooms/${session.code}`);
    if (!session || result.room.code !== session.code) return;
    update(result.room);
    const label = document.querySelector('#connection');
    if (label) { label.textContent = 'Ligação ativa · atualização a cada segundo'; label.classList.remove('offline'); }
  } catch (error) {
    if (error.status === 401 || error.status === 404) {
      sessionStorage.removeItem('tribunal-session'); session = null; room = null; home(); message(error.message);
    } else {
      if (!room) app.innerHTML = '<section class="card"><h1>A restabelecer a ligação…</h1><p>A tua sessão foi preservada. Vamos tentar novamente automaticamente.</p></section>';
      const label = document.querySelector('#connection');
      if (label) { label.textContent = 'Sem ligação · a tentar restabelecer a sessão'; label.classList.add('offline'); }
    }
  } finally { polling = false; }
}
if (session?.code && session?.token) { app.innerHTML = '<p>A recuperar a sessão…</p>'; refresh(); } else { session = null; home(); }
setInterval(refresh, 1000);
