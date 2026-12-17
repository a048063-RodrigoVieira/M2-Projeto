# Evidência automática — semana 1

Execução: quinta-feira, 17 de dezembro de 2026 às 19:18:31 (Europe/Lisbon).

Ambiente: Node.js v25.3.0, win32/x64. Resultado: **PASSOU**. Testes aprovados: **10**. Falhas: **0**.

Comando de reprodução: `npm run test:record`. Saída integral: [resultados.tap](resultados.tap). Identificação SHA-256 dos ficheiros ensaiados: [manifesto.json](manifesto.json).

| Teste | Situação | Resultado esperado e verificado pelas asserções | Estado |
| --- | --- | --- | --- |
| T01 · Normal | Percurso completo | Mesmo veredicto nos três clientes; 1 voto pela acusação, 0 pela defesa. | PASSOU |
| T02 · Concorrência | Dois votos simultâneos da mesma sessão | Um HTTP 200, um HTTP 409 e apenas um voto guardado. | PASSOU |
| T03 · Permissões | Ação com papel incorreto e transição prematura | Pedidos rejeitados por HTTP 403 ou 409. | PASSOU |
| T04 · Limite | Voto tardio e entrada após início | HTTP 409; a contagem final mantém-se. | PASSOU |
| T05 · Limite | Um voto para cada lado | Resultado tie, com dois votos. | PASSOU |
| T06 · Acesso | Sem sessão e leitura por outro participante | HTTP 401 sem sessão; snapshots não expõem tokens nem votos individuais alheios. | PASSOU |
| T07 · Validação | Nome vazio, repetido, sala inexistente e voto inválido | HTTP 400/409/404; sem encerramento antes do primeiro voto. | PASSOU |
| T08 · Limite | Início com duas pessoas | HTTP 409; julgamento não iniciado. | PASSOU |
| T09 · Recuperação | Reinício do servidor com a mesma base SQLite | Mesmo código de sala, identidade e participante recuperados. | PASSOU |
| T10 · HTTP | Origem externa, JSON inválido e corpo excessivo | HTTP 403/400/413; página inicial e política de conteúdo verificadas. | PASSOU |

## Limites

São testes de integração HTTP reais com SQLite, em loopback, executados num só computador. O T09 verifica persistência de uma sala em preparação após reinício, não uma falha de rede do navegador nem recuperação de todos os estados. As capturas e o registo manual complementam a verificação da interface. A duração no TAP é tempo de teste, não uma medição comparativa de latência. WebSockets, ensaios de carga e comparação de tráfego continuam por implementar. A prevenção de duplicação é por identidade de sessão, não por pessoa real.
