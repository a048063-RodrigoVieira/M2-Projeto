const app = document.querySelector('#app');
const notice = document.querySelector('#notice');
const labels = { acusacao: 'Acusação', defesa: 'Defesa', juri: 'Júri' };
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let session;
try { session = JSON.parse(sessionStorage.getItem('tribunal-session')); } catch { session = null; }
let room = null;
let polling = false;
let busy = false;
let noticeTimer;
function message(value) {
  clearTimeout(noticeTimer);
  notice.textContent = value;
  notice.hidden = !value;
  if (value) noticeTimer = setTimeout(() => { notice.hidden = true; }, 6500);
}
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
const gavel = `<svg class="gavel" aria-hidden="true" viewBox="0 0 32 32" fill="currentColor">
  <g transform="rotate(-45 16 13)"><rect x="9" y="6" width="12" height="13" rx="1"/><rect x="5" y="5" width="3" height="15" rx="1"/><rect x="22" y="5" width="3" height="15" rx="1"/><rect x="13" y="18" width="4" height="17" rx="2"/></g>
  <rect x="1" y="27" width="15" height="3" rx="1"/><rect x="3" y="24" width="11" height="3" rx="1"/>
</svg>`;

function showRoomCode(code) {
  const number = document.querySelector('#room-number');
  number.hidden = !code;
  number.textContent = code ? `Sala ${code}` : '';
  document.querySelector('.edition').hidden = Boolean(code);
}

function home() {
  showRoomCode();
  app.innerHTML = `<section class="home-layout"><div class="intro"><p class="eyebrow">TRIBUNAL EM SESSÃO</p><h1>Porque há coisas que não podem ficar impunes.</h1><p class="lead">Aquele amigo que nunca paga? Que demora três horas a responder? Que diz que está a chegar e ainda nem saiu de casa?</p><div class="principles"><span>Salas privadas</span><span>Votos reservados</span><span>Sem dramas a sério</span></div><div class="how"><h2>Está na hora de fazer justiça.</h2><p>Cria uma sala e junta a malta. Tu acusas, outra pessoa defende-se e o resto do grupo decide.</p></div></div><div class="entry-stack"><section class="card entry-card"><p class="eyebrow">TENS UMA QUEIXA?</p><h2>Leva o caso a tribunal.</h2><p>Tu contas a história e mandas no martelo.</p><form id="create"><label for="create-name">O teu nome</label><input id="create-name" name="name" maxlength="40" placeholder="Ex.: Rodrigo" autocomplete="given-name" required><button class="primary" type="submit">${gavel} Criar tribunal</button></form></section><section class="card entry-card"><p class="eyebrow">JÁ TENS CONVITE?</p><h2>A malta espera por ti.</h2><form id="join"><label for="join-name">O teu nome</label><input id="join-name" name="name" maxlength="40" placeholder="Ex.: Ana" required><label for="join-code">Código da sala</label><input id="join-code" class="code-input" name="code" maxlength="6" minlength="6" placeholder="ABC234" autocapitalize="characters" spellcheck="false" required><button class="secondary" type="submit">Entrar na sala</button></form></section></div></section>`;
  const code = new URLSearchParams(location.search).get('sala');
  if (code) document.querySelector('#join-code').value = code.toUpperCase();
}
function participants(r) {
  return `<aside class="card people"><h2>Os Envolvidos <span class="count">${r.participants.length}</span></h2><ul>${r.participants.map(p => `<li><span class="avatar">${escape(p.name[0].toUpperCase())}</span><div><strong>${escape(p.name)}${p.id === r.me.id ? ' <small>(tu)</small>' : ''}</strong><span data-role-id="${p.id}">${labels[p.role]}</span></div></li>`).join('')}</ul>${r.phase === 'lobby' ? '<p class="small">Quem tem o código pode entrar. Partilha-o só com a malta do grupo.</p>' : ''}</aside>`;
}
function stamp(r) {
  const states = {
    lobby: ['red', 'Em aberto'],
    defense: ['orange', 'Em julgamento'],
    ready: ['orange', 'Em julgamento'],
    voting: ['blue', 'Em votação'],
    guilty: ['red', 'Culpado'],
    innocent: ['green', 'Inocente'],
    tie: ['yellow', 'Empate']
  };
  const [color, text] = states[r.phase === 'closed' ? r.result.outcome : r.phase];
  return `<span class="stamp ${color}">${text}</span>`;
}

