# Verificação manual no navegador — 17/12/2026

Aplicação local: `http://127.0.0.1:3000`. Navegador integrado do Codex. Três separadores novos e independentes, representando participantes fictícios: Rodrigo (acusação), Miguel (defesa) e Ana (júri). Sala da demonstração: `E5VXKG`.

## Percurso observado

1. Rodrigo criou a sala através do formulário; o início estava desativado enquanto não havia três participantes.
2. Miguel e Ana entraram com o código. A lista da sala atualizou-se por polling, sem recarga manual.
3. Rodrigo preencheu o caso e selecionou Miguel como defesa. A interface de Miguel passou a mostrar o campo de resposta.
4. Miguel apresentou a defesa. Rodrigo passou a poder abrir a votação.
5. Ana selecionou «A acusação tem razão» e confirmou. A interface mostrou «O teu voto foi registado»; Rodrigo recebeu a contagem 1/1.
6. Rodrigo encerrou a votação. Os três separadores mostraram «A acusação convenceu o júri», com 1 voto pela acusação e 0 pela defesa.

## Capturas

- [Acusação e formulário da defesa](01-acusacao-e-defesa.jpg).
- [Votação no separador do júri](02-votacao.jpg).
- [Veredicto no separador da acusação](03-veredicto.jpg).

As capturas mostram dados fictícios da execução local. Não contêm tokens. O código de sala é um resultado dessa execução, não uma sala pré-carregada ao instalar o projeto. O guião reproduzível e os dados de exemplo estão no README e em `examples/caso-jantar.json`.

Esta verificação foi conduzida com assistência do Codex. Não substitui a demonstração individual nem mede desempenho sob carga ou falhas reais de rede.
