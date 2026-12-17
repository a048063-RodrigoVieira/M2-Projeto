# Arquitetura da primeira versão

Área de TAC: **Redes**, através da comunicação cliente-servidor, sincronização por polling HTTP e tratamento do estado partilhado.

```mermaid
flowchart LR
    A[Navegador: acusação] -->|GET de estado a cada segundo / POST de ações| H[Servidor HTTP: server.js]
    D[Navegador: defesa] -->|GET / POST| H
    J[Navegador: júri] -->|GET / POST| H
    H --> R[Regras e permissões: src/rooms.js]
    R --> S[Persistência: src/store.js]
    S --> DB[(SQLite: rooms)]
    R -->|Snapshot filtrado por participante| H
    H --> A
    H --> D
    H --> J
```

## Dados e autenticação da sessão

Cada sala é um documento JSON numa linha da tabela SQLite `rooms`. Contém código, revisão, participantes, fase, caso, defesa, votos e resultado. O servidor gera identificadores e tokens aleatórios. O navegador recebe só o token da sua própria sessão e envia-o no cabeçalho `Authorization: Bearer …`.

O token fica em `sessionStorage`: cada separador novo pode representar um participante diferente. Uma recarga mantém a identidade; fechar o separador, limpar o armazenamento ou escolher «Sair neste separador» perde essa identidade. Não existem contas nem recuperação de tokens nesta versão.

O snapshot público inclui nome, identificador e papel dos participantes; o membro recebe também o seu próprio estado de voto. Nunca inclui tokens nem o mapa de votos dos outros. Apenas as contagens agregadas são reveladas ao encerrar. A reserva dos votos não abrange o servidor, que os guarda para evitar duplicações.

## Estados e permissões

```mermaid
stateDiagram-v2
    [*] --> lobby: criação da sala
    lobby --> defense: acusação apresenta caso e escolhe defesa
    defense --> ready: defesa responde
    ready --> voting: acusação abre votação
    voting --> voting: júri regista voto
    voting --> closed: acusação encerra com pelo menos um voto
```

- Entradas apenas em `lobby`, até 20 participantes, com nomes distintos na mesma sala.
- Pelo menos três participantes para iniciar: acusação, defesa e um jurado.
- A pessoa que cria a sala é a acusação e controla a abertura e o encerramento.
- Só a defesa escolhida pode responder e só o júri pode votar.
- Um voto definitivo por sessão; votos repetidos ou fora da fase são rejeitados pelo servidor.
- O encerramento pode ocorrer antes de todos votarem, mas exige pelo menos um voto. A interface avisa quando faltam votos e o resultado mostra quantos votaram.
- Vence o lado com mais votos; um empate não aprova a consequência simbólica.

## Polling e persistência

O cliente consulta o estado a cada 1000 ms, sem sobrepor consultas e com timeout de 7 segundos. Uma revisão crescente evita aplicar respostas antigas e reconstruir a interface quando nada mudou. Os rascunhos dos formulários são preservados quando a sala muda. Uma falha de consulta mostra o estado de desconexão e a próxima consulta volta a tentar.

Leitura, validação e escrita de cada transição não têm `await`: executam-se num único processo Node.js. Este é o pressuposto que serializa duas tentativas concorrentes de voto na primeira versão. Não se afirma que o mecanismo funcione sem alterações com vários servidores/processos a escrever simultaneamente.

O SQLite conserva os dados após reinício. O ficheiro fica em `data/`, excluído do Git. O servidor não regista tokens na saída da consola.

## Decisão provisória

Implementou-se polling para obter primeiro um percurso verificável. WebSockets e a comparação experimental de atraso e tráfego são trabalho posterior. Não existem ainda resultados que demonstrem superioridade de uma abordagem.
