# Como atualizar o Squad Tracker

Projeto: `D:\CLAUDE CODE\Squad Tracker Valorant` (repositório git `marlonlangoni/squad-tracker`, branch `main`)
Site: https://marlonlangoni.github.io/squad-tracker/ (GitHub Pages, republica sozinho a cada push na `main`)

- `squad-data.json` (na raiz) tem todos os números. Numa atualização normal, só ele muda.
- `site/` é o site (Vite + React). No build, `site/scripts/sync-data.mjs` copia o `squad-data.json` da raiz para `site/public/`.
- `tools/` tem os scripts de coleta e montagem. `raw/` guarda a coleta da última execução (não vai para o git).
- `index.html` na raiz é o app antigo (v1), mantido só como histórico.

Jogadores: Marlon `L4ngoni#1989` (id `l4`), Henrique `Mattin#1993` (id `mt`), Douglas `Snoop Dogglas#2908` (id `sd`).

## Atualização automática (HenrikDev API)

O workflow "Atualizar dados (HenrikDev)" (`.github/workflows/atualizar-dados.yml`) roda a cada 30 minutos no GitHub (o cron-job.org dispara; o agendamento de 3 em 3 horas do próprio GitHub fica de reserva):
coleta com `tools/collect-henrik.mjs`, monta com `tools/build-data.mjs`, ajusta as metas e, se algum número mudou, faz commit e republica o site.
Ele precisa do segredo `HENRIK_API_KEY` no repositório. Para rodar na hora: aba Actions > "Atualizar dados (HenrikDev)" > Run workflow.

Para rodar no PC: a chave fica no arquivo `.env` da raiz (`HENRIK_API_KEY=HDEV-...`, fora do git). Depois:

1. `node tools/collect-henrik.mjs`
2. `node tools/build-data.mjs` (e os passos 7 a 10 abaixo, se quiser)

`match-cache.json` guarda um resumo de cada partida já baixada, para cada execução só buscar as novas. Ele vai para o git.
O resumo inclui o RR que cada um ganhou ou perdeu na partida (`rr`) e o elo depois dela (`elo`), vindos de duas fontes da API: o histórico ao vivo (`v2/mmr-history`, só as últimas 20 partidas) e o arquivo (`v1/stored-mmr-history`, que vai mais longe mas pode passar dias sem receber partida nova, sem dar erro). O ao vivo é o que vale; o arquivo só preenche o que falta. No cache o RR fica para sempre. Se a coleta parar por mais de 20 partidas, o RR das que ficaram para trás pode se perder. Quando falta RR nas últimas 20, o log da coleta mostra um aviso. O painel "Elo e MMR" usa a média de RR por vitória e por derrota do ato para estimar o MMR.

### Duas coletas, um arquivo

A HenrikDev (automática) e o Tracker.gg (pelo navegador, opcional) gravam o mesmo `squad-data.json`. O `tools/build-data.mjs` garante que nenhuma apague o que só a outra sabe:

- **Só o Tracker.gg tem** o Tracker Score e os percentis. Ficam em `players[id].trn`, com a data, e o site mostra de quando são.
- **Só a HenrikDev tem** o RR, o agente, o horário e o id de cada partida. As últimas partidas (`recent`) saem sempre do `match-cache.json`, qualquer que seja a coleta que rodou.

O arquivo só é regravado quando algum número muda de verdade.

### Virada de ato

O ato novo só assume os números de um jogador depois de 5 partidas dele (`MIN_ATO` no `build-data.mjs`). Até lá o site continua com os números do ato anterior e mostra à parte como está o começo do ato (`players[id].novo`). Quando vira, os números finais ficam em `prev` (o site chama de ato passado) e em `atos/<ato>.json`, que vai para o git. Quem ainda não jogou o ato novo aparece com aviso de que os números são do anterior.

`trn-baseline.json` é o ponto de partida do ato atual: os números do Tracker.gg de 25/11/2026. A lista de partidas da Riot não volta até o começo do ato, então a coleta soma só as partidas jogadas depois desse momento. No ato seguinte esse arquivo deixa de valer sozinho, e tudo passa a vir da HenrikDev.

