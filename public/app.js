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
  return `<section class="card stage"><p class="eyebrow">ANTES DE BATER O MARTELO</p><h2>À espera dos intervenientes.</h2><p>Precisamos de pelo menos três pessoas: acusação, defesa e um membro do júri.</p><div class="empty-state"><span aria-hidden="true">⚖</span><h3>A sala está aberta.</h3><p>Partilha o código <strong>${r.code}</strong> para os amigos entrarem.</p></div></section>`;
}
function update(next) {
  if (room && next.revision <= room.revision) return;
  const drafts = new Map([...app.querySelectorAll('input,textarea,select')].map(e => [e.id, e.value]));
  room = next;
  app.innerHTML = `<div class="room-heading"><div><p class="eyebrow">TRIBUNAL EM SESSÃO</p><h1>A sala dos pequenos dramas.</h1><p>O teu papel: <strong>${labels[room.me.role]}</strong></p></div><div class="room-code"><span>CÓDIGO DA SALA</span><strong>${room.code}</strong><button type="button" class="text-button" data-action="copy">Copiar convite</button></div></div><div class="session-meta"><span id="connection">Ligação ativa · atualização a cada segundo</span><button type="button" class="text-button" data-action="leave">Sair neste separador</button></div><div class="room-grid">${stage(room)}${participants(room)}</div>`;
  for (const [id, value] of drafts) { const field = document.getElementById(id); if (field) field.value = value; }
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
