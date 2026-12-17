# Tribunal dos Amigos

Aplicação web para organizar julgamentos informais entre amigos, desenvolvida no âmbito do projeto M2 de **Tópicos Avançados de Computação**.

**Autor:** Rodrigo Vieira · a048063  
**Entrega prevista:** 30 de dezembro de 2026

## Estado do projeto

Fase de planeamento. Este repositório contém a descrição inicial e os primeiros passos de desenvolvimento. Ainda não existe uma aplicação executável, nem foram realizados testes de desempenho ou de recuperação de falhas.

## Ideia e problema

Pequenas discussões entre amigos ficam frequentemente dispersas nas conversas de grupo. O Tribunal dos Amigos transforma essas situações numa atividade de entretenimento, organizando a acusação, a defesa e uma decisão coletiva.

Por exemplo: «O Miguel cancelou o jantar cinco minutos antes. Deve pagar a sobremesa no próximo encontro?»

A solução destina-se a grupos de amigos e colegas de casa. Os casos serão privados e as consequências propostas serão simbólicas. Não está prevista monetização nesta fase.

## Percurso previsto do utilizador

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

Este diagrama representa o funcionamento planeado, não funcionalidades já implementadas.

## Funcionalidades previstas para o protótipo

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

## Tecnologias propostas

- **Interface:** HTML, CSS e JavaScript.
- **Servidor:** Node.js, com comunicação HTTP e WebSocket.
- **Persistência:** SQLite para salas, participantes e votos.
- **Ambiente inicial:** execução local e vários navegadores ou janelas para simular participantes.

As bibliotecas concretas serão selecionadas na fase de implementação. Não são necessárias APIs pagas. Caso a ligação WebSocket falhe, prevê-se permitir a atualização por polling, identificando nos registos o modo utilizado.

## Primeiro passo de desenvolvimento

Antes de implementar o julgamento completo:

- [ ] Esboçar os ecrãs de criação e entrada numa sala.
- [ ] Definir os dados mínimos de uma sala e de um participante.
- [ ] Preparar a estrutura inicial da aplicação.
- [ ] Implementar a criação de uma sala e a entrada de um segundo participante por código.
- [ ] Verificar esse fluxo em duas janelas de navegador e guardar o commit e uma captura ou gravação.

A votação, o veredicto, a recuperação da ligação e a comparação de desempenho serão etapas posteriores.

## Evidências e portfólio

Este README e o seu diagrama constituem a documentação inicial de planeamento. As futuras evidências incluirão commits de implementação, capturas ou gravações da aplicação e registos dos testes, com condições, medições e resultados.

Ainda não existem instruções de instalação ou execução: serão acrescentadas quando existir uma primeira versão funcional.
