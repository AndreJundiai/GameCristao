// Coração Aberto — servidor multiplayer (HTTP + WebSocket)
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { CATEGORIAS } = require('./cartas');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const MAX_JOGADORES = 12;

// ---------- HTTP (arquivos estáticos) ----------
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let arquivo = path.normalize(path.join(PUBLIC, url === '/' ? 'index.html' : url));
  if (!arquivo.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.readFile(arquivo, (err, dados) => {
    if (err) { res.writeHead(404); return res.end('Não encontrado'); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arquivo)] || 'application/octet-stream' });
    res.end(dados);
  });
});

// ---------- Utilidades ----------
const embaralhar = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const limpar = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const novoCodigo = () => { const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c; do { c = Array.from({ length: 5 }, () => L[Math.floor(Math.random() * L.length)]).join(''); } while (salas.has(c)); return c; };

// ---------- Salas ----------
const salas = new Map();

function criarSala() {
  const sala = {
    codigo: novoCodigo(), hostId: null, fase: 'lobby',
    jogadores: [], vez: 0, rodada: 1, rodadas: 3,
    cats: Object.keys(CATEGORIAS), carta: null, amens: new Set(),
    chat: [], baralhos: {}, sockets: new Map(), ultimoUso: Date.now(),
  };
  salas.set(sala.codigo, sala);
  return sala;
}

function estadoPublico(sala) {
  const c = sala.carta;
  return {
    codigo: sala.codigo, hostId: sala.hostId, fase: sala.fase,
    jogadores: sala.jogadores.map(({ id, nome, pontos, online }) => ({ id, nome, pontos, online })),
    vez: sala.vez, vezId: sala.jogadores[sala.vez]?.id, rodada: sala.rodada, rodadas: sala.rodadas, cats: sala.cats,
    carta: c && { cat: c.cat, t: c.t, x: c.x, o: c.o, r: c.escolha != null ? c.r : null, escolha: c.escolha, correta: c.escolha != null ? c.correta : null },
    amens: [...sala.amens], chat: sala.chat,
    categorias: Object.fromEntries(Object.entries(CATEGORIAS).map(([k, v]) => [k, { nome: v.nome, icone: v.icone, cor: v.cor }])),
  };
}

function enviar(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }
function broadcast(sala, msg) { for (const ws of sala.sockets.values()) enviar(ws, msg); }
function atualizar(sala) { sala.ultimoUso = Date.now(); broadcast(sala, { t: 'estado', s: estadoPublico(sala) }); }
function sistema(sala, texto) { sala.chat.push({ nome: '', texto }); if (sala.chat.length > 60) sala.chat.shift(); }

function tirarCarta(sala, cat) {
  const def = CATEGORIAS[cat];
  if (!sala.baralhos[cat] || sala.baralhos[cat].length === 0) sala.baralhos[cat] = embaralhar([...def.cartas.keys()]);
  const bruta = def.cartas[sala.baralhos[cat].pop()];
  const carta = typeof bruta === 'string' ? { t: 'q', x: bruta } : { ...bruta };
  carta.cat = cat; carta.escolha = null;
  if (carta.t === 'quiz') {
    const certa = carta.o[0];
    carta.o = embaralhar(carta.o);
    carta.correta = carta.o.indexOf(certa);
  }
  return carta;
}

function proximaVez(sala) {
  const n = sala.jogadores.length;
  if (!sala.jogadores.some((j) => j.online)) return;
  let i = sala.vez;
  do {
    i = (i + 1) % n;
    if (i === 0) sala.rodada++;
  } while (!sala.jogadores[i].online);
  sala.vez = i; sala.carta = null; sala.amens = new Set();
  if (sala.rodada > sala.rodadas) { sala.fase = 'fim'; sistema(sala, '🏁 Fim de jogo! Obrigado por compartilharem.'); }
}

function garantirVezValida(sala) {
  if (sala.fase !== 'jogando') return;
  const atual = sala.jogadores[sala.vez];
  if (!atual || !atual.online) proximaVez(sala);
}

