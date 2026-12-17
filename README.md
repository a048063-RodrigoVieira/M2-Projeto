# Tribunal dos Amigos

Aplicação web para organizar julgamentos informais entre amigos, desenvolvida no âmbito do projeto M2 de **Tópicos Avançados de Computação**.

**Autor:** Rodrigo Vieira · a048063

**Entrega prevista:** 30 de dezembro de 2026

## Estado do projeto

**Semana 1 implementada:** existe uma aplicação local com criação de salas, entrada por código, acusação, defesa, votação e veredicto, sincronizada por polling HTTP a cada segundo. Inclui testes de integração e evidências da demonstração em três separadores.

A comparação experimental com WebSockets, os ensaios de desempenho e a nota técnica em LaTeX continuam por fazer. Esta é uma versão de demonstração local, não uma aplicação publicada em produção.

## Instalação e execução

Pré-requisito: **Node.js 22.13 ou superior**, com suporte a `node:sqlite`. Ambiente efetivamente testado: **Node.js 25.3.0 em Windows**. Algumas versões do Node apresentam um aviso de funcionalidade experimental para SQLite; o aviso não impede a execução. Não há dependências npm externas nem APIs pagas.

```sh
git clone https://github.com/a048063-RodrigoVieira/M2-Projeto.git
cd M2-Projeto
npm start
```

Abrir **http://127.0.0.1:3000**. No PowerShell, se a política bloquear `npm.ps1`, usar `npm.cmd start`. Para desenvolvimento com reinício automático do servidor: `npm run dev`. Para parar: `Ctrl+C`.

O ficheiro SQLite é criado automaticamente em `data/tribunal.sqlite` e fica excluído do Git. Não é necessário carregar uma base de dados inicial: criar uma sala na interface e preencher os dados de exemplo descritos abaixo.

Variáveis opcionais: `PORT` (predefinição `3000`), `HOST` (`127.0.0.1`) e `DATABASE_PATH` (caminho do SQLite). No PowerShell, para outra porta, executar `$env:PORT='3001'` antes de `npm.cmd start`. A configuração predefinida aceita apenas ligações do próprio computador.

## Demonstração reproduzível

Usar **três separadores novos**, navegando diretamente para a aplicação; não duplicar o separador de uma sessão já iniciada. A identidade é guardada por separador em `sessionStorage`.

1. No primeiro separador, criar um tribunal com o nome **Rodrigo**. Anotar o código gerado.
2. Nos outros dois, entrar com esse código e os nomes **Miguel** e **Ana**.
3. Como Rodrigo, preencher o título «O jantar cancelado à última hora», a acusação «O Miguel cancelou o jantar cinco minutos antes e deixou os amigos à espera.» e a consequência «Pagar a sobremesa no próximo jantar». Escolher **Miguel** para defesa e apresentar a acusação.
4. Como Miguel, escrever «Tive um imprevisto, mas podia ter avisado os amigos mais cedo.» e apresentar a defesa.
5. Como Rodrigo, abrir a votação.
6. Como Ana, escolher «A acusação tem razão» e registar o voto.
7. Como Rodrigo, encerrar a votação. Confirmar nos três separadores o veredicto com **1 voto pela acusação e 0 pela defesa**.

Dados fictícios também disponíveis em [examples/caso-jantar.json](examples/caso-jantar.json), para transcrição nos formulários. O JSON é um guião, não um importador automático. Um novo julgamento exige uma nova sala.

## Testes e evidências

```sh
npm test
npm run test:record
```

O primeiro comando executa os testes de integração HTTP com SQLite em bases isoladas; não altera as salas da demonstração. O segundo repete os testes e gera o TAP, o resumo e o manifesto SHA-256 dos ficheiros ensaiados. No PowerShell pode usar-se `npm.cmd` em vez de `npm`.

