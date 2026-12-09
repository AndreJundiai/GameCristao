# 💛 Coração Aberto — Jogo Cristão de Conversa (online, multiplayer)

Jogo de cartas com perguntas para conversas profundas sobre fé, relacionamentos e identidade em Cristo, para jogar **online com várias pessoas** (2 a 12) — amigos, família, célula, grupo de jovens.

## Como jogar
1. Uma pessoa cria a sala e envia o **link de convite** (ou o código de 5 letras).
2. O anfitrião escolhe os baralhos e o número de rodadas e clica em **Começar**.
3. Na sua vez, escolha um baralho e tire uma carta. Responda em voz alta (numa chamada de vídeo) ou escreva no chat.
4. Os outros podem dar **🙏 Amém** à resposta (+1 ponto cada) e mandar reações.
5. No **Quiz Bíblico**, acertar vale +2 pontos.

### Baralhos
| Baralho | O que tem |
|---|---|
| 🔥 Fé & Caminhada | testemunhos, oração, vida com Deus |
| 🤝 Relacionamentos | família, amizade, perdão |
| 💎 Identidade em Cristo | valor, dons, sonhos |
| 😄 Descontraídas | perguntas leves e divertidas |
| ⚡ Desafios | orar, elogiar, cantar, testemunhar |
| 📖 Quiz Bíblico | complete o versículo e perguntas bíblicas |

Para adicionar cartas, edite `cartas.js` ou `cartas-extras.js`.

## Áudio e vídeo
Clique em **🎙️ Entrar na chamada** (só voz) ou **📷 Entrar com câmera** — na sala de espera ou durante o jogo. Dá para ligar/desligar microfone e câmera a qualquer momento. Quem está falando fica com borda verde, e quem está na vez com borda dourada. Funciona melhor com até 6–8 pessoas na chamada.

## Jogar sem internet
Na tela inicial, clique em **🖨️ Imprimir as cartas** (`imprimir.html`): escolha os baralhos e imprima em A4 (9 cartas por folha, com folha de regras e versos opcionais).

## Jogar online
🌐 **https://andrejundiai.github.io/GameCristao/**

O site fica no GitHub Pages (raiz do repositório). Não há servidor: o navegador de quem **cria a sala** (o anfitrião) guarda o jogo, e os outros se conectam direto a ele (WebRTC via [PeerJS](https://peerjs.com)).
- O anfitrião precisa **manter a aba aberta** durante o jogo. Se recarregar a página, a sala é reaberta e os jogadores voltam sozinhos.
- Se o anfitrião fechar o jogo, a sala acaba.

## Rodar no computador
```bash
npm start   # abre em http://localhost:8080
```

### Estrutura
- `index.html` — telas e conexão
- `logica.js` — regras do jogo (roda no navegador do anfitrião)
- `cartas.js` — as perguntas
- `peerjs.min.js` — biblioteca PeerJS 1.5.4