function progress(r) {
  const phases = ['lobby', 'defense', 'ready', 'voting', 'closed'];
  const phaseNames = ['Preparação', 'Defesa', 'Argumentos', 'Votação', 'Veredicto'];
  return `<ol class="steps" aria-label="Fases do julgamento">${phases.map((p, i) => `<li class="${i <= phases.indexOf(r.phase) ? 'active' : ''}" ${p === r.phase ? 'aria-current="step"' : ''}>${phaseNames[i]}</li>`).join('')}</ol>`;
}

function stage(r) {
  const host = r.me.id === r.hostId;
  let content;
  if (r.phase === 'lobby') {
    content = host ? `<h2>Quem é que fez asneira?</h2><p class="muted">Junta pelo menos dois amigos, escolhe o acusado e deixa o resto da malta decidir!</p><form id="case"><label for="case-title">Qual foi o crime desta vez?</label><input id="case-title" name="title" maxlength="100" placeholder="Ex.: O lendário «estou a caminho»…" required><label for="case-description">Conta lá o que se passou</label><textarea id="case-description" name="description" maxlength="2000" placeholder="Queremos saber tudo, sem esconder nada…" required></textarea><label for="case-consequence">Qual é o castigo?</label><input id="case-consequence" name="consequence" maxlength="300" placeholder="Ex.: Pagar uma rodada à malta." required><label for="case-defendant">Quem vai sentar-se no banco dos réus?</label><select id="case-defendant" name="defendantId" required><option value="">Escolhe a vítima…</option>${r.participants.filter(p => p.id !== r.hostId).map(p => `<option value="${p.id}">${escape(p.name)}</option>`).join('')}</select><p class="small">${r.participants.length < 3 ? 'Ainda falta malta. Precisam de ser pelo menos três para começar.' : 'Já podem começar! Quando levares o caso a tribunal, a sala fecha a novas entradas.'}</p><button class="primary" type="submit" ${r.participants.length < 3 ? 'disabled' : ''}>${gavel} Levar a tribunal</button></form>` : `<p class="eyebrow">SALA DE ESPERA</p><h2>O julgamento está quase a começar.</h2><div class="empty-state"><span aria-hidden="true">⚖</span><h3>Já tens lugar reservado.</h3><p>Estão a preparar a acusação. Será que vais para o júri ou para o banco dos réus?</p></div>`;
  } else {
    const argumentsHtml = `<div class="argument"><span class="tag">ACUSAÇÃO</span><h2>${escape(r.case.title)}</h2><p class="prose">${escape(r.case.description)}</p><p class="consequence"><strong>Castigo proposto:</strong> ${escape(r.case.consequence)}</p></div>${r.defense ? `<div class="argument defense"><span class="tag">DEFESA</span><p class="prose">${escape(r.defense)}</p></div>` : ''}`;
    let action;
    if (r.phase === 'defense') action = r.me.role === 'defesa' ? `<form id="defense"><h3>Agora é contigo!</h3><label for="defense-text">Como é que explicas isto?</label><textarea id="defense-text" name="defense" maxlength="2000" placeholder="Conta a tua versão. A malta está a ouvir…" required></textarea><button type="submit" class="primary">Tenho uma explicação!</button></form>` : '<div class="status-panel"><h3>Vamos lá ouvir a desculpa…</h3><p>Assim que a defesa responder, podes ler a história toda aqui.</p></div>';
    if (r.phase === 'ready') action = `<div class="status-panel"><h3>Já ouvimos os dois lados.</h3><p>Agora é a vez do júri. No fim, só se vê a contagem dos votos.</p>${host ? '<form id="open-voting"><button type="submit" class="primary">Que a malta decida!</button></form>' : '<p>Só falta a acusação abrir a votação.</p>'}</div>`;
    if (r.phase === 'voting') {
      const vote = r.me.role === 'juri' ? r.me.hasVoted ? '<div class="confirmed"><strong>Voto confirmado!</strong><p>Fica por aqui para veres o resultado.</p></div>' : '<form id="vote"><h3>Então, qual é o teu veredicto?</h3><label class="vote-option"><input id="vote-guilty" type="radio" name="choice" value="guilty" required><span>Culpado</span></label><label class="vote-option"><input id="vote-innocent" type="radio" name="choice" value="innocent" required><span>Inocente</span></label><p class="small">Pensa bem, só podes votar uma vez. Só tu vês a tua escolha.</p><button type="submit" class="primary">Confirmar o meu voto</button></form>' : '<p>Já deste a tua versão. Agora só o júri pode votar.</p>';
      action = `<div class="status-panel"><div class="voting-heading"><h3>O júri está a pensar… ou a fingir.</h3><span class="vote-count">${r.voting.received} / ${r.voting.eligible} votos</span></div>${vote}${host ? `<form id="close-voting"><p class="small">Quando bateres o martelo, a votação acaba. ${r.voting.received < r.voting.eligible ? 'Ainda há quem não tenha votado.' : 'Já votou toda a gente!'}</p><button type="submit" class="secondary" ${r.voting.received === 0 ? 'disabled' : ''}>${gavel} Bater o martelo</button></form>` : ''}</div>`;
    }
    if (r.phase === 'closed') {
      const verdict = { guilty: 'CULPADO! Não tens salvação 😂', innocent: 'INOCENTE! Safaste-te desta vez.', tie: 'EMPATE! Ninguém se entende. Como sempre.' }[r.result.outcome];
      action = `<section class="verdict"><p class="eyebrow">HORA DO VEREDICTO</p><h2>${verdict}</h2><p>${r.result.outcome === 'tie' ? 'O júri ficou dividido. O castigo fica em suspenso.' : r.result.outcome === 'guilty' ? `O castigo é este: ${escape(r.case.consequence)}.` : 'Desta vez não há castigo!'}</p><div class="results"><div><strong>${r.result.guilty}</strong><span>Pela acusação</span></div><div><strong>${r.result.innocent}</strong><span>Pela defesa</span></div></div><p class="small">${r.result.total} de ${r.result.eligible} membros do júri votaram. Julgamento encerrado.</p></section>`;
    }
    content = argumentsHtml + action;
  }
  return `<section class="card stage">
    <div class="folder-tab">Processo nº ${r.code}</div>
    <div class="seal" role="status">${stamp(r)}</div>
    ${content}</section>`;
}
function update(next) {
  if (room && next.revision <= room.revision) return;
  const drafts = new Map([...app.querySelectorAll('input,textarea,select')].filter(e => e.id).map(e => [e.id, { value: e.value, checked: e.checked }]));
  const focused = document.activeElement?.id;
  const selection = document.activeElement?.selectionStart;
  room = next;
  showRoomCode(room.code);
  app.innerHTML = `<div class="room-grid">
    ${stage(room)}
    <div class="sidebar">
      ${participants(room)}
      <div class="tools">
        ${room.phase === 'lobby' ? '<button type="button" class="secondary" data-action="copy">Copiar convite</button>' : ''}
        ${progress(room)}
        <div class="session-meta">
          <span id="connection">Ligação ativa</span>
          <button type="button" class="text-button" data-action="leave">Sair neste separador</button>
        </div>
      </div>
    </div>
  </div>`;
  for (const [id, draft] of drafts) { const field = document.getElementById(id); if (field) { field.value = draft.value; if (field.type === 'radio') field.checked = draft.checked; } }
  const defendant = document.querySelector('#case-defendant');
  if (defendant) {
    const previewRoles = () => {
      for (const badge of app.querySelectorAll('[data-role-id]')) {
        const id = badge.dataset.roleId;
        if (id !== room.hostId) badge.textContent = id === defendant.value ? labels.defesa : labels.juri;
      }
    };
    defendant.addEventListener('change', previewRoles);
    previewRoles();
  }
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
    try { await navigator.clipboard.writeText(`${location.origin}/?sala=${room.code}`); message('Convite copiado! Agora manda-o à malta.'); }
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
    if (label) { label.textContent = 'Ligação ativa'; label.classList.remove('offline'); }
  } catch (error) {
    if (error.status === 401 || error.status === 404) {
      sessionStorage.removeItem('tribunal-session'); session = null; room = null; home(); message(error.message);
    } else {
      if (!room) app.innerHTML = '<section class="card"><h1>A restabelecer a ligação…</h1><p>Guardámos o teu lugar. Já estamos a tentar outra vez.</p></section>';
      const label = document.querySelector('#connection');
      if (label) { label.textContent = 'Sem ligação · a tentar restabelecer a sessão'; label.classList.add('offline'); }
    }
  } finally { polling = false; }
}
if (session?.code && session?.token) { app.innerHTML = '<p>A recuperar a sessão…</p>'; refresh(); } else { session = null; home(); }
setInterval(refresh, 1000);
