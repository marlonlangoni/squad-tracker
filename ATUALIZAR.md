# Como atualizar o Squad Tracker

Projeto: `D:\CLAUDE CODE\Squad Tracker Valorant` (repositório git `marlonlangoni/squad-tracker`, branch `main`)
Site: https://marlonlangoni.github.io/squad-tracker/ (GitHub Pages, republica sozinho a cada push na `main`)

- Os dados ficam na raiz e são gravados pela coleta: `squad-data.json` (números do ato e textos de análise), `match-cache.json` (resumo de cada partida), `match-details.json` (posições, rounds e sala de cada partida) e `map-info.json` (escala, lugares e desenho dos mapas).
- `site/` é o site (Vite + React). Antes do build, `site/scripts/sync-data.mjs` prepara em `site/public/` o que ele lê: `squad-data.json`, `lineups.json`, `partidas.json` e `mapas/<mapa>.json`. Esses são gerados e não vão para o git.
- `tools/` tem os scripts de coleta e montagem. `raw/` guarda a coleta da última execução (não vai para o git).
- `index.html` na raiz é o app antigo (v1), mantido só como histórico.

Jogadores: Marlon `L4ngoni#1989` (id `l4`), Henrique `Mattin#1993` (id `mt`), Douglas `Snoop Dogglas#2908` (id `sd`).

## Atualização automática (HenrikDev API)

O workflow "Atualizar dados (HenrikDev)" (`.github/workflows/atualizar-dados.yml`) roda a cada 30 minutos no GitHub (o cron-job.org dispara; o agendamento de 3 em 3 horas do próprio GitHub fica de reserva):
coleta com `tools/collect-henrik.mjs`, monta com `tools/build-data.mjs` e, se algo mudou, faz commit e republica o site.
Ele precisa do segredo `HENRIK_API_KEY` no repositório. Para rodar na hora: aba Actions > "Atualizar dados (HenrikDev)" > Run workflow.

Para rodar no PC: a chave fica no arquivo `.env` da raiz (`HENRIK_API_KEY=HDEV-...`, fora do git). Depois:

1. `node tools/collect-henrik.mjs`
2. `node tools/build-data.mjs`

`match-cache.json` guarda um resumo de cada partida já baixada, para cada execução só buscar as novas. Ele vai para o git.
O resumo inclui o RR que cada um ganhou ou perdeu na partida (`rr`) e o elo depois dela (`elo`), vindos de duas fontes da API: o histórico ao vivo (`v2/mmr-history`, só as últimas 20 partidas) e o arquivo (`v1/stored-mmr-history`, que vai mais longe mas pode passar dias sem receber partida nova, sem dar erro). O ao vivo é o que vale; o arquivo só preenche o que falta. No cache o RR fica para sempre. Se a coleta parar por mais de 20 partidas, o RR das que ficaram para trás pode se perder. Quando falta RR nas últimas 20, o log da coleta mostra um aviso. O painel "Elo e MMR" usa a média de RR por vitória e por derrota do ato para estimar o MMR.

### Detalhe das partidas e mapas

`match-details.json` é o que as telas Mapas, Partida, Noites e Duo e trio usam: onde cada um morreu e matou, como terminou cada round e o placar da sala (sem o nome dos outros jogadores). O formato está explicado no começo de `tools/detail.mjs`. A coleta detalha as partidas novas sozinha. Se o formato mudar (`DETAIL_V`) ou o arquivo se perder, `node tools/backfill-detalhes.mjs` busca tudo de novo, umas 25 partidas por minuto; pode ser interrompido e continuado.

`map-info.json` guarda a escala e o nome dos lugares de cada mapa (do valorant-api.com) e uma grade com os pontos por onde os jogadores já passaram. O contorno do mapa é desenhado a partir dessa grade, então um mapa novo se desenha sozinho com o uso e fica nítido depois de umas 12 partidas. Se a escala de um mapa novo ainda não tiver saído, a coleta refaz o detalhe das partidas dele quando ela chegar.

