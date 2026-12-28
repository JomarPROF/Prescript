/**
V * ============================================================================
 * PRESCRIPT PRO — MOTOR PARALLAX 3D NATIVO + ONDULAÇÃO DE ÁGUA (WATER RIPPLE)
 * ============================================================================
 * Camadas (conforme layout-parallax.json):
 * - Wallpaper: Deriva contínua em 60s + shift 8px (Sempre 100% visível)
 * - Camada Ripple (WebGL2): Superfície de água translúcida refratando o wallpaper
 * - Fundo: Desfoque 4-5px, flutuação suave, shift 10px
 * - Meio: Nítido (zona de foco), flutuação suave, shift 24px
 * - Frente: Desfoque 9-10px, flutuação suave, shift 44px
 * - Bokeh: Tela cheia, mix-blend-mode: screen, shift 60px
 * - Grão: Textura em tile 512px a 45% de opacidade
 * - Vinheta: Gradiente esférico escurecendo bordas
 * ============================================================================
 */

(function () {
  'use strict';

  /* ============================================================================
     1. CONSTANTES DE AJUSTE GLOBAL — PARALLAX 3D
     ============================================================================ */
  const CONFIG_PARALLAX = {
    SHIFT_WALLPAPER: 8,         // Camada 0: Wallpaper fluido escuro (shift 8px)
    SHIFT_FUNDO: 10,            // Camada 1: Elementos distantes (desfoque 4 a 5px)
    SHIFT_MEIO: 24,             // Camada 2: Zona de foco nítida (desfoque 0px)
    SHIFT_FRENTE: 44,           // Camada 3: Primeiro plano cortado (desfoque 9 a 10px)
    SHIFT_BOKEH: 60,            // Camada 4: Círculos de luz em tela cheia (modo screen)

    FLOAT_SPEED_SCALE: 1.0,     // Multiplicador de velocidade de flutuação
    FLOAT_AMPLITUDE_SCALE: 1.0, // Multiplicador de amplitude de flutuação
    LERP_SPEED: 0.06,           // Suavidade de interpolação do cursor (~0.06 por frame)
    CARD_TILT_MAX_DEG: 2.2,     // Rotação física máxima do card de vidro (graus)

    DESFOQUE_CAMADA_FUNDO: 5,   // Desfoque da camada fundo (4 a 5px)
    DESFOQUE_CAMADA_MEIO: 0,    // Desfoque da camada meio (0px - nítida)
    DESFOQUE_CAMADA_FRENTE: 10  // Desfoque da camada frente (9 a 10px)
  };

  /* ============================================================================
     2. CONSTANTES DE AJUSTE — RIPPLE / ONDULAÇÃO DE ÁGUA (WEBGL2)
     ============================================================================ */
  const CONFIG_RIPPLE = {
    DAMPING: 0.972,             // Amortecimento temporal da onda por passo (ondas propagam fluidas)
    RAIO_MAX_ONDA: 240,         // Raio máximo de expansão das ondas a partir do cursor em px (240px)
    RAIO_GOTA: 10,              // Raio base da gota em pixels (10px, perfil gaussiano suave)
    FORCA_GOTA: 0.24,           // Força base da injeção de energia no movimento do mouse
    FORCA_CLIQUE: 0.50,         // Força máxima para cliques/toques
    ESPACO_GOTAS: 10,           // Espaçamento mínimo entre gotas no rastro em pixels (10px)
    MAX_GOTAS_FRAME: 6,         // Limite máximo de gotas interpoladas injetadas por frame (6)
    REFRACAO: 0.024,            // Deslocamento máximo de refração UV (sutil e sem dobras)
    BRILHO: 0.38,               // Intensidade do brilho especular nas cristas (azul-gelo)
    COR_BRILHO: '#7cc8ff',      // Cor do brilho especular (Ciano-gelo #7cc8ff)
    ABERRACAO: 0.85,            // Fator de aberração cromática prismática líquida
    ABERRACAO_MAX: 1.25,        // Limite teto de dispersão cromática na onda
    ABERRACAO_RADIAL_PX: 5.0,   // Deslocamento radial máximo em pixels no movimento
    ABERRACAO_BORDA: 0,         // Aberração óptica nas bordas da viewport (0 = desativada)
    RESOLUCAO_SIM: 0.3,         // Resolução da simulação (30% da viewport, máx 640px)
    LIMITE_ALTURA: 0.6,         // Teto máximo de amplitude da onda (clamp ±0.6)
    DESLOCAR_ELEMENTOS: 0,      // Elementos do fundo ficam perfeitamente fixos e serenos
    INTERACAO_ELEMENTOS: false, // Desativado para manter os elementos tranquilos e elegantes
    ENERGY_THRESHOLD: 0.002,    // Limiar mínimo de energia para considerar onda calma (0.002)
    ENERGY_TIMEOUT_MS: 400      // Tempo de calmaria contínua para pausar o loop RAF (400ms)
  };

  /* ============================================================================
     3. CONSTANTES DE AJUSTE — TRANSIÇÃO COREOGRÁFICA DO CENÁRIO (0 a 900ms)
     ============================================================================ */
  const CONFIG_TRANSICAO = {
    DURACAO_TOTAL: 900,         // Duração total da transição (900ms)
    DOLLY_SCALE_MAX: 1.035,     // Pico do Dolly da câmera no cenário (1.0 -> 1.035 -> 1.0)
    WALLPAPER_BRIGHTNESS_PEAK: 1.08, // Pico de brilho no wallpaper (+8% em ~450ms)
    PARALLAX_IMPULSE_FRENTE: 28,// Deslocamento extra na camada frente (28px)
    PARALLAX_IMPULSE_MEIO: 16,  // Deslocamento extra na camada meio (16px)
    PARALLAX_IMPULSE_FUNDO: 8,  // Deslocamento extra na camada fundo (8px)
    STAGGER_CAMADAS_MS: 40      // Desfasagem entre camadas (40ms)
  };

  function hexToRgbNorm(hex) {
    const c = hex.replace('#', '');
    const num = parseInt(c.length === 3 ? c.split('').map(x => x + x).join('') : c, 16);
    return [
      ((num >> 16) & 255) / 255.0,
      ((num >> 8) & 255) / 255.0,
      (num & 255) / 255.0
    ];
  }

  /* ============================================================================
     3. CLASSE MOTOR DE ONDULAÇÃO DE ÁGUA (WEBGL2 COM TEXTURA PING-PONG)
     ============================================================================ */
  class PrescriptWaterRipple {
    constructor(canvasId = 'prescript-ripple-canvas') {
      this.canvas = document.getElementById(canvasId);
      if (!this.canvas) {
        this.canvas = document.createElement('canvas');
        this.canvas.id = canvasId;
        this.canvas.className = 'parallax-layer layer-ripple';
        this.canvas.setAttribute('aria-hidden', 'true');
        const stage = document.getElementById('prescript-parallax-stage');
        const wp = document.getElementById('layer-wallpaper');
        if (stage) {
          if (wp && wp.nextSibling) stage.insertBefore(this.canvas, wp.nextSibling);
          else stage.appendChild(this.canvas);
        }
      }

      this.gl = null;
      this.isSupported = false;
      this.fallback2D = null;

      this.simWidth = 256;
      this.simHeight = 256;
      this.resScale = CONFIG_RIPPLE.RESOLUCAO_SIM;

      this.fboA = null;
      this.fboB = null;
      this.texA = null;
      this.texB = null;
      this.currentFboIdx = 0;

      this.wallpaperTex = null;
      this.wallpaperLoaded = false;
      this.wallpaperSize = { w: 2560, h: 1440 };
      this.wallpaperTransform = { shiftX: 0, shiftY: 0, scale: 1.08, driftX: 0, driftY: 0 };

      this.drops = [];
      this.waveImpulses = [];
      this.lastPointer = { x: -1, y: -1 };
      this.lastPointerTime = 0;

      this.cursorUv = { x: 0.5, y: 0.5 };
      this.cursorMovingSmooth = 0.0;
      this.autoDegradeLevel = 0; // 0: pleno, 1: res 0.22 sem radial, 2: refração mínima

      this.energy = 0;
      this.calmDuration = 0;
      this.isSleeping = false;
      this.isPaused = false;
      this.isReducedMotion = false;
      this.rafId = null;

      this.fpsWindow = [];
      this.lastFpsCheckTime = performance.now();
      this.lastTime = performance.now();
      this.accumulator = 0;
      this.FIXED_DT = 1.0 / 60.0;

      this.boundOnPointerMove = this.onPointerMove.bind(this);
      this.boundOnPointerDown = this.onPointerDown.bind(this);
      this.boundOnResize = this.onResize.bind(this);
      this.boundOnVisibilityChange = this.onVisibilityChange.bind(this);

      this.init();
    }

    init() {
      const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      const readReduced = () => (window.PrescriptMotion ? window.PrescriptMotion.isReduced() : motionQuery.matches);
      this.isReducedMotion = readReduced();
      const handleMotionUpdate = () => {
        this.isReducedMotion = readReduced();
        if (this.isReducedMotion) {
          this.sleep();
        } else {
          this.wakeUp();
        }
      };
      motionQuery.addEventListener('change', handleMotionUpdate);
      window.PrescriptMotion?.onChange?.(handleMotionUpdate);

      if (this.isReducedMotion) return;

      try {
        this.gl = this.canvas.getContext('webgl2', {
          alpha: true,
          premultipliedAlpha: false,
          antialias: false,
          depth: false,
          stencil: false,
          powerPreference: 'high-performance'
        });
      } catch (e) {
        this.gl = null;
      }

      if (!this.gl || !this.gl.getExtension('EXT_color_buffer_float') || !this.initGLShadersAndBuffers()) {
        this.initFallback2D();
        return;
      }

      this.isSupported = true;
      this.loadWallpaperTexture();

      window.addEventListener('pointermove', this.boundOnPointerMove, { passive: true });
      window.addEventListener('pointerdown', this.boundOnPointerDown, { passive: true });
      window.addEventListener('mousemove', this.boundOnPointerMove, { passive: true });
      window.addEventListener('mousedown', this.boundOnPointerDown, { passive: true });
      window.addEventListener('resize', this.boundOnResize, { passive: true });
      document.addEventListener('visibilitychange', this.boundOnVisibilityChange);

      this.onResize();
      this.wakeUp();
    }

    initFallback2D() {
      this.fallback2D = new PrescriptWaterRipple2DFallback(this.canvas);
    }

    loadWallpaperTexture() {
      const img = new Image();
      img.src = 'assets/parallax/fundo-wallpaper.webp?v=20261225_webp1';
      img.onload = () => {
        if (!this.gl) return;
        const gl = this.gl;
        this.wallpaperSize.w = img.naturalWidth || 2560;
        this.wallpaperSize.h = img.naturalHeight || 1440;

        this.wallpaperTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.wallpaperTex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

        this.wallpaperLoaded = true;
        this.wakeUp();
      };
    }

    initGLShadersAndBuffers() {
      const gl = this.gl;

      const vsSource = `#version 300 es
        in vec2 aPosition;
        out vec2 vUv;
        void main() {
          vUv = aPosition * 0.5 + 0.5;
          gl_Position = vec4(aPosition, 0.0, 1.0);
        }
      `;

      const simFsSource = `#version 300 es
        precision highp float;
        in vec2 vUv;
        out vec4 fragColor;

        uniform sampler2D uCurrentTexture;
        uniform vec2 uTexelSize;
        uniform float uDamping;
        uniform float uAspect;
        uniform float uMaxWaveRadiusUv;
        uniform float uHeightLimit;
        uniform vec2 uCursorPos;

        #define MAX_DROPS 16
        uniform int uDropCount;
        uniform vec4 uDrops[MAX_DROPS];

        void main() {
          // Amostragem de 8 vizinhos para Laplaciano isotrópico (filtra dobras de alta frequência)
          vec2 uvL = clamp(vUv - vec2(uTexelSize.x, 0.0), vec2(0.0), vec2(1.0));
          vec2 uvR = clamp(vUv + vec2(uTexelSize.x, 0.0), vec2(0.0), vec2(1.0));
          vec2 uvD = clamp(vUv - vec2(0.0, uTexelSize.y), vec2(0.0), vec2(1.0));
          vec2 uvU = clamp(vUv + vec2(0.0, uTexelSize.y), vec2(0.0), vec2(1.0));

          vec2 uvLD = clamp(vUv + vec2(-uTexelSize.x, -uTexelSize.y), vec2(0.0), vec2(1.0));
          vec2 uvRD = clamp(vUv + vec2( uTexelSize.x, -uTexelSize.y), vec2(0.0), vec2(1.0));
          vec2 uvLU = clamp(vUv + vec2(-uTexelSize.x,  uTexelSize.y), vec2(0.0), vec2(1.0));
          vec2 uvRU = clamp(vUv + vec2( uTexelSize.x,  uTexelSize.y), vec2(0.0), vec2(1.0));

          float hL = texture(uCurrentTexture, uvL).r;
          float hR = texture(uCurrentTexture, uvR).r;
          float hD = texture(uCurrentTexture, uvD).r;
          float hU = texture(uCurrentTexture, uvU).r;

          float hLD = texture(uCurrentTexture, uvLD).r;
          float hRD = texture(uCurrentTexture, uvRD).r;
          float hLU = texture(uCurrentTexture, uvLU).r;
          float hRU = texture(uCurrentTexture, uvRU).r;

          vec2 state = texture(uCurrentTexture, vUv).rg;
          float hCurrent = state.r;
          float hPrev = state.g;

          // Laplaciano suavizado de 9 pontos (dissipa rugas finas)
          float laplacian = (hL + hR + hD + hU) * 0.72 + (hLD + hRD + hLU + hRU) * 0.28;
          float hNext = (laplacian * 0.5 - hPrev) * uDamping;

          // Amortecimento espacial suave para conter ondas excessivamente distantes
          vec2 toCursor = (vUv - uCursorPos);
          toCursor.x *= uAspect;
          float minDist = length(toCursor);

          for (int i = 0; i < MAX_DROPS; i++) {
            if (i >= uDropCount) break;
            vec2 toDrop = (vUv - uDrops[i].xy);
            toDrop.x *= uAspect;
            minDist = min(minDist, length(toDrop));
          }

          float spatialDamping = 1.0 - smoothstep(uMaxWaveRadiusUv * 0.85, uMaxWaveRadiusUv * 1.35, minDist);
          hNext *= mix(0.94, 1.0, spatialDamping);

          // Bordas absorventes (PML / sponge boundary - sem reflexo de retorno da borda)
          float edgeDistX = min(vUv.x, 1.0 - vUv.x);
          float edgeDistY = min(vUv.y, 1.0 - vUv.y);
          float edgeDist = min(edgeDistX, edgeDistY);
          float sponge = smoothstep(0.001, 0.07, edgeDist);
          hNext *= sponge;

          // Injeção de gotas com perfil gaussiano suave (sem anéis duros)
          for (int i = 0; i < MAX_DROPS; i++) {
            if (i >= uDropCount) break;
            vec2 dPos = uDrops[i].xy;
            float dRad = uDrops[i].z;
            float dStr = uDrops[i].w;

            vec2 delta = (vUv - dPos);
            delta.x *= uAspect;
            float dist = length(delta);
            if (dist < dRad * 2.2) {
              float normD = dist / dRad;
              float g = exp(- (normD * normD) * 1.5);
              hNext += dStr * g;
            }
          }

          // Limite máximo de amplitude
          hNext = clamp(hNext, -uHeightLimit, uHeightLimit);

          fragColor = vec4(hNext, hCurrent, 0.0, 1.0);
        }
      `;

      const renderFsSource = `#version 300 es
        precision highp float;
        in vec2 vUv;
        out vec4 fragColor;

        uniform sampler2D uWaterTexture;
        uniform sampler2D uWallpaperTexture;
        uniform vec2 uTexelSize;
        uniform vec2 uViewportSize;
        uniform vec2 uImageSize;
        uniform vec2 uWallpaperOffset;
        uniform float uWallpaperScale;

        uniform float uRefraction;
        uniform float uBrilho;
        uniform vec3 uCorBrilho;
        uniform float uAberracao;
        uniform float uAberracaoMax;
        uniform float uAberracaoRadialPx;
        uniform float uAberracaoBorda;

        uniform vec2 uCursorUv;
        uniform float uCursorMoving;
        uniform float uAspect;

        vec2 calcWallpaperUv(vec2 screenUv) {
          float av = uViewportSize.x / uViewportSize.y;
          float ai = uImageSize.x / uImageSize.y;
          vec2 scaleAspect = vec2(1.0);
          if (av > ai) {
            scaleAspect.y = ai / av;
          } else {
            scaleAspect.x = av / ai;
          }

          vec2 centered = (screenUv - 0.5) * scaleAspect;
          centered /= uWallpaperScale;
          vec2 offsetUv = vec2(uWallpaperOffset.x, -uWallpaperOffset.y) / uViewportSize;
          centered -= offsetUv;

          return centered + 0.5;
        }

        void main() {
          // Amostragem 3x3 suavizada da altura para normal contínua e sem artefatos
          float h00 = texture(uWaterTexture, vUv + vec2(-uTexelSize.x, -uTexelSize.y)).r;
          float h10 = texture(uWaterTexture, vUv + vec2(0.0, -uTexelSize.y)).r;
          float h20 = texture(uWaterTexture, vUv + vec2(uTexelSize.x, -uTexelSize.y)).r;
          float h01 = texture(uWaterTexture, vUv + vec2(-uTexelSize.x, 0.0)).r;
          float h11 = texture(uWaterTexture, vUv).r;
          float h21 = texture(uWaterTexture, vUv + vec2(uTexelSize.x, 0.0)).r;
          float h02 = texture(uWaterTexture, vUv + vec2(-uTexelSize.x, uTexelSize.y)).r;
          float h12 = texture(uWaterTexture, vUv + vec2(0.0, uTexelSize.y)).r;
          float h22 = texture(uWaterTexture, vUv + vec2(uTexelSize.x, uTexelSize.y)).r;

          float dX = ((h20 + 2.0 * h21 + h22) - (h00 + 2.0 * h01 + h02)) * 0.125;
          float dY = ((h02 + 2.0 * h12 + h22) - (h00 + 2.0 * h10 + h20)) * 0.125;
          vec2 grad = vec2(dX, dY);
          float slope = length(grad);
          float waveHeight = h11;
          float waveMag = abs(waveHeight);

          // Máscara de sensibilidade da onda
          float effectMask = smoothstep(0.001, 0.016, waveMag + slope * 0.4);
          if (effectMask <= 0.0001) {
            fragColor = vec4(0.0);
            return;
          }

          // Vetor normal proporcional à curvatura suave das ondas
          vec3 normal = normalize(vec3(-grad.x * 3.2, -grad.y * 3.2, 1.0));

          // Deslocamento de refração principal
          vec2 baseOffset = normal.xy * (uRefraction * effectMask);

          // ── ABERRAÇÃO CROMÁTICA DO RIPPLE DO CURSOR ──
          // 1. Vetor de dispersão espectral ao longo da inclinação da onda
          vec2 dispDir = slope > 0.0001 ? normalize(grad) : vec2(0.0);

          // 2. Componente radial a partir do cursor durante o movimento
          vec2 toCursor = vUv - uCursorUv;
          toCursor.x *= uAspect;
          float distCursorPx = length(toCursor) * uViewportSize.y;
          float radialFactor = smoothstep(240.0, 10.0, distCursorPx) * max(uCursorMoving, 0.35);
          vec2 radialDir = length(toCursor) > 0.0001 ? normalize(toCursor) : vec2(0.0);
          radialDir.x /= uAspect;

          // 3. Força local da dispersão cromática
          float localDisp = (uAberracao * 0.022 + slope * 0.40 + waveMag * 0.30) * effectMask;
          localDisp = min(localDisp, uAberracaoMax * 0.055);

          vec2 chromaOffset = (dispDir * 0.70 + radialDir * 0.30) * localDisp;
          vec2 radialOffsetUv = radialDir * (uAberracaoRadialPx * radialFactor * 0.0012);

          // Amostragem em 3 deslocamentos distintos (R, G, B) no wallpaper
          vec2 uvR = vUv + baseOffset + chromaOffset * 1.8 + radialOffsetUv;
          vec2 uvG = vUv + baseOffset;
          vec2 uvB = vUv + baseOffset - chromaOffset * 1.8 - radialOffsetUv;

          float r = texture(uWallpaperTexture, clamp(calcWallpaperUv(uvR), 0.0, 1.0)).r;
          float g = texture(uWallpaperTexture, clamp(calcWallpaperUv(uvG), 0.0, 1.0)).g;
          float b = texture(uWallpaperTexture, clamp(calcWallpaperUv(uvB), 0.0, 1.0)).b;
          vec3 refractedColor = vec3(r, g, b);

          // 4. FRINGE PRISMÁTICO CÁUSTICO (Aberração cromática de lente límpida no cursor)
          // As cristas e bordas da onda refratam a luz gerando o halo iridescente:
          // Lado anterior da onda: Ciano-Gelo elétrico (#38bdf8 / #7cc8ff)
          // Lado posterior da onda: Violeta / Rosa Prismático (#818cf8 / #c084fc / #f472b6)
          // Centro da crista: Azul-Safira e brilho especular branco puro
          float waveAlignment = dot(normal.xy, normalize(vec2(-0.55, 0.83)));
          float fringeIntensity = smoothstep(0.001, 0.022, slope) * effectMask;

          vec3 cyanFringe   = vec3(0.20, 0.85, 1.00) * smoothstep(-0.1, 0.6, waveAlignment);
          vec3 violetFringe = vec3(0.78, 0.38, 0.95) * smoothstep(-0.1, 0.6, -waveAlignment);
          vec3 azureFringe  = vec3(0.30, 0.65, 1.00) * (1.0 - abs(waveAlignment) * 1.2);
          azureFringe = max(azureFringe, vec3(0.0));

          vec3 spectralGlow = (cyanFringe + violetFringe + azureFringe * 0.4) * fringeIntensity * (uAberracao * 0.75);

          // 5. Brilho especular nítido nas cristas (Ciano-gelo #7cc8ff + centro branco puro)
          vec3 lightDir = normalize(vec3(-0.45, 0.65, 0.60));
          vec3 viewDir = vec3(0.0, 0.0, 1.0);
          vec3 halfDir = normalize(lightDir + viewDir);

          float crest = max(waveHeight, 0.0);
          float crestFactor = smoothstep(0.003, 0.035, crest);
          float NdotH = max(dot(normal, halfDir), 0.0);
          float spec = pow(NdotH, 32.0) * uBrilho * crestFactor * effectMask;
          float specGlint = pow(NdotH, 72.0) * (uBrilho * 0.6) * effectMask;

          vec3 specularHighlight = uCorBrilho * spec + vec3(1.0) * specGlint;

          vec3 finalColor = refractedColor + spectralGlow + specularHighlight;

          // Opacidade da onda sobre o wallpaper
          float waveAlpha = smoothstep(0.002, 0.035, waveMag * 1.6 + slope * 0.6) * effectMask;
          waveAlpha = min(waveAlpha, 0.92);

          fragColor = vec4(clamp(finalColor, 0.0, 1.0), waveAlpha);
        }
      `;

      const createShader = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          console.error(gl.getShaderInfoLog(s));
          gl.deleteShader(s);
          return null;
        }
        return s;
      };

      const createProgram = (vsSrc, fsSrc) => {
        const vs = createShader(gl.VERTEX_SHADER, vsSrc);
        const fs = createShader(gl.FRAGMENT_SHADER, fsSrc);
        if (!vs || !fs) return null;
        const p = gl.createProgram();
        gl.attachShader(p, vs);
        gl.attachShader(p, fs);
        gl.linkProgram(p);
        return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
      };

      this.simProgram = createProgram(vsSource, simFsSource);
      this.renderProgram = createProgram(vsSource, renderFsSource);
      if (!this.simProgram || !this.renderProgram) return false;

      const quadPositions = new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);
      this.quadVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
      gl.bufferData(gl.ARRAY_BUFFER, quadPositions, gl.STATIC_DRAW);

      this.quadVao = gl.createVertexArray();
      gl.bindVertexArray(this.quadVao);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);

      return true;
    }

    onResize() {
      if (!this.canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const w = Math.round(window.innerWidth * dpr);
      const h = Math.round(window.innerHeight * dpr);

      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }

      if (this.fallback2D) {
        this.fallback2D.resize();
        return;
      }
      if (!this.gl) return;

      const simMax = 640;
      const targetW = Math.round(window.innerWidth * this.resScale);
      const targetH = Math.round(window.innerHeight * this.resScale);
      const aspect = targetW / targetH;

      if (targetW > targetH) {
        this.simWidth = Math.min(simMax, targetW);
        this.simHeight = Math.round(this.simWidth / aspect);
      } else {
        this.simHeight = Math.min(simMax, targetH);
        this.simWidth = Math.round(this.simHeight * aspect);
      }

      this.initPingPongTextures();
      this.wakeUp();
    }

    initPingPongTextures() {
      const gl = this.gl;
      if (!gl) return;

      if (this.fboA) gl.deleteFramebuffer(this.fboA);
      if (this.fboB) gl.deleteFramebuffer(this.fboB);
      if (this.texA) gl.deleteTexture(this.texA);
      if (this.texB) gl.deleteTexture(this.texB);

      const createFboTexture = () => {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, this.simWidth, this.simHeight, 0, gl.RGBA, gl.HALF_FLOAT, null);

        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        return { fbo, tex };
      };

      const pairA = createFboTexture();
      this.fboA = pairA.fbo;
      this.texA = pairA.tex;

      const pairB = createFboTexture();
      this.fboB = pairB.fbo;
      this.texB = pairB.tex;

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.currentFboIdx = 0;
    }

    addDrop(x, y, radiusPx, force) {
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      const uvX = (x - rect.left) / Math.max(rect.width, 1);
      const uvY = 1.0 - (y - rect.top) / Math.max(rect.height, 1);

      if (uvX < 0 || uvX > 1 || uvY < 0 || uvY > 1) return;

      const radUv = radiusPx / Math.max(rect.height, 1);
      this.drops.push({ x: uvX, y: uvY, rad: radUv, str: force });
      if (this.drops.length > 24) this.drops.shift();

      this.waveImpulses.push({ x, y, rad: radiusPx, force, time: performance.now() });
      if (this.waveImpulses.length > 24) this.waveImpulses.shift();

      // Limite teto de energia total
      this.energy = Math.min(this.energy + force, 2.5);
      this.calmDuration = 0;
      this.wakeUp();
    }

    injectDrop(x, y, radiusPx, force) {
      this.addDrop(x, y, radiusPx, force);
    }

    onPointerMove(e) {
      if (this.isReducedMotion || this.isSleeping) return;
      if (document.documentElement.getAttribute('data-screen') === 'app' || (document.body && document.body.classList.contains('logged-in'))) return;
      const now = performance.now();

      const rect = this.canvas.getBoundingClientRect();
      this.cursorUv.x = (e.clientX - rect.left) / Math.max(rect.width, 1);
      this.cursorUv.y = 1.0 - (e.clientY - rect.top) / Math.max(rect.height, 1);
      this.cursorMovingSmooth = Math.min(1.0, this.cursorMovingSmooth + 0.35);

      if (this.lastPointer.x < 0) {
        this.lastPointer.x = e.clientX;
        this.lastPointer.y = e.clientY;
        this.lastPointerTime = now;
        this.addDrop(e.clientX, e.clientY, CONFIG_RIPPLE.RAIO_GOTA, CONFIG_RIPPLE.FORCA_GOTA);
        return;
      }

      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      const dist = Math.hypot(dx, dy);
      const dt = Math.max(1, now - this.lastPointerTime);

      if (dist >= CONFIG_RIPPLE.ESPACO_GOTAS || dt > 80) {
        const speed = Math.min(dist / Math.max(dt, 8), 3.0); // px/ms
        const speedFactor = 0.75 + 0.25 * Math.min(speed / 2.0, 1.0);
        const currentRadius = CONFIG_RIPPLE.RAIO_GOTA;
        const currentForce = Math.min(CONFIG_RIPPLE.FORCA_GOTA * speedFactor, 0.16);

        const steps = Math.min(
          Math.max(1, Math.floor(dist / CONFIG_RIPPLE.ESPACO_GOTAS)),
          CONFIG_RIPPLE.MAX_GOTAS_FRAME
        );

        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const ix = this.lastPointer.x + dx * t;
          const iy = this.lastPointer.y + dy * t;
          this.addDrop(ix, iy, currentRadius, currentForce);
        }

        this.lastPointer.x = e.clientX;
        this.lastPointer.y = e.clientY;
        this.lastPointerTime = now;
      }
    }

    onPointerDown(e) {
      if (this.isReducedMotion || this.isSleeping) return;
      if (document.documentElement.getAttribute('data-screen') === 'app' || (document.body && document.body.classList.contains('logged-in'))) return;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
      this.lastPointerTime = performance.now();

      const plopRadius = CONFIG_RIPPLE.RAIO_GOTA * 1.5;
      const plopForce = Math.min(CONFIG_RIPPLE.FORCA_CLIQUE, 0.30);
      this.addDrop(e.clientX, e.clientY, plopRadius, plopForce);
    }

    onVisibilityChange() {
      this.isPaused = document.hidden;
      const inApp = document.documentElement.getAttribute('data-screen') === 'app' || (document.body && document.body.classList.contains('logged-in'));
      if (!this.isPaused && !inApp) this.wakeUp();
    }

    wakeUp() {
      if (this.isReducedMotion || this.isPaused) return;
      if (!this.rafId) {
        this.isSleeping = false;
        this.lastTime = performance.now();
        this.accumulator = 0;
        this.loop();
      }
    }

    sleep() {
      this.isSleeping = true;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.gl) {
        this.gl.clearColor(0, 0, 0, 0);
        this.gl.clear(this.gl.COLOR_BUFFER_BIT);
      }
    }

    setWallpaperTransform(shiftX, shiftY, scale = 1.08) {
      this.wallpaperTransform.shiftX = shiftX;
      this.wallpaperTransform.shiftY = shiftY;

      const now = performance.now() / 1000;
      const p = (now % 60) / 60;
      const s = 0.5 - 0.5 * Math.cos(p * Math.PI * 2);
      this.wallpaperTransform.scale = scale * (1.0 + 0.04 * s);
      this.wallpaperTransform.driftX = Math.sin(p * Math.PI * 2) * 16;
      this.wallpaperTransform.driftY = Math.cos(p * Math.PI * 2) * 14;
    }

    stepSimulation() {
      const gl = this.gl;
      if (!gl || !this.simProgram) return;

      const readTex = this.currentFboIdx === 0 ? this.texA : this.texB;
      const writeFbo = this.currentFboIdx === 0 ? this.fboB : this.fboA;

      gl.useProgram(this.simProgram);
      gl.bindFramebuffer(gl.FRAMEBUFFER, writeFbo);
      gl.viewport(0, 0, this.simWidth, this.simHeight);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, readTex);
      gl.uniform1i(gl.getUniformLocation(this.simProgram, 'uCurrentTexture'), 0);

      gl.uniform2f(gl.getUniformLocation(this.simProgram, 'uTexelSize'), 1.0 / this.simWidth, 1.0 / this.simHeight);
      gl.uniform1f(gl.getUniformLocation(this.simProgram, 'uDamping'), CONFIG_RIPPLE.DAMPING);
      gl.uniform1f(gl.getUniformLocation(this.simProgram, 'uAspect'), this.simWidth / this.simHeight);

      const rect = this.canvas.getBoundingClientRect();
      const maxRadUv = CONFIG_RIPPLE.RAIO_MAX_ONDA / Math.max(rect.height, 1);
      gl.uniform1f(gl.getUniformLocation(this.simProgram, 'uMaxWaveRadiusUv'), maxRadUv);
      gl.uniform1f(gl.getUniformLocation(this.simProgram, 'uHeightLimit'), CONFIG_RIPPLE.LIMITE_ALTURA);
      gl.uniform2f(gl.getUniformLocation(this.simProgram, 'uCursorPos'), this.cursorUv.x, this.cursorUv.y);

      const batchCount = Math.min(this.drops.length, 16);
      gl.uniform1i(gl.getUniformLocation(this.simProgram, 'uDropCount'), batchCount);

      if (batchCount > 0) {
        const dropData = new Float32Array(batchCount * 4);
        for (let i = 0; i < batchCount; i++) {
          const d = this.drops.shift();
          dropData[i * 4 + 0] = d.x;
          dropData[i * 4 + 1] = d.y;
          dropData[i * 4 + 2] = d.rad;
          dropData[i * 4 + 3] = d.str;
        }
        gl.uniform4fv(gl.getUniformLocation(this.simProgram, 'uDrops'), dropData);
      }

      gl.bindVertexArray(this.quadVao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.bindVertexArray(null);

      this.currentFboIdx = 1 - this.currentFboIdx;
      this.energy *= (this.drops.length === 0 ? 0.90 : CONFIG_RIPPLE.DAMPING);

      if (this.energy < CONFIG_RIPPLE.ENERGY_THRESHOLD && this.drops.length === 0) {
        this.calmDuration += this.FIXED_DT;
        if (this.calmDuration >= CONFIG_RIPPLE.ENERGY_TIMEOUT_MS / 1000) {
          this.sleep();
        }
      } else {
        this.calmDuration = 0;
      }
    }

    renderToScreen() {
      const gl = this.gl;
      if (!gl || !this.renderProgram || !this.wallpaperLoaded) return;

      const waterTex = this.currentFboIdx === 0 ? this.texA : this.texB;

      gl.useProgram(this.renderProgram);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, waterTex);
      gl.uniform1i(gl.getUniformLocation(this.renderProgram, 'uWaterTexture'), 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.wallpaperTex);
      gl.uniform1i(gl.getUniformLocation(this.renderProgram, 'uWallpaperTexture'), 1);

      gl.uniform2f(gl.getUniformLocation(this.renderProgram, 'uTexelSize'), 1.0 / this.simWidth, 1.0 / this.simHeight);
      gl.uniform2f(gl.getUniformLocation(this.renderProgram, 'uViewportSize'), this.canvas.width, this.canvas.height);
      gl.uniform2f(gl.getUniformLocation(this.renderProgram, 'uImageSize'), this.wallpaperSize.w, this.wallpaperSize.h);

      const totalOffsetX = this.wallpaperTransform.shiftX + this.wallpaperTransform.driftX;
      const totalOffsetY = this.wallpaperTransform.shiftY + this.wallpaperTransform.driftY;
      gl.uniform2f(gl.getUniformLocation(this.renderProgram, 'uWallpaperOffset'), totalOffsetX, totalOffsetY);
      gl.uniform1f(gl.getUniformLocation(this.renderProgram, 'uWallpaperScale'), this.wallpaperTransform.scale);

      const refractionVal = (this.autoDegradeLevel >= 2) ? 0.005 : CONFIG_RIPPLE.REFRACAO;
      gl.uniform1f(gl.getUniformLocation(this.renderProgram, 'uRefraction'), refractionVal);
      gl.uniform1f(gl.getUniformLocation(this.renderProgram, 'uBrilho'), CONFIG_RIPPLE.BRILHO);
      const rgb = hexToRgbNorm(CONFIG_RIPPLE.COR_BRILHO);
      gl.uniform3f(gl.getUniformLocation(this.renderProgram, 'uCorBrilho'), rgb[0], rgb[1], rgb[2]);

      const aberracaoVal = (this.autoDegradeLevel >= 2) ? 0.0 : CONFIG_RIPPLE.ABERRACAO;
      gl.uniform1f(gl.getUniformLocation(this.renderProgram, 'uAberracao'), aberracaoVal);
      gl.uniform1f(gl.getUniformLocation(this.renderProgram, 'uAberracaoMax'), CONFIG_RIPPLE.ABERRACAO_MAX);

      const radialAberrPx = (this.autoDegradeLevel >= 1) ? 0.0 : CONFIG_RIPPLE.ABERRACAO_RADIAL_PX;
      gl.uniform1f(gl.getUniformLocation(this.renderProgram, 'uAberracaoRadialPx'), radialAberrPx);
      gl.uniform1f(gl.getUniformLocation(this.renderProgram, 'uAberracaoBorda'), CONFIG_RIPPLE.ABERRACAO_BORDA);

      gl.uniform2f(gl.getUniformLocation(this.renderProgram, 'uCursorUv'), this.cursorUv.x, this.cursorUv.y);
      gl.uniform1f(gl.getUniformLocation(this.renderProgram, 'uCursorMoving'), this.cursorMovingSmooth);
      gl.uniform1f(gl.getUniformLocation(this.renderProgram, 'uAspect'), this.canvas.width / this.canvas.height);

      gl.bindVertexArray(this.quadVao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.bindVertexArray(null);

      if (!this.firstFrameRendered) {
        this.firstFrameRendered = true;
        this.canvas.classList.add('is-ready');
        this.canvas.style.opacity = '1';
      }
    }

    checkFpsPerformance(now, dt) {
      if (dt <= 0) return;
      const currentFps = 1.0 / dt;
      this.fpsWindow.push({ time: now, fps: currentFps });
      while (this.fpsWindow.length > 0 && now - this.fpsWindow[0].time > 1500) {
        this.fpsWindow.shift();
      }

      if (now - this.lastFpsCheckTime > 1500 && this.fpsWindow.length > 25) {
        this.lastFpsCheckTime = now;
        const avgFps = this.fpsWindow.reduce((acc, v) => acc + v.fps, 0) / this.fpsWindow.length;
        if (avgFps < 35) {
          this.autoDegradeLevel = 2; // Refração mínima, sem aberração
          if (this.resScale > 0.20) {
            this.resScale = 0.20;
            this.onResize();
          }
        } else if (avgFps < 50) {
          this.autoDegradeLevel = 1; // Resolução 0.22, sem aberração radial
          if (this.resScale > 0.22) {
            this.resScale = 0.22;
            this.onResize();
          }
        } else if (avgFps >= 56 && this.autoDegradeLevel > 0) {
          this.autoDegradeLevel = 0;
          if (this.resScale !== CONFIG_RIPPLE.RESOLUCAO_SIM) {
            this.resScale = CONFIG_RIPPLE.RESOLUCAO_SIM;
            this.onResize();
          }
        }
      }
    }

    loop() {
      if (this.isSleeping || this.isPaused || this.isReducedMotion) return;
      this.rafId = requestAnimationFrame(() => this.loop());

      const now = performance.now();
      let dt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      if (dt > 0.1) dt = 0.1;

      this.checkFpsPerformance(now, dt);

      // Decaimento suave do movimento do cursor para a aberração radial
      this.cursorMovingSmooth *= 0.92;
      if (this.cursorMovingSmooth < 0.005) this.cursorMovingSmooth = 0;

      this.accumulator += dt;
      let steps = 0;
      const maxSteps = (dt > 0.035) ? 1 : 2;
      while (this.accumulator >= this.FIXED_DT && steps < maxSteps) {
        this.stepSimulation();
        this.accumulator -= this.FIXED_DT;
        steps++;
      }
      if (this.accumulator > this.FIXED_DT * 2) {
        this.accumulator = 0;
      }

      this.renderToScreen();
    }

    dispose() {
      this.sleep();
      window.removeEventListener('pointermove', this.boundOnPointerMove);
      window.removeEventListener('pointerdown', this.boundOnPointerDown);
      window.removeEventListener('mousemove', this.boundOnPointerMove);
      window.removeEventListener('mousedown', this.boundOnPointerDown);
      window.removeEventListener('resize', this.boundOnResize);
      document.removeEventListener('visibilitychange', this.boundOnVisibilityChange);

      if (this.fallback2D) this.fallback2D.dispose();

      if (this.gl) {
        const gl = this.gl;
        if (this.fboA) gl.deleteFramebuffer(this.fboA);
        if (this.fboB) gl.deleteFramebuffer(this.fboB);
        if (this.texA) gl.deleteTexture(this.texA);
        if (this.texB) gl.deleteTexture(this.texB);
        if (this.wallpaperTex) gl.deleteTexture(this.wallpaperTex);
        if (this.quadVbo) gl.deleteBuffer(this.quadVbo);
        if (this.quadVao) gl.deleteVertexArray(this.quadVao);
        if (this.simProgram) gl.deleteProgram(this.simProgram);
        if (this.renderProgram) gl.deleteProgram(this.renderProgram);
      }
    }
  }

  /* ============================================================================
     4. FALLBACK EM CANVAS 2D
     ============================================================================ */
  class PrescriptWaterRipple2DFallback {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.ripples = [];
      this.isSleeping = false;
      this.rafId = null;

      if (!this.ctx) return;

      this.boundMove = (e) => {
        if (this.isReducedMotion || this.isSleeping) return;
        if (document.documentElement.getAttribute('data-screen') === 'app' || (document.body && document.body.classList.contains('logged-in'))) return;
        if (Math.random() < 0.25) this.addRipple(e.clientX, e.clientY, 14, 0.4);
      };
      this.boundDown = (e) => {
        if (this.isReducedMotion || this.isSleeping) return;
        if (document.documentElement.getAttribute('data-screen') === 'app' || (document.body && document.body.classList.contains('logged-in'))) return;
        this.addRipple(e.clientX, e.clientY, 24, 0.8);
      };

      window.addEventListener('pointermove', this.boundMove, { passive: true });
      window.addEventListener('pointerdown', this.boundDown, { passive: true });
      window.addEventListener('mousemove', this.boundMove, { passive: true });
      window.addEventListener('mousedown', this.boundDown, { passive: true });
      this.resize();
    }

    resize() {
      if (!this.canvas) return;
      this.canvas.width = window.innerWidth;
      this.canvas.height = window.innerHeight;
    }

    addRipple(x, y, maxR, alpha) {
      this.ripples.push({ x, y, r: 4, maxR: maxR * 3, alpha, speed: 2.5 });
      this.wakeUp();
    }

    wakeUp() {
      if (this.rafId) return;
      this.isSleeping = false;
      this.loop();
    }

    loop() {
      if (this.isSleeping || !this.ctx) return;
      this.rafId = requestAnimationFrame(() => this.loop());

      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const r = this.ripples[i];
        r.r += r.speed;
        r.alpha *= 0.96;

        if (r.alpha < 0.01 || r.r > r.maxR) {
          this.ripples.splice(i, 1);
          continue;
        }

        const grad = ctx.createRadialGradient(r.x, r.y, Math.max(0, r.r - 8), r.x, r.y, r.r);
        grad.addColorStop(0, 'rgba(124, 200, 255, 0)');
        grad.addColorStop(0.7, `rgba(124, 200, 255, ${(r.alpha * 0.45).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 4;
        ctx.stroke();
      }

      if (this.ripples.length === 0) {
        this.isSleeping = true;
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    dispose() {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      window.removeEventListener('pointermove', this.boundMove);
      window.removeEventListener('pointerdown', this.boundDown);
      window.removeEventListener('mousemove', this.boundMove);
      window.removeEventListener('mousedown', this.boundDown);
    }
  }

  /* ============================================================================
     5. MOTOR PRINCIPAL DE PARALLAX (INTEGRADO COM RIPPLE & TRANSIÇÃO DO CARD)
     ============================================================================ */
  class PrescriptParallax3D {
    constructor() {
      this.stage = document.getElementById('prescript-parallax-stage');
      this.wallpaper = document.getElementById('layer-wallpaper');
      this.fundo = document.getElementById('layer-fundo');
      this.meio = document.getElementById('layer-meio');
      this.frente = document.getElementById('layer-frente');
      this.bokeh = document.getElementById('layer-bokeh');
      this.items = [];

      // Efeito ripple do cursor removido a pedido do usuário (mantém apenas parallax 3D limpo)
      this.waterRipple = null;

      this.target = { x: 0, y: 0 };
      this.current = { x: 0, y: 0 };
      this.isPaused = false;
      this.isReducedMotion = false;
      this.rafId = null;

      // Estado da transição coreográfica (Dolly + Parallax + Brilho)
      this.isTransitioning = false;
      this.transitionStartTime = 0;
      this.transitionDirection = 1;

      // Estado do Dolly de Entrada no App
      this.isEntryDolly = false;
      this.entryDollyStartTime = 0;
      this.entryDollyDuration = 1100;
      this.entryDollyMaxScale = 1.12;

      this.init();
    }

    triggerProfileSlideEffect(direction = 1) {
      if (this.isReducedMotion) return;
      if (this.waterRipple && this.waterRipple.isSupported) {
        const x = direction > 0 ? (window.innerWidth * 0.65) : (window.innerWidth * 0.35);
        const y = window.innerHeight * 0.52;
        this.waterRipple.injectDrop(x, y, 16, 0.65);
      }
      // Desloca o parallax do cenário em 10px na mesma direção
      const pxOffset = (direction * 10) / (window.innerWidth || 1920);
      this.current.x += pxOffset;
      this.wakeUp();
    }

    triggerEntryDollyEffect(duration = 1100, maxScale = 1.12) {
      if (this.isReducedMotion) return;
      this.entryDollyStartTime = performance.now();
      this.entryDollyDuration = duration;
      this.entryDollyMaxScale = maxScale;
      this.isEntryDolly = true;
      this.wakeUp();
    }

    triggerTransitionEffect(direction = 1, clickX = null, clickY = null) {
      if (this.isReducedMotion) return;

      // Se o ripple do fundo existir, injeta UMA gota forte no ponto do clique
      if (this.waterRipple && this.waterRipple.isSupported) {
        let x = clickX;
        let y = clickY;
        if (x === null || y === null) {
          x = window.innerWidth / 2;
          y = window.innerHeight / 2;
        }
        this.waterRipple.injectDrop(x, y, CONFIG_RIPPLE.RAIO_GOTA * 1.4, CONFIG_RIPPLE.FORCA_CLIQUE);
      }

      this.transitionStartTime = performance.now();
      this.transitionDirection = direction;
      this.isTransitioning = true;
      this.wakeUp();
    }

    init() {
      this.initFloatingItems();
      this.applyLayerConfig();
      this.loginCardEl = document.getElementById('prescript-login-card');
      this.pendingCardTilt = false;

      const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      const readReduced = () => {
        if (window.PrescriptGraphics && window.PrescriptGraphics.isLowSpec()) return true;
        return window.PrescriptMotion ? window.PrescriptMotion.isReduced() : motionQuery.matches;
      };
      this.isReducedMotion = readReduced();
      const handleMotionUpdate = () => {
        this.isReducedMotion = readReduced();
        if (this.isReducedMotion) {
          this.resetTransforms();
          if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = null; }
        } else {
          this.wakeUp();
        }
      };
      motionQuery.addEventListener('change', handleMotionUpdate);
      window.PrescriptMotion?.onChange?.(handleMotionUpdate);
      window.PrescriptGraphics?.onChange?.(handleMotionUpdate);

      window.addEventListener('mousemove', (e) => {
        if (this.isReducedMotion) return;
        if (document.documentElement.getAttribute('data-screen') === 'app' || (document.body && document.body.classList.contains('logged-in'))) return;
        if (document.documentElement.dataset.splashOpen === 'true') return;
        const w = window.innerWidth || 1;
        const h = window.innerHeight || 1;
        this.target.x = (e.clientX / w) * 2 - 1;
        this.target.y = (e.clientY / h) * 2 - 1;
        this.pendingCardTilt = true;
        this.wakeUp();
      }, { passive: true });

      const isInAppScreen = () => (
        document.documentElement.getAttribute('data-screen') === 'app' ||
        (document.body && document.body.classList.contains('logged-in')) ||
        (document.getElementById('app-interface') && !document.getElementById('app-interface').classList.contains('hidden'))
      );

      window.addEventListener('mouseleave', () => {
        if (this.isReducedMotion || isInAppScreen()) return;
        this.target.x = 0;
        this.target.y = 0;
        this.pendingCardTilt = true;
        if (this.loginCardEl) {
          this.loginCardEl.style.setProperty('--card-tilt-x', '0deg');
          this.loginCardEl.style.setProperty('--card-tilt-y', '0deg');
        }
        this.wakeUp();
      });

      if (window.DeviceOrientationEvent) {
        window.addEventListener('deviceorientation', (e) => {
          if (this.isReducedMotion || isInAppScreen()) return;
          if (e.gamma !== null && e.beta !== null) {
            this.target.x = Math.max(-1, Math.min(1, e.gamma / 28));
            this.target.y = Math.max(-1, Math.min(1, (e.beta - 45) / 28));
            this.wakeUp();
          }
        }, { passive: true });
      }

      document.addEventListener('visibilitychange', () => {
        this.isPaused = document.hidden;
        if (this.isPaused) {
          if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = null; }
        } else if (!this.isReducedMotion && !isInAppScreen()) {
          this.wakeUp();
        }
      });

      if (document.documentElement.dataset.splashOpen !== 'true') {
        this.loop();
      }
    }

    applyLayerConfig() {
      // Respeita o desfoque óptico individual (data-blur) calibrado por objeto 3D;
      // aplica o padrão da camada apenas em itens sem calibração própria.
      const applyLayerBlur = (layerEl, defaultBlur) => {
        if (!layerEl || defaultBlur === undefined) return;
        layerEl.querySelectorAll('.parallax-item').forEach(el => {
          const customBlur = el.getAttribute('data-blur');
          if (customBlur !== null && customBlur !== '') {
            el.style.setProperty('--blur', customBlur);
          } else {
            el.style.setProperty('--blur', `${defaultBlur}px`);
          }
        });
      };
      applyLayerBlur(this.fundo, CONFIG_PARALLAX.DESFOQUE_CAMADA_FUNDO);
      applyLayerBlur(this.meio, CONFIG_PARALLAX.DESFOQUE_CAMADA_MEIO);
      applyLayerBlur(this.frente, CONFIG_PARALLAX.DESFOQUE_CAMADA_FRENTE);

      if (CONFIG_PARALLAX.FLOAT_SPEED_SCALE && CONFIG_PARALLAX.FLOAT_SPEED_SCALE !== 1.0) {
        document.querySelectorAll('.parallax-item').forEach(el => {
          const dur = parseFloat(el.style.getPropertyValue('--dur')) || 11;
          el.style.setProperty('--dur', `${(dur / CONFIG_PARALLAX.FLOAT_SPEED_SCALE).toFixed(2)}s`);
        });
      }
      if (CONFIG_PARALLAX.FLOAT_AMPLITUDE_SCALE && CONFIG_PARALLAX.FLOAT_AMPLITUDE_SCALE !== 1.0) {
        document.querySelectorAll('.parallax-item').forEach(el => {
          const flut = parseFloat(el.style.getPropertyValue('--flut')) || 10;
          el.style.setProperty('--flut', `${(flut * CONFIG_PARALLAX.FLOAT_AMPLITUDE_SCALE).toFixed(2)}px`);
        });
      }
    }

    initFloatingItems() {
      this.items = [];
      document.querySelectorAll('.parallax-item').forEach((el) => {
        const cxStr = el.style.getPropertyValue('--cx') || '50%';
        const cyStr = el.style.getPropertyValue('--cy') || '50%';
        const cx = parseFloat(cxStr) / 100;
        const cy = parseFloat(cyStr) / 100;

        let layerWeight = 1.0;
        let bobScale = 1.0;
        if (el.closest('.layer-fundo')) {
          layerWeight = 0.65;
          bobScale = 0.85;
        } else if (el.closest('.layer-meio')) {
          layerWeight = 1.0;
          bobScale = 1.25;
        } else if (el.closest('.layer-frente')) {
          layerWeight = 1.4;
          bobScale = 1.6;
        }

        this.items.push({
          el,
          cx,
          cy,
          layerWeight,
          bobScale,
          currentX: 0,
          currentY: 0,
          currentRot: 0,
          isZero: true
        });
      });
    }

    updateFloatingItems() {
      if (!CONFIG_RIPPLE.INTERACAO_ELEMENTOS || !this.items || this.items.length === 0) return;
      const ripple = this.waterRipple;
      const impulses = (ripple && ripple.waveImpulses) ? ripple.waveImpulses : [];
      const now = performance.now();
      const w = window.innerWidth;
      const h = window.innerHeight;

      if (ripple && ripple.waveImpulses) {
        while (ripple.waveImpulses.length > 0 && (now - ripple.waveImpulses[0].time) > 2200) {
          ripple.waveImpulses.shift();
        }
      }

      const hasImpulses = impulses.length > 0;

      for (let i = 0; i < this.items.length; i++) {
        const it = this.items[i];
        let targetWaveY = 0;
        let targetWaveX = 0;
        let targetWaveRot = 0;

        if (hasImpulses) {
          const itemPxX = it.cx * w;
          const itemPxY = it.cy * h;

          for (let j = 0; j < impulses.length; j++) {
            const imp = impulses[j];
            const age = (now - imp.time) / 1000;
            if (age <= 0.005 || age > 2.2) continue;

            const dx = itemPxX - imp.x;
            const dy = itemPxY - imp.y;
            const dist = Math.hypot(dx, dy);

            // Velocidade física de propagação na água (~380 px/s)
            const waveFront = age * 380;
            const distFromFront = dist - waveFront;

            // Largura do pacote de ondas (~75px)
            const packetWidth = 75;
            if (Math.abs(distFromFront) < packetWidth * 1.8) {
              const envelope = Math.exp(-0.5 * Math.pow(distFromFront / packetWidth, 2));
              const wavelength = 65;
              const phase = (distFromFront / wavelength) * Math.PI * 2;
              const decay = Math.exp(-age * 1.6);
              const intensity = imp.force * envelope * decay * it.layerWeight;

              // Bobbing vertical: o elemento flutuante sobe e desce na crista
              targetWaveY += Math.sin(phase) * intensity * 16 * it.bobScale;

              // Empurrão lateral tangencial à onda
              const invDist = dist > 1 ? 1 / dist : 0;
              const dirX = dx * invDist;
              const dirY = dy * invDist;
              targetWaveX += dirX * Math.cos(phase) * intensity * 8 * it.bobScale;

              // Balanço angular (rocking da boia)
              const slope = Math.cos(phase) * intensity;
              targetWaveRot += (dirX * 0.7 - dirY * 0.3) * slope * 4.8 * it.bobScale;
            }
          }
        }

        it.currentX += (targetWaveX - it.currentX) * 0.20;
        it.currentY += (targetWaveY - it.currentY) * 0.20;
        it.currentRot += (targetWaveRot - it.currentRot) * 0.20;

        if (Math.abs(it.currentX) > 0.03 || Math.abs(it.currentY) > 0.03 || Math.abs(it.currentRot) > 0.03) {
          it.el.style.setProperty('--wave-x', it.currentX.toFixed(2) + 'px');
          it.el.style.setProperty('--wave-y', it.currentY.toFixed(2) + 'px');
          it.el.style.setProperty('--wave-rot', it.currentRot.toFixed(2) + 'deg');
          it.isZero = false;
        } else if (!it.isZero) {
          it.el.style.setProperty('--wave-x', '0px');
          it.el.style.setProperty('--wave-y', '0px');
          it.el.style.setProperty('--wave-rot', '0deg');
          it.isZero = true;
        }
      }
    }

    resetTransforms() {
      if (this.stage) this.stage.style.transform = '';
      if (this.wallpaper) {
        this.wallpaper.style.transform = 'none';
        this.wallpaper.style.filter = '';
      }
      if (this.fundo) this.fundo.style.transform = 'none';
      if (this.meio) this.meio.style.transform = 'none';
      if (this.frente) this.frente.style.transform = 'none';
      if (this.bokeh) this.bokeh.style.transform = 'none';
      if (this.items) {
        this.items.forEach(it => {
          it.el.style.setProperty('--wave-x', '0px');
          it.el.style.setProperty('--wave-y', '0px');
          it.el.style.setProperty('--wave-rot', '0deg');
          it.currentX = 0;
          it.currentY = 0;
          it.currentRot = 0;
          it.isZero = true;
        });
      }
    }

    sleep() {
      if (this.stage) this.stage.style.display = 'none';
      if (this.waterRipple && !this.waterRipple.isSleeping) {
        this.waterRipple.sleep();
      }
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    wakeUp() {
      const inApp = document.documentElement.getAttribute('data-screen') === 'app' ||
                    (document.body && document.body.classList.contains('logged-in')) ||
                    (document.getElementById('app-interface') && !document.getElementById('app-interface').classList.contains('hidden'));
      if (inApp || this.isPaused || this.isReducedMotion) return;
      if (this.stage) this.stage.style.display = '';
      if (this.waterRipple && this.waterRipple.isSleeping) {
        this.waterRipple.wakeUp();
      }
      if (!this.rafId) {
        this.loop();
      }
    }

    loop() {
      const isAppScreen = document.documentElement.getAttribute('data-screen') === 'app' || 
                          (document.body && document.body.classList.contains('logged-in')) ||
                          (document.getElementById('app-interface') && !document.getElementById('app-interface').classList.contains('hidden'));
      if (isAppScreen) {
        if (this.stage && this.stage.style.display !== 'none') {
          this.stage.style.display = 'none';
        }
        if (this.waterRipple && !this.waterRipple.isSleeping) {
          this.waterRipple.sleep();
        }
        if (this.rafId) {
          cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
        return;
      } else {
        if (this.stage && this.stage.style.display === 'none') {
          this.stage.style.display = '';
          if (this.waterRipple && this.waterRipple.isSleeping) {
            this.waterRipple.wakeUp();
          }
        }
      }

      // T09.12: verifica isPaused / isReducedMotion ANTES de agendar novo requestAnimationFrame
      if (this.isPaused || this.isReducedMotion) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(() => this.loop());

      this.current.x += (this.target.x - this.current.x) * CONFIG_PARALLAX.LERP_SPEED;
      this.current.y += (this.target.y - this.current.y) * CONFIG_PARALLAX.LERP_SPEED;

      const cx = this.current.x;
      const cy = this.current.y;

      const wpShiftX = cx * CONFIG_PARALLAX.SHIFT_WALLPAPER;
      const wpShiftY = cy * CONFIG_PARALLAX.SHIFT_WALLPAPER;

      // ── Transição Coreográfica do Cenário (Dolly + Brilho + Parallax Stagger) ──
      let dollyScale = 1.0;
      let wpBrightness = 1.0;
      let extraFrente = 0;
      let extraMeio = 0;
      let extraFundo = 0;

      if (this.isTransitioning) {
        const elapsed = performance.now() - this.transitionStartTime;
        const dur = CONFIG_TRANSICAO.DURACAO_TOTAL;
        const progress = Math.min(1.0, elapsed / dur);

        if (progress >= 1.0) {
          this.isTransitioning = false;
        } else {
          // Dolly de câmera (1.0 -> 1.035 -> 1.0 com curva senoidal suave)
          const bell = Math.sin(progress * Math.PI);
          dollyScale = 1.0 + (CONFIG_TRANSICAO.DOLLY_SCALE_MAX - 1.0) * bell;

          // Pico de brilho no wallpaper (+8% em ~450ms)
          wpBrightness = 1.0 + (CONFIG_TRANSICAO.WALLPAPER_BRIGHTNESS_PEAK - 1.0) * bell;

          // Parallax por camada na direção da transição (frente 28px, meio 16px, fundo 8px)
          const dir = this.transitionDirection;
          const stagger = CONFIG_TRANSICAO.STAGGER_CAMADAS_MS;

          // Frente (sem atraso)
          const progFrente = Math.min(1.0, elapsed / dur);
          extraFrente = dir * CONFIG_TRANSICAO.PARALLAX_IMPULSE_FRENTE * Math.sin(progFrente * Math.PI);

          // Meio (atraso 40ms)
          if (elapsed >= stagger) {
            const progMeio = Math.min(1.0, (elapsed - stagger) / (dur - stagger));
            extraMeio = dir * CONFIG_TRANSICAO.PARALLAX_IMPULSE_MEIO * Math.sin(progMeio * Math.PI);
          }

          // Fundo (atraso 80ms)
          if (elapsed >= stagger * 2) {
            const progFundo = Math.min(1.0, (elapsed - stagger * 2) / (dur - stagger * 2));
            extraFundo = dir * CONFIG_TRANSICAO.PARALLAX_IMPULSE_FUNDO * Math.sin(progFundo * Math.PI);
          }
        }
      }

      // Dolly de Entrada no App (scale 1.0 -> 1.12 + desfoque frontal + wallpaper +8%)
      if (this.isEntryDolly) {
        const elapsedEntry = performance.now() - this.entryDollyStartTime;
        const progEntry = Math.min(1.0, elapsedEntry / this.entryDollyDuration);
        if (progEntry >= 1.0) {
          this.isEntryDolly = false;
          if (this.frente) this.frente.style.filter = '';
        } else {
          const easeOut = Math.sin(progEntry * Math.PI * 0.5);
          dollyScale = Math.max(dollyScale, 1.0 + (this.entryDollyMaxScale - 1.0) * easeOut);
          wpBrightness = Math.max(wpBrightness, 1.0 + 0.08 * Math.sin(progEntry * Math.PI));
          if (this.frente) {
            this.frente.style.filter = `blur(${(progEntry * 4.5).toFixed(1)}px)`;
          }
        }
      }

      // Aplica Dolly no Stage
      if (this.stage) {
        if (dollyScale !== 1.0) {
          this.stage.style.transform = `scale(${dollyScale.toFixed(4)})`;
          this.stage.style.transformOrigin = 'center center';
        } else if (this.stage.style.transform && this.stage.style.transform !== '') {
          this.stage.style.transform = '';
        }
      }

      // Aplica Wallpaper e Brilho no pico
      if (this.wallpaper) {
        this.wallpaper.style.transform = `translate3d(${wpShiftX.toFixed(2)}px, ${wpShiftY.toFixed(2)}px, 0)`;
        if (wpBrightness > 1.001) {
          this.wallpaper.style.filter = `brightness(${wpBrightness.toFixed(3)})`;
        } else if (this.wallpaper.style.filter) {
          this.wallpaper.style.filter = '';
        }
      }
      if (this.waterRipple && this.waterRipple.isSupported) {
        this.waterRipple.setWallpaperTransform(wpShiftX, wpShiftY, 1.08);
      }

      // Aplica Parallax nas Camadas
      if (this.fundo) {
        const fx = cx * CONFIG_PARALLAX.SHIFT_FUNDO;
        const fy = cy * CONFIG_PARALLAX.SHIFT_FUNDO + extraFundo;
        this.fundo.style.transform = `translate3d(${fx.toFixed(2)}px, ${fy.toFixed(2)}px, 0)`;
      }
      if (this.meio) {
        const mx = cx * CONFIG_PARALLAX.SHIFT_MEIO;
        const my = cy * CONFIG_PARALLAX.SHIFT_MEIO + extraMeio;
        this.meio.style.transform = `translate3d(${mx.toFixed(2)}px, ${my.toFixed(2)}px, 0)`;
      }
      if (this.frente) {
        const frx = cx * CONFIG_PARALLAX.SHIFT_FRENTE;
        const fry = cy * CONFIG_PARALLAX.SHIFT_FRENTE + extraFrente;
        this.frente.style.transform = `translate3d(${frx.toFixed(2)}px, ${fry.toFixed(2)}px, 0)`;
      }
      if (this.bokeh) {
        this.bokeh.style.transform = `translate3d(${(cx * CONFIG_PARALLAX.SHIFT_BOKEH).toFixed(2)}px, ${(cy * CONFIG_PARALLAX.SHIFT_BOKEH).toFixed(2)}px, 0)`;
      }

      // Escreve tilt somente no card (nunca em document.documentElement, evitando RecalcStyle em 5.000 nós!)
      if (this.pendingCardTilt) {
        this.pendingCardTilt = false;
        const card = this.loginCardEl || (this.loginCardEl = document.getElementById('prescript-login-card'));
        if (card) {
          const tiltX = (cy * -CONFIG_PARALLAX.CARD_TILT_MAX_DEG).toFixed(2);
          const tiltY = (cx * CONFIG_PARALLAX.CARD_TILT_MAX_DEG).toFixed(2);
          card.style.setProperty('--card-tilt-x', `${tiltX}deg`);
          card.style.setProperty('--card-tilt-y', `${tiltY}deg`);
        }
      }

      // Auto-hibernação: encerra o loop 60fps quando o cursor assenta e não há transição
      const dx = Math.abs(this.target.x - this.current.x);
      const dy = Math.abs(this.target.y - this.current.y);
      if (!this.isTransitioning && !this.isEntryDolly && dx < 0.0006 && dy < 0.0006) {
        if (this.rafId) {
          cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
      }
    }
  }

  function bootParallax() {
    if (window.PrescriptParallaxInstance) return;
    const stage = document.getElementById('prescript-parallax-stage');
    if (!stage) return;
    window.PrescriptParallaxInstance = new PrescriptParallax3D();
    window.prescriptParallax = window.PrescriptParallaxInstance;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootParallax);
  } else {
    bootParallax();
  }

  if (typeof window !== 'undefined' && window.MutationObserver) {
    const handleScreenOrLoginChange = () => {
      const isApp = document.documentElement.getAttribute('data-screen') === 'app' || 
                    (document.body && document.body.classList.contains('logged-in')) ||
                    (document.getElementById('app-interface') && !document.getElementById('app-interface').classList.contains('hidden'));
      if (window.PrescriptParallaxInstance) {
        if (isApp) {
          window.PrescriptParallaxInstance.sleep();
        } else {
          window.PrescriptParallaxInstance.wakeUp();
        }
      }
    };

    const screenObserver = new MutationObserver(handleScreenOrLoginChange);
    screenObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-screen'] });
    const bindBodyObserver = () => {
      if (document.body) {
        screenObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      }
    };
    if (document.body) {
      bindBodyObserver();
    } else {
      document.addEventListener('DOMContentLoaded', bindBodyObserver);
    }
  }

  window.CONFIG_RIPPLE = CONFIG_RIPPLE;
  window.CONFIG_PARALLAX = CONFIG_PARALLAX;
  window.CONFIG_TRANSICAO = CONFIG_TRANSICAO;
  window.PrescriptWaterRipple = PrescriptWaterRipple;
  window.PrescriptParallax3D = PrescriptParallax3D;
})();
