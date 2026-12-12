/* ==========================================================================
   ATMOSFERA — o som da locadora, todo sintetizado. Zero arquivo de áudio.
   Zumbido de fluorescente, passo no carpete, chuvisco da TV, estalo, baque.
   ========================================================================== */

export function criaAtmosfera() {
  let ctx = null, mestre = null, pronto = false;
  let ligado = false;
  try { ligado = localStorage.getItem("sa-som") !== "0"; } catch (e) { ligado = true; }

  const cantos = {};     // os barulhos contínuos

  function acorda() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    mestre = ctx.createGain();
    mestre.gain.value = ligado ? 0.55 : 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6;
    mestre.connect(comp); comp.connect(ctx.destination);
    pronto = true;
    return ctx;
  }

  /* ---------- ruído branco reaproveitável ---------- */
  let bufRuido = null;
  function ruido() {
    if (!bufRuido) {
      const n = 2 * ctx.sampleRate;
      bufRuido = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = bufRuido.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ctx.createBufferSource();
    s.buffer = bufRuido; s.loop = true;
    return s;
  }

  function env(no, pico, ataque, solta, atraso = 0) {
    const g = ctx.createGain();
    const t = ctx.currentTime + atraso;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(pico, t + ataque);
    g.gain.exponentialRampToValueAtTime(0.0001, t + ataque + solta);
    no.connect(g);
    return g;
  }

  /* ==========================================================================
     CONTÍNUOS
     ========================================================================== */
  /* o zumbido do reator da fluorescente: 120 Hz com harmônico e um sopro */
  function ligaZumbido() {
    if (cantos.zum) return;
    const o1 = ctx.createOscillator(); o1.type = "sawtooth"; o1.frequency.value = 120;
    const o2 = ctx.createOscillator(); o2.type = "sine"; o2.frequency.value = 240;
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 520; f.Q.value = 2.2;
    const g1 = ctx.createGain(); g1.gain.value = 0.016;
    const g2 = ctx.createGain(); g2.gain.value = 0.006;
    o1.connect(g1); o2.connect(g2); g1.connect(f); g2.connect(f);

    const s = ruido();
    const fs = ctx.createBiquadFilter(); fs.type = "bandpass"; fs.frequency.value = 1900; fs.Q.value = 0.6;
    const gs = ctx.createGain(); gs.gain.value = 0.0065;
    s.connect(fs); fs.connect(gs);

    const saida = ctx.createGain(); saida.gain.value = 1;
    f.connect(saida); gs.connect(saida); saida.connect(mestre);
    o1.start(); o2.start(); s.start();
    cantos.zum = { o1, o2, s, saida };
  }

  /* chuvisco da TV: fica mais alto conforme você chega perto */
  function ligaChuvisco() {
    if (cantos.tv) return;
    const s = ruido();
    const f = ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 1500;
    const g = ctx.createGain(); g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(mestre);
    s.start();
    cantos.tv = { s, g };
  }

  /* o quarto: um zumbido grave, outro mundo */
  function ligaQuarto() {
    if (cantos.quarto) return;
    const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = 47;
    const o2 = ctx.createOscillator(); o2.type = "sine"; o2.frequency.value = 94.5;
    const g = ctx.createGain(); g.gain.value = 0;
    const g2 = ctx.createGain(); g2.gain.value = 0;
    o.connect(g); o2.connect(g2); g.connect(mestre); g2.connect(mestre);
    o.start(); o2.start();
    cantos.quarto = { g, g2 };
  }

  /* ==========================================================================
     PONTUAIS
     ========================================================================== */
  const vozes = {
    /* passo no carpete: baque abafado com um chiado curto */
    passo(forca = 1) {
      const o = ctx.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(92, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(42, ctx.currentTime + 0.1);
      env(o, 0.05 * forca, 0.004, 0.13).connect(mestre);
      o.start(); o.stop(ctx.currentTime + 0.2);

      const s = ruido();
      const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 0.8;
      s.connect(f);
      env(f, 0.016 * forca, 0.003, 0.07).connect(mestre);
      s.start(); s.stop(ctx.currentTime + 0.12);
    },

    /* a fita saindo da prateleira: plástico roçando */
    roca() {
      const s = ruido();
      const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 2600; f.Q.value = 1.4;
      s.connect(f);
      env(f, 0.03, 0.012, 0.1).connect(mestre);
      s.start(); s.stop(ctx.currentTime + 0.16);
    },

    /* o clique da fita entrando */
    encaixa() {
      const o = ctx.createOscillator(); o.type = "square"; o.frequency.value = 180;
      env(o, 0.05, 0.002, 0.045).connect(mestre);
      o.start(); o.stop(ctx.currentTime + 0.08);
      const s = ruido();
      const f = ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 3200;
      s.connect(f);
      env(f, 0.035, 0.001, 0.035).connect(mestre);
      s.start(); s.stop(ctx.currentTime + 0.06);
    },

    /* a TV ligando: o estalo e o assovio da alta tensão */
    tvLiga() {
      const s = ruido();
      const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 4000; f.Q.value = .5;
      s.connect(f);
      env(f, 0.12, 0.002, 0.09).connect(mestre);
      s.start(); s.stop(ctx.currentTime + 0.14);
      const o = ctx.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(15700, ctx.currentTime);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.013, ctx.currentTime + 0.12);
      g.gain.exponentialRampToValueAtTime(0.004, ctx.currentTime + 0.8);
      o.connect(g); g.connect(mestre);
      o.start(); o.stop(ctx.currentTime + 1.2);
    },

    tvDesliga() {
      const o = ctx.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(14000, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(70, ctx.currentTime + 0.22);
      env(o, 0.05, 0.004, 0.26).connect(mestre);
      o.start(); o.stop(ctx.currentTime + 0.42);
    },

    /* o estalo da lâmpada apagando ou voltando */
    estalo() {
      const s = ruido();
      const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 3400; f.Q.value = 1.1;
      s.connect(f);
      env(f, 0.085, 0.001, 0.05).connect(mestre);
      s.start(); s.stop(ctx.currentTime + 0.08);
    },

    /* um baque longe, do outro lado da parede */
    baque() {
      const o = ctx.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(64, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(26, ctx.currentTime + 0.5);
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 160;
      o.connect(f);
      env(f, 0.13, 0.014, 0.7).connect(mestre);
      o.start(); o.stop(ctx.currentTime + 0.95);
    },

    /* a porta do fundo, respirando */
    porta() {
      const s = ruido();
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 340; f.Q.value = 3;
      s.connect(f);
      env(f, 0.05, 0.3, 0.9).connect(mestre);
      s.start(); s.stop(ctx.currentTime + 1.4);
    },

    /* passos que não são seus, longe */
    outro() {
      for (let i = 0; i < 4; i++) {
        const o = ctx.createOscillator(); o.type = "sine";
        const t = ctx.currentTime + i * 0.44;
        o.frequency.setValueAtTime(78, t);
        o.frequency.exponentialRampToValueAtTime(38, t + 0.1);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.019, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.connect(g); g.connect(mestre);
        o.start(t); o.stop(t + 0.3);
      }
    }
  };

  /* ==========================================================================
     FORA
     ========================================================================== */
  let ultimoPasso = 0, andadoDesdeOPasso = 0;

  return {
    comeca() {
      if (!acorda()) return;
      if (ctx.state === "suspended") ctx.resume();
      ligaZumbido(); ligaChuvisco(); ligaQuarto();
    },
    toca(nome, ...a) {
      if (!ligado || !pronto || !ctx) return;
      if (ctx.state === "suspended") ctx.resume();
      try { vozes[nome] && vozes[nome](...a); } catch (e) {}
    },
    /* o passo sai sozinho conforme você anda */
    andou(distancia, agora) {
      if (!ligado || !pronto) return;
      andadoDesdeOPasso += Math.abs(distancia);
      if (andadoDesdeOPasso > 0.78 && agora - ultimoPasso > 260) {
        andadoDesdeOPasso = 0; ultimoPasso = agora;
        this.toca("passo", 0.75 + Math.random() * 0.5);
      }
    },
    /* o quanto se ouve a TV e o quarto, pela distância */
    perto({ tv = 0, quarto = 0 }) {
      if (!pronto) return;
      if (cantos.tv) cantos.tv.g.gain.setTargetAtTime(0.03 * tv, ctx.currentTime, 0.35);
      if (cantos.quarto) {
        cantos.quarto.g.gain.setTargetAtTime(0.055 * quarto, ctx.currentTime, 0.6);
        cantos.quarto.g2.gain.setTargetAtTime(0.02 * quarto, ctx.currentTime, 0.6);
      }
    },
    /* a lâmpada piscando mexe no zumbido */
    zumbido(f) {
      if (!pronto || !cantos.zum) return;
      cantos.zum.saida.gain.setTargetAtTime(f < 0.5 ? 0.25 : 1, ctx.currentTime, 0.04);
    },
    alterna() {
      ligado = !ligado;
      try { localStorage.setItem("sa-som", ligado ? "1" : "0"); } catch (e) {}
      acorda();
      if (mestre) mestre.gain.setTargetAtTime(ligado ? 0.55 : 0, ctx.currentTime, 0.2);
      if (ligado) this.comeca();
      return ligado;
    },
    get ligado() { return ligado; },
    abafa(v) {
      if (!pronto) return;
      mestre.gain.setTargetAtTime(ligado ? (v ? 0.12 : 0.55) : 0, ctx.currentTime, 0.25);
    }
  };
}
