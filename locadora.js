/* ==========================================================================
   A LOCADORA — o site é um corredor de locadora, começo dos anos 2000.
   Prateleira é categoria. Fita é trabalho. A câmera anda nos trilhos.
   ========================================================================== */
import * as THREE from "./three.min.js";

export function criaLocadora({ raiz, secoes, vitrine = [], aoFocar, aoAbrir, aoPronto, aoAndar, aoPerto, aoLuz, aoEvento, aoLugar }) {

  /* ---------- medidas, em metros ---------- */
  const LARG      = 1.98;    // largura do corredor (corredor de locadora é estreito)
  const ALT       = 2.52;    // pé direito
  const MODULO    = 1.35;    // largura de um módulo de prateleira
  const PROF_EST  = 0.34;    // profundidade da estante
  const NIVEIS    = 5;       // prateleiras por módulo
  const OLHO      = 1.62;    // altura do olho
  const PASSO     = 3.0;     // quanto um "giro" do scroll anda

  const reduzido = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const toque    = matchMedia("(pointer:coarse)").matches;

  let larg = raiz.clientWidth || 1, alt = raiz.clientHeight || 1;
  let z = 5.2, vz = 0;                    // posição e velocidade no corredor
  let olhoX = 0, olhoY = 0, mirX = 0, mirY = 0;
  let pairando = null, aberto = null, travado = false, rodando = true;
  let relogio = 0;

  const cena = new THREE.Scene();
  cena.background = new THREE.Color(0x05060a);
  cena.fog = new THREE.FogExp2(0x070a0d, 0.049);

  /* em retrato o corredor fica estreitíssimo com a mesma lente.
     Abre a vertical até um teto, senão distorce. */
  const lente = asp => asp < 1 ? Math.min(66, 58 / Math.max(0.5, asp) * 0.74) : 58;
  const camera = new THREE.PerspectiveCamera(lente(larg / alt), larg / alt, 0.05, 90);
  camera.position.set(0, OLHO, z);

  const render = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  render.setPixelRatio(Math.min(devicePixelRatio, toque ? 1.6 : 2));
  render.setSize(larg, alt);
  render.shadowMap.enabled = true;
  render.shadowMap.type = THREE.PCFSoftShadowMap;
  render.toneMapping = THREE.ACESFilmicToneMapping;
  render.toneMappingExposure = 1.16;
  render.outputColorSpace = THREE.SRGBColorSpace;
  raiz.appendChild(render.domElement);

  /* ==========================================================================
     TEXTURAS FEITAS NA HORA (carpete, madeira, forro, parede)
     ========================================================================== */
  function tela(w, h) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    return [c, c.getContext("2d")];
  }
  function daTela(c, repX = 1, repY = 1) {
    const t = new THREE.CanvasTexture(c);
    canvasDe.set(t, c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repX, repY);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, render.capabilities.getMaxAnisotropy());
    return t;
  }

  /* ---------- ruído de banda limitada, costura invisível ---------- */
  function manta(n, termos, semente) {
    const [c, x] = tela(n, n);
    const im = x.createImageData(n, n);
    let r = (semente * 9301 + 49297) % 233280;
    const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    const fs = [];
    for (let i = 0; i < termos; i++) {
      const esc = 1 + Math.floor(rnd() * 8);
      const ang = rnd() * 6.283185;
      fs.push({ fx: Math.round(Math.cos(ang) * esc), fy: Math.round(Math.sin(ang) * esc),
                p: rnd() * 6.283185, a: 1 / (esc + 0.55) });
    }
    const soma = fs.reduce((a2, f) => a2 + f.a, 0) || 1;
    for (let y = 0; y < n; y++) {
      for (let xx = 0; xx < n; xx++) {
        let v = 0;
        for (let i = 0; i < fs.length; i++) {
          const f = fs[i];
          v += f.a * Math.sin(6.283185 * (f.fx * xx / n + f.fy * y / n) + f.p);
        }
        v = (v / soma) * 0.5 + 0.5;
        const q = Math.max(0, Math.min(255, v * 255));
        const i2 = (y * n + xx) * 4;
        im.data[i2] = im.data[i2 + 1] = im.data[i2 + 2] = q;
        im.data[i2 + 3] = 255;
      }
    }
    x.putImageData(im, 0, 0);
    return c;
  }

  /* espalha a sujeira grande por cima da textura, sem criar emenda */
  function encardido(x, w, h, semente, forca, modo) {
    x.save();
    x.globalCompositeOperation = modo || "multiply";
    x.globalAlpha = forca;
    x.imageSmoothingEnabled = true;
    x.drawImage(manta(96, 14, semente), 0, 0, w, h);
    x.globalAlpha = forca * 0.5;
    x.drawImage(manta(192, 20, semente + 7), 0, 0, w, h);
    x.restore();
  }

  function granula(ctx, w, h, forca, cor) {
    const img = ctx.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * forca;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i+1] = Math.max(0, Math.min(255, d[i+1] + n));
      d[i+2] = Math.max(0, Math.min(255, d[i+2] + n));
    }
    ctx.putImageData(img, 0, 0);
  }

  /* carpete: laço de náilon vinho, pisado há vinte anos */
  function texCarpete() {
    const [c, x] = tela(512, 512);
    x.fillStyle = "#2a1f20"; x.fillRect(0, 0, 512, 512);
    /* o laço: fio curto em duas direções, não pontinho solto */
    for (let i = 0; i < 5200; i++) {
      const a = Math.random() < .5 ? 0 : 1;
      x.fillStyle = "rgba(" + (88 + Math.random()*44|0) + "," + (60 + Math.random()*32|0) + ","
        + (56 + Math.random()*32|0) + "," + (Math.random()*.46) + ")";
      x.fillRect(Math.random()*512, Math.random()*512, a ? 4 : 1.6, a ? 1.6 : 4);
    }
    encardido(x, 512, 512, 3, 0.3);
    encardido(x, 512, 512, 11, 0.22, "screen");
    /* lustro de pisada: onde passa gente o laço deita e fica mais liso */
    for (let i = 0; i < 9; i++) {
      const cx = Math.random()*512, cy = Math.random()*512, rr = 50 + Math.random()*90;
      const g = x.createRadialGradient(cx, cy, 2, cx, cy, rr);
      g.addColorStop(0, "rgba(8,6,7,.3)"); g.addColorStop(1, "rgba(8,6,7,0)");
      x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    }
    granula(x, 512, 512, 24);
    return daTela(c, 9, 26);
  }

  /* melamina imitando madeira: o laminado barato de prateleira de loja */
  function texMadeira() {
    const [c, x] = tela(512, 512);
    x.fillStyle = "#3a2b20"; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 220; i++) {
      x.strokeStyle = "rgba(" + (20 + Math.random()*44|0) + "," + (14 + Math.random()*28|0) + ","
        + (9 + Math.random()*20|0) + "," + (.1 + Math.random()*.32) + ")";
      x.lineWidth = .5 + Math.random() * 2.8;
      x.beginPath();
      const y0 = Math.random() * 512;
      x.moveTo(0, y0);
      x.bezierCurveTo(170, y0 + (Math.random()-.5)*26, 340, y0 + (Math.random()-.5)*26, 512, y0);
      x.stroke();
    }
    encardido(x, 512, 512, 23, 0.24);
    /* o laminado descasca e risca: é o que mais entrega móvel usado */
    for (let i = 0; i < 46; i++) {
      x.strokeStyle = "rgba(" + (170 + Math.random()*60|0) + "," + (150 + Math.random()*50|0) + ",130,"
        + (.05 + Math.random()*.16) + ")";
      x.lineWidth = .5 + Math.random();
      const y0 = Math.random()*512, cx = Math.random()*512, l = 14 + Math.random()*90;
      x.beginPath(); x.moveTo(cx, y0); x.lineTo(cx + l, y0 + (Math.random()-.5)*5); x.stroke();
    }
    granula(x, 512, 512, 13);
    return daTela(c, 2, 1);
  }

  /* placa acústica: o furinho e, principalmente, a FISSURA, que é o
     desenho em verme que toda placa de forro tem e ninguém modela */
  function texForro() {
    const [c, x] = tela(256, 256);
    x.fillStyle = "#4a4740"; x.fillRect(0, 0, 256, 256);
    /* as fissuras */
    for (let i = 0; i < 70; i++) {
      x.strokeStyle = "rgba(0,0,0," + (.1 + Math.random()*.3) + ")";
      x.lineWidth = 1 + Math.random() * 2.6;
      x.lineCap = "round";
      let px = Math.random()*256, py = Math.random()*256;
      x.beginPath(); x.moveTo(px, py);
      const passos = 3 + (Math.random()*5|0);
      let ang = Math.random() * 6.283;
      for (let k = 0; k < passos; k++) {
        ang += (Math.random() - .5) * 1.5;
        px += Math.cos(ang) * (5 + Math.random()*11);
        py += Math.sin(ang) * (5 + Math.random()*11);
        x.lineTo(px, py);
      }
      x.stroke();
    }
    for (let i = 0; i < 2400; i++) {
      x.fillStyle = "rgba(0,0,0," + (Math.random()*.26) + ")";
      x.beginPath(); x.arc(Math.random()*256, Math.random()*256, .6 + Math.random()*1.7, 0, 7); x.fill();
    }
    encardido(x, 256, 256, 41, 0.2);
    x.strokeStyle = "rgba(18,16,14,.6)"; x.lineWidth = 2.4;
    x.strokeRect(0, 0, 256, 256);
    granula(x, 256, 256, 15);
    return daTela(c, 6, 20);
  }

  /* pintura velha: encardido, casquinha, e o esfregão batendo no rodapé */
  function texParede() {
    const [c, x] = tela(256, 256);
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "#36352f"); g.addColorStop(.55, "#45433b"); g.addColorStop(1, "#33302a");
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    encardido(x, 256, 256, 59, 0.28);
    encardido(x, 256, 256, 71, 0.2, "screen");
    /* casquinha de tinta estufada */
    for (let i = 0; i < 34; i++) {
      const cx = Math.random()*256, cy = Math.random()*256, rr = 2 + Math.random()*7;
      x.fillStyle = "rgba(26,23,18," + (.14 + Math.random()*.3) + ")";
      x.beginPath(); x.ellipse(cx, cy, rr, rr * (.4 + Math.random()*.8), Math.random()*3, 0, 7); x.fill();
      x.fillStyle = "rgba(142,133,114,.14)";
      x.beginPath(); x.ellipse(cx - .8, cy - .8, rr*.8, rr*.5, 0, 0, 7); x.fill();
    }
    granula(x, 256, 256, 17);
    return daTela(c, 8, 2);
  }

  /* ---------- mapa de normais a partir da própria textura ----------
     Sobel na luminância. É o que faz a madeira ter veio e o carpete ter pelo. */
  function normalDe(canvas, forca = 1.6) {
    const w = canvas.width, h = canvas.height;
    const org = canvas.getContext("2d").getImageData(0, 0, w, h).data;
    const [cn, xn] = tela(w, h);
    const saida = xn.createImageData(w, h);
    const d = saida.data;
    const lum = (x, y) => {
      x = (x + w) % w; y = (y + h) % h;
      const i = (y * w + x) * 4;
      return (org[i] * 0.299 + org[i + 1] * 0.587 + org[i + 2] * 0.114) / 255;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (lum(x - 1, y - 1) + 2 * lum(x - 1, y) + lum(x - 1, y + 1))
                 - (lum(x + 1, y - 1) + 2 * lum(x + 1, y) + lum(x + 1, y + 1));
        const dy = (lum(x - 1, y - 1) + 2 * lum(x, y - 1) + lum(x + 1, y - 1))
                 - (lum(x - 1, y + 1) + 2 * lum(x, y + 1) + lum(x + 1, y + 1));
        let nx = dx * forca, ny = dy * forca, nz = 1;
        const m = Math.hypot(nx, ny, nz);
        nx /= m; ny /= m; nz /= m;
        const i = (y * w + x) * 4;
        d[i]     = (nx * 0.5 + 0.5) * 255;
        d[i + 1] = (ny * 0.5 + 0.5) * 255;
        d[i + 2] = (nz * 0.5 + 0.5) * 255;
        d[i + 3] = 255;
      }
    }
    xn.putImageData(saida, 0, 0);
    const t2 = new THREE.CanvasTexture(cn);
    t2.wrapS = t2.wrapT = THREE.RepeatWrapping;
    return t2;
  }

  /* guarda o canvas junto com a textura, pra poder gerar a normal depois */
  const canvasDe = new WeakMap();

  /* ---------- caixa com a quina quebrada ----------
     Aresta viva é o que mais entrega CG. Isto chanfra e segura um brilho fino. */
  function caixa(l, a, p, raio = 0.012, seg = 2) {
    const g = new THREE.BoxGeometry(l, a, p, seg, seg, seg);
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    const meio = new THREE.Vector3(l / 2 - raio, a / 2 - raio, p / 2 - raio);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const sx = Math.sign(v.x), sy = Math.sign(v.y), sz = Math.sign(v.z);
      const dx = Math.max(0, Math.abs(v.x) - meio.x);
      const dy = Math.max(0, Math.abs(v.y) - meio.y);
      const dz = Math.max(0, Math.abs(v.z) - meio.z);
      const m = Math.hypot(dx, dy, dz);
      if (m > 1e-6) {
        const k = raio / m;
        v.set(sx * (meio.x + dx * k), sy * (meio.y + dy * k), sz * (meio.z + dz * k));
        pos.setXYZ(i, v.x, v.y, v.z);
      }
    }
    g.computeVertexNormals();
    return g;
  }

  /* ---------- sombra de contato: o escuro onde a coisa encosta no chão ---------- */
  let texContato = null;
  function contato(largura, profundidade, forca = 0.8) {
    if (!texContato) {
      const [c, x] = tela(128, 128);
      /* multiply ignora alfa: o que está fora tem que ser branco, não transparente */
      x.fillStyle = "#ffffff"; x.fillRect(0, 0, 128, 128);
      const g = x.createRadialGradient(64, 64, 3, 64, 64, 62);
      g.addColorStop(0, "rgba(10,8,8,1)");
      g.addColorStop(.42, "rgba(90,84,80,1)");
      g.addColorStop(.78, "rgba(226,222,218,1)");
      g.addColorStop(1, "rgba(255,255,255,1)");
      x.fillStyle = g;
      x.beginPath(); x.arc(64, 64, 63, 0, 7); x.fill();
      texContato = new THREE.CanvasTexture(c);
      texContato.colorSpace = THREE.SRGBColorSpace;
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(largura, profundidade),
      new THREE.MeshBasicMaterial({ map: texContato, transparent: true,
        opacity: forca, depthWrite: false, toneMapped: false,
        blending: THREE.MultiplyBlending }));
    m.rotation.x = -Math.PI / 2;
    return m;
  }

  const carregaTex = new THREE.TextureLoader();
  const normalPronta = new WeakMap();
  const rugoPronta = new WeakMap();

  function umMapa(arq, repX, repY, cor) {
    const tx = carregaTex.load("tex/" + arq + ".jpg");
    tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
    tx.repeat.set(repX, repY);
    if (cor) tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = Math.min(8, render.capabilities.getMaxAnisotropy());
    return tx;
  }
  function conjunto(nome, repX, repY) {
    const m = umMapa(nome, repX, repY, true);
    normalPronta.set(m, umMapa(nome + "-n", repX, repY, false));
    rugoPronta.set(m, umMapa(nome + "-r", repX, repY, false));
    return m;
  }

  const texs = {
    carpete: conjunto("carpete", 9, 26),
    madeira: conjunto("madeira", 2, 1),
    forro:   conjunto("forro", 6, 20),
    parede:  conjunto("parede", 8, 2)
  };


  /* ---------- oclusão de ambiente, feita na unha ----------
     É o que mais falta num render cru: toda quina de objeto real junta
     sujeira e sombra. Sem isso a peça parece adesivada no lugar. */
  let texOclusao = null;
  function oclusao() {
    if (texOclusao) return texOclusao;
    const [c, x] = tela(128, 128);
    x.fillStyle = "#ffffff"; x.fillRect(0, 0, 128, 128);
    /* escurece em direção à borda da face, nos dois eixos */
    const g2 = x.createLinearGradient(0, 0, 0, 128);
    g2.addColorStop(0, "rgba(0,0,0,.5)"); g2.addColorStop(.12, "rgba(0,0,0,0)");
    g2.addColorStop(.88, "rgba(0,0,0,0)"); g2.addColorStop(1, "rgba(0,0,0,.5)");
    x.fillStyle = g2; x.fillRect(0, 0, 128, 128);
    const g3 = x.createLinearGradient(0, 0, 128, 0);
    g3.addColorStop(0, "rgba(0,0,0,.5)"); g3.addColorStop(.12, "rgba(0,0,0,0)");
    g3.addColorStop(.88, "rgba(0,0,0,0)"); g3.addColorStop(1, "rgba(0,0,0,.5)");
    x.fillStyle = g3; x.fillRect(0, 0, 128, 128);
    texOclusao = new THREE.CanvasTexture(c);
    return texOclusao;
  }

  /* ---------- mapa de aspereza tirado da própria textura ----------
     Tudo com a mesma rugosidade é o segundo sinal de render cru. Onde a
     superfície está mais escura (suja, gasta) ela também reflete diferente. */
  function aspereza(canvas, baixo = 0.55, alto = 0.98) {
    const w = canvas.width, h = canvas.height;
    const org = canvas.getContext("2d").getImageData(0, 0, w, h).data;
    const [c2, x2] = tela(w, h);
    const saida = x2.createImageData(w, h);
    const d = saida.data;
    for (let i = 0; i < org.length; i += 4) {
      const l = (org[i] * 0.299 + org[i + 1] * 0.587 + org[i + 2] * 0.114) / 255;
      const r = alto - (alto - baixo) * l;
      d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, r * 255));
      d[i + 3] = 255;
    }
    x2.putImageData(saida, 0, 0);
    const t2 = new THREE.CanvasTexture(c2);
    t2.wrapS = t2.wrapT = THREE.RepeatWrapping;
    return t2;
  }
  const rugo = (tex, baixo, alto) => {
    const pronto = rugoPronta.get(tex);
    if (pronto) return { roughnessMap: pronto };
    const c = canvasDe.get(tex);
    if (!c) return {};
    const r = aspereza(c, baixo, alto);
    r.repeat.copy(tex.repeat);
    return { roughnessMap: r };
  };

  /* ---------- uma peça de marcenaria: chanfro, UV de oclusão, um grupo só ---- */
  function peca(l, a, p, raio = 0.006) {
    const g = caixa(l, a, p, raio, 2);
    g.setAttribute("uv1", g.attributes.uv);
    g.clearGroups();
    return g;
  }


  /* ---------- o ambiente que as superfícies refletem ---------- */
  function ambienteDeCubo() {
    const faces = [];
    for (let i = 0; i < 6; i++) {
      const [c, x] = tela(64, 64);
      if (i === 2) {                              /* teto: a calha fria */
        const g = x.createLinearGradient(0, 0, 0, 64);
        g.addColorStop(0, "#3c484c"); g.addColorStop(1, "#242b2e");
        x.fillStyle = g; x.fillRect(0, 0, 64, 64);
        x.fillStyle = "rgba(200,226,219,.6)"; x.fillRect(0, 24, 64, 16);
      } else if (i === 3) {                       /* chão: carpete escuro */
        x.fillStyle = "#151110"; x.fillRect(0, 0, 64, 64);
      } else {                                    /* paredes e fundo */
        const g = x.createLinearGradient(0, 0, 0, 64);
        g.addColorStop(0, "#283034"); g.addColorStop(.46, "#19191a"); g.addColorStop(1, "#100e0c");
        x.fillStyle = g; x.fillRect(0, 0, 64, 64);
        if (i === 5) { x.fillStyle = "rgba(255,152,74,.22)"; x.fillRect(0, 30, 64, 12); }
        if (i === 0 || i === 1) { x.fillStyle = "rgba(240,214,170,.14)"; x.fillRect(0, 18, 64, 7); }
      }
      faces.push(c);
    }
    const cubo = new THREE.CubeTexture(faces);
    cubo.colorSpace = THREE.SRGBColorSpace;
    cubo.needsUpdate = true;
    try {
      const pm = new THREE.PMREMGenerator(render);
      const env = pm.fromCubemap(cubo).texture;
      pm.dispose();
      return env;
    } catch (e) { return cubo; }
  }
  cena.environment = ambienteDeCubo();
  if ("environmentIntensity" in cena) cena.environmentIntensity = 0.5;

  /* ==========================================================================
     O ESPAÇO
     ========================================================================== */
  const MODULOS = secoes.reduce((a, s) => a + Math.max(2, Math.ceil(s.itens.length / NIVEIS)) + 1, 0);
  const COMPR = Math.max(24, MODULOS * MODULO + 12);   // comprimento do corredor

  /* o relevo de cada superfície, tirado da própria textura */
  const relevo = (tex, forca, escala) => {
    const pronto = normalPronta.get(tex);
    if (pronto) return { normalMap: pronto, normalScale: new THREE.Vector2(escala, escala) };
    const c = canvasDe.get(tex);
    if (!c) return {};
    const n = normalDe(c, forca);
    n.repeat.copy(tex.repeat);
    return { normalMap: n, normalScale: new THREE.Vector2(escala, escala) };
  };

  const matChao = new THREE.MeshStandardMaterial({ map: texs.carpete, roughness: 1, metalness: 0, color: 0xa99d97,
    envMapIntensity: 0.35, ...rugo(texs.carpete),
    ...relevo(texs.carpete, 0, 0.55) });
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(LARG + 1.8, COMPR + 3), matChao);
  chao.rotation.x = -Math.PI / 2; chao.position.set(0, 0, -COMPR / 2 + 7.5);
  chao.receiveShadow = true;
  cena.add(chao);

  const matForro = new THREE.MeshStandardMaterial({ map: texs.forro, roughness: 1, color: 0x6f6d67,
    envMapIntensity: 0.4, ...rugo(texs.forro), ...relevo(texs.forro, 0, 0.4) });
  const forro = new THREE.Mesh(new THREE.PlaneGeometry(LARG + 1.8, COMPR + 3), matForro);
  forro.rotation.x = Math.PI / 2; forro.position.set(0, ALT, -COMPR / 2 + 7.5);
  cena.add(forro);

  const matParede = new THREE.MeshStandardMaterial({ map: texs.parede, roughness: 1, color: 0x918b7e,
    envMapIntensity: 0.7, ...rugo(texs.parede),
    ...relevo(texs.parede, 0, 0.3) });
  [-1, 1].forEach(s => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(COMPR + 3, ALT), matParede);
    p.rotation.y = s * Math.PI / 2;
    p.position.set(s * (LARG / 2 + 0.9), ALT / 2, -COMPR / 2 + 7.5);
    cena.add(p);
  });

  const carregador = new THREE.TextureLoader();

  /* ---------- a placa da categoria ---------- */
  function fazPlaca(texto, w) {
    const [c, x] = tela(1024, 160);
    const g = x.createLinearGradient(0, 0, 0, 160);
    g.addColorStop(0, "#241a10"); g.addColorStop(.5, "#120d08"); g.addColorStop(1, "#1c140d");
    x.fillStyle = g; x.fillRect(0, 0, 1024, 160);
    x.strokeStyle = "rgba(232,205,160,.55)"; x.lineWidth = 3; x.strokeRect(7, 7, 1010, 146);
    x.shadowColor = "rgba(255,196,120,.9)"; x.shadowBlur = 26;
    x.fillStyle = "#FFE2B4";
    x.font = "600 72px Georgia,'Times New Roman',serif";
    x.textAlign = "center"; x.textBaseline = "middle";
    try { x.letterSpacing = "16px"; } catch (e) {}
    x.fillText(texto.toUpperCase(), 512, 86);
    x.shadowBlur = 0;
    granula(x, 1024, 160, 10);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: true });
    return new THREE.Mesh(new THREE.PlaneGeometry(w, w * 160 / 1024), mat);
  }


  /* ---------- a placa-bandeira da categoria ----------
     Sinalização de loja de verdade fica pendurada e perpendicular ao corredor,
     pra ser lida de longe. Chapada na parede você só lê quando já passou.
     E é caixa de luz: fundo claro, letra escura. Letra brilhante no escuro
     borra e vira mancha, que era o que estava acontecendo. */
  function caberTexto(x, texto, maxLarg, base, familia) {
    let t = base;
    x.font = "800 " + t + "px " + familia;
    while (x.measureText(texto).width > maxLarg && t > 20) {
      t -= 3;
      x.font = "800 " + t + "px " + familia;
    }
    return t;
  }

  function texBandeira(texto) {
    const W = 1024, H = 232;
    const [c, x] = tela(W, H);
    /* a chapa de acrílico acesa por trás */
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#f6e6c4"); g.addColorStop(.42, "#ecd6ab"); g.addColorStop(1, "#cdb183");
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    /* o tubo por dentro bate mais forte no meio */
    const q = x.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, W * 0.62);
    q.addColorStop(0, "rgba(255,252,240,.55)"); q.addColorStop(1, "rgba(255,252,240,0)");
    x.fillStyle = q; x.fillRect(0, 0, W, H);

    x.fillStyle = "#17120c";
    const fam = "'Arial Black','Helvetica Neue',Arial,sans-serif";
    try { x.letterSpacing = "7px"; } catch (e) {}
    const tam = caberTexto(x, texto.toUpperCase(), W - 110, 132, fam);
    x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(texto.toUpperCase(), W / 2, H / 2 + 4);

    /* moldura de alumínio */
    x.strokeStyle = "rgba(40,32,22,.55)"; x.lineWidth = 9; x.strokeRect(5, 5, W - 10, H - 10);
    x.strokeStyle = "rgba(255,245,220,.5)"; x.lineWidth = 3; x.strokeRect(14, 14, W - 28, H - 28);

    /* anos de poeira e um canto onde o tubo morreu */
    const sj = x.createLinearGradient(0, 0, W, 0);
    sj.addColorStop(0, "rgba(28,20,12,.46)"); sj.addColorStop(.3, "rgba(28,20,12,0)");
    sj.addColorStop(.78, "rgba(28,20,12,0)"); sj.addColorStop(1, "rgba(18,13,8,.6)");
    x.fillStyle = sj; x.fillRect(0, 0, W, H);
    x.fillStyle = "rgba(60,48,30,.2)"; x.fillRect(0, H - 26, W, 26);
    granula(x, W, H, 13);
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = Math.min(8, render.capabilities.getMaxAnisotropy());
    return tx;
  }

  const bandeiras = [];
  function penduraBandeira(texto, zPos, lado) {
    const grupo = new THREE.Group();
    grupo.position.set(lado * 0.42, 0, zPos);
    cena.add(grupo);

    const W = 0.95, H = W * 232 / 1024;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H),
      new THREE.MeshBasicMaterial({ map: texBandeira(texto), side: THREE.DoubleSide,
        toneMapped: true, transparent: true }));
    face.position.y = ALT - 0.265;
    grupo.add(face);

    /* a caixa por trás, pra não ser um adesivo flutuando */
    const cx = new THREE.Mesh(new THREE.BoxGeometry(W + 0.035, H + 0.035, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x100d0a, roughness: .62, metalness: .25 }));
    cx.position.set(0, ALT - 0.265, -0.045);
    grupo.add(cx);

    /* as hastes até o forro */
    const matH = new THREE.MeshStandardMaterial({ color: 0x2a251f, roughness: .5, metalness: .5 });
    [-1, 1].forEach(sg => {
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.224, 6), matH);
      h.position.set(sg * (W / 2 - 0.1), ALT - 0.128, -0.02);
      grupo.add(h);
    });

    bandeiras.push({ grupo, face, z: zPos });
    return grupo;
  }

  /* ---------- uma fita ---------- */
  /* proporção de VHS: 125 x 215 x 32 mm */
  const geoFitas = new Map();
  const U_CAPA = 0.86;                 // quanto da textura é a capa
  function geoDeFita(w) {
    const k = w.toFixed(3);
    if (!geoFitas.has(k)) {
      const g = new THREE.BoxGeometry(w, w * 1.72, w * 0.256);
      /* BoxGeometry monta as faces em ordem: +X, -X, +Y, -Y, +Z, -Z.
         Só a +Z (vértices 16 a 19) é a capa; o resto vai pra tarja. */
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        if (i >= 16 && i <= 19) uv.setX(i, uv.getX(i) * U_CAPA);
        else { uv.setX(i, (1 + U_CAPA) / 2); uv.setY(i, 0.5); }
      }
      uv.needsUpdate = true;
      g.clearGroups();
      geoFitas.set(k, g);
    }
    return geoFitas.get(k);
  }
  let prontas = 0;

  function fazFita(item, w = 0.125, brilho = 0.3) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x5c5248, roughness: .42, envMapIntensity: 1.3 });
    const m = new THREE.Mesh(geoDeFita(w), mat);
    if (item.capa) {
      carregador.load(item.capa, tx => {
        const img = tx.image;
        /* a capa à esquerda, a tarja preta da lateral à direita, na mesma folha */
        const lw = Math.max(2, Math.round(img.width / U_CAPA));
        const [c, x] = tela(lw, img.height);
        x.fillStyle = "#16120d"; x.fillRect(0, 0, lw, img.height);
        x.drawImage(img, 0, 0, img.width, img.height);
        const f = new THREE.CanvasTexture(c);
        f.colorSpace = THREE.SRGBColorSpace;
        f.anisotropy = Math.min(8, render.capabilities.getMaxAnisotropy());
        mat.map = f; mat.color.setHex(0xffffff);
        /* a capa é a fonte de luz da loja: no escuro ela precisa se ler sozinha */
        mat.emissiveMap = f; mat.emissive.setHex(0xffffff); mat.emissiveIntensity = brilho;
        mat.needsUpdate = true;
        tx.dispose();
        if (++prontas >= 4) aoPronto && aoPronto();
      }, undefined, () => { if (++prontas >= 4) aoPronto && aoPronto(); });
    }
    return m;
  }

  /* ==========================================================================
     ESTANTES: correm o corredor inteiro, dos dois lados.
     Cada seção ocupa um trecho; o resto é lombada genérica, pra encher.
     ========================================================================== */
  const matEstante    = new THREE.MeshStandardMaterial({ map: texs.madeira, roughness: 1, color: 0x6d6052,
    ...rugo(texs.madeira),
    envMapIntensity: 1.1, aoMap: oclusao(), aoMapIntensity: 0.85,
    ...relevo(texs.madeira, 0, 0.55) });
  const matEstanteEsc = new THREE.MeshStandardMaterial({ color: 0x191310, roughness: .99,
    aoMap: oclusao(), aoMapIntensity: 0.8 });
  const matFriso      = new THREE.MeshStandardMaterial({ map: texs.madeira, roughness: .82, color: 0x8b7d69,
    envMapIntensity: 1.5, aoMap: oclusao(), aoMapIntensity: 0.5, ...relevo(texs.madeira, 1.4, 0.4) });

  const geoPrat  = peca(MODULO, 0.034, PROF_EST, 0.005);
  const geoLat   = peca(0.038, 2.08, PROF_EST, 0.006);
  const geoCostas= peca(MODULO, 2.08, 0.018, 0.004);
  /* o friso da frente da prateleira: é a peça que mais identifica estante de
     loja, e de quebra tapa o pé das fitas, que é o que dá sensação de estoque */
  const geoFriso = peca(MODULO, 0.028, 0.013, 0.004);

  const caixas = [];     // as fitas clicáveis
  const grupos = [];     // um lado cada

  const Z0 = -1.2;                                   // onde começam as estantes
  const N_MOD = Math.floor((COMPR - 9) / MODULO);

  /* reserva um trecho pra cada seção, alternando os lados */
  const trechos = [];
  let cursor = 1;
  secoes.forEach((sec, si) => {
    const precisa = Math.max(2, Math.ceil(sec.itens.length / NIVEIS));
    const lado = si % 2 === 0 ? -1 : 1;
    trechos.push({ sec, lado, ini: cursor, n: precisa });
    cursor += precisa + 1;
  });

  const mapaTrecho = {};
  trechos.forEach(t => { for (let m = 0; m < t.n; m++) mapaTrecho[`${t.lado}|${t.ini + m}`] = t; });

  const dummy = new THREE.Object3D();
  const lombadas = [];

  [-1, 1].forEach(lado => {
    const grupo = new THREE.Group();
    grupo.position.x = lado * (LARG / 2 + PROF_EST / 2 - 0.01);
    grupo.rotation.y = lado * -Math.PI / 2;
    cena.add(grupo);

    const mCostas = [], mPrat = [], mLat = [], mFriso = [];

    for (let m = 0; m < N_MOD; m++) {
      const zc = Z0 - m * MODULO;
      const xLocal = zc * lado;
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      dummy.position.set(xLocal, 1.04, -PROF_EST / 2);
      dummy.updateMatrix(); mCostas.push(dummy.matrix.clone());
      for (let n = 0; n <= NIVEIS; n++) {
        dummy.position.set(xLocal, 0.2 + n * 0.37, 0);
        dummy.updateMatrix(); mPrat.push(dummy.matrix.clone());
      }
      dummy.position.set(xLocal - MODULO / 2, 1.04, 0);
      dummy.updateMatrix(); mLat.push(dummy.matrix.clone());
      for (let n = 0; n < NIVEIS; n++) {
        dummy.position.set(xLocal, 0.2 + n * 0.37 + 0.03, PROF_EST / 2 - 0.009);
        dummy.updateMatrix(); mFriso.push(dummy.matrix.clone());
      }

      /* lombada genérica: enche todo módulo; nos de seção ela fica em volta da fita */
      {
        const daSecao = !!mapaTrecho[`${lado}|${m}`];
        for (let n = 0; n < NIVEIS; n++) {
          const vazio = !daSecao && ((m * 7 + n * 13) % 11 < 3);
          if (vazio) continue;
          const vaos = daSecao
            ? [[-MODULO / 2 + 0.045, -0.28], [0.28, MODULO / 2 - 0.045]]
            : [[-MODULO / 2 + 0.045, MODULO / 2 - 0.045]];
          vaos.forEach(([de, ate]) => {
            let x = xLocal + de;
            while (x < xLocal + ate) {
              const esp = 0.019 + Math.random() * 0.016;
              if (x + esp > xLocal + ate) break;
              dummy.position.set(x + esp / 2, 0.2 + n * 0.37 + 0.1 + 0.018, -0.025);
              dummy.rotation.set(0, 0, (Math.random() - .5) * 0.07);
              dummy.scale.set(esp / 0.026, 0.88 + Math.random() * 0.22, 1);
              dummy.updateMatrix();
              lombadas.push({ m: dummy.matrix.clone(), lado, tom: 0.04 + Math.random() * 0.14 });
              x += esp + 0.002;
            }
          });
        }
      }
    }
    /* as três peças repetidas, cada uma numa malha só */
    [[geoCostas, matEstanteEsc, mCostas], [geoPrat, matEstante, mPrat],
     [geoLat, matEstante, mLat], [geoFriso, matFriso, mFriso]].forEach(([geo, mat, lista]) => {
      if (!lista.length) return;
      const im = new THREE.InstancedMesh(geo, mat, lista.length);
      lista.forEach((mm, i) => im.setMatrixAt(i, mm));
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = true; im.receiveShadow = true;
      grupo.add(im);
    });

    grupo.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    grupos.push({ lado, grupo });
  });

  /* a faixa escura onde a estante encontra o carpete: sem ela a estante
     parece flutuando um milímetro acima do chão. */
  (function assentaEstantes() {
    function texRodape() {
      const [c, x] = tela(16, 128);
      x.fillStyle = "#ffffff"; x.fillRect(0, 0, 16, 128);
      const g = x.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, "rgba(26,20,18,1)");
      g.addColorStop(.35, "rgba(132,120,114,1)");
      g.addColorStop(1, "rgba(255,255,255,1)");
      x.fillStyle = g; x.fillRect(0, 0, 16, 128);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      return tx;
    }
    const mat = new THREE.MeshBasicMaterial({ map: texRodape(), blending: THREE.MultiplyBlending,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: true });
    [-1, 1].forEach(lado => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(COMPR - 2, 0.3), mat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = Math.PI / 2;
      m.position.set(lado * (LARG / 2 - 0.15), 0.004, -COMPR / 2 + 6);
      m.renderOrder = 2;
      cena.add(m);
    });
  })();

  /* as lombadas genéricas, uma malha instanciada por lado */
  if (lombadas.length) {
    const geoLomb = new THREE.BoxGeometry(0.026, 0.19, 0.16);
    const matLomb = new THREE.MeshStandardMaterial({ color: 0x332d28, roughness: .5, envMapIntensity: 1.2 });
    const cor = new THREE.Color();
    grupos.forEach(g => {
      const meu = lombadas.map((L, i) => L.lado === g.lado ? i : -1).filter(i => i >= 0);
      if (!meu.length) return;
      const im = new THREE.InstancedMesh(geoLomb, matLomb, meu.length);
      meu.forEach((idx, k) => {
        im.setMatrixAt(k, lombadas[idx].m);
        /* preto de clamshell, com uns poucos títulos de etiqueta clara no meio */
        const claro = (idx * 29) % 9 === 0;
        cor.setHSL(0.045 + ((idx * 37) % 60) / 1400,
                   claro ? 0.2 : 0.05 + ((idx * 13) % 20) / 190,
                   claro ? 0.23 + lombadas[idx].tom * 0.45 : 0.055 + lombadas[idx].tom * 0.5);
        im.setColorAt(k, cor);
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      g.grupo.add(im);
    });
  }

  /* placas e fitas de cada seção */
  trechos.forEach(t => {
    const g = grupos.find(x => x.lado === t.lado).grupo;
    const zIni = Z0 - t.ini * MODULO;
    const zFim = Z0 - (t.ini + t.n - 1) * MODULO;
    const zMeio = (zIni + zFim) / 2;
    const xMeio = zMeio * t.lado;
    t.zMeio = zMeio;

    /* a bandeira fica um pouco ANTES da seção começar, pendurada no corredor:
       você lê o nome enquanto ainda está vindo, não quando já chegou. */
    penduraBandeira(t.sec.nome, zIni + MODULO * 0.56, t.lado);

    /* a melhor altura primeiro: nível 3 e 2 batem na linha do olho.
       Capa deitada no rodapé ou no alto da estante ninguém vê. */
    const ALTURA = [3, 2, 4, 1, 0];

    t.sec.itens.forEach((item, k) => {
      const nivel = ALTURA[k % NIVEIS];
      const mod = t.ini + Math.floor(k / NIVEIS);
      const zc = Z0 - mod * MODULO;
      const xLocal = zc * t.lado;
      const y = 0.2 + nivel * 0.37 + 0.103;

      /* locadora não expõe um exemplar: expõe a fileira de cópias do título.
         É o que enche a prateleira com a arte das capas em vez de lombada. */
      const copias = 3 + (k % 2);
      const meio = Math.floor((copias - 1) / 2);
      const fita = fazFita(item);
      for (let c = 0; c < copias; c++) {
        const m = c === 0 ? fita : new THREE.Mesh(fita.geometry, fita.material);
        const px = xLocal + (c - (copias - 1) / 2) * 0.1285;
        m.position.set(px, y, 0.035 - Math.abs(c - meio) * 0.0018);
        m.rotation.y = (Math.random() - .5) * 0.04;
        m.rotation.z = (Math.random() - .5) * 0.028;
        m.castShadow = true; m.receiveShadow = true;
        if (c === meio) {
          m.userData = { item, sec: t.sec, base: m.position.clone(), grupo: g, zMundo: zc };
          caixas.push(m);
        }
        g.add(m);
      }
    });
  });


  /* ==========================================================================
     A VITRINE DE LANÇAMENTOS: expositor de entrada, capas DE FRENTE.
     Em locadora a parede de lançamento era a peça central e ficava logo na
     porta, com as capas viradas pra frente. Aqui ela substitui a prateleira
     de "Lançamentos": o trabalho não aparece duas vezes, e quem entra já vê
     o que saiu por último sem precisar andar.
     ========================================================================== */
  const Z_VITRINE = 1.7;
  (function vitrineDeEntrada() {
    if (!vitrine.length) return;
    const g = new THREE.Group();
    g.position.set(-0.66, 0, Z_VITRINE);
    g.rotation.y = -0.30;
    cena.add(g);

    const CW = 0.94, CH = 1.70, CP = 0.22;
    const matCorpo = new THREE.MeshStandardMaterial({ color: 0x14100c, roughness: .68, metalness: .18 });
    const corpo = new THREE.Mesh(caixa(CW, CH, CP, 0.018), matCorpo);
    corpo.position.y = CH / 2;
    corpo.castShadow = true; corpo.receiveShadow = true;
    g.add(corpo);

    /* a caixa de luz por trás das capas */
    function texChapa() {
      const [c, x] = tela(256, 256);
      /* fundo de feltro escuro: vitrine de loja não é caixa de luz por trás
         da capa, senão a capa vira silhueta contra um estouro. */
      x.fillStyle = "#1b1813"; x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2200; i++) {
        x.fillStyle = "rgba(255,240,215," + (Math.random() * 0.05) + ")";
        x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
      }
      const q = x.createRadialGradient(128, 96, 10, 128, 96, 190);
      q.addColorStop(0, "rgba(150,130,100,.22)"); q.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = q; x.fillRect(0, 0, 256, 256);
      const sj = x.createLinearGradient(0, 0, 0, 256);
      sj.addColorStop(0, "rgba(0,0,0,.35)"); sj.addColorStop(.4, "rgba(0,0,0,0)");
      sj.addColorStop(1, "rgba(0,0,0,.45)");
      x.fillStyle = sj; x.fillRect(0, 0, 256, 256);
      granula(x, 256, 256, 12);
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
    }
    const chapa = new THREE.Mesh(new THREE.PlaneGeometry(CW - 0.09, 1.0),
      new THREE.MeshStandardMaterial({ map: texChapa(), roughness: .95, color: 0x4a4038 }));
    chapa.position.set(0, 1.08, CP / 2 + 0.004);
    g.add(chapa);

    /* a plaquinha miúda: a bandeira pendurada já diz o nome, essa diz o resto */
    function texMiuda() {
      const [c, x] = tela(640, 96);
      x.fillStyle = "#120e09"; x.fillRect(0, 0, 640, 96);
      x.strokeStyle = "rgba(232,205,160,.45)"; x.lineWidth = 2; x.strokeRect(6, 6, 628, 84);
      x.fillStyle = "#E8CDA0";
      x.font = "400 38px Georgia,'Times New Roman',serif";
      x.textAlign = "center"; x.textBaseline = "middle";
      try { x.letterSpacing = "9px"; } catch (e) {}
      x.fillText("NOVIDADES DA SEMANA", 320, 50);
      granula(x, 640, 96, 11);
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
    }
    const cab = new THREE.Mesh(new THREE.PlaneGeometry(CW - 0.14, (CW - 0.14) * 96 / 640),
      new THREE.MeshBasicMaterial({ map: texMiuda(), toneMapped: true }));
    cab.position.set(0, 1.57, CP / 2 + 0.006);
    g.add(cab);

    /* as capas, de frente, em fila */
    const n = Math.min(4, vitrine.length);
    const LC = 0.19, passoC = (CW - 0.08) / n;
    const secVit = { nome: "Lançamentos", vitrine: true };
    for (let i = 0; i < n; i++) {
      const item = vitrine[i];
      const f = fazFita(item, LC, 0.1);
      const px = -((n - 1) / 2) * passoC + i * passoC;
      f.position.set(px, 1.08, CP / 2 + 0.03);
      f.rotation.y = (Math.random() - .5) * 0.03;
      f.castShadow = true;
      f.userData = { item, sec: secVit, base: f.position.clone(), grupo: g,
                     zMundo: Z_VITRINE, escalaAberta: 1.42 };
      g.add(f);
      caixas.push(f);
    }

    /* o rodapé, com a cartela escrita à mão */
    function texCartela() {
      const [c, x] = tela(512, 128);
      x.fillStyle = "#cfc3a6"; x.fillRect(0, 0, 512, 128);
      x.fillStyle = "#2a2116";
      x.font = "italic 600 54px Georgia,serif"; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText("o que saiu agora", 256, 64);
      x.strokeStyle = "rgba(40,32,20,.4)"; x.lineWidth = 4; x.strokeRect(8, 8, 496, 112);
      granula(x, 512, 128, 16);
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
    }
    const cart = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.13),
      new THREE.MeshBasicMaterial({ map: texCartela(), toneMapped: true }));
    cart.position.set(-0.17, 0.44, CP / 2 + 0.004);
    cart.rotation.z = 0.035;
    g.add(cart);

    /* a luz de dentro da vitrine */
    const dentro = new THREE.PointLight(0xffe4ba, 1.5, 2.4, 2.0);
    dentro.position.set(0, 1.2, CP / 2 + 0.3);
    g.add(dentro);
    const calha = new THREE.SpotLight(0xfff2da, 3.4, 2.4, Math.PI / 3.4, 0.55, 1.5);
    calha.position.set(0, 1.70, CP / 2 + 0.26);
    calha.target.position.set(0, 0.9, CP / 2);
    g.add(calha); g.add(calha.target);

    const ct = contato(1.7, 0.9, 0.9);
    ct.position.set(0, 0.004, 0.06);
    g.add(ct);

    penduraBandeira("Lançamentos", Z_VITRINE + 0.2, -1);
  })();

  /* ---------- a porta da rua, atrás de quem entra ----------
     Não é pra ser olhada: é a fonte de luz fria que separa as primeiras
     estantes do fundo. Sem ela a entrada afunda no mesmo marrom do resto. */
  (function portaDaRua() {
    const Z_PORTA = 8.4;
    const matP = new THREE.MeshStandardMaterial({ color: 0x0d0f14, roughness: .9 });
    const lateral = (LARG + 1.8 - 1.25) / 2;
    [-1, 1].forEach(sg => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(lateral, ALT), matP);
      p.position.set(sg * (1.25 / 2 + lateral / 2), ALT / 2, Z_PORTA);
      p.rotation.y = Math.PI;
      cena.add(p);
    });
    const vidro = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 2.05),
      new THREE.MeshBasicMaterial({ color: 0x3b4a5e }));
    vidro.position.set(0, 1.03, Z_PORTA - 0.01);
    vidro.rotation.y = Math.PI;
    cena.add(vidro);
    const verga = new THREE.Mesh(new THREE.PlaneGeometry(1.25, ALT - 2.05), matP);
    verga.position.set(0, 2.05 + (ALT - 2.05) / 2, Z_PORTA);
    verga.rotation.y = Math.PI;
    cena.add(verga);

    const rua = new THREE.PointLight(0x8fb4d8, 3.4, 7.5, 1.8);
    rua.position.set(0, 1.6, Z_PORTA - 0.5);
    cena.add(rua);
  })();


  /* ==========================================================================
     O CHÃO DO SAGUÃO
     O terço de baixo do quadro era carpete liso e vazio. Em loja de verdade
     esse é justamente o pedaço mais sujo: capacho, trilha de pisada, caixote
     de promoção largado no corredor.
     ========================================================================== */
  (function chaoDoSaguao() {

    /* ---- o capacho da porta ---- */
    function texCapacho() {
      const [c, x] = tela(512, 320);
      x.fillStyle = "#15130f"; x.fillRect(0, 0, 512, 320);
      for (let i = 0; i < 2600; i++) {
        x.fillStyle = "rgba(255,255,255," + (Math.random() * 0.045) + ")";
        x.fillRect(Math.random() * 512, Math.random() * 320, 2, 5);
      }
      x.strokeStyle = "rgba(190,170,130,.3)"; x.lineWidth = 7;
      x.strokeRect(20, 20, 472, 280);
      x.fillStyle = "rgba(206,186,146,.42)";
      x.font = "700 56px Georgia,serif"; x.textAlign = "center"; x.textBaseline = "middle";
      try { x.letterSpacing = "11px"; } catch (e) {}
      x.fillText("SANTO ALCEU", 256, 143);
      x.font = "400 25px Georgia,serif";
      try { x.letterSpacing = "15px"; } catch (e) {}
      x.fillStyle = "rgba(206,186,146,.26)";
      x.fillText("VIDEO", 256, 196);
      /* o meio do capacho é onde todo mundo pisa */
      const g = x.createRadialGradient(256, 170, 20, 256, 170, 230);
      g.addColorStop(0, "rgba(0,0,0,.5)"); g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g; x.fillRect(0, 0, 512, 320);
      granula(x, 512, 320, 16);
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
    }
    const cap = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.94),
      new THREE.MeshStandardMaterial({ map: texCapacho(), roughness: .99 }));
    cap.rotation.x = -Math.PI / 2;
    cap.rotation.z = 0.035;
    cap.position.set(-0.05, 0.006, 3.95);
    cap.receiveShadow = true;
    cena.add(cap);

    /* ---- a trilha de pisada no carpete ---- */
    function texTrilha() {
      const [c, x] = tela(64, 512);
      x.fillStyle = "#ffffff"; x.fillRect(0, 0, 64, 512);
      const g = x.createLinearGradient(0, 0, 64, 0);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(.22, "rgba(140,126,116,1)");
      g.addColorStop(.5, "rgba(108,96,88,1)");
      g.addColorStop(.78, "rgba(140,126,116,1)");
      g.addColorStop(1, "rgba(255,255,255,1)");
      x.fillStyle = g; x.fillRect(0, 0, 64, 512);
      for (let i = 0; i < 300; i++) {
        const v = 150 + Math.random() * 90;
        x.fillStyle = "rgba(" + v + "," + v + "," + v + ",.25)";
        x.fillRect(8 + Math.random() * 48, Math.random() * 512, 5, 9);
      }
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
    }
    const tr = new THREE.Mesh(new THREE.PlaneGeometry(1.25, COMPR - 2),
      new THREE.MeshBasicMaterial({ map: texTrilha(), blending: THREE.MultiplyBlending,
        transparent: true, depthWrite: false, toneMapped: true }));
    tr.rotation.x = -Math.PI / 2;
    tr.position.set(0, 0.0035, -COMPR / 2 + 6);
    tr.renderOrder = 1;
    cena.add(tr);

    /* ---- o caixote de promoção largado no meio do saguão ---- */
    const g = new THREE.Group();
    g.position.set(0.6, 0, -0.3);
    g.rotation.y = -0.62;
    cena.add(g);

    const matCx = new THREE.MeshStandardMaterial({ map: texs.madeira, color: 0x7d6a54,
      roughness: .9, ...relevo(texs.madeira, 1.6, 0.45) });
    const CL = 0.68, CA = 0.46, CPf = 0.46;
    const fundo = new THREE.Mesh(caixa(CL, 0.03, CPf, 0.006), matCx);
    fundo.position.y = 0.3;
    g.add(fundo);
    [[CL, 0.3, 0.022, 0, CPf / 2], [CL, 0.3, 0.022, 0, -CPf / 2],
     [0.022, 0.3, CPf, CL / 2, 0], [0.022, 0.3, CPf, -CL / 2, 0]].forEach(([a, b, c2, px, pz]) => {
      const p = new THREE.Mesh(caixa(a, b, c2, 0.005), matCx);
      p.position.set(px, 0.45, pz);
      g.add(p);
    });
    /* os pés */
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      const pe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.05), matCx);
      pe.position.set(sx * (CL / 2 - 0.05), 0.15, sz * (CPf / 2 - 0.05));
      g.add(pe);
    });

    /* as fitas dentro, deitadas pra trás, como em cesto de promoção */
    const geoC = new THREE.BoxGeometry(0.125, 0.215, 0.03);
    const matC = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: .88 });
    const im = new THREE.InstancedMesh(geoC, matC, 13);
    const d2 = new THREE.Object3D();
    const cor = new THREE.Color();
    for (let i = 0; i < 13; i++) {
      d2.position.set(-0.26 + i * 0.043 + (Math.random() - .5) * 0.01, 0.44, 0.0);
      d2.rotation.set(-0.95 + (Math.random() - .5) * 0.1, Math.PI / 2, 0);
      d2.scale.set(1, 1, 1);
      d2.updateMatrix();
      im.setMatrixAt(i, d2.matrix);
      cor.setHSL(0.06 + (i % 5) / 90, 0.16, 0.07 + (i % 4) * 0.03);
      im.setColorAt(i, cor);
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = true;
    g.add(im);

    /* o cartaz colado na frente */
    function texCartaz() {
      const [c, x] = tela(512, 256);
      x.fillStyle = "#d8cba6"; x.fillRect(0, 0, 512, 256);
      x.fillStyle = "#19140d";
      x.font = "800 150px 'Arial Black',Arial,sans-serif";
      x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText("2 POR 1", 256, 112);
      x.font = "400 38px Georgia,serif";
      try { x.letterSpacing = "7px"; } catch (e) {}
      x.fillText("ate domingo", 256, 204);
      x.strokeStyle = "rgba(30,24,14,.45)"; x.lineWidth = 6; x.strokeRect(10, 10, 492, 236);
      const sj = x.createLinearGradient(0, 0, 0, 256);
      sj.addColorStop(0, "rgba(40,30,16,.05)"); sj.addColorStop(1, "rgba(40,30,16,.42)");
      x.fillStyle = sj; x.fillRect(0, 0, 512, 256);
      granula(x, 512, 256, 18);
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
    }
    const cz = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.23),
      new THREE.MeshStandardMaterial({ map: texCartaz(), roughness: .96 }));
    cz.position.set(0.0, 0.45, CPf / 2 + 0.014);
    cz.rotation.z = -0.045;
    g.add(cz);

    const ct = contato(1.5, 1.1, 0.9);
    ct.position.set(0, 0.004, 0);
    g.add(ct);

    /* ---- umas fitas caídas no carpete ---- */
    const soltas = new THREE.InstancedMesh(geoC,
      new THREE.MeshStandardMaterial({ color: 0x191310, roughness: .9 }), 6);
    [[-0.52, 4.3, 0.7], [0.68, 2.1, 2.3], [-0.3, 0.4, 1.1],
     [0.55, 5.0, 0.2], [-0.74, 2.8, 2.9], [0.2, 1.3, 1.8]].forEach(([px, pz, rr], i) => {
      d2.position.set(px, 0.016, pz);
      d2.rotation.set(-Math.PI / 2, 0, rr);
      d2.scale.set(1, 1, 1);
      d2.updateMatrix();
      soltas.setMatrixAt(i, d2.matrix);
    });
    soltas.instanceMatrix.needsUpdate = true;
    soltas.receiveShadow = true;
    cena.add(soltas);
  })();

  /* ==========================================================================
     O FUNDO: a parede com o vão, e atrás dela o quarto do 313.
     ========================================================================== */
  const Z_FUNDO = -COMPR + 6;        // onde fica a parede do corredor
  const VAO = 1.15;                  // largura da porta
  const QL = 4.6, QP = 4.4, QA = 2.6; // quarto: largura, profundidade, pé direito
  const Z_QUARTO = Z_FUNDO - QP / 2;

  /* a parede do fundo, em dois pedaços e uma verga, pra deixar o vão */
  (function paredeComVao() {
    /* a parede do fundo é curta: a textura do corredor repetida aqui vira chapa.
       Então ela ganha material próprio, com repetição folgada. */
    const mapaF = texs.parede.clone();
    mapaF.needsUpdate = true;
    mapaF.repeat.set(1.6, 1.1);
    const matFundo = new THREE.MeshStandardMaterial({ map: mapaF, roughness: .95, color: 0xbfbaad });
    const lado = (LARG + 1.8 - VAO) / 2;
    [-1, 1].forEach(sg => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(lado, ALT), matFundo);
      p.position.set(sg * (VAO / 2 + lado / 2), ALT / 2, Z_FUNDO);
      p.receiveShadow = true;
      cena.add(p);
    });
    const verga = new THREE.Mesh(new THREE.PlaneGeometry(VAO, ALT - 2.1), matFundo);
    verga.position.set(0, 2.1 + (ALT - 2.1) / 2, Z_FUNDO);
    cena.add(verga);
    /* o batente */
    const matBat = new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: .9 });
    [-1, 1].forEach(sg => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.1, 0.16), matBat);
      m.position.set(sg * (VAO / 2 + 0.035), 1.05, Z_FUNDO);
      cena.add(m);
    });
    const topo = new THREE.Mesh(new THREE.BoxGeometry(VAO + 0.14, 0.07, 0.16), matBat);
    topo.position.set(0, 2.13, Z_FUNDO);
    cena.add(topo);
  })();

  /* ---------- o quarto ---------- */
  const quarto = new THREE.Group();
  quarto.position.set(0, 0, Z_QUARTO);
  cena.add(quarto);

  /* assoalho de madeira */
  function texTabua() {
    const [c, x] = tela(512, 512);
    x.fillStyle = "#3c2a1c"; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 8; i++) {
      const y0 = i * 64;
      x.fillStyle = `rgb(${54 + Math.random()*22|0},${36 + Math.random()*16|0},${22 + Math.random()*12|0})`;
      x.fillRect(0, y0, 512, 62);
      for (let k = 0; k < 26; k++) {
        x.strokeStyle = `rgba(28,18,10,${.1 + Math.random()*.26})`;
        x.lineWidth = .5 + Math.random()*1.6;
        x.beginPath();
        const yy = y0 + Math.random()*62;
        x.moveTo(0, yy); x.bezierCurveTo(160, yy+(Math.random()-.5)*8, 340, yy+(Math.random()-.5)*8, 512, yy);
        x.stroke();
      }
      x.strokeStyle = "rgba(14,9,5,.85)"; x.lineWidth = 2;
      x.beginPath(); x.moveTo(0, y0 + 63); x.lineTo(512, y0 + 63); x.stroke();
    }
    granula(x, 512, 512, 16);
    return daTela(c, 3, 3);
  }
  const chaoQ = new THREE.Mesh(new THREE.PlaneGeometry(QL, QP),
    new THREE.MeshStandardMaterial({ map: texTabua(), roughness: .88, color: 0xd8c8b4 }));
  chaoQ.rotation.x = -Math.PI / 2;
  chaoQ.receiveShadow = true;
  quarto.add(chaoQ);

  const forroQ = new THREE.Mesh(new THREE.PlaneGeometry(QL, QP),
    new THREE.MeshStandardMaterial({ color: 0x6b6256, roughness: 1 }));
  forroQ.rotation.x = Math.PI / 2; forroQ.position.y = QA;
  quarto.add(forroQ);

  /* papel de parede meio descascado */
  function texPapel() {
    const [c, x] = tela(256, 256);
    x.fillStyle = "#6a5a46"; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 32) {
      x.strokeStyle = "rgba(42,33,22,.3)"; x.lineWidth = 1;
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.stroke();
    }
    /* encardido de cima pra baixo, sem mancha dura */
    const sujo = x.createLinearGradient(0, 0, 0, 256);
    sujo.addColorStop(0, "rgba(22,15,9,.42)");
    sujo.addColorStop(.35, "rgba(22,15,9,.06)");
    sujo.addColorStop(1, "rgba(22,15,9,.3)");
    x.fillStyle = sujo; x.fillRect(0, 0, 256, 256);
    /* um friso de papel de parede antigo */
    for (let i = 8; i < 256; i += 32) {
      x.strokeStyle = "rgba(96,80,58,.2)"; x.lineWidth = 3;
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.stroke();
    }
    granula(x, 256, 256, 18);
    return daTela(c, 4, 2);
  }
  const matPapel = new THREE.MeshStandardMaterial({ map: texPapel(), roughness: .95, color: 0xbcae98 });
  [[-QL/2, Math.PI/2], [QL/2, -Math.PI/2]].forEach(([px, ry]) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(QP, QA), matPapel);
    p.rotation.y = ry; p.position.set(px, QA/2, 0);
    p.receiveShadow = true;
    quarto.add(p);
  });
  const fundoQ = new THREE.Mesh(new THREE.PlaneGeometry(QL, QA), matPapel);
  fundoQ.position.set(0, QA/2, -QP/2);
  fundoQ.receiveShadow = true;
  quarto.add(fundoQ);
  /* a parede de trás do quarto, vista de dentro, com o vão */
  (function tras() {
    const lado = (QL - VAO) / 2;
    [-1, 1].forEach(sg => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(lado, QA), matPapel);
      p.rotation.y = Math.PI;
      p.position.set(sg * (VAO/2 + lado/2), QA/2, QP/2);
      quarto.add(p);
    });
    const v = new THREE.Mesh(new THREE.PlaneGeometry(VAO, QA - 2.1), matPapel);
    v.rotation.y = Math.PI; v.position.set(0, 2.1 + (QA-2.1)/2, QP/2);
    quarto.add(v);
  })();

  /* a cama, com a colcha vermelha da capa */
  (function cama() {
    const cx = -QL/2 + 0.95, cz = -0.5;
    const matMad = new THREE.MeshStandardMaterial({ map: texs.madeira, color: 0x8a7458,
      roughness: .86, ...relevo(texs.madeira, 1.6, 0.4) });
    const base = new THREE.Mesh(caixa(1.45, 0.3, 2.0, 0.016), matMad);
    base.position.set(cx, 0.15, cz);
    quarto.add(base);

    /* a colcha: tecido com dobra, não um tijolo vermelho */
    function texColcha() {
      const [c, x] = tela(256, 256);
      x.fillStyle = "#5a1018"; x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2400; i++) {
        x.fillStyle = `rgba(${90+Math.random()*50|0},${18+Math.random()*22|0},${22+Math.random()*22|0},${.18+Math.random()*.3})`;
        x.fillRect(Math.random()*256, Math.random()*256, 1 + Math.random()*2, 1);
      }
      for (let i = 0; i < 20; i++) {
        x.strokeStyle = `rgba(18,4,6,${.1+Math.random()*.2})`;
        x.lineWidth = 2 + Math.random()*6;
        x.beginPath();
        const y0 = Math.random()*256;
        x.moveTo(0, y0);
        x.bezierCurveTo(90, y0+(Math.random()-.5)*44, 170, y0+(Math.random()-.5)*44, 256, y0+(Math.random()-.5)*20);
        x.stroke();
      }
      granula(x, 256, 256, 14);
      return daTela(c, 1, 1.4);
    }
    const texC = texColcha();
    const matColcha = new THREE.MeshStandardMaterial({ map: texC, color: 0xb09a92,
      roughness: 1, ...relevo(texC, 2.6, 1.0) });
    const colcha = new THREE.Mesh(caixa(1.52, 0.17, 2.04, 0.05, 3), matColcha);
    colcha.position.set(cx, 0.37, cz);
    quarto.add(colcha);
    /* a dobra de cima, virada */
    const dobra = new THREE.Mesh(caixa(1.52, 0.06, 0.42, 0.028, 2), matColcha);
    dobra.position.set(cx, 0.47, cz - 0.74);
    dobra.rotation.x = -0.05;
    quarto.add(dobra);

    const matTrav = new THREE.MeshStandardMaterial({ color: 0x6e6457, roughness: .98 });
    [-0.3, 0.3].forEach(dx => {
      const trav = new THREE.Mesh(caixa(0.56, 0.14, 0.38, 0.06, 3), matTrav);
      trav.position.set(cx + dx, 0.52, cz - 0.72);
      trav.rotation.z = dx * 0.08;
      quarto.add(trav);
    });

    const cabe = new THREE.Mesh(caixa(1.5, 0.78, 0.08, 0.014), matMad);
    cabe.position.set(cx, 0.5, cz - 1.02);
    quarto.add(cabe);

    [base, colcha, dobra, cabe].forEach(m => { m.castShadow = true; m.receiveShadow = true; });
    const ct = contato(2.1, 2.6, 0.85);
    ct.position.set(cx, 0.004, cz);
    quarto.add(ct);
  })();

  /* a cômoda com a TV */
  const tvQ = { tela: null, luz: null };
  (function comoda() {
    const matMad = new THREE.MeshStandardMaterial({ color: 0x46321f, roughness: .85 });
    const c = new THREE.Mesh(caixa(1.05, 0.82, 0.48, 0.015), matMad);
    c.position.set(QL/2 - 0.75, 0.41, -0.7);
    c.castShadow = true; c.receiveShadow = true;
    quarto.add(c);
    /* as gavetas, em relevo, com puxador */
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Mesh(caixa(0.9, 0.21, 0.025, 0.008), matMad);
      g.position.set(QL/2 - 0.75, 0.17 + i * 0.25, -0.452);
      g.castShadow = true;
      quarto.add(g);
      const pux = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.17, 8),
        new THREE.MeshStandardMaterial({ color: 0x6e5a3e, roughness: .45, metalness: .75 }));
      pux.rotation.z = Math.PI / 2;
      pux.position.set(QL/2 - 0.75, 0.17 + i * 0.25, -0.428);
      quarto.add(pux);
    }
    const ctC = contato(1.5, 0.95, 0.8);
    ctC.position.set(QL/2 - 0.75, 0.004, -0.7);
    quarto.add(ctC);
    /* a televisão */
    const cxTv = new THREE.Mesh(caixa(0.66, 0.56, 0.54, 0.022),
      new THREE.MeshStandardMaterial({ color: 0x24201c, roughness: .74 }));
    cxTv.position.set(QL/2 - 0.75, 1.1, -0.7);
    cxTv.rotation.y = -0.42;
    cxTv.castShadow = true; cxTv.receiveShadow = true;
    quarto.add(cxTv);
    const tela2 = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.41),
      new THREE.MeshBasicMaterial({ color: 0x8fa6c0 }));
    /* o visualizer do disco rodando na TV */
    (function poeVisualizer() {
      const v = document.createElement("video");
      v.src = "mundo/loops/lua-visualizer.mp4";
      v.loop = true; v.muted = true; v.defaultMuted = true;
      v.playsInline = true; v.setAttribute("playsinline", ""); v.preload = "auto";
      v.addEventListener("playing", () => {
        const tx = new THREE.VideoTexture(v);
        tx.colorSpace = THREE.SRGBColorSpace;
        tx.minFilter = THREE.LinearFilter; tx.magFilter = THREE.LinearFilter;
        tx.generateMipmaps = false;
        tela2.material.map = tx;
        tela2.material.color.setHex(0xffffff);
        tela2.material.needsUpdate = true;
        tvQ.temVideo = true;
      }, { once: true });
      v.play().catch(() => {});
      tvQ.video = v;
    })();
    tela2.position.set(0, 0.02, 0.276);
    cxTv.add(tela2);
    tvQ.tela = tela2;
    const luz = new THREE.PointLight(0x86a8d8, 3.2, 5.2, 1.7);
    luz.position.set(QL/2 - 1.0, 1.15, -0.35);
    quarto.add(luz);
    tvQ.luz = luz;
  })();

  /* o abajur de luz vermelha */
  (function abajur() {
    const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 1.3, 8),
      new THREE.MeshStandardMaterial({ color: 0x2a2520, roughness: .7, metalness: .5 }));
    haste.position.set(-QL/2 + 0.35, 0.65, 0.9);
    quarto.add(haste);
    const cupula = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.24, 12, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x8a2b2b, roughness: .85,
        emissive: 0x3a0a0a, side: THREE.DoubleSide }));
    cupula.position.set(-QL/2 + 0.35, 1.36, 0.9);
    quarto.add(cupula);
    /* a lâmpada em si, só pro brilho */
    const bulbo = new THREE.PointLight(0xff5a44, 2.2, 3.2, 1.9);
    bulbo.position.set(-QL/2 + 0.35, 1.26, 0.9);
    quarto.add(bulbo);
    /* o foco que projeta a sombra da cama e da cômoda no chão e na parede */
    const foco = new THREE.SpotLight(0xff6a4e, 16, 7.5, Math.PI / 2.9, 0.85, 1.6);
    foco.position.set(-QL/2 + 0.35, 1.3, 0.9);
    foco.target.position.set(0.4, 0, -0.9);
    foco.castShadow = true;
    foco.shadow.mapSize.set(toque ? 512 : 1024, toque ? 512 : 1024);
    foco.shadow.camera.near = 0.3;
    foco.shadow.camera.far = 8;
    foco.shadow.bias = -0.0016;
    foco.shadow.normalBias = 0.02;
    quarto.add(foco);
    quarto.add(foco.target);
  })();

  /* a capa do disco, encostada na parede do fundo, iluminada */
  const capaDisco = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62),
    new THREE.MeshStandardMaterial({ color: 0x5a5248, roughness: .6 }));
  capaDisco.position.set(0.25, 0.95, -QP/2 + 0.04);
  capaDisco.userData = { tipo: "disco", item: { id: "__disco", nome: "Fragmento de Memória Remota" },
                         base: capaDisco.position.clone() };
  quarto.add(capaDisco);
  carregador.load("capas/fmr.jpg", tx => {
    tx.colorSpace = THREE.SRGBColorSpace;
    capaDisco.material.map = tx;
    capaDisco.material.color.setHex(0xffffff);
    capaDisco.material.needsUpdate = true;
  }, undefined, () => {});
  const prateleiraDisco = new THREE.Mesh(caixa(1.1, 0.055, 0.22, 0.01),
    new THREE.MeshStandardMaterial({ map: texs.madeira, color: 0x8a7458, roughness: .84,
      ...relevo(texs.madeira, 1.4, 0.35) }));
  prateleiraDisco.position.set(0.25, 0.62, -QP/2 + 0.12);
  prateleiraDisco.castShadow = true; prateleiraDisco.receiveShadow = true;
  quarto.add(prateleiraDisco);
  capaDisco.castShadow = true;
  const spot = new THREE.PointLight(0xffd9a8, 2.4, 2.6, 2.0);
  spot.position.set(0.25, 1.5, -QP/2 + 0.55);
  quarto.add(spot);

  /* ==========================================================================
     VESTIR O QUARTO: quarto vazio parece maquete.
     ========================================================================== */
  (function vesteQuarto() {
    let r = 91;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };

    /* roupa jogada na cama e no chão */
    const panos = [0x2e2a24, 0x3a2420, 0x24262c, 0x332d22];
    for (let i = 0; i < 7; i++) {
      const cor = panos[i % panos.length];
      const mat = new THREE.MeshStandardMaterial({ color: cor, roughness: 1 });
      const l = 0.22 + rnd() * 0.3, p = 0.16 + rnd() * 0.26;
      const m = new THREE.Mesh(caixa(l, 0.035 + rnd() * 0.05, p, 0.022, 2), mat);
      if (i < 3) m.position.set(-QL/2 + 0.6 + rnd() * 0.7, 0.47, -1.0 + rnd() * 0.9);
      else       m.position.set(-QL/2 + 0.5 + rnd() * 1.9, 0.03, 0.2 + rnd() * 1.3);
      m.rotation.y = rnd() * Math.PI;
      m.rotation.z = (rnd() - .5) * 0.12;
      m.castShadow = true; m.receiveShadow = true;
      quarto.add(m);
    }

    /* pilha de fita no chão, do lado da cômoda */
    const matFita = new THREE.MeshStandardMaterial({ color: 0x1d1611, roughness: .9 });
    const geoF = caixa(0.112, 0.028, 0.196, 0.006);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(geoF, matFita);
      m.position.set(QL/2 - 1.45 + (rnd() - .5) * 0.08, 0.016 + i * 0.029, -0.1 + (rnd() - .5) * 0.1);
      m.rotation.y = (rnd() - .5) * 0.5;
      m.castShadow = true; m.receiveShadow = true;
      quarto.add(m);
    }
    const ctF = contato(0.5, 0.6, 0.7);
    ctF.position.set(QL/2 - 1.45, 0.003, -0.1);
    quarto.add(ctF);

    /* o copo em cima da cômoda */
    const copo = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.1, 14, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xbfc8cc, roughness: .18, metalness: 0,
        transparent: true, opacity: .34, side: THREE.DoubleSide }));
    copo.position.set(QL/2 - 1.18, 0.87, -0.52);
    quarto.add(copo);
    const resto = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.026, 0.03, 14),
      new THREE.MeshStandardMaterial({ color: 0x3a2a14, roughness: .3 }));
    resto.position.set(QL/2 - 1.18, 0.835, -0.52);
    quarto.add(resto);

    /* o fio da TV, pendurado atrás da cômoda */
    const curva = new THREE.CatmullRomCurve3([
      new THREE.Vector3(QL/2 - 0.75, 0.86, -0.92),
      new THREE.Vector3(QL/2 - 0.62, 0.42, -0.98),
      new THREE.Vector3(QL/2 - 0.52, 0.06, -1.02),
      new THREE.Vector3(QL/2 - 0.2,  0.015, -1.4),
      new THREE.Vector3(QL/2 - 0.1,  0.015, -QP/2 + 0.16)
    ]);
    const fio = new THREE.Mesh(new THREE.TubeGeometry(curva, 28, 0.008, 6, false),
      new THREE.MeshStandardMaterial({ color: 0x14100d, roughness: .75 }));
    fio.castShadow = true;
    quarto.add(fio);

    /* a tomada na parede */
    const tom = new THREE.Mesh(caixa(0.075, 0.075, 0.012, 0.006),
      new THREE.MeshStandardMaterial({ color: 0xc8c0ac, roughness: .55 }));
    tom.position.set(QL/2 - 0.1, 0.17, -QP/2 + 0.012);
    quarto.add(tom);

    /* cartaz na parede, do lado da capa */
    function texCartaz() {
      const [c, x] = tela(256, 362);
      x.fillStyle = "#17120d"; x.fillRect(0, 0, 256, 362);
      const g = x.createLinearGradient(0, 0, 0, 362);
      g.addColorStop(0, "#2a1d14"); g.addColorStop(1, "#0f0b08");
      x.fillStyle = g; x.fillRect(0, 0, 256, 362);
      x.strokeStyle = "rgba(232,205,160,.3)"; x.lineWidth = 2;
      x.strokeRect(10, 10, 236, 342);
      x.fillStyle = "#E8CDA0";
      x.font = "600 25px Georgia,serif"; x.textAlign = "center";
      x.fillText("SANTO ALCEU", 128, 56);
      x.font = "300 19px Georgia,serif";
      x.fillStyle = "rgba(237,230,214,.62)";
      x.fillText("FRAGMENTO DE", 128, 300);
      x.fillText("MEMÓRIA REMOTA", 128, 324);
      /* um losango simples no meio */
      x.save(); x.translate(128, 180); x.rotate(Math.PI / 4);
      x.strokeStyle = "rgba(232,205,160,.5)"; x.lineWidth = 3;
      x.strokeRect(-46, -46, 92, 92); x.restore();
      granula(x, 256, 362, 14);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      return tx;
    }
    const cartaz = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.65),
      new THREE.MeshStandardMaterial({ map: texCartaz(), roughness: .92 }));
    cartaz.position.set(-1.15, 1.42, -QP/2 + 0.012);
    cartaz.rotation.z = -0.018;
    quarto.add(cartaz);

    /* uma caixa de papelão no canto */
    const cxp = new THREE.Mesh(caixa(0.44, 0.34, 0.36, 0.012),
      new THREE.MeshStandardMaterial({ color: 0x6a553a, roughness: .98 }));
    cxp.position.set(QL/2 - 0.4, 0.17, QP/2 - 0.85);
    cxp.rotation.y = 0.3;
    cxp.castShadow = true; cxp.receiveShadow = true;
    quarto.add(cxp);
    const ctCx = contato(0.75, 0.68, 0.75);
    ctCx.position.set(QL/2 - 0.4, 0.003, QP/2 - 0.85);
    quarto.add(ctCx);

    /* rodapé, nas quatro paredes */
    const matRod = new THREE.MeshStandardMaterial({ map: texs.madeira, color: 0x6a5a46,
      roughness: .8, ...relevo(texs.madeira, 1.2, 0.3) });
    [[0, -QP/2 + 0.01, QL, 0], [0, QP/2 - 0.01, QL, Math.PI],
     [-QL/2 + 0.01, 0, QP, Math.PI/2], [QL/2 - 0.01, 0, QP, -Math.PI/2]].forEach(([px, pz, larg, ry]) => {
      const m = new THREE.Mesh(caixa(larg, 0.095, 0.02, 0.005), matRod);
      m.position.set(px, 0.047, pz);
      m.rotation.y = ry;
      m.receiveShadow = true;
      quarto.add(m);
    });
  })();

  /* a luz que escapa pela porta, vista do corredor */
  const luzPorta = new THREE.PointLight(0xff8a42, 5.4, 11.5, 1.55);
  luzPorta.position.set(0, 1.3, Z_FUNDO + 0.4);
  cena.add(luzPorta);

  /* ==========================================================================
     O BALCÃO: logo na entrada, à direita. É onde mora o contato.
     ========================================================================== */
  const telefone = new THREE.Group();
  let alvoDoFone = null;
  (function balcao() {
    const g = new THREE.Group();
    g.position.set(LARG / 2 + 0.26, 0, 0.5);
    g.rotation.y = -0.3;
    cena.add(g);

    const matMad = new THREE.MeshStandardMaterial({ map: texs.madeira, color: 0x9d8a70,
      roughness: .72, ...relevo(texs.madeira, 1.8, 0.5) });
    const matEsc = new THREE.MeshStandardMaterial({ color: 0x1c1610, roughness: .92 });

    /* o corpo e o tampo */
    const corpo2 = new THREE.Mesh(caixa(1.9, 0.92, 0.62, 0.016), matEsc);
    corpo2.position.set(0, 0.46, 0);
    corpo2.castShadow = true; corpo2.receiveShadow = true;
    g.add(corpo2);
    const tampo = new THREE.Mesh(caixa(2.06, 0.055, 0.74, 0.012), matMad);
    tampo.position.set(0, 0.945, 0);
    tampo.castShadow = true; tampo.receiveShadow = true;
    g.add(tampo);
    /* a saia da frente, em painel */
    for (let i = -1; i <= 1; i++) {
      const pn = new THREE.Mesh(caixa(0.56, 0.62, 0.02, 0.008), matMad);
      pn.position.set(i * 0.62, 0.5, 0.315);
      g.add(pn);
    }
    const ct = contato(2.6, 1.3, 0.85);
    ct.position.set(0, 0.004, 0);
    g.add(ct);

    /* a registradora */
    const reg = new THREE.Mesh(caixa(0.4, 0.26, 0.34, 0.018),
      new THREE.MeshStandardMaterial({ color: 0x33302a, roughness: .62 }));
    reg.position.set(-0.6, 1.1, -0.04);
    reg.rotation.y = 0.24;
    reg.castShadow = true;
    g.add(reg);
    const visor = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.07),
      new THREE.MeshBasicMaterial({ color: 0x2e4a33 }));
    visor.position.set(-0.52, 1.24, 0.1);
    visor.rotation.set(-0.5, 0.24, 0);
    g.add(visor);

    /* a caderneta de sócio, aberta */
    const cad = new THREE.Mesh(caixa(0.34, 0.016, 0.26, 0.004),
      new THREE.MeshStandardMaterial({ color: 0x8a7f66, roughness: .98 }));
    cad.position.set(0.12, 0.98, 0.1);
    cad.rotation.y = -0.4;
    cad.castShadow = true;
    g.add(cad);
    const caneta = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.13, 6),
      new THREE.MeshStandardMaterial({ color: 0x1a2a4a, roughness: .5 }));
    caneta.position.set(0.2, 0.995, 0.03);
    caneta.rotation.set(Math.PI / 2, 0, 0.7);
    g.add(caneta);

    /* o telefone: é ele que abre o contato */
    const matFone = new THREE.MeshStandardMaterial({ color: 0x1d1b19, roughness: .52 });
    const base = new THREE.Mesh(caixa(0.26, 0.09, 0.22, 0.024), matFone);
    base.position.set(0, 0.045, 0);
    telefone.add(base);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 20),
      new THREE.MeshStandardMaterial({ color: 0x55504a, roughness: .42, metalness: .2 }));
    disc.position.set(0, 0.096, 0.01);
    telefone.add(disc);
    const fone = new THREE.Mesh(caixa(0.26, 0.055, 0.07, 0.026), matFone);
    fone.position.set(0, 0.13, -0.055);
    telefone.add(fone);
    [-1, 1].forEach(sg => {
      const bocal = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.05, 12), matFone);
      bocal.position.set(sg * 0.105, 0.125, -0.055);
      telefone.add(bocal);
    });
    /* o fio em espiral */
    const pts = [];
    for (let i = 0; i <= 60; i++) {
      const u = i / 60;
      pts.push(new THREE.Vector3(
        -0.13 - u * 0.17 + Math.sin(u * 34) * 0.016,
        0.1 - u * 0.055 + Math.cos(u * 34) * 0.016,
        -0.05 - u * 0.02));
    }
    const fio = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.006, 5, false),
      new THREE.MeshStandardMaterial({ color: 0x14100d, roughness: .7 }));
    telefone.add(fio);

    telefone.position.set(0.72, 0.975, -0.02);
    telefone.rotation.y = -0.5;
    telefone.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    /* um alvo invisível por cima do telefone, pra pegar o clique */
    const alvoFone = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.3),
      new THREE.MeshBasicMaterial({ visible: false }));
    alvoFone.position.set(0, 0.09, -0.02);
    alvoFone.userData = { tipo: "balcao", item: { id: "__contato", nome: "Contato" } };
    telefone.add(alvoFone);
    telefone.userData = { base: telefone.position.clone() };
    g.add(telefone);
    alvoDoFone = alvoFone;

    /* a plaquinha */
    function texPlaca2() {
      const [c, x] = tela(512, 128);
      x.fillStyle = "#14100b"; x.fillRect(0, 0, 512, 128);
      x.strokeStyle = "rgba(232,205,160,.5)"; x.lineWidth = 3; x.strokeRect(8, 8, 496, 112);
      x.fillStyle = "#E8CDA0";
      x.font = "600 46px Georgia,serif"; x.textAlign = "center"; x.textBaseline = "middle";
      try { x.letterSpacing = "10px"; } catch (e) {}
      x.fillText("ATENDIMENTO", 256, 68);
      granula(x, 512, 128, 10);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      return tx;
    }
    const plc = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.205),
      new THREE.MeshBasicMaterial({ map: texPlaca2(), toneMapped: true }));
    plc.position.set(-0.26, 1.6, -0.26);
    g.add(plc);
    const lz = new THREE.PointLight(0xffc07a, 2.2, 3.2, 2.0);
    lz.position.set(0, 1.5, 0.3);
    g.add(lz);

    /* uma luminária de balcão, inclinada pro tampo */
    const lum = new THREE.SpotLight(0xffd9a8, 9, 3.4, Math.PI / 3.4, 0.7, 1.6);
    lum.position.set(-0.1, 1.9, 0.5);
    lum.target.position.set(0.3, 0.95, 0);
    g.add(lum); g.add(lum.target);
  })();


  const halosTubo = [];

  /* ---------- infiltração, encardido e mancha: colados, não repetidos ------ */
  (function sujeiraDeLugar() {

    /* a mancha de infiltração do forro: a borda é mais escura que o miolo,
       porque é ali que a água parou e secou. Todo teto velho tem isso. */
    function texInfiltra(semente) {
      const N = 256;
      const [c, x] = tela(N, N);
      x.fillStyle = "#ffffff"; x.fillRect(0, 0, N, N);
      let r = (semente * 9301 + 49297) % 233280;
      const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
      for (let anel = 0; anel < 4; anel++) {
        const raio = 108 - anel * 23;
        x.beginPath();
        for (let a = 0; a <= 40; a++) {
          const ang = a / 40 * 6.283185;
          const rr = raio * (0.76 + 0.3 * Math.sin(ang * (2 + anel) + semente + anel)
                                  + 0.14 * Math.sin(ang * 5.3 - semente));
          const px = N / 2 + Math.cos(ang) * rr, py = N / 2 + Math.sin(ang) * rr;
          a ? x.lineTo(px, py) : x.moveTo(px, py);
        }
        x.closePath();
        x.fillStyle = "rgba(" + (150 + anel * 14) + "," + (126 + anel * 14) + "," + (86 + anel * 16) + ",.3)";
        x.fill();
        x.strokeStyle = "rgba(96,74,44,.3)"; x.lineWidth = 2.5; x.stroke();
      }
      /* desfoca a borda dura redesenhando menor e mais claro */
      const g = x.createRadialGradient(N / 2, N / 2, 40, N / 2, N / 2, N / 2);
      g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(255,255,255,1)");
      x.fillStyle = g; x.fillRect(0, 0, N, N);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      return tx;
    }

    const matInf = (sem) => new THREE.MeshBasicMaterial({ map: texInfiltra(sem),
      blending: THREE.MultiplyBlending, transparent: true, depthWrite: false, toneMapped: true });

    let r = 12345;
    const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };

    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5 + rnd() * 1.5, 1.5 + rnd() * 1.6), matInf(i * 3 + 1));
      m.rotation.x = Math.PI / 2;
      m.rotation.z = rnd() * 6.283;
      m.position.set((rnd() - .5) * (LARG + 1.2), ALT - 0.008, 4 - rnd() * (COMPR - 10));
      m.renderOrder = 2;
      cena.add(m);
    }

    /* escorrido nas paredes, saindo do forro pra baixo */
    function texEscorrido(semente) {
      const [c, x] = tela(128, 256);
      x.fillStyle = "#ffffff"; x.fillRect(0, 0, 128, 256);
      let r2 = (semente * 7919) % 233280;
      const rr = () => { r2 = (r2 * 9301 + 49297) % 233280; return r2 / 233280; };
      for (let i = 0; i < 16; i++) {
        const px = 10 + rr() * 108, larg = 2 + rr() * 11, alt = 70 + rr() * 170;
        const g = x.createLinearGradient(0, 0, 0, alt);
        g.addColorStop(0, "rgba(74,62,44,.55)");
        g.addColorStop(.55, "rgba(118,104,82,.3)");
        g.addColorStop(1, "rgba(255,255,255,1)");
        x.fillStyle = g; x.fillRect(px, 0, larg, alt);
      }
      const g2 = x.createLinearGradient(0, 0, 128, 0);
      g2.addColorStop(0, "rgba(255,255,255,1)"); g2.addColorStop(.2, "rgba(255,255,255,0)");
      g2.addColorStop(.8, "rgba(255,255,255,0)"); g2.addColorStop(1, "rgba(255,255,255,1)");
      x.fillStyle = g2; x.fillRect(0, 0, 128, 256);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      return tx;
    }
    for (let i = 0; i < 5; i++) {
      const lado = i % 2 ? 1 : -1;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1 + rnd(), 1.5 + rnd()),
        new THREE.MeshBasicMaterial({ map: texEscorrido(i + 2), blending: THREE.MultiplyBlending,
          transparent: true, depthWrite: false, toneMapped: true }));
      m.rotation.y = -lado * Math.PI / 2;
      m.position.set(lado * (LARG / 2 + 0.89), ALT - 0.9, 5 - rnd() * (COMPR - 12));
      m.renderOrder = 2;
      cena.add(m);
    }

    /* o buraco onde a placa do forro cedeu: fica o vão escuro, sem a placa
       pendurada, que de qualquer ângulo lia como cartão preto flutuando */
    const matVao = new THREE.MeshBasicMaterial({ color: 0x08090a });
    for (let i = 0; i < 3; i++) {
      const v = new THREE.Mesh(new THREE.PlaneGeometry(0.57, 0.57), matVao);
      v.rotation.x = Math.PI / 2;
      v.position.set((rnd() - .5) * LARG, ALT - 0.006, -3 - rnd() * (COMPR - 14));
      cena.add(v);
    }
  })();

  /* ---------- o estouro das luminárias e das placas ----------
     Luz forte numa lente sempre sangra pra fora do objeto. Sem isso a
     lâmpada parece um retângulo branco recortado e cola. */
  (function halos() {
    const [c, x] = tela(128, 128);
    const g = x.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, "rgba(255,255,255,.85)");
    g.addColorStop(.25, "rgba(255,255,255,.3)");
    g.addColorStop(.6, "rgba(255,255,255,.07)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);

    bandeiras.forEach(b => {
      const h = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.78),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.5,
          blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffe2b0, toneMapped: false }));
      h.position.set(0, ALT - 0.265, 0.03);
      h.renderOrder = 4;
      b.grupo.add(h);
      b.halo = h;
    });

    halosTubo.tex = tex;
    for (let i = 0; i < 4; i++) {
      const h = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.9),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0,
          blending: THREE.AdditiveBlending, depthWrite: false, color: 0xd6efe8, toneMapped: false }));
      h.rotation.x = Math.PI / 2;
      h.position.y = ALT - 0.07;
      h.renderOrder = 4;
      h.frustumCulled = false;
      cena.add(h);
      halosTubo.push(h);
    }
  })();

  /* ==========================================================================
     VESTIR O CORREDOR: cartaz, mancha, lixeira, aviso.
     ========================================================================== */
  (function vesteCorredor() {
    let r = 55;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };

    /* cartazes colados na parte de cima da parede */
    function texCartazLoja(i) {
      const [c, x] = tela(256, 362);
      const fundos = ["#1b1510", "#201a12", "#15110d"];
      x.fillStyle = fundos[i % 3]; x.fillRect(0, 0, 256, 362);
      const g = x.createLinearGradient(0, 0, 0, 362);
      g.addColorStop(0, "rgba(90,70,45,.35)"); g.addColorStop(1, "rgba(10,8,6,.5)");
      x.fillStyle = g; x.fillRect(0, 0, 256, 362);
      x.strokeStyle = "rgba(232,205,160,.22)"; x.lineWidth = 2; x.strokeRect(9, 9, 238, 344);
      x.fillStyle = "rgba(232,205,160,.78)";
      x.font = "600 21px Georgia,serif"; x.textAlign = "center";
      const linhas = [["LANÇAMENTO", "DA SEMANA"], ["DEVOLVA", "REBOBINADA"], ["2 FITAS", "PELO PREÇO", "DE UMA"]][i % 3];
      linhas.forEach((L, k) => x.fillText(L, 128, 150 + k * 30));
      /* rasgo no canto */
      x.globalCompositeOperation = "destination-out";
      x.beginPath();
      x.moveTo(256, 0); x.lineTo(256 - 60 * rnd(), 0); x.lineTo(256, 70 * rnd() + 20);
      x.closePath(); x.fill();
      x.globalCompositeOperation = "source-over";
      granula(x, 256, 362, 16);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      return tx;
    }
    const mats = [0, 1, 2].map(i => new THREE.MeshStandardMaterial({ map: texCartazLoja(i), roughness: .95 }));
    for (let i = 0; i < 7; i++) {
      const lado = rnd() > .5 ? 1 : -1;
      const zz = -3 - rnd() * (COMPR - 14);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.57), mats[i % 3]);
      m.position.set(lado * (LARG / 2 + 0.86), 2.32 + (rnd() - .5) * 0.12, zz);
      m.rotation.y = lado * -Math.PI / 2;
      m.rotation.z = (rnd() - .5) * 0.09;
      cena.add(m);
    }

    /* manchas de infiltração no forro */
    function texMancha() {
      const [c, x] = tela(128, 128);
      x.clearRect(0, 0, 128, 128);
      for (let k = 0; k < 5; k++) {
        const g = x.createRadialGradient(64, 64, 4, 64, 64, 30 + k * 11);
        g.addColorStop(0, `rgba(72,52,28,${.26 - k * .04})`);
        g.addColorStop(1, "rgba(72,52,28,0)");
        x.fillStyle = g;
        x.beginPath();
        x.ellipse(64 + (Math.random()-.5)*16, 64 + (Math.random()-.5)*16,
                  34 + k*10, 26 + k*9, Math.random()*3, 0, 7);
        x.fill();
      }
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      return tx;
    }
    const matMancha = new THREE.MeshBasicMaterial({ map: texMancha(), transparent: true,
      opacity: .85, depthWrite: false });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1 + rnd(), 1.0 + rnd()), matMancha);
      m.rotation.x = Math.PI / 2;
      m.rotation.z = rnd() * Math.PI;
      m.position.set((rnd() - .5) * LARG, ALT - 0.012, -2 - rnd() * (COMPR - 12));
      cena.add(m);
    }

    /* a lixeira, com saco pra fora */
    const lix = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.42, 14),
      new THREE.MeshStandardMaterial({ color: 0x23231f, roughness: .85 }));
    lix.position.set(-LARG / 2 + 0.26, 0.21, -4.1);
    lix.castShadow = true; lix.receiveShadow = true;
    cena.add(lix);
    const saco = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8, 0, 6.3, 0, 1.3),
      new THREE.MeshStandardMaterial({ color: 0x15151a, roughness: .62 }));
    saco.position.set(-LARG / 2 + 0.26, 0.42, -4.1);
    cena.add(saco);
    const ctL = contato(0.52, 0.52, 0.8);
    ctL.position.set(-LARG / 2 + 0.26, 0.004, -4.1);
    cena.add(ctL);

    /* uma escada de pintor encostada, lá pro meio */
    const matAl = new THREE.MeshStandardMaterial({ color: 0x4e4c46, roughness: .72, metalness: .3 });
    const esc = new THREE.Group();
    [-0.17, 0.17].forEach(dx => {
      const m = new THREE.Mesh(caixa(0.045, 1.9, 0.045, 0.008), matAl);
      m.position.set(dx, 0.95, 0);
      m.castShadow = true;
      esc.add(m);
    });
    for (let i = 0; i < 5; i++) {
      const d = new THREE.Mesh(caixa(0.34, 0.03, 0.038, 0.006), matAl);
      d.position.set(0, 0.3 + i * 0.36, 0);
      d.castShadow = true;
      esc.add(d);
    }
    esc.position.set(LARG / 2 - 0.3, 0, -9.3);
    esc.rotation.z = -0.13;
    esc.rotation.y = 0.5;
    cena.add(esc);
    const ctE = contato(0.8, 0.7, 0.7);
    ctE.position.set(LARG / 2 - 0.34, 0.004, -9.3);
    cena.add(ctE);
  })();

  /* ==========================================================================
     LUZ
     ========================================================================== */
  cena.add(new THREE.HemisphereLight(0x8294a4, 0x3a2c25, 0.86));
  cena.add(new THREE.AmbientLight(0x4b5a70, 0.3));

  const tubos = [];
  const geoTubo = new THREE.PlaneGeometry(1.25, 0.14);
  const geoCalha = new THREE.BoxGeometry(1.35, 0.07, 0.22);
  const matCalha = new THREE.MeshStandardMaterial({ color: 0x2a2a28, roughness: .7, metalness: .35 });
  for (let i = 0; i < Math.ceil(COMPR / 3.6); i++) {
    const zt = 3.2 - i * 3.6;
    const calha = new THREE.Mesh(geoCalha, matCalha);
    calha.position.set(0, ALT - 0.015, zt);
    cena.add(calha);
    const matTubo = new THREE.MeshBasicMaterial({ color: 0xe9f4f0 });
    const tubo = new THREE.Mesh(geoTubo, matTubo);
    tubo.rotation.x = Math.PI / 2;
    tubo.position.set(0, ALT - 0.055, zt);
    cena.add(tubo);
    const morta = (i % 5 === 3) || (i % 7 === 6);
    if (morta) matTubo.color.setScalar(0.07);
    tubos.push({ tubo, matTubo, z: zt, morta,
      pisca: !morta && (i % 3 === 1), fase: Math.random() * 10, f: morta ? 0 : 1 });
  }


  /* ---------- o facho de luz ----------
     Luminária acesa sem cone de luz é lâmpada de maquete. Com a poeira que
     já está no ar, o cone é o que faz a imagem virar fotografia. */
  function texFacho() {
    const [c, x] = tela(128, 256);
    x.fillStyle = "#ffffff"; x.fillRect(0, 0, 128, 256);
    x.globalCompositeOperation = "destination-in";
    let g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(.3, "rgba(255,255,255,.5)");
    g.addColorStop(.72, "rgba(255,255,255,.12)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 128, 256);
    g = x.createLinearGradient(0, 0, 128, 0);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(.26, "rgba(255,255,255,.75)");
    g.addColorStop(.5, "rgba(255,255,255,1)");
    g.addColorStop(.74, "rgba(255,255,255,.75)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 128, 256);
    x.globalCompositeOperation = "source-over";
    const tx = new THREE.CanvasTexture(c);
    return tx;
  }

  const fachos = [];
  {
    const geoF = new THREE.PlaneGeometry(1.75, ALT - 0.05);
    const texF = texFacho();
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: texF, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        color: 0x9fd2c8, toneMapped: false });
      const m = new THREE.Mesh(geoF, mat);
      m.position.y = (ALT - 0.05) / 2;
      m.renderOrder = 3;
      m.frustumCulled = false;
      cena.add(m);
      fachos.push(m);
    }
  }

  /* quatro lâmpadas de verdade, que acompanham a câmera: barato e dá a mesma luz */
  const moveis = [];
  for (let i = 0; i < 4; i++) {
    const l = new THREE.PointLight(0xcfe4dd, 19, 10.5, 1.55);
    cena.add(l);
    moveis.push(l);
  }

  /* uma só projeta sombra, apontada pra baixo: é o que assenta tudo no chão */
  const holofote = new THREE.SpotLight(0xd2e6df, 17, 9.4, Math.PI / 2.6, 0.8, 1.6);
  holofote.castShadow = true;
  holofote.shadow.mapSize.set(toque ? 512 : 1024, toque ? 512 : 1024);
  holofote.shadow.camera.near = 0.4;
  holofote.shadow.camera.far = 9;
  holofote.shadow.bias = -0.0014;
  holofote.shadow.normalBias = 0.022;
  cena.add(holofote);
  cena.add(holofote.target);

  /* ---------- o que caiu no chão e nunca ninguém pegou ---------- */
  (function espalha() {
    let r = 13;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    const mat = new THREE.MeshStandardMaterial({ color: 0x241b14, roughness: .95 });
    const geo = new THREE.BoxGeometry(0.112, 0.196, 0.03);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set((rnd() - .5) * (LARG - 0.5), 0.016, -1 - rnd() * (COMPR - 12));
      m.rotation.set(-Math.PI / 2, 0, rnd() * Math.PI * 2);
      m.castShadow = true; m.receiveShadow = true;
      cena.add(m);
    }
    /* um engradado tombado e uma placa caída */
    const cx = new THREE.Mesh(caixa(0.42, 0.3, 0.32, 0.012),
      new THREE.MeshStandardMaterial({ map: texs.madeira, color: 0x4e4134, roughness: .97,
        ...relevo(texs.madeira, 1.4, 0.35) }));
    cx.position.set(LARG / 2 - 0.55, 0.15, -6.4);
    cx.rotation.y = 0.4;
    cx.castShadow = true; cx.receiveShadow = true;
    cena.add(cx);
    const ctCx = contato(0.72, 0.64, 0.78);
    ctCx.position.set(LARG / 2 - 0.55, 0.004, -6.4);
    cena.add(ctCx);
  })();

  /* ---------- teia de aranha ---------- */
  function texTeia(semente) {
    const [c, x] = tela(256, 256);
    x.clearRect(0, 0, 256, 256);
    let r = semente;
    const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    const cx = 0, cy = 0;                      // a teia nasce do canto
    const raios = 9 + Math.floor(rnd() * 4);
    const angs = [];
    for (let i = 0; i < raios; i++) angs.push((Math.PI / 2) * (i / (raios - 1)) + (rnd() - .5) * 0.07);
    x.lineCap = "round";
    /* os fios que saem do canto */
    angs.forEach(a => {
      const comp = 150 + rnd() * 100;
      x.strokeStyle = `rgba(228,224,214,${0.16 + rnd() * 0.2})`;
      x.lineWidth = 0.7 + rnd() * 0.7;
      x.beginPath(); x.moveTo(cx, cy);
      x.quadraticCurveTo(Math.cos(a) * comp * .5 + (rnd() - .5) * 18,
                         Math.sin(a) * comp * .5 + (rnd() - .5) * 18,
                         Math.cos(a) * comp, Math.sin(a) * comp);
      x.stroke();
    });
    /* as voltas que ligam um fio no outro */
    for (let k = 1; k <= 7; k++) {
      const rr = 22 + k * 24 + (rnd() - .5) * 12;
      x.strokeStyle = `rgba(228,224,214,${0.1 + rnd() * 0.16})`;
      x.lineWidth = 0.5 + rnd() * 0.5;
      x.beginPath();
      angs.forEach((a, i) => {
        const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
        if (i === 0) x.moveTo(px, py);
        else {
          const am = (a + angs[i - 1]) / 2, rm = rr * (0.84 + rnd() * 0.1);
          x.quadraticCurveTo(Math.cos(am) * rm, Math.sin(am) * rm, px, py);
        }
      });
      x.stroke();
    }
    /* sujeira presa na teia */
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI / 2, rr = 20 + rnd() * 170;
      x.fillStyle = `rgba(210,204,190,${0.1 + rnd() * 0.25})`;
      x.beginPath(); x.arc(Math.cos(a) * rr, Math.sin(a) * rr, 0.6 + rnd() * 1.6, 0, 7); x.fill();
    }
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    return tx;
  }

  const teias = [];
  (function poeTeias() {
    const mats = [0, 1, 2].map(i => new THREE.MeshBasicMaterial({
      map: texTeia(1000 + i * 777), transparent: true, opacity: .5,
      depthWrite: false, side: THREE.DoubleSide, color: 0xbfc4c0
    }));
    const geo = new THREE.PlaneGeometry(1, 1);
    let r = 7;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    for (let i = 0; i < 26; i++) {
      const zz = -2 - rnd() * (COMPR - 12);
      const lado = rnd() > .5 ? 1 : -1;
      const m = new THREE.Mesh(geo, mats[i % 3]);
      const alto = rnd() > .45;
      const tam = 0.45 + rnd() * 0.75;
      m.scale.set(tam, tam, 1);
      if (alto) {   /* no encontro da estante com o forro */
        m.position.set(lado * (LARG / 2 - 0.04), ALT - 0.1 - rnd() * 0.5, zz);
        m.rotation.y = lado * -Math.PI / 2;
        m.rotation.z = lado > 0 ? Math.PI : Math.PI / 2;
      } else {      /* entre duas prateleiras */
        m.position.set(lado * (LARG / 2 - 0.08), 0.5 + rnd() * 1.4, zz);
        m.rotation.y = lado * -Math.PI / 2;
        m.rotation.z = rnd() * Math.PI * 2;
      }
      cena.add(m);
      teias.push(m);
    }
    /* uma grande, atravessando o corredor lá no fundo */
    const grande = new THREE.Mesh(geo, mats[0]);
    grande.scale.set(2.6, 2.6, 1);
    grande.position.set(-LARG / 2 + 0.3, ALT - 0.45, -COMPR + 10);
    grande.rotation.z = Math.PI * 0.07;
    cena.add(grande);
    teias.push(grande);
  })();

  /* ---------- o vulto: alguém atravessa o fundo do corredor ---------- */
  function texVulto() {
    const [c, x] = tela(128, 256);
    x.clearRect(0, 0, 128, 256);
    x.fillStyle = "#000";
    x.beginPath(); x.arc(64, 44, 22, 0, 7); x.fill();                 // cabeça
    x.beginPath();
    x.moveTo(40, 72); x.quadraticCurveTo(64, 62, 88, 72);
    x.lineTo(96, 170); x.quadraticCurveTo(64, 182, 32, 170);
    x.closePath(); x.fill();                                          // tronco
    x.fillRect(46, 166, 15, 86); x.fillRect(67, 166, 15, 86);         // pernas
    const t2 = new THREE.CanvasTexture(c);
    t2.colorSpace = THREE.SRGBColorSpace;
    return t2;
  }
  const vulto = new THREE.Mesh(
    new THREE.PlaneGeometry(0.82, 1.72),
    new THREE.MeshBasicMaterial({ map: texVulto(), transparent: true, opacity: 0,
      color: 0x000000, depthWrite: false, alphaTest: 0.02 })
  );
  vulto.position.set(0, 0.86, -8);
  vulto.visible = false;
  cena.add(vulto);
  let vultoAte = 0, vultoDe = 0, vultoZ = 0;

  function soltaVulto() {
    if (reduzido) return;
    vultoZ = z - (7 + Math.random() * 7);
    if (vultoZ < -COMPR + 8) return;
    const dir = Math.random() > .5 ? 1 : -1;
    vultoDe = dir * (LARG / 2 + 0.5);
    vultoAte = -dir * (LARG / 2 + 0.5);
    vulto.position.z = vultoZ;
    vulto.visible = true;
    vulto.userData.k = 0;
    aoEvento && aoEvento("vulto");
  }

  /* poeira no ar */
  const nPo = toque ? 520 : 1200, posPo = new Float32Array(nPo * 3);
  for (let i = 0; i < nPo; i++) {
    posPo[i*3]   = (Math.random() - .5) * (LARG + 1);
    posPo[i*3+1] = Math.random() * ALT;
    posPo[i*3+2] = 6 - Math.random() * COMPR;
  }
  const geoPo = new THREE.BufferGeometry();
  geoPo.setAttribute("position", new THREE.BufferAttribute(posPo, 3));
  /* um ponto macio, senão a poeira vira quadradinho branco */
  function texPo() {
    const [c, x] = tela(64, 64);
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0,   "rgba(255,252,244,1)");
    g.addColorStop(.28, "rgba(255,250,238,.5)");
    g.addColorStop(.6,  "rgba(255,248,235,.12)");
    g.addColorStop(1,   "rgba(255,248,235,0)");
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    return tx;
  }
  const matPo = new THREE.PointsMaterial({
    map: texPo(), color: 0xe6dcc8, size: 0.009, transparent: true, opacity: .3,
    sizeAttenuation: true, depthWrite: false });
  const po = new THREE.Points(geoPo, matPo);
  cena.add(po);

  /* ==========================================================================
     ENTRADA
     ========================================================================== */
  const rato = new THREE.Vector2(-5, -5);
  const mira = new THREE.Raycaster();

  function aponta(cx, cy) {
    const r = raiz.getBoundingClientRect();
    mirX = ((cx - r.left) / larg - 0.5) * 2;
    mirY = ((cy - r.top) / alt - 0.5) * 2;
    rato.x = ((cx - r.left) / larg) * 2 - 1;
    rato.y = -((cy - r.top) / alt) * 2 + 1;
  }
  raiz.addEventListener("pointermove", e => { if (!aberto && !travado && !(arrasta && toque)) aponta(e.clientX, e.clientY); });
  raiz.addEventListener("pointerleave", () => { mirX = 0; mirY = 0; rato.set(-5, -5); });
  /* no dedo não existe passar o mouse: a mira fica no meio da tela */
  if (toque) rato.set(0, 0);
  raiz.addEventListener("wheel", e => {
    if (aberto || travado) return;
    e.preventDefault();
    vz -= (e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY) * 0.00052 * PASSO;
  }, { passive: false });

  let ax = 0, ay = 0, arrasta = false, andou = 0;
  raiz.addEventListener("pointerdown", e => {
    if (aberto || travado) return;
    arrasta = true; andou = 0; ax = e.clientX; ay = e.clientY;
    try { raiz.setPointerCapture(e.pointerId); } catch (x) {}
  });
  raiz.addEventListener("pointermove", e => {
    if (!arrasta || aberto || travado) return;
    const dx = e.clientX - ax, dy = e.clientY - ay;
    andou += Math.abs(dx) + Math.abs(dy);
    if (toque) {
      vz += dy * 0.0012 * PASSO;
      mirX = Math.max(-1, Math.min(1, mirX - dx * 0.0026));
      rato.set(0, 0);
    }
    ax = e.clientX; ay = e.clientY;
  });
  raiz.addEventListener("pointerup", e => {
    if (!arrasta) return;
    arrasta = false;
    try { raiz.releasePointerCapture(e.pointerId); } catch (x) {}
    if (andou < (toque ? 16 : 10) && !aberto && !travado) {
      aponta(e.clientX, e.clientY);
      const alvo = sobQuem();
      if (alvo) aoAbrir && aoAbrir(alvo.userData.item, alvo, alvo.userData.tipo || "fita");
    }
  });
  raiz.addEventListener("pointercancel", () => { arrasta = false; });

  const clicaveis = [];
  function sobQuem() {
    if (rato.x < -1 || rato.x > 1) return null;
    mira.setFromCamera(rato, camera);
    if (!clicaveis.length) clicaveis.push(...caixas, capaDisco, alvoDoFone);
    /* só pega o que está ao alcance do braço, senão o dedo mira o fim do corredor */
    mira.far = 4.2;
    const h = mira.intersectObjects(clicaveis, false);
    return h.length ? h[0].object : null;
  }

  /* ==========================================================================
     O LAÇO
     ========================================================================== */
  const lerp = (a, b, k) => a + (b - a) * k;
  let anima = null, viagem = null;
  let zAnterior = z, proximoAcaso = 6000, apagao = 0, lugarAtual = null;
  const Z_MIN = Z_QUARTO - QP / 2 + 1.25, Z_MAX = 6.0;

  function quadro(t) {
    if (!rodando) return;
    requestAnimationFrame(quadro);
    const dt = Math.min(0.05, (t - relogio) / 1000 || 0.016);
    relogio = t;

    if (!reduzido) { z += vz; vz *= 0.885; if (Math.abs(vz) < 0.00005) vz = 0; }
    if (viagem) viagem(dt);
    if (z > Z_MAX) { z = Z_MAX; vz = 0; }
    if (z < Z_MIN) { z = Z_MIN; vz = 0; }

    olhoX = lerp(olhoX, aberto || travado ? 0 : mirX, 0.055);
    olhoY = lerp(olhoY, aberto || travado ? 0 : mirY, 0.055);

    /* a câmera respira, como uma steadicam */
    const resp = reduzido ? 0 : 1;
    camera.position.set(
      lerp(camera.position.x, olhoX * 0.42 + Math.sin(t * 0.00041) * 0.035 * resp, 0.1),
      (camera.aspect < 1 ? OLHO - 0.1 : OLHO) + Math.sin(t * 0.00062) * 0.014 * resp,
      z
    );
    camera.rotation.y = lerp(camera.rotation.y, -olhoX * 0.62, 0.07);
    camera.rotation.x = lerp(camera.rotation.x, -olhoY * 0.3 + (camera.aspect < 1 ? 0.028 : 0.012), 0.07);
    /* tremor fino de gate, como projeção */
    const gate = reduzido ? 0 : (Math.sin(t * 0.0113) * 0.5 + Math.sin(t * 0.0071) * 0.5);
    camera.rotation.z = (Math.sin(t * 0.00037) * 0.004 + gate * 0.0007) * resp;

    /* as lâmpadas */
    const noEscuro = t < apagao;
    tubos.forEach(l => {
      let f = l.morta ? 0.06 : (noEscuro ? 0.03 : 1);
      if (!l.morta && !noEscuro && l.pisca && !reduzido) {
        const s = Math.sin((t * 0.0042) + l.fase);
        const s2 = Math.sin((t * 0.019) + l.fase * 3);
        f = s > 0.62 ? (s2 > 0 ? 0.08 : 1.28) : 1;
      }
      l.f = f;
      l.matTubo.color.setScalar(f < .5 ? 0.14 : 1);
    });
    aoLuz && aoLuz(noEscuro ? 0 : 1);
    /* as três lâmpadas de verdade vão pros tubos mais próximos da câmera */
    const perto = tubos.slice().sort((a, b) => Math.abs(a.z - z) - Math.abs(b.z - z));
    moveis.forEach((l, i) => {
      const alvo = perto[i];
      if (!alvo) { l.intensity = 0; return; }
      l.position.set(0, ALT - 0.12, alvo.z);
      l.intensity = 19 * alvo.f;
      /* o cone vai junto. Some quando está em cima da cabeça:
         ninguém enxerga o facho de dentro dele. */
      const hb = halosTubo[i];
      if (hb) {
        hb.position.z = alvo.z;
        hb.material.opacity = 0.42 * Math.min(1, alvo.f) * (noEscuro ? 0.04 : 1);
      }
      const f = fachos[i];
      if (f) {
        f.position.z = alvo.z;
        const d = Math.abs(alvo.z - z);
        const perd = Math.min(1, Math.max(0, (d - 0.9) / 1.6)) * Math.min(1, Math.max(0, (11 - d) / 4));
        f.material.opacity = 0.42 * perd * Math.min(1, alvo.f) * (noEscuro ? 0.05 : 1);
      }
    });
    /* a bandeira some quando você já passou por baixo: ela serve pra ler
       de longe, de perto só tapava o corredor. */
    bandeiras.forEach(b => {
      const d = Math.abs(b.z - z);
      const o = Math.min(1, Math.max(0, (d - 1.3) / 1.5));
      b.grupo.visible = o > 0.02;
      b.face.material.opacity = o;
      if (b.halo) b.halo.material.opacity = 0.5 * o;
    });

    /* o holofote vai pro tubo mais próximo e aponta pro chão embaixo dele */
    const t0 = perto[0];
    if (t0) {
      holofote.position.set(0, ALT - 0.1, t0.z);
      holofote.target.position.set(0, 0, t0.z);
      holofote.target.updateMatrixWorld();
      holofote.intensity = 17 * t0.f * (z < Z_FUNDO ? 0 : 1);
    }

    /* a televisão do quarto chuviscando */
    if (!reduzido && tvQ.tela) {
      const r = 0.5 + Math.random() * 0.5;
      if (!tvQ.temVideo) tvQ.tela.material.color.setRGB(r * .58, r * .68, r * .84);
      tvQ.luz.intensity = 2.4 + r * 1.5;
      luzPorta.intensity = 2.9 + Math.sin(t * 0.0013) * 0.5;
    }

    /* a poeira subindo devagar */
    if (!reduzido) {
      const pp = geoPo.attributes.position;
      for (let i = 0; i < nPo; i++) {
        pp.array[i*3+1] += 0.00028 + (i % 11) * 0.00005;
        pp.array[i*3] += Math.sin(t * 0.00018 + i) * 0.00022;
        if (pp.array[i*3+1] > ALT) pp.array[i*3+1] = 0;
      }
      pp.needsUpdate = true;
    }

    /* o vulto atravessando */
    if (vulto.visible) {
      const d = vulto.userData;
      d.k = Math.min(1, d.k + dt / 1.9);
      vulto.position.x = vultoDe + (vultoAte - vultoDe) * d.k;
      const m = vulto.material;
      m.opacity = Math.sin(d.k * Math.PI) * 0.92;
      if (d.k >= 1) { vulto.visible = false; m.opacity = 0; }
    }

    /* o passo, pela distância andada */
    const andado = z - zAnterior; zAnterior = z;
    if (Math.abs(andado) > 0.0005) aoAndar && aoAndar(andado, t);

    /* o quanto a TV e o quarto se ouvem */
    const dTv = Math.abs(z - (-COMPR + 7));
    aoPerto && aoPerto({
      tv: Math.max(0, 1 - dTv / 14),
      quarto: Math.max(0, 1 - Math.abs(z - (-COMPR + 6.4)) / 9)
    });

    /* o acaso: de vez em quando acontece coisa */
    if (!reduzido && t > proximoAcaso) {
      proximoAcaso = t + 7000 + Math.random() * 13000;
      const d6 = Math.random();
      if (d6 < 0.34) soltaVulto();
      else if (d6 < 0.58) { apagao = t + 240 + Math.random() * 380; aoEvento && aoEvento("estalo"); }
      else if (d6 < 0.78) aoEvento && aoEvento("baque");
      else aoEvento && aoEvento("outro");
    }

    /* o que está debaixo do cursor */
    const sob = (aberto || travado) ? null : sobQuem();
    if (sob !== pairando) {
      if (pairando) pairando.userData.puxa = false;
      pairando = sob;
      raiz.style.cursor = sob ? "pointer" : "";
      if (sob) sob.userData.puxa = true;
      aoFocar && aoFocar(sob ? sob.userData.item : null, sob, sob ? (sob.userData.tipo || "fita") : null);
    }

    /* avisa quando se entra e quando se sai do quarto */
    const lugar = z < Z_FUNDO - 0.3 ? "quarto" : "loja";
    if (lugar !== lugarAtual) { lugarAtual = lugar; aoLugar && aoLugar(lugar); }

    /* a fita sob o cursor sai um pouco da prateleira */
    if (capaDisco.userData.puxa !== undefined) {
      const alvo = capaDisco.userData.puxa ? 1.1 : 1;
      capaDisco.scale.setScalar(lerp(capaDisco.scale.x, alvo, 0.14));
    }
    caixas.forEach(f => {
      const d = f.userData;
      const fora = d.puxa ? 0.075 : 0;
      f.position.z = lerp(f.position.z, d.base.z + fora, 0.14);
      f.position.y = lerp(f.position.y, d.base.y + (d.puxa ? 0.012 : 0), 0.14);
      f.rotation.x = lerp(f.rotation.x, d.puxa ? -0.14 : 0, 0.14);
    });

    if (anima) anima(dt);
    render.render(cena, camera);
  }

  /* ---------- abrir uma fita ---------- */
  function abrirFita(malha, pronto) {
    if (!malha) return pronto && pronto();
    aberto = malha;
    const d = malha.userData;
    const mundoPos = new THREE.Vector3(); malha.getWorldPosition(mundoPos);
    d.guardaPos = mundoPos.clone();
    d.guardaRot = malha.rotation.clone();
    d.guardaPai = malha.parent;
    cena.attach(malha);

    const frente = new THREE.Vector3(0, 0, -0.62).applyQuaternion(camera.quaternion).add(camera.position);
    const de = malha.position.clone();
    const deQ = malha.quaternion.clone();
    const ateQ = camera.quaternion.clone();
    let k = 0;
    anima = dt => {
      k = Math.min(1, k + dt / (reduzido ? 0.12 : 0.85));
      const e = 1 - Math.pow(1 - k, 4);
      malha.position.lerpVectors(de, frente, e);
      malha.quaternion.slerpQuaternions(deQ, ateQ, e);
      const sAlvo = d.escalaAberta || 2.9;
      const s = 1 + e * (sAlvo - 1);
      malha.scale.set(s, s, s);
      if (k >= 1) { anima = null; pronto && pronto(); }
    };
  }

  function fecharFita(pronto) {
    if (!aberto) return pronto && pronto();
    const malha = aberto, d = malha.userData;
    const de = malha.position.clone(), deQ = malha.quaternion.clone(), deS = malha.scale.x;
    let k = 0;
    anima = dt => {
      k = Math.min(1, k + dt / (reduzido ? 0.12 : 0.65));
      const e = 1 - Math.pow(1 - k, 3);
      malha.position.lerpVectors(de, d.guardaPos, e);
      const s = deS + (1 - deS) * e;
      malha.scale.set(s, s, s);
      if (k >= 1) {
        anima = null;
        d.guardaPai.attach(malha);
        malha.position.copy(d.base);
        malha.rotation.copy(d.guardaRot);
        malha.scale.set(1, 1, 1);
        aberto = null;
        pronto && pronto();
      }
    };
  }

  /* ---------- ir até uma seção ou uma fita ---------- */
  function irAte(alvoZ, entao) {
    vz = 0;
    const de = z, ate = Math.max(Z_MIN, Math.min(Z_MAX, alvoZ));
    let k = 0;
    viagem = dt => {
      k = Math.min(1, k + dt / (reduzido ? 0.1 : 1.0));
      z = lerp(de, ate, 1 - Math.pow(1 - k, 3));
      if (k >= 1) { viagem = null; entao && entao(); }
    };
  }
  function irAteItem(id, entao) {
    const f = caixas.find(c => c.userData.item.id === id);
    if (!f) return entao && entao(null);
    const p = new THREE.Vector3(); f.getWorldPosition(p);
    irAte(p.z + 2.1, () => entao && entao(f));
  }
  function irAteSecao(nome, entao) {
    if (nome === "Lançamentos" && vitrine.length) return irAte(Z_VITRINE + 2.5, entao);
    const tr = trechos.find(x => x.sec.nome === nome);
    if (!tr) return entao && entao();
    irAte(tr.zMeio + 1.5, entao);
  }

  function medir() {
    larg = raiz.clientWidth || 1; alt = raiz.clientHeight || 1;
    camera.aspect = larg / alt;
    camera.fov = lente(camera.aspect);
    camera.updateProjectionMatrix();
    render.setPixelRatio(Math.min(devicePixelRatio, toque ? 1.6 : 2));
    render.setSize(larg, alt);
  }
  addEventListener("resize", medir);

  requestAnimationFrame(t => { relogio = t; quadro(t); });
  setTimeout(() => aoPronto && aoPronto(), 3500);

  return {
    abrirFita, fecharFita, irAte, irAteItem, irAteSecao, medir,
    fitaDe: id => caixas.find(c => c.userData.item.id === id),
    anda: d => { vz += d; },
    trava: v => { travado = v; if (v) { mirX = 0; mirY = 0; rato.set(-5, -5); } },
    secoes: () => (vitrine.length ? [{ nome: "Lançamentos", z: Z_VITRINE, lado: -1 }] : [])
      .concat(trechos.map(t => ({ nome: t.sec.nome, z: t.zMeio, lado: t.lado }))),
    limites: () => ({ min: Z_MIN, max: Z_MAX, vitrine: Z_VITRINE }),
    ondeEstou: () => z,
    diag: () => ({ chamadas: render.info.render.calls, tri: render.info.render.triangles,
                   tex: render.info.memory.textures, geo: render.info.memory.geometries }),
    noQuarto: () => z < Z_FUNDO - 0.2,
    zQuarto: Z_QUARTO,
    zFundo: Z_FUNDO,
    vulto: soltaVulto,
    apaga: (ms = 400) => { apagao = performance.now() + ms; },
    pausa: () => { rodando = false; },
    segue: () => { if (!rodando) { rodando = true; requestAnimationFrame(t => { relogio = t; quadro(t); }); } }
  };
}
