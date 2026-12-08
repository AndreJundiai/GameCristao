// Coração Aberto — regras do jogo. Roda no navegador do ANFITRIÃO, que é a "fonte da verdade".
// Os outros jogadores apenas enviam ações e recebem o estado.
(function () {
  const MAX_JOGADORES = 12;
  const embaralhar = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const limpar = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
  const REACOES = ['❤️', '😂', '😮', '🙌', '🔥', '😢'];

  class Sala {
    // enviar(conexaoId, msg) manda para um jogador; aoMudar(dados) é chamado para salvar o estado
    constructor(codigo, CATEGORIAS, enviar, aoMudar, dadosSalvos) {
      this.CAT = CATEGORIAS; this.enviar = enviar; this.aoMudar = aoMudar || (() => {});
      this.conexoes = new Map(); // jogadorId -> conexaoId
      this.d = dadosSalvos || {
        codigo, hostId: null, fase: 'lobby', jogadores: [], vez: 0, rodada: 1, rodadas: 3,
        cats: Object.keys(CATEGORIAS), carta: null, amens: [], chat: [], baralhos: {},
      };
      if (dadosSalvos) {
        // sala reaberta após recarregar: espera os jogadores voltarem antes de pular vezes
        this.d.jogadores.forEach((j) => (j.online = false));
        this.graca = Date.now() + 20000;
        setTimeout(() => { this.graca = 0; this.garantirVezValida(); this.atualizar(); }, 20500);
      }
    }

    estadoPublico() {
      const d = this.d, c = d.carta;
      return {
        codigo: d.codigo, hostId: d.hostId, fase: d.fase,
        jogadores: d.jogadores.map(({ id, nome, pontos, online }) => ({ id, nome, pontos, online })),
        vez: d.vez, vezId: d.jogadores[d.vez]?.id, rodada: d.rodada, rodadas: d.rodadas, cats: d.cats,
        carta: c && { cat: c.cat, t: c.t, x: c.x, o: c.o, r: c.escolha != null ? c.r : null, escolha: c.escolha, correta: c.escolha != null ? c.correta : null },
        amens: d.amens, chat: d.chat,
        categorias: Object.fromEntries(Object.entries(this.CAT).map(([k, v]) => [k, { nome: v.nome, icone: v.icone, cor: v.cor }])),
      };
    }

    broadcast(msg) { for (const cid of this.conexoes.values()) this.enviar(cid, msg); }
    atualizar() { this.aoMudar(this.d); this.broadcast({ t: 'estado', s: this.estadoPublico() }); }
    sistema(texto) { this.d.chat.push({ nome: '', texto }); if (this.d.chat.length > 60) this.d.chat.shift(); }

    tirarCarta(cat) {
      const def = this.CAT[cat], b = this.d.baralhos;
      if (!b[cat] || b[cat].length === 0) b[cat] = embaralhar([...def.cartas.keys()]);
      const bruta = def.cartas[b[cat].pop()];
      const carta = typeof bruta === 'string' ? { t: 'q', x: bruta } : { ...bruta };
      carta.cat = cat; carta.escolha = null;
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
        jog = { id: uid(), token: uid(), nome: nomeFinal, pontos: 0, online: true };
        d.jogadores.push(jog);
        this.sistema(`👋 ${jog.nome} entrou na sala.`);
      }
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
          if (Array.isArray(msg.cats)) { const cats = msg.cats.filter((c) => this.CAT[c]); if (cats.length) d.cats = cats; }
          return this.atualizar();

        case 'iniciar':
          if (!souHost || d.fase !== 'lobby') return;
          if (d.jogadores.filter((j) => j.online).length < 2) return this.enviar(cid, { t: 'erro', msg: 'Convide pelo menos mais uma pessoa para começar.' });
          Object.assign(d, { fase: 'jogando', rodada: 1, vez: 0, carta: null, amens: [] });
          d.jogadores.forEach((j) => (j.pontos = 0));
          this.garantirVezValida();
          this.sistema('✨ O jogo começou! Que Deus abençoe essa conversa.');
          return this.atualizar();

        case 'tirar':
          if (d.fase !== 'jogando' || !minhaVez || d.carta || !d.cats.includes(msg.cat)) return;
          d.carta = this.tirarCarta(msg.cat);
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
          d.amens.push(eu.id); atual.pontos += 1;
          this.broadcast({ t: 'reacao', e: '🙏', nome: eu.nome });
          return this.atualizar();
        }

        case 'proximo':
          if (d.fase !== 'jogando' || !(minhaVez || souHost)) return;
          if (minhaVez && !d.carta) return;
          if (d.carta?.t === 'quiz' && d.carta.escolha == null && minhaVez) return;
          this.proximaVez();
          return this.atualizar();

        case 'chat': {
          const texto = limpar(msg.texto, 300);
          if (!texto) return;
          d.chat.push({ nome: eu.nome, texto });
          if (d.chat.length > 60) d.chat.shift();
          return this.atualizar();
        }

        case 'reagir':
          if (REACOES.includes(msg.e)) this.broadcast({ t: 'reacao', e: msg.e, nome: eu.nome });
          return;

        case 'novamente':
          if (!souHost || d.fase !== 'fim') return;
          d.fase = 'lobby'; d.carta = null;
          d.jogadores = d.jogadores.filter((j) => j.online);
          d.jogadores.forEach((j) => (j.pontos = 0));
          return this.atualizar();
      }
    }
  }

  window.Sala = Sala;
})();