O que a HenrikDev não tem: percentis ("top 20%"), Tracker Score e HS% por arma. Sem eles, o site compara vocês três entre si e mostra ACS no lugar do Tracker Score.
Os textos de leitura (`reads`) continuam sendo escritos à mão (passo 7). A imagem de prévia do link (passo 9) também.

## Coleta pelo navegador (Tracker.gg)

Não é mais necessária para o site funcionar: ela só acrescenta os percentis e o Tracker Score. Antes de começar, rode `git pull` na `main`, para partir das últimas partidas que a HenrikDev publicou. Depois do passo 6, rode `node tools/collect-henrik.mjs --base` e faça commit do `trn-baseline.json`: assim a coleta automática passa a somar as partidas novas em cima desses números.

## Passo a passo

Use o navegador integrado (ferramentas `mcp__Claude_Browser__*`).

1. Apague os arquivos antigos de `raw/`, menos o `.gitkeep`.
2. Abra `https://tracker.gg/valorant/profile/riot/L4ngoni%231989/overview?playlist=competitive&platform=pc` com `preview_start` (parâmetro `url`) e espere carregar.
3. Rode o conteúdo de `tools/collect-profile.js` com `javascript_tool`. Salve a string JSON devolvida, sem alterar, em `raw/profile.json`. Dela, anote o `season` (id do ato atual).
   - Se essa chamada for bloqueada, pule este passo: os números principais ficam como estavam e o resto continua.
4. Para cada jogador (`<riot>` com `#` virando `%23` e espaço virando `%20`):
   - `navigate` para `https://tracker.gg/valorant/profile/riot/<riot>/overview?playlist=competitive&platform=pc&season=<season>`, espere uns 4 segundos, rode `tools/parse-page.js` e salve em `raw/overview-<id>.json`. Se `ok` vier `false`, espere mais 4 segundos e rode de novo (no máximo 3 tentativas).
   - `navigate` para `https://tracker.gg/valorant/profile/riot/<riot>/performance?playlist=competitive&platform=pc`, espere, rode `tools/parse-page.js` e salve em `raw/performance-<id>.json`.
5. `navigate` para `https://tracker.gg/valorant/profile/riot/L4ngoni%231989/matches?playlist=competitive&platform=pc`, rode `tools/parse-page.js` e salve em `raw/matches-l4.json`.
6. Na pasta do projeto, rode `node tools/build-data.mjs` e leia o resumo que ele imprime.
7. Textos de leitura: só se o elo de alguém mudou ou se alguém jogou 10 ou mais partidas desde `readsAt`. Escreva `raw/reads.json` com um parágrafo curto por jogador, em português, com os números atuais (pontos fortes, o que melhorar, função e agente que mais rendem). Formato: `{"l4":{"role":"Motor do time","text":"..."},"mt":{...},"sd":{...}}`. Depois rode `node tools/build-data.mjs` de novo.
8. Rode `node tools/snapshot-goals.mjs` (só cria o ponto de partida das metas se ainda não existir um para o ato atual). Se o resumo do passo 6 mostrou `ATO NOVO`, rode `node tools/snapshot-goals.mjs --novo`.
9. Se o elo de alguém mudou, rode `npm run share` dentro de `site/` para refazer a imagem de prévia do link.
10. Publique:
    - `git add -A`
    - `git commit -m "Dados de <data de hoje>"` (termine a mensagem com a linha `Co-Authored-By: Claude <noreply@anthropic.com>`)
    - `git push`
    - Confira com `gh run list --limit 1` que o workflow "Publicar no GitHub Pages" terminou com sucesso.

## Se algo der errado

- Página do Tracker.gg pedindo verificação (captcha) ou fora do ar: pare, não faça commit nem push, e registre o motivo no resumo da execução.
- Um jogador falhou: siga com os outros. O `build-data.mjs` mantém os valores antigos de quem faltar.
- Nenhum número mudou (ninguém jogou): não faça commit. Registre "sem partidas novas" no resumo.
- Ato novo (o resumo mostra `ATO NOVO`): publique normalmente e avise no resumo. O histórico de elo vem da página de performance.
- `git push` recusado: rode `git pull --rebase` e tente de novo uma vez. Se falhar, pare e registre o erro.

