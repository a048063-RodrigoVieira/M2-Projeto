import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApplication } from '../server.js';

async function start(databasePath = ':memory:') {
  const app = createApplication({ databasePath });
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  return { app, url: `http://127.0.0.1:${app.server.address().port}` };
}
async function fixture(t, jurors = 1) {
  const { app, url } = await start();
  t.after(() => app.close());
  async function call(path, body, token, expected = 200) {
    const res = await fetch(url + path, { method: body === undefined ? 'GET' : 'POST', headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await res.json();
    assert.equal(res.status, expected, JSON.stringify(data));
    return data;
  }
  const host = await call('/api/rooms', { name: 'Rodrigo' }, null, 201);
  const path = `/api/rooms/${host.room.code}`;
  const defense = await call(path + '/join', { name: 'Miguel' }, null, 201);
  const jury = [];
  for (let i = 0; i < jurors; i++) jury.push(await call(path + '/join', { name: `Júri ${i + 1}` }, null, 201));
  const accusation = { title: 'O jantar cancelado', description: 'O Miguel cancelou o jantar cinco minutos antes.', consequence: 'Pagar a sobremesa no próximo jantar', defendantId: defense.room.me.id };
  async function open() {
    await call(path + '/case', accusation, host.token);
    await call(path + '/defense', { defense: 'Tive um imprevisto e avisei assim que pude.' }, defense.token);
    return call(path + '/open-voting', {}, host.token);
  }
  return { app, url, host, defense, jury, path, call, open, accusation };
}

test('T01 - percurso completo: sala, acusação, defesa, voto e veredicto comum', async t => {
  const f = await fixture(t);
  const initial = await f.call(f.path, undefined, f.host.token);
  assert.equal(initial.room.participants.length, 3);
  assert.equal(initial.room.phase, 'lobby');
  await f.open();
  const vote = await f.call(f.path + '/vote', { choice: 'guilty' }, f.jury[0].token);
  assert.equal(vote.room.me.hasVoted, true);
  const closed = await f.call(f.path + '/close-voting', {}, f.host.token);
  assert.equal(closed.room.phase, 'closed');
  assert.deepEqual(closed.room.result, { guilty: 1, innocent: 0, total: 1, eligible: 1, outcome: 'guilty' });
  for (const member of [f.defense, ...f.jury]) {
    const state = await f.call(f.path, undefined, member.token);
    assert.deepEqual(state.room.result, closed.room.result);
  }
});

test('T02 - dois votos simultâneos do mesmo participante contam apenas uma vez', async t => {
  const f = await fixture(t);
  await f.open();
  const send = choice => fetch(f.url + f.path + '/vote', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${f.jury[0].token}` }, body: JSON.stringify({ choice }) });
  const responses = await Promise.all([send('guilty'), send('innocent')]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
  await Promise.all(responses.map(r => r.json()));
  const state = await f.call(f.path, undefined, f.host.token);
  assert.equal(state.room.voting.received, 1);
});

test('T03 - o servidor rejeita ações de participantes sem o papel necessário', async t => {
  const f = await fixture(t);
  await f.call(f.path + '/case', f.accusation, f.jury[0].token, 403);
  await f.call(f.path + '/case', f.accusation, f.host.token);
  await f.call(f.path + '/defense', { defense: 'Resposta indevida' }, f.jury[0].token, 403);
  await f.call(f.path + '/open-voting', {}, f.host.token, 409);
  await f.call(f.path + '/defense', { defense: 'Resposta válida' }, f.defense.token);
  await f.call(f.path + '/open-voting', {}, f.host.token);
  await f.call(f.path + '/vote', { choice: 'guilty' }, f.host.token, 403);
  await f.call(f.path + '/close-voting', {}, f.jury[0].token, 403);
});

test('T04 - votos tardios e entradas depois do início são rejeitados', async t => {
  const f = await fixture(t, 2);
  await f.open();
  await f.call(f.path + '/join', { name: 'Entrada tardia' }, null, 409);
  await f.call(f.path + '/vote', { choice: 'guilty' }, f.jury[0].token);
  await f.call(f.path + '/close-voting', {}, f.host.token);
  await f.call(f.path + '/vote', { choice: 'innocent' }, f.jury[1].token, 409);
  const state = await f.call(f.path, undefined, f.host.token);
  assert.equal(state.room.result.total, 1);
});

test('T05 - empate é apresentado como ausência de decisão', async t => {
  const f = await fixture(t, 2);
  await f.open();
  await f.call(f.path + '/vote', { choice: 'guilty' }, f.jury[0].token);
  await f.call(f.path + '/vote', { choice: 'innocent' }, f.jury[1].token);
  const state = await f.call(f.path + '/close-voting', {}, f.host.token);
  assert.equal(state.room.result.outcome, 'tie');
  assert.equal(state.room.result.total, 2);
});

test('T06 - sem sessão não há acesso e os snapshots não expõem tokens nem votos alheios', async t => {
  const f = await fixture(t, 2);
  await f.call(f.path, undefined, null, 401);
  await f.call(f.path, undefined, 'token-invalido', 401);
  await f.open();
  await f.call(f.path + '/vote', { choice: 'guilty' }, f.jury[0].token);
  const state = await f.call(f.path, undefined, f.jury[1].token);
  assert.equal(state.room.me.vote, null);
  assert.equal(state.room.result, null);
  assert.equal(Object.hasOwn(state.room, 'votes'), false);
  for (const p of state.room.participants) {
    assert.deepEqual(Object.keys(p).sort(), ['id', 'name', 'role']);
    assert.equal(Object.hasOwn(p, 'hasVoted'), false);
  }
  for (const member of [f.host, f.defense, ...f.jury]) assert.equal(JSON.stringify(state).includes(member.token), false);
});

test('T07 - validação de nomes, salas e escolhas de voto', async t => {
  const f = await fixture(t);
  await f.call('/api/rooms', { name: '   ' }, null, 400);
  await f.call(f.path + '/join', { name: 'rodrigo' }, null, 409);
  await f.call('/api/rooms/AAAAAA', undefined, f.host.token, 404);
  await f.open();
  await f.call(f.path + '/vote', { choice: 'outra' }, f.jury[0].token, 400);
  await f.call(f.path + '/close-voting', {}, f.host.token, 409);
});

test('T08 - sala com menos de três pessoas não inicia o julgamento', async t => {
  const { call } = await fixture(t);
  const host = await call('/api/rooms', { name: 'Acusação' }, null, 201);
  const path = `/api/rooms/${host.room.code}`;
  const defense = await call(path + '/join', { name: 'Defesa' }, null, 201);
  await call(path + '/case', { title: 'Caso', description: 'Descrição', consequence: 'Sobremesa', defendantId: defense.room.me.id }, host.token, 409);
});

test('T09 - sessão e dados são recuperados após reinício do servidor com o mesmo SQLite', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'tribunal-test-'));
  const database = join(directory, 'test.sqlite');
  let running;
  try {
    running = await start(database);
    const create = await fetch(running.url + '/api/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Sessão persistente' }) });
    assert.equal(create.status, 201);
    const host = await create.json();
    await running.app.close();
    running = null;
    running = await start(database);
    const res = await fetch(running.url + `/api/rooms/${host.room.code}`, { headers: { Authorization: `Bearer ${host.token}` } });
    assert.equal(res.status, 200);
    const recovered = await res.json();
    assert.equal(recovered.room.me.id, host.room.me.id);
    assert.equal(recovered.room.code, host.room.code);
    assert.equal(recovered.room.participants.length, 1);
  } finally {
    if (running) await running.app.close();
    for (const file of [database, database + '-wal', database + '-shm']) await rm(file, { force: true });
    await rmdir(directory);
  }
});

test('T10 - origem externa e pedidos JSON inválidos são rejeitados', async t => {
  const f = await fixture(t);
  const send = (body, extra = {}) => fetch(f.url + '/api/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json', ...extra }, body });
  const external = await send('{"name":"Teste"}', { Origin: 'https://exemplo.invalid' });
  assert.equal(external.status, 403); await external.json();
  const malformed = await send('{');
  assert.equal(malformed.status, 400); await malformed.json();
  const large = await send(JSON.stringify({ name: 'x'.repeat(17000) }));
  assert.equal(large.status, 413); await large.json();
  const home = await fetch(f.url);
  assert.equal(home.status, 200);
  assert.ok(home.headers.get('content-security-policy').includes("script-src 'self'"));
  assert.ok((await home.text()).includes('lang="pt-PT"'));
});