### Duas coletas, um arquivo

A HenrikDev (automática) e o Tracker.gg (pelo navegador, só como reserva) gravam o mesmo `squad-data.json`. O `tools/build-data.mjs` garante que nenhuma apague o que só a outra sabe:

- **Só o Tracker.gg tem** o Tracker Score e os percentis. Ficam guardados em `players[id].trn`, com a data, mas nenhuma tela mostra: no lugar deles o site usa o Impacto.
- **Só a HenrikDev tem** o RR, o agente, o horário e o id de cada partida. As últimas partidas (`recent`) saem sempre do `match-cache.json`, qualquer que seja a coleta que rodou.

O arquivo só é regravado quando algum número muda de verdade.

### Virada de ato

O ato novo só assume os números de um jogador depois de 5 partidas dele (`MIN_ATO` no `build-data.mjs`). Até lá o site continua com os números do ato anterior e mostra à parte como está o começo do ato (`players[id].novo`). Quando vira, os números finais ficam em `prev` (o site chama de ato passado) e em `atos/<ato>.json`, que vai para o git. Quem ainda não jogou o ato novo aparece com aviso de que os números são do anterior.

`trn-baseline.json` é o ponto de partida do ato atual: os números do Tracker.gg de 25/11/2026. A lista de partidas da Riot não volta até o começo do ato, então a coleta soma só as partidas jogadas depois desse momento. No ato seguinte esse arquivo deixa de valer sozinho, e tudo passa a vir da HenrikDev.

O que a HenrikDev não tem: percentis ("top 20%") e Tracker Score. No lugar deles o site mostra o Impacto: de quantos % dos outros 9 jogadores da sala a pessoa ficou na frente, em média (ACS, K/D, ADR, DDΔ, HS% e KAST).

## Textos de análise (tarefa agendada)

O parágrafo de cada jogador (no perfil e ao escolher alguém na tela inicial) e a imagem de prévia do link são a única parte que ainda não sai sozinha da API. Quem cuida disso é a tarefa agendada do Claude `squad-tracker-atualizar`, todo dia às 20h30, no PC do Marlon, com o app aberto. Ela não abre o Tracker.gg nem o navegador.

1. A pasta precisa estar na branch `main`, sem arquivo do git alterado. Se não estiver, pare: alguém está trabalhando nela.
2. `git pull --rebase`. Se sobrou aqui um commit de textos que não subiu da última vez, `git push`.
3. `node site/scripts/textos.mjs`. Se disser `NADA A FAZER`, acabou. Ele só pede texto novo quando alguém muda de elo, entra num ato novo ou joga 10 partidas desde o último texto. Quando pede, imprime a ficha dos três, com os mesmos números da tela.
4. Escreva `raw/reads.json` com as regras abaixo: `{"l4":{"role":"Iniciador e motor do time","text":"..."},"mt":{...},"sd":{...}}`.
5. `node site/scripts/textos.mjs --gravar`. Ele confere os textos, grava em `squad-data.json` e refaz a imagem do link se o elo ou o ato de alguém mudou. Se recusar, corrija o que ele apontar e rode de novo.
6. Publique só o que mudou: `git add squad-data.json site/public/og.png`, `git commit -m "Textos de <data de hoje>"` (termine a mensagem com a linha `Co-Authored-By: Claude <noreply@anthropic.com>`) e `git push`. Confira com `gh run list --limit 1` que o workflow "Publicar no GitHub Pages" terminou com sucesso.

Como escrever:

- Para os três lerem: português do dia a dia, frases curtas, tom de amigo que entende do jogo. Sem elogio vazio e sem termo em inglês que o site não use.
- Nesta ordem: como ele está agora; o que faz melhor; a função ou o agente que mais rende; o que melhorar, com uma dica prática (os lugares onde mais morre e a diferença entre atacar e defender ajudam).
- Só números que estão na ficha do próprio jogador (o passo 5 confere). Pode arredondar; não pode calcular um número novo. Para comparar com a sala: "à frente de 60% da sala". Para comparar com os outros dois, use palavras: "o melhor K/D do trio".
- Evite número que muda a cada partida (RR, total de partidas, sequência): o texto fica no ar até o próximo.
- Quem está sem jogar: diga desde quando, com a data.
- `text` com 200 a 750 letras, num parágrafo só. `role` curto, sem ponto no fim.
- Se nada mudou para alguém, o texto pode continuar igual.