- [Resumo e tabela dos testes](evidencias/semana-1/testes.md).
- [Saída integral TAP](evidencias/semana-1/resultados.tap).
- [Manifesto do ambiente e dos ficheiros testados](evidencias/semana-1/manifesto.json).
- [Verificação manual e capturas do navegador](evidencias/semana-1/navegador.md).
- [Arquitetura, estados, dados e limitações](docs/arquitetura.md).

Os testes cobrem o percurso completo, concorrência de votos da mesma sessão, permissões, votos tardios, empate, validação, reserva dos votos e recuperação de uma sala em preparação após reinício do servidor. Não medem ainda latência comparativa nem tráfego sob carga.

## Ideia e problema

Pequenas discussões entre amigos ficam frequentemente dispersas nas conversas de grupo. O Tribunal dos Amigos transforma essas situações numa atividade de entretenimento, organizando a acusação, a defesa e uma decisão coletiva.

Por exemplo: «O Miguel cancelou o jantar cinco minutos antes. Deve pagar a sobremesa no próximo encontro?»

A solução destina-se a grupos de amigos e colegas de casa. Os casos serão privados e as consequências propostas serão simbólicas. Não está prevista monetização nesta fase.

## Percurso implementado do utilizador

1. Um participante cria uma sala privada e recebe um código de entrada.
2. Partilha o código com os restantes participantes, que entram com um nome.
3. São atribuídos os papéis de acusação, defesa e júri.
4. A acusação descreve o caso e propõe uma consequência simbólica.
5. A defesa apresenta a sua versão.
6. Os membros do júri votam sem ver os votos dos outros participantes.
7. A votação é encerrada e todos consultam o mesmo veredicto. Um empate é apresentado como ausência de decisão.

```mermaid
flowchart LR
    A[Criar sala] --> B[Entrar por código]
    B --> C[Apresentar acusação]
    C --> D[Apresentar defesa]
    D --> E[Votar]
    E --> F[Encerrar votação]
    F --> G[Mostrar veredicto]
```

Este percurso foi implementado. O diagrama dos componentes e das fases efetivas está em [docs/arquitetura.md](docs/arquitetura.md).

## Funcionalidades da primeira versão

- Criação de salas privadas e entrada através de código.
- Identificação dos participantes dentro da sessão e atribuição de papéis.
- Apresentação da acusação e da defesa em texto.
- Controlo das fases do julgamento pelo servidor.
- Votação com um voto aceite por membro do júri e rejeição de votos após o encerramento.
- Apresentação do resultado final aos participantes.
- Recuperação do estado atual da sala após uma interrupção temporária da ligação.

Os votos ficarão ocultos dos restantes participantes. O servidor terá de associar cada voto ao participante da sessão para impedir duplicações; não se pretende garantir anonimato perante o servidor.

Ficam fora do âmbito videochamadas, pagamentos, publicação pública de casos, decisões geradas por IA e contas permanentes de utilizador. A prevenção de votos duplicados será por identidade de sessão, sem verificação da identidade real da pessoa.

## Decisão técnica a estudar

Comparar duas abordagens para atualizar o estado do julgamento nos navegadores:

| Abordagem | Funcionamento previsto | Compromisso a avaliar |
| --- | --- | --- |
| Polling HTTP | Cada navegador consulta periodicamente o servidor para obter o estado atual. | Simplicidade de implementação, atraso das atualizações e pedidos sem alterações. |
| WebSockets | Uma ligação persistente permite ao servidor enviar atualizações quando o estado muda. | Rapidez das atualizações, gestão das ligações e recuperação após desconexão. |

As duas versões deverão usar as mesmas regras de sessão e votação. Os votos serão confirmados pelo servidor e o resultado final será calculado a partir dos votos aceites, independentemente do mecanismo de atualização.

### Critérios e validação planeados

