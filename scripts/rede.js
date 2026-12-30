import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import assert from 'node:assert/strict';

let revision = 0;
const state = () => JSON.stringify({ revision, sala: 'DEMO01', dados: 'x'.repeat(500) });
const server = http.createServer((req, res) => res.end(state()));
const wss = new WebSocketServer({server});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const host = '127.0.0.1:' + server.address().port;
const client = new WebSocket('ws://' + host);
await once(client, 'open');
const peer = [...wss.clients][0];
const changes = [];
function meter() {
  const delays = [];
  let bytes = 0, messages = 0, last = 0;
  return {
    receive(data) {
      bytes += Buffer.byteLength(data);
      messages++;
      const id = JSON.parse(data).revision;
      if (id > last) {
        assert.equal(id, last + 1);
        delays.push(+(performance.now() - changes[id - 1]).toFixed(3));
        last = id;
      }
    },
    result() {
      assert.equal(last, 8);
      return { messages, bytes, delays, meanMs: +(delays.reduce((a,b)=>a+b)/last).toFixed(2) };
    }
  };
}
const poll = meter(), push = meter();
client.on('message', push.receive);
const start = performance.now();
const at = ms => wait(Math.max(0, start + ms - performance.now()));
try {
  for (const ms of [110, 1780, 3320, 4560, 6120, 7890, 9440, 11660]) {
    at(ms).then(() => {
      revision++;
      changes.push(performance.now());
      peer.send(state());
    });
  }
  for (let i=0; i<=13; i++) {
    await at(i*1000);
    poll.receive(await (await fetch('http://' + host)).text());
  }
  console.log(JSON.stringify({ date:new Date(), node:process.version, platform:process.platform,
    changesMs:changes.map(t=>Math.round(t-start)), http:poll.result(), ws:push.result() }, null, 2));
} finally {
  client.close();
  wss.close();
  server.close();
}