## Reserva: coleta pelo navegador (Tracker.gg)

Nenhuma tarefa roda isto sozinha. Serve para o caso de a HenrikDev ficar fora do ar por muito tempo: traz os números do ato direto do Tracker.gg. Antes de começar, rode `git pull` na `main`, para partir das últimas partidas que a HenrikDev publicou. Depois do passo 5, rode `node tools/collect-henrik.mjs --base` e faça commit do `trn-baseline.json`: assim a coleta automática passa a somar as partidas novas em cima desses números.

### Passo a passo

Use o navegador integrado (ferramentas `mcp__Claude_Browser__*`).

1. Apague os arquivos antigos de `raw/`, menos o `.gitkeep`.
2. Abra `https://tracker.gg/valorant/profile/riot/L4ngoni%231989/overview?playlist=competitive&platform=pc` com `preview_start` (parâmetro `url`) e espere carregar.
3. Rode o conteúdo de `tools/collect-profile.js` com `javascript_tool`. Salve a string JSON devolvida, sem alterar, em `raw/profile.json`. Dela, anote o `season` (id do ato atual).
   - Se essa chamada for bloqueada, pule este passo: os números principais ficam como estavam e o resto continua.
4. Para cada jogador (`<riot>` com `#` virando `%23` e espaço virando `%20`):
   - `navigate` para `https://tracker.gg/valorant/profile/riot/<riot>/overview?playlist=competitive&platform=pc&season=<season>`, espere uns 4 segundos, rode `tools/parse-page.js` e salve em `raw/overview-<id>.json`. Se `ok` vier `false`, espere mais 4 segundos e rode de novo (no máximo 3 tentativas).
   - `navigate` para `https://tracker.gg/valorant/profile/riot/<riot>/performance?playlist=competitive&platform=pc`, espere, rode `tools/parse-page.js` e salve em `raw/performance-<id>.json`.
5. Na pasta do projeto, rode `node tools/build-data.mjs` e leia o resumo que ele imprime.
6. Publique:
    - `git add -A`
    - `git commit -m "Dados de <data de hoje>"` (termine a mensagem com a linha `Co-Authored-By: Claude <noreply@anthropic.com>`)
    - `git push`
    - Confira com `gh run list --limit 1` que o workflow "Publicar no GitHub Pages" terminou com sucesso.

### Se algo der errado

- Página do Tracker.gg pedindo verificação (captcha) ou fora do ar: pare, não faça commit nem push, e registre o motivo no resumo da execução.
- Um jogador falhou: siga com os outros. O `build-data.mjs` mantém os valores antigos de quem faltar.
- Nenhum número mudou (ninguém jogou): não faça commit. Registre "sem partidas novas" no resumo.
- Ato novo (o resumo mostra `ATO NOVO`): publique normalmente e avise no resumo. O histórico de elo vem da página de performance.
- `git push` recusado: rode `git pull --rebase` e tente de novo uma vez. Se falhar, pare e registre o erro.

## Fotos de perfil dos jogadores

O pódio do Ranking usa a arte do agente do card de cada um. Para trocar por fotos de vocês:

1. Coloque as fotos em `Assets/Players/` com o id no nome: `l4.png` (Marlon), `mt.png` (Henrique), `sd.png` (Douglas). PNG com fundo transparente fica melhor; o script corta a margem vazia e centraliza.
2. Na pasta `site`, rode `npm run assets`.
3. Faça commit e push. O site republica sozinho e o pódio passa a usar as fotos de quem tiver arquivo.