## Fotos de perfil dos jogadores

O pódio do Ranking usa a arte do agente principal de cada um. Para trocar por fotos de vocês:

1. Coloque as fotos em `Assets/Players/` com o id no nome: `l4.png` (Marlon), `mt.png` (Henrique), `sd.png` (Douglas). PNG com fundo transparente fica melhor; o script corta a margem vazia e centraliza.
2. Na pasta `site`, rode `npm run assets`.
3. Faça commit e push. O site republica sozinho e o pódio passa a usar as fotos de quem tiver arquivo.

## Metas

As metas da tela Evolução partem de um retrato dos números salvo em `squad-data.json` (`goalsBase`). Cada atualização compara os números novos com esse retrato, e o anel de progresso avança.

- `node tools/snapshot-goals.mjs` só cria o retrato se ainda não existir um para o ato atual.
- Ato novo ou metas batidas: `node tools/snapshot-goals.mjs --novo` recomeça as metas com os números de hoje.

## Animações dos cards

Os cards da tela inicial mostram o agente escolhido por cada um (`card` em `PLAYERS`, no `site/src/data.js`), animado em loop.

1. Coloque o vídeo com fundo verde em `Assets/Agents Pose - card/<Agente>.mp4` (720x720; essa pasta fica fora do git).
2. Rode `python tools/key-idle.py <Agente>`. Ele precisa do ffmpeg e de numpy, scipy e Pillow. O script tira o fundo, emenda o fim do vídeo no começo e grava `site/public/assets/agents/idle/<agente>.webm` e `.webp`.
3. Inclua o nome do agente na lista `IDLE` do `site/src/data.js` e troque o `card` do jogador.

No Safari, e para quem ativou "reduzir movimento", o card mostra a imagem parada.

## Lineups (aba "Lineups")

`lineups.json` (na raiz) tem os lineups da comunidade do Tracker.gg, só dos agentes do squad. No build ele é copiado para `site/public/`, igual ao `squad-data.json`. Os vídeos não ficam aqui: o app embute o player do Cloudflare Stream do Tracker.gg (`iframe.videodelivery.net/<id>`). Se um dia eles bloquearem embeds, a aba para de tocar os vídeos.

A coleta é manual, pelo navegador integrado (o Tracker.gg bloqueia acesso direto por script). Para atualizar:

1. Para cada agente (em minúsculas: `sova`, `omen`, `astra`, `raze`, `killjoy`, `gekko`, `miks`, `chamber`, `sage`, `vyse`, `phoenix`, `iso`, `reyna`), abra `https://tracker.gg/valorant/guides/clips?agent=<agente>`, espere a lista carregar e leia `window.__INITIAL_STATE__.guides` (a lista completa fica em `guideLists`, no máximo ~500 por agente). Guarde cada agente já enxuto no `localStorage` da página.
2. Junte tudo em `{collectedAt, source, agents: {agente: total}, items: [...]}`. Cada item: `i` (8 primeiros caracteres do id), `u` (urlSlug), `t` (título), `d` (descrição), `v` (videoUrl), `a` (agente), `ab` (habilidade), `m` (mapa), `s` (lado), `sc` (score), `vw` (views), `dt` (data AAAA-MM-DD), `by` (autor, vazio se anônimo), `loc` (posição no mapa).
3. Para tirar o arquivo do navegador sem passar os dados pela conversa: o download não funciona no navegador integrado; o que funciona é um botão na página que copia o JSON (`document.execCommand('copy')` num textarea), clicado com a ferramenta de clique. Depois, no PowerShell, salve `Get-Clipboard -Raw` em `lineups.json` (UTF-8 sem BOM). Guarde e devolva o clipboard da pessoa.
4. Limpe o `localStorage` da página, rode `npm run build` em `site/` e publique.
