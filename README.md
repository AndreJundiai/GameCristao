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

Para adicionar cartas, edite `cartas.js`.

## Rodar no computador
```bash
npm install
npm start        # abre em http://localhost:3000
```

## Colocar online (grátis)
O jogo é um servidor Node.js com WebSocket, então precisa de uma hospedagem que rode Node (não basta GitHub Pages). Exemplo com o **Render**:
1. Em render.com → *New → Web Service* → conecte este repositório.
2. Build command: `npm install` · Start command: `npm start`.
3. Compartilhe a URL gerada. Também funciona em Railway, Fly.io, Koyeb etc.

> No plano gratuito do Render o servidor "dorme" após um tempo sem uso; o primeiro acesso pode levar ~1 minuto.