## Metas

As metas da tela Evolução são da semana (segunda a domingo) e não precisam de manutenção: o site calcula tudo a partir das partidas, com alvo tirado do que a própria pessoa já alcançou. As regras estão em `site/src/goals.js`.

## Agente e animação dos cards

O agente do card e do perfil é o que mais rendeu nos últimos dias da pessoa, e troca sozinho (`hotAgent`, em `site/src/matches.js`): conta os 14 dias até a última partida dela, com no mínimo 15 partidas e 3 com o agente, e dá nota metade pelas vitórias, metade pelo desempenho na sala.

Todos os agentes se mexem por código (`site/src/Idle.jsx`): a própria imagem da pose é deformada aos poucos pela placa de vídeo. A lista `RIG`, no mesmo arquivo, diz onde ficam a cabeça, o peito e a arma de cada um; quem não está nela usa uma posição média.

Agente novo no jogo: coloque a pose em `Assets/Agents Pose/` e o retrato em `Assets/Agents Portraits/`, rode `npm run assets` em `site/` e inclua o nome na lista `ROLE_OF` do `site/src/data.js`. Até lá o card mostra o próximo agente da pessoa que já tem arte.

Quem tem vídeo usa o vídeo no lugar da animação por código (hoje Sova, Astra e Raze). Para incluir outro:

1. Coloque o vídeo com fundo verde em `Assets/Agents Pose - card/<Agente>.mp4` (720x720; essa pasta fica fora do git).
2. Rode `python tools/key-idle.py <Agente>`. Ele precisa do ffmpeg e de numpy, scipy e Pillow. O script tira o fundo, emenda o fim do vídeo no começo e grava `site/public/assets/agents/idle/<agente>.webm` e `.webp`.
3. Inclua o nome do agente na lista `IDLE` do `site/src/data.js`.

No Safari, que não toca vídeo com transparência, entra a animação por código. Para quem ativou "reduzir movimento", a imagem fica parada.

## Lineups (aba "Lineups")

`lineups.json` (na raiz) tem os lineups da comunidade do Tracker.gg, só dos agentes do squad. No build ele é copiado para `site/public/`, igual ao `squad-data.json`. Os vídeos não ficam aqui: o app embute o player do Cloudflare Stream do Tracker.gg (`iframe.videodelivery.net/<id>`). Se um dia eles bloquearem embeds, a aba para de tocar os vídeos.

A coleta é manual, pelo navegador integrado (o Tracker.gg bloqueia acesso direto por script). Para atualizar:

1. Para cada agente (em minúsculas: `sova`, `omen`, `astra`, `raze`, `killjoy`, `gekko`, `miks`, `chamber`, `sage`, `vyse`, `phoenix`, `iso`, `reyna`), abra `https://tracker.gg/valorant/guides/clips?agent=<agente>`, espere a lista carregar e leia `window.__INITIAL_STATE__.guides` (a lista completa fica em `guideLists`, no máximo ~500 por agente). Guarde cada agente já enxuto no `localStorage` da página.
2. Junte tudo em `{collectedAt, source, agents: {agente: total}, items: [...]}`. Cada item: `i` (8 primeiros caracteres do id), `u` (urlSlug), `t` (título), `d` (descrição), `v` (videoUrl), `a` (agente), `ab` (habilidade), `m` (mapa), `s` (lado), `sc` (score), `vw` (views), `dt` (data AAAA-MM-DD), `by` (autor, vazio se anônimo), `loc` (posição no mapa).
3. Para tirar o arquivo do navegador sem passar os dados pela conversa: o download não funciona no navegador integrado; o que funciona é um botão na página que copia o JSON (`document.execCommand('copy')` num textarea), clicado com a ferramenta de clique. Depois, no PowerShell, salve `Get-Clipboard -Raw` em `lineups.json` (UTF-8 sem BOM). Guarde e devolva o clipboard da pessoa.
4. Limpe o `localStorage` da página, rode `npm run build` em `site/` e publique.