// ---------- Ações ----------
function tratar(ws, msg) {
  const t = msg?.t;
  if (t === 'criar' || t === 'entrar') return entrar(ws, msg);
  const sala = salas.get(ws.sala);
  const eu = sala?.jogadores.find((j) => j.id === ws.id);
  if (!sala || !eu) return enviar(ws, { t: 'erro', msg: 'Você não está numa sala.' });
  const souHost = sala.hostId === eu.id;
  const minhaVez = sala.jogadores[sala.vez]?.id === eu.id;

  switch (t) {
    case 'config':
      if (!souHost || sala.fase !== 'lobby') return;
      sala.rodadas = Math.min(10, Math.max(1, parseInt(msg.rodadas) || 3));
      if (Array.isArray(msg.cats)) {
        const cats = msg.cats.filter((c) => CATEGORIAS[c]);
        if (cats.length) sala.cats = cats;
      }
      return atualizar(sala);

    case 'iniciar':
      if (!souHost || sala.fase !== 'lobby') return;
      if (sala.jogadores.filter((j) => j.online).length < 2) return enviar(ws, { t: 'erro', msg: 'Convide pelo menos mais uma pessoa para começar.' });
      sala.fase = 'jogando'; sala.rodada = 1; sala.vez = 0; sala.carta = null; sala.amens = new Set();
      sala.jogadores.forEach((j) => (j.pontos = 0));
      garantirVezValida(sala);
      sistema(sala, '✨ O jogo começou! Que Deus abençoe essa conversa.');
      return atualizar(sala);

    case 'tirar':
      if (sala.fase !== 'jogando' || !minhaVez || sala.carta || !sala.cats.includes(msg.cat)) return;
      sala.carta = tirarCarta(sala, msg.cat);
      return atualizar(sala);

    case 'responder': {
      const c = sala.carta;
      if (!c || c.t !== 'quiz' || !minhaVez || c.escolha != null) return;
      const i = parseInt(msg.i);
      if (!(i >= 0 && i < c.o.length)) return;
      c.escolha = i;
      if (i === c.correta) { eu.pontos += 2; sistema(sala, `✅ ${eu.nome} acertou! +2`); }
      else sistema(sala, `❌ ${eu.nome} errou. Resposta: ${c.o[c.correta]}`);
      return atualizar(sala);
    }

    case 'amem': {
      const atual = sala.jogadores[sala.vez];
      if (!sala.carta || minhaVez || sala.amens.has(eu.id) || !atual) return;
      sala.amens.add(eu.id); atual.pontos += 1;
      broadcast(sala, { t: 'reacao', e: '🙏', nome: eu.nome });
      return atualizar(sala);
    }

    case 'proximo':
      if (sala.fase !== 'jogando' || !(minhaVez || souHost)) return;
      if (minhaVez && !sala.carta) return; // precisa tirar uma carta antes
      if (sala.carta?.t === 'quiz' && sala.carta.escolha == null && minhaVez) return;
      proximaVez(sala);
      return atualizar(sala);

    case 'chat': {
      const texto = limpar(msg.texto, 300);
      if (!texto) return;
      sala.chat.push({ nome: eu.nome, texto });
      if (sala.chat.length > 60) sala.chat.shift();
      return atualizar(sala);
    }

    case 'reagir': {
      const ok = ['❤️', '😂', '😮', '🙌', '🔥', '😢'];
      if (ok.includes(msg.e)) broadcast(sala, { t: 'reacao', e: msg.e, nome: eu.nome });
      return;
    }

    case 'novamente':
      if (!souHost || sala.fase !== 'fim') return;
      sala.fase = 'lobby'; sala.carta = null;
      sala.jogadores = sala.jogadores.filter((j) => j.online);
      sala.jogadores.forEach((j) => (j.pontos = 0));
      return atualizar(sala);
  }
}

function entrar(ws, msg) {
  if (ws.sala) return;
  const nome = limpar(msg.nome, 20);
  if (!nome) return enviar(ws, { t: 'erro', msg: 'Digite seu nome.' });
  let sala;
  if (msg.t === 'criar') sala = criarSala();
  else {
    sala = salas.get(limpar(msg.sala, 8).toUpperCase());
    if (!sala) return enviar(ws, { t: 'erro', msg: 'Sala não encontrada. Confira o código.' });
  }

  // reconexão pelo token
  let jog = msg.token && sala.jogadores.find((j) => j.token === msg.token);
  if (jog) {
    const antigo = sala.sockets.get(jog.id);
    if (antigo && antigo !== ws) antigo.close();
    jog.online = true; jog.nome = nome;
  } else {
    if (sala.jogadores.length >= MAX_JOGADORES) return enviar(ws, { t: 'erro', msg: 'Sala cheia.' });
    if (sala.fase === 'fim') return enviar(ws, { t: 'erro', msg: 'Esta partida já terminou.' });
    let nomeFinal = nome, n = 2;
    while (sala.jogadores.some((j) => j.nome.toLowerCase() === nomeFinal.toLowerCase())) nomeFinal = `${nome} ${n++}`;
    jog = { id: crypto.randomUUID(), token: crypto.randomUUID(), nome: nomeFinal, pontos: 0, online: true };
    sala.jogadores.push(jog);
    sistema(sala, `👋 ${jog.nome} entrou na sala.`);
  }
  if (!sala.hostId || !sala.jogadores.find((j) => j.id === sala.hostId && j.online)) sala.hostId = jog.id;
  ws.sala = sala.codigo; ws.id = jog.id;
  sala.sockets.set(jog.id, ws);
  enviar(ws, { t: 'entrou', sala: sala.codigo, id: jog.id, token: jog.token });
  garantirVezValida(sala);
  atualizar(sala);
}

function sair(ws) {
  const sala = salas.get(ws.sala);
  if (!sala || sala.sockets.get(ws.id) !== ws) return;
  sala.sockets.delete(ws.id);
  const jog = sala.jogadores.find((j) => j.id === ws.id);
  if (!jog) return;
  if (sala.fase === 'lobby') sala.jogadores = sala.jogadores.filter((j) => j !== jog);
  else jog.online = false;
  sistema(sala, `🚪 ${jog.nome} saiu.`);
  if (sala.hostId === jog.id) {
    const novo = sala.jogadores.find((j) => j.online);
    sala.hostId = novo ? novo.id : null;
    if (novo) sistema(sala, `👑 ${novo.nome} agora é o anfitrião.`);
  }
  if (sala.fase === 'lobby') sala.vez = 0;
  else garantirVezValida(sala);
  atualizar(sala);
}

// ---------- WebSocket ----------
const wss = new WebSocketServer({ server, maxPayload: 4096 });
wss.on('connection', (ws) => {
  ws.vivo = true;
  ws.on('pong', () => (ws.vivo = true));
  ws.on('message', (dados) => { try { tratar(ws, JSON.parse(dados)); } catch (e) { console.error(e); } });
  ws.on('close', () => sair(ws));
});

setInterval(() => {
  for (const ws of wss.clients) { if (!ws.vivo) { ws.terminate(); continue; } ws.vivo = false; ws.ping(); }
  for (const [cod, sala] of salas) if (sala.sockets.size === 0 && Date.now() - sala.ultimoUso > 30 * 60 * 1000) salas.delete(cod);
}, 30000);

server.listen(PORT, () => console.log(`Coração Aberto rodando em http://localhost:${PORT}`));
