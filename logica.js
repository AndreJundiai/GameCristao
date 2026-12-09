// Coração Aberto — regras do jogo. Roda no navegador do ANFITRIÃO, que é a "fonte da verdade".
// Os outros jogadores apenas enviam ações e recebem o estado.
(function () {
  const MAX_JOGADORES = 12;
  const embaralhar = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const limpar = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
  const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const REACOES = ['❤️', '😂', '😮', '🙌', '🔥', '😢'];

  class Sala {
    // enviar(conexaoId, msg) manda para um jogador; aoMudar(dados) é chamado para salvar o estado
    constructor(codigo, CATEGORIAS, enviar, aoMudar, dadosSalvos) {
      this.CAT = CATEGORIAS; this.enviar = enviar; this.aoMudar = aoMudar || (() => {});
      this.conexoes = new Map(); // jogadorId -> conexaoId
      this.d = dadosSalvos || {
        codigo, hostId: null, fase: 'lobby', jogadores: [], vez: 0, rodada: 1, rodadas: 3,
        cats: Object.keys(CATEGORIAS), modo: 'sorteio', tempo: 0, pulos: 1, carta: null, amens: [], chat: [], baralhos: {},
      };
      if (dadosSalvos && dadosSalvos.modo == null) Object.assign(this.d, { modo: 'sorteio', tempo: 0, pulos: 1 });
      if (dadosSalvos) {
        // sala reaberta após recarregar: espera os jogadores voltarem antes de pular vezes
        this.d.jogadores.forEach((j) => { j.online = false; j.audio = false; j.video = false; });
        this.graca = Date.now() + 20000;
        setTimeout(() => { this.graca = 0; this.garantirVezValida(); this.atualizar(); }, 20500);
      }
    }

    estadoPublico(paraId) {
      const d = this.d, c = d.carta;
      const atualId = d.jogadores[d.vez]?.id;
      const oculta = c && c.t === 'mimica' && !c.revelada && paraId !== atualId;
      return {
        codigo: d.codigo, hostId: d.hostId, fase: d.fase,
        jogadores: d.jogadores.map(({ id, nome, pontos, online, pulos, peerId, audio, mudo, video }) => ({ id, nome, pontos, online, pulos, peerId, audio: !!audio, mudo: !!mudo, video: !!video })),
        modo: d.modo, tempo: d.tempo, pulosMax: d.pulos, agora: Date.now(),
        vez: d.vez, vezId: d.jogadores[d.vez]?.id, rodada: d.rodada, rodadas: d.rodadas, cats: d.cats,
        carta: c && { cat: c.cat, t: c.t, x: oculta ? null : c.x, o: c.o, parceiroId: c.parceiroId, inicio: c.inicio, revelada: !!c.revelada, acertouId: c.acertouId, r: c.escolha != null ? c.r : null, escolha: c.escolha, correta: c.escolha != null ? c.correta : null },
        amens: d.amens, chat: d.chat,
        categorias: Object.fromEntries(Object.entries(this.CAT).map(([k, v]) => [k, { nome: v.nome, icone: v.icone, cor: v.cor }])),
      };
    }

    broadcast(msg) { for (const cid of this.conexoes.values()) this.enviar(cid, msg); }
    atualizar() {
      this.aoMudar(this.d);
      for (const [jid, cid] of this.conexoes) this.enviar(cid, { t: 'estado', s: this.estadoPublico(jid) });
    }
    sistema(texto) { this.d.chat.push({ nome: '', texto }); if (this.d.chat.length > 60) this.d.chat.shift(); }

    tirarCarta(cat) {
      const def = this.CAT[cat], b = this.d.baralhos;
      if (!b[cat] || b[cat].length === 0) b[cat] = embaralhar([...def.cartas.keys()]);
      const bruta = def.cartas[b[cat].pop()];
      const carta = typeof bruta === 'string' ? { t: 'q', x: bruta } : { ...bruta };
      carta.cat = cat; carta.escolha = null; carta.inicio = Date.now();
      if (carta.t === 'dupla') {
        const atual = this.d.jogadores[this.d.vez];
        const outros = this.d.jogadores.filter((j) => j.online && j !== atual);
        const par = outros[Math.floor(Math.random() * outros.length)];
        carta.parceiroId = par?.id; carta.x = carta.x.replaceAll('{parceiro}', par ? par.nome : 'alguém do grupo');
      }
      if (carta.t === 'quiz') { const certa = carta.o[0]; carta.o = embaralhar(carta.o); carta.correta = carta.o.indexOf(certa); }
      return carta;
    }

    proximaVez() {
      const d = this.d, n = d.jogadores.length;
      if (!d.jogadores.some((j) => j.online)) return;
      let i = d.vez;
      do { i = (i + 1) % n; if (i === 0) d.rodada++; } while (!d.jogadores[i].online);
      d.vez = i; d.carta = null; d.amens = [];
      if (d.rodada > d.rodadas) { d.fase = 'fim'; this.sistema('🏁 Fim de jogo! Obrigado por compartilharem.'); }
    }

    garantirVezValida() {
      if (this.d.fase !== 'jogando' || Date.now() < (this.graca || 0)) return;
      const atual = this.d.jogadores[this.d.vez];
      if (!atual || !atual.online) this.proximaVez();
    }

    entrar(cid, msg) {
      const d = this.d;
      const erro = (m) => this.enviar(cid, { t: 'erro', msg: m, fatal: true });
      const nome = limpar(msg.nome, 20);
      if (!nome) return erro('Digite seu nome.');
      let jog = msg.token && d.jogadores.find((j) => j.token === msg.token);
      if (jog) {
        jog.online = true; jog.nome = nome;
      } else {
        if (d.jogadores.length >= MAX_JOGADORES) return erro('Sala cheia.');
        if (d.fase === 'fim') return erro('Esta partida já terminou.');
        let nomeFinal = nome, n = 2;
        while (d.jogadores.some((j) => j.nome.toLowerCase() === nomeFinal.toLowerCase())) nomeFinal = `${nome} ${n++}`;
        jog = { id: uid(), token: uid(), nome: nomeFinal, pontos: 0, online: true, pulos: d.pulos };
        d.jogadores.push(jog);
        this.sistema(`👋 ${jog.nome} entrou na sala.`);
      }
      jog.peerId = limpar(msg.peerId, 100);
      if (msg.anfitriao) d.hostId = jog.id;
      else if (!d.hostId) d.hostId = jog.id;
      this.conexoes.set(jog.id, cid);
      this.enviar(cid, { t: 'entrou', sala: d.codigo, id: jog.id, token: jog.token });
      this.garantirVezValida();
      this.atualizar();
    }

    sair(cid) {
      const d = this.d;
      const id = [...this.conexoes].find(([, c]) => c === cid)?.[0];
      if (!id) return;
      this.conexoes.delete(id);
      const jog = d.jogadores.find((j) => j.id === id);
      if (!jog) return;
      jog.audio = false; jog.video = false;
      if (d.fase === 'lobby') { d.jogadores = d.jogadores.filter((j) => j !== jog); d.vez = 0; }
      else { jog.online = false; this.garantirVezValida(); }
      this.sistema(`🚪 ${jog.nome} saiu.`);
      this.atualizar();
    }

    tratar(cid, msg) {
      const t = msg?.t;
      if (t === 'entrar') return this.entrar(cid, msg);
      const d = this.d;
      const eu = d.jogadores.find((j) => this.conexoes.get(j.id) === cid);
      if (!eu) return;
      const souHost = d.hostId === eu.id;
      const minhaVez = d.jogadores[d.vez]?.id === eu.id;

      switch (t) {
        case 'config':
          if (!souHost || d.fase !== 'lobby') return;
          d.rodadas = Math.min(10, Math.max(1, parseInt(msg.rodadas) || 3));
          if (['sorteio', 'escolher'].includes(msg.modo)) d.modo = msg.modo;
          if ([0, 30, 60, 90, 120].includes(+msg.tempo)) d.tempo = +msg.tempo;
          if ([0, 1, 2, 3].includes(+msg.pulos)) d.pulos = +msg.pulos;
          if (Array.isArray(msg.cats)) { const cats = msg.cats.filter((c) => this.CAT[c]); if (cats.length) d.cats = cats; }
          return this.atualizar();

        case 'iniciar':
          if (!souHost || d.fase !== 'lobby') return;
          if (d.jogadores.filter((j) => j.online).length < 2) return this.enviar(cid, { t: 'erro', msg: 'Convide pelo menos mais uma pessoa para começar.' });
          Object.assign(d, { fase: 'jogando', rodada: 1, vez: 0, carta: null, amens: [] });
          d.jogadores.forEach((j) => { j.pontos = 0; j.pulos = d.pulos; });
          this.garantirVezValida();
          this.sistema('✨ O jogo começou! Que Deus abençoe essa conversa.');
          return this.atualizar();

        case 'tirar':
          if (d.fase !== 'jogando' || !minhaVez || d.carta) return;
          if (d.modo === 'escolher' && !d.cats.includes(msg.cat)) return;
          d.carta = this.tirarCarta(d.modo === 'escolher' ? msg.cat : d.cats[Math.floor(Math.random() * d.cats.length)]);
          return this.atualizar();

        case 'trocar': {
          const c = d.carta;
          if (!c || !minhaVez || !(eu.pulos > 0) || c.escolha != null || c.revelada) return;
          eu.pulos--;
          const cat = d.modo === 'escolher' ? c.cat : d.cats[Math.floor(Math.random() * d.cats.length)];
          d.carta = this.tirarCarta(cat); d.amens = [];
          this.sistema(`🔄 ${eu.nome} trocou de carta.`);
          return this.atualizar();
        }

        case 'desistir': // mímica: ninguém acertou
          if (!d.carta || d.carta.t !== 'mimica' || d.carta.revelada || !(minhaVez || souHost)) return;
          d.carta.revelada = true;
          this.sistema(`🎭 Ninguém acertou. Era: ${d.carta.x}`);
          return this.atualizar();

        case 'responder': {
          const c = d.carta;
          if (!c || c.t !== 'quiz' || !minhaVez || c.escolha != null) return;
          const i = parseInt(msg.i);
          if (!(i >= 0 && i < c.o.length)) return;
          c.escolha = i;
          if (i === c.correta) { eu.pontos += 2; this.sistema(`✅ ${eu.nome} acertou! +2`); }
          else this.sistema(`❌ ${eu.nome} errou. Resposta: ${c.o[c.correta]}`);
          return this.atualizar();
        }

        case 'amem': {
          const atual = d.jogadores[d.vez];
          if (!d.carta || minhaVez || d.amens.includes(eu.id) || !atual) return;
          if (d.carta.parceiroId === eu.id) return;
          d.amens.push(eu.id); atual.pontos += 1;
          const par = d.jogadores.find((j) => j.id === d.carta.parceiroId);
          if (par) par.pontos += 1;
          this.broadcast({ t: 'reacao', e: '🙏', nome: eu.nome });
          return this.atualizar();
        }

        case 'proximo':
          if (d.fase !== 'jogando' || !(minhaVez || souHost)) return;
          if (minhaVez && !d.carta) return;
          if (d.carta?.t === 'quiz' && d.carta.escolha == null && minhaVez) return;
          if (d.carta?.t === 'mimica' && !d.carta.revelada && minhaVez) return;
          this.proximaVez();
          return this.atualizar();

        case 'chat': {
          const texto = limpar(msg.texto, 300);
          if (!texto) return;
          const c = d.carta, atual = d.jogadores[d.vez];
          if (c && c.t === 'mimica' && !c.revelada && minhaVez) return this.enviar(cid, { t: 'erro', msg: 'Na mímica você não pode escrever — só gestos! 😉' });
          d.chat.push({ nome: eu.nome, texto });
          if (d.chat.length > 60) d.chat.shift();
          if (c && c.t === 'mimica' && !c.revelada && !minhaVez) {
            const palpite = ' ' + norm(texto) + ' ';
            if (c.k.some((k) => palpite.includes(' ' + norm(k) + ' ') || (norm(k).length > 4 && palpite.includes(norm(k))))) {
              c.revelada = true; c.acertouId = eu.id;
              eu.pontos += 2; if (atual) atual.pontos += 2;
              this.sistema(`🎉 ${eu.nome} acertou a mímica: ${c.x}! +2 para ${eu.nome} e +2 para ${atual?.nome}`);
              this.broadcast({ t: 'reacao', e: '🎉', nome: eu.nome });
            }
          }
          return this.atualizar();
        }

        case 'audio':
          eu.audio = !!msg.on; eu.mudo = !!msg.mudo; eu.video = !!msg.on && !!msg.video;
          return this.atualizar();

        case 'reagir':
          if (REACOES.includes(msg.e)) this.broadcast({ t: 'reacao', e: msg.e, nome: eu.nome });
          return;

        case 'novamente':
          if (!souHost || d.fase !== 'fim') return;
          d.fase = 'lobby'; d.carta = null;
          d.jogadores = d.jogadores.filter((j) => j.online);
          d.jogadores.forEach((j) => { j.pontos = 0; j.pulos = d.pulos; });
          return this.atualizar();
      }
    }
  }

  window.Sala = Sala;
})();
