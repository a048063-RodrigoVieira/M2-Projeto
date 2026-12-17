import { randomBytes, randomInt, randomUUID } from 'node:crypto';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function requireThat(condition, status, message) {
  if (!condition) throw new HttpError(status, message);
}
export function text(value, label, max) {
  requireThat(typeof value === 'string' && value.trim().length > 0, 400, `${label}: preenche este campo.`);
  requireThat(value.trim().length <= max, 400, `${label}: máximo de ${max} caracteres.`);
  return value.trim();
}
function participant(name) {
  return { id: randomUUID(), name: text(name, 'Nome', 40), token: randomBytes(32).toString('hex') };
}
export function roleOf(room, id) {
  return id === room.hostId ? 'acusacao' : id === room.defendantId ? 'defesa' : 'juri';
}
export function snapshot(room, me) {
  return {
    code: room.code, phase: room.phase, revision: room.revision,
    hostId: room.hostId, createdAt: room.createdAt,
    participants: room.participants.map(p => ({ id: p.id, name: p.name, role: roleOf(room, p.id) })),
    me: { id: me.id, role: roleOf(room, me.id), hasVoted: Object.hasOwn(room.votes, me.id), vote: room.votes[me.id] ?? null },
    case: room.case, defense: room.defense, result: room.result,
    voting: { received: Object.keys(room.votes).length, eligible: room.defendantId ? room.participants.length - 2 : 0 }
  };
}
export function createRoomService(store) {
  return function api({ method, path, body, token }) {
    if (method === 'POST' && path === '/api/rooms') {
      const host = participant(body.name);
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let code;
      do { code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join(''); } while (store.get(code));
      const room = { code, hostId: host.id, defendantId: null, participants: [host], phase: 'lobby', revision: 1, createdAt: new Date().toISOString(), case: null, defense: null, votes: {}, result: null };
      store.create(room);
      return { status: 201, body: { token: host.token, room: snapshot(room, host) } };
    }
    const match = /^\/api\/rooms\/([A-Z2-9]{6})(?:\/(join|case|defense|open-voting|vote|close-voting))?$/.exec(path);
    requireThat(match, 404, 'Recurso não encontrado.');
    const room = store.get(match[1]);
    requireThat(room, 404, 'Sala não encontrada. Confirma o código.');
    if (method === 'POST' && match[2] === 'join') {
      requireThat(room.phase === 'lobby', 409, 'O julgamento já começou. As entradas estão encerradas.');
      requireThat(room.participants.length < 20, 409, 'A sala atingiu o limite de 20 participantes.');
      const member = participant(body.name);
      requireThat(!room.participants.some(p => p.name.toLocaleLowerCase('pt-PT') === member.name.toLocaleLowerCase('pt-PT')), 409, 'Este nome já está na sala. Escolhe outro.');
      room.participants.push(member);
      room.revision++;
      store.save(room);
      return { status: 201, body: { token: member.token, room: snapshot(room, member) } };
    }
    const me = room.participants.find(p => p.token === token);
    requireThat(me, 401, 'Sessão inválida. Entra novamente na sala.');
    if (method === 'GET' && !match[2]) return { status: 200, body: { room: snapshot(room, me) } };
    requireThat(method === 'POST', 404, 'Recurso não encontrado.');
    const action = match[2];
    if (['case', 'open-voting', 'close-voting'].includes(action)) requireThat(me.id === room.hostId, 403, 'Só quem criou a sala pode realizar esta ação.');
    if (action === 'case') {
      requireThat(room.phase === 'lobby', 409, 'O caso já foi apresentado.');
      requireThat(room.participants.length >= 3, 409, 'São necessárias pelo menos três pessoas.');
      requireThat(room.participants.some(p => p.id === body.defendantId && p.id !== room.hostId), 400, 'Escolhe outro participante para a defesa.');
      room.case = { title: text(body.title, 'Título', 100), description: text(body.description, 'Acusação', 2000), consequence: text(body.consequence, 'Consequência simbólica', 300) };
      room.defendantId = body.defendantId;
      room.phase = 'defense';
    } else if (action === 'defense') {
      requireThat(me.id === room.defendantId, 403, 'Só a pessoa escolhida para a defesa pode responder.');
      requireThat(room.phase === 'defense', 409, 'A defesa não está aberta.');
      room.defense = text(body.defense, 'Defesa', 2000);
      room.phase = 'ready';
    } else if (action === 'open-voting') {
      requireThat(room.phase === 'ready', 409, 'A defesa tem de ser apresentada antes da votação.');
      room.phase = 'voting';
    } else if (action === 'vote') {
      requireThat(roleOf(room, me.id) === 'juri', 403, 'Apenas os membros do júri podem votar.');
      requireThat(room.phase === 'voting', 409, 'A votação não está aberta.');
      requireThat(['guilty', 'innocent'].includes(body.choice), 400, 'Escolhe uma das duas opções de voto.');
      requireThat(!Object.hasOwn(room.votes, me.id), 409, 'O teu voto já foi registado.');
      room.votes[me.id] = body.choice;
    } else if (action === 'close-voting') {
      requireThat(room.phase === 'voting', 409, 'A votação não está aberta.');
      const votes = Object.values(room.votes);
      requireThat(votes.length > 0, 409, 'É necessário pelo menos um voto para encerrar.');
      const guilty = votes.filter(v => v === 'guilty').length;
      const innocent = votes.length - guilty;
      room.result = { guilty, innocent, total: votes.length, eligible: room.participants.length - 2, outcome: guilty === innocent ? 'tie' : guilty > innocent ? 'guilty' : 'innocent' };
      room.phase = 'closed';
    } else throw new HttpError(404, 'Recurso não encontrado.');
    room.revision++;
    store.save(room);
    return { status: 200, body: { room: snapshot(room, me) } };
  };
}