- **Atraso de atualização:** tempo entre uma mudança aceite pelo servidor e a sua apresentação nos outros clientes.
- **Tráfego de rede:** número de mensagens/pedidos e volume de dados durante sessões equivalentes.
- **Recuperação:** tempo até um participante voltar a ver o estado correto depois de recuperar a ligação.
- **Correção:** todos os participantes apresentam o mesmo resultado; pedidos repetidos não originam votos duplicados; votos tardios são rejeitados.

Serão realizados ensaios repetidos com o mesmo guião de ações, diferentes números de participantes e interrupções de ligação simuladas. O intervalo de polling e as condições de cada ensaio serão registados para tornar a comparação reproduzível. Os resultados serão limitados ao ambiente e à carga efetivamente testados.

## Tecnologias utilizadas

- **Interface:** HTML, CSS e JavaScript.
- **Servidor:** Node.js, com comunicação HTTP e polling. WebSockets ainda não implementados.
- **Persistência:** SQLite para salas, participantes e votos.
- **Ambiente inicial:** execução local e vários navegadores ou janelas para simular participantes.

São utilizados os módulos nativos `node:http`, `node:sqlite` e `node:test`. O código da aplicação não depende de frameworks externos. A fase seguinte avaliará WebSockets e o eventual fallback para polling.

## Progresso da semana 1

- [x] Implementar os ecrãs de criação e entrada numa sala.
- [x] Definir os dados e as regras no servidor.
- [x] Preparar a estrutura e a persistência SQLite.
- [x] Criar uma sala e permitir a entrada de outros participantes por código.
- [x] Completar acusação, defesa, votação e veredicto.
- [x] Verificar o percurso em três separadores e guardar capturas.
- [x] Executar testes reproduzíveis e guardar os resultados.

Próximas etapas: ensaio com WebSockets, comparação experimental de atraso/tráfego, alargamento dos testes de falha e elaboração da nota técnica de 2–3 páginas em LaTeX.

## Evidências e portfólio

O repositório inclui commits separados para estrutura, salas, julgamento e testes/documentação. As evidências da primeira versão estão em `evidencias/semana-1/`. Datas e resultados representam trabalho realizado, não progresso retroativo.

## Contributo e uso de IA

Foi utilizado **Codex (OpenAI)** para apoiar o planeamento, gerar a implementação inicial, escrever testes e conduzir uma verificação pelo navegador. A base tecnológica reutilizada é a biblioteca padrão do Node.js e o SQLite incluído no runtime. As regras, os ecrãs, os endpoints e os testes específicos do Tribunal foram criados para este projeto com essa assistência.

Exemplo de sugestão aceite: filtrar o estado enviado a cada cliente, omitindo tokens e os votos dos outros participantes. A verificação está no teste **T06**, que inspeciona a resposta real da API. O exemplo de uma decisão a explicar é a serialização das transições num único processo; **T02** envia duas tentativas concorrentes e verifica que só uma é aceite.

Rodrigo deverá rever e conseguir explicar o código e repetir os testes para a defesa individual. A autoria e a compreensão do trabalho não são demonstradas apenas pela geração do código.

## Limitações conhecidas

- Demonstração local num único processo; sem implantação pública, recuperação de contas ou proteção contra entradas abusivas.
- O código da sala permite entrar apenas antes do início. Não há verificação da identidade real; uma pessoa pode criar várias sessões com nomes diferentes.
- «Sair neste separador», fechar o separador ou limpar o armazenamento perde o token dessa sessão. Recarregar a página mantém-no. Não existe ainda remoção de participantes nem transferência do papel de acusação.
- Os nomes da lista representam inscrições na sala, não presença online em tempo real.
- O encerramento pode ocorrer com votos em falta, desde que haja pelo menos um; a interface avisa e o resultado mostra o total efetivo.
- A recuperação após consultas falhadas está implementada, mas falhas reais de rede no navegador ainda não foram ensaiadas. O teste de reinício cobre uma sala em preparação.
- A reserva dos votos é perante os outros participantes, não perante quem administra a base de dados.
- Sem comparação experimental com WebSockets, testes de carga, relatório final ou defesa concluídos.
