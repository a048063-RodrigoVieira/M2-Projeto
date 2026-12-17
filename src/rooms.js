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
    me: { id: me.id, role: roleOf(room, me.id) }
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
    const match = /^\/api\/rooms\/([A-Z2-9]{6})(?:\/(join))?$/.exec(path);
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
    throw new HttpError(404, 'Recurso não encontrado.');
  };
}
