import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const folder = resolve(root, 'evidencias/semana-1');
mkdirSync(folder, { recursive: true });
const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'test/http.test.js'], { cwd: root, encoding: 'utf8' });
const output = (run.stdout || '') + (run.stderr ? '\n' + run.stderr.split('\n').map(line => '# ' + line).join('\n') : '');
writeFileSync(resolve(folder, 'resultados.tap'), output);
const files = ['server.js', 'src/store.js', 'src/rooms.js', 'public/app.js', 'public/index.html', 'public/style.css', 'test/http.test.js', 'scripts/record-tests.js', 'package.json'];
const manifest = { recordedAt: new Date().toISOString(), timezone: 'Europe/Lisbon', node: process.version, platform: process.platform, architecture: process.arch, command: 'node --test --test-reporter=tap test/http.test.js', exitCode: run.status, files: Object.fromEntries(files.map(file => [file, createHash('sha256').update(readFileSync(resolve(root, file))).digest('hex')])) };
writeFileSync(resolve(folder, 'manifesto.json'), JSON.stringify(manifest, null, 2) + '\n');
const passed = /^# pass (\d+)/m.exec(output)?.[1] || '0';
const failed = /^# fail (\d+)/m.exec(output)?.[1] || 'desconhecido';
const status = run.status === 0 ? 'PASSOU' : 'FALHOU — consultar o TAP';
const rows = [
  ['T01 · Normal', 'Percurso completo', 'Mesmo veredicto nos três clientes; 1 voto pela acusação, 0 pela defesa.'],
  ['T02 · Concorrência', 'Dois votos simultâneos da mesma sessão', 'Um HTTP 200, um HTTP 409 e apenas um voto guardado.'],
  ['T03 · Permissões', 'Ação com papel incorreto e transição prematura', 'Pedidos rejeitados por HTTP 403 ou 409.'],
  ['T04 · Limite', 'Voto tardio e entrada após início', 'HTTP 409; a contagem final mantém-se.'],
  ['T05 · Limite', 'Um voto para cada lado', 'Resultado tie, com dois votos.'],
  ['T06 · Acesso', 'Sem sessão e leitura por outro participante', 'HTTP 401 sem sessão; snapshots não expõem tokens nem votos individuais alheios.'],
  ['T07 · Validação', 'Nome vazio, repetido, sala inexistente e voto inválido', 'HTTP 400/409/404; sem encerramento antes do primeiro voto.'],
  ['T08 · Limite', 'Início com duas pessoas', 'HTTP 409; julgamento não iniciado.'],
  ['T09 · Recuperação', 'Reinício do servidor com a mesma base SQLite', 'Mesmo código de sala, identidade e participante recuperados.'],
  ['T10 · HTTP', 'Origem externa, JSON inválido e corpo excessivo', 'HTTP 403/400/413; página inicial e política de conteúdo verificadas.']
];
const date = new Intl.DateTimeFormat('pt-PT', { timeZone: 'Europe/Lisbon', dateStyle: 'full', timeStyle: 'medium' }).format(new Date());
writeFileSync(resolve(folder, 'testes.md'), `# Evidência automática — semana 1\n\nExecução: ${date} (Europe/Lisbon).\n\nAmbiente: Node.js ${process.version}, ${process.platform}/${process.arch}. Resultado: **${status}**. Testes aprovados: **${passed}**. Falhas: **${failed}**.\n\nComando de reprodução: \x60npm run test:record\x60. Saída integral: [resultados.tap](resultados.tap). Identificação SHA-256 dos ficheiros ensaiados: [manifesto.json](manifesto.json).\n\n| Teste | Situação | Resultado esperado e verificado pelas asserções | Estado |\n| --- | --- | --- | --- |\n${rows.map(([id, situation, observed]) => `| ${id} | ${situation} | ${observed} | ${status} |`).join('\n')}\n\n## Limites\n\nSão testes de integração HTTP reais com SQLite, em loopback, executados num só computador. O T09 verifica persistência de uma sala em preparação após reinício, não uma falha de rede do navegador nem recuperação de todos os estados. As capturas e o registo manual complementam a verificação da interface. A duração no TAP é tempo de teste, não uma medição comparativa de latência. WebSockets, ensaios de carga e comparação de tráfego continuam por implementar. A prevenção de duplicação é por identidade de sessão, não por pessoa real.\n`);
process.stdout.write(output);
if (run.error) console.error(run.error.message);
process.exitCode = run.status ?? 1;
