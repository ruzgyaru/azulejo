/*
 * TileField: canlı, etkileşimli karo deseni (WebGL2, bağımlılıksız).
 *
 *   const field = new TileField(canvas, { set: "azulejo", tile: 48, speed: 1 });
 *   field.set({ tile: 32 });
 *   field.destroy();
 *
 * Kare başına iki iş yapılır:
 *   1. Simülasyon: karo başına TEK piksel. Akış alanı, mouse izi, dalga, karo seçimi.
 *   2. Çizim: tam ekran tek üçgen. Karonun eski ve yeni motifi arasında SDF morph.
 */
(() => {
  "use strict";

  const ATLAS = 128; // motif çözünürlüğü (texel)
  const RANGE = 12; // SDF'nin kenardan iki yana taşıdığı mesafe (texel)
  const LEVELS = 32; // koyuluk basamağı
  const VARIANTS = 8; // basamak başına motif adayı
  const STEP = 1 / 120; // sabit simülasyon adımı (sn)

  /* ───────────── Motifler ───────────── */

  // 24×24 birimlik karo üzerinde çizim yardımcıları
  function pen(c) {
    const p = {
      r: (x, y, w, h) => c.fillRect(x, y, w, h),
      poly(...pts) {
        c.beginPath();
        for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
        c.closePath();
        c.fill();
      },
      d: (x, y, a, b = a) => p.poly(x, y - b, x + a, y, x, y + b, x - a, y),
      o(x, y, rad) {
        c.beginPath();
        c.arc(x, y, rad, 0, 7);
        c.fill();
      },
      hole(fn) {
        c.globalCompositeOperation = "destination-out";
        fn();
        c.globalCompositeOperation = "source-over";
      },
      turn(fn, n = 4) {
        for (let i = 0; i < n; i++) {
          c.save();
          c.translate(12, 12);
          c.rotate((i * 2 * Math.PI) / n);
          c.translate(-12, -12);
          fn(i);
          c.restore();
        }
      },
    };
    return p;
  }

  const each = (list, fn) => list.forEach((y) => list.forEach((x) => fn(x, y)));

  const AZULEJO = [
    (p) => { p.r(10.8, 10.8, 2.4, 2.4); p.turn(() => p.d(0, 0, 2.4)); },
    (p) => p.turn(() => p.d(7, 7, 2.5)),
    (p) => p.turn(() => p.poly(4, 6, 6, 4, 9.5, 6, 9.5, 9.5, 6, 9.5)),
    (p) => each([4, 12, 20], (x, y) => p.r(x - 1.3, y - 1.3, 2.6, 2.6)),
    (p) => each([3, 9, 15, 21], (x, y) => p.r(x - 1.5, y - 1.5, 3, 3)),
    (p) => { p.d(12, 12, 2.4); p.turn(() => { p.poly(9, 2.5, 15, 2.5, 12, 5.5); p.poly(4, 8, 8, 4, 8, 8); }); },
    (p) => p.turn(() => { p.r(2, 2, 2.4, 2.4); p.r(5, 5, 2.4, 2.4); p.r(8, 8, 2.4, 2.4); p.d(12, 3, 1.5); }),
    (p) => { p.r(10.5, 10.5, 3, 3); p.turn(() => { p.r(10.7, 5.6, 2.6, 2.6); p.r(5.6, 5.6, 2.4, 2.4); p.d(12, 2, 2); p.d(4, 4, 1.7); }); },
    (p) => [3, 9, 15, 21].forEach((y, i) => { for (let x = -8; x < 24; x += 12) p.r(x + (i % 2) * 6 + 2, y - 1.1, 8, 2.2); }),
    (p) => p.turn(() => { p.r(10.9, 0, 2.2, 6.5); p.r(5.4, 5, 2.2, 6); p.r(1, 2, 5, 2.2); }),
    (p) => p.turn(() => { p.poly(12, 1, 15, 4, 9, 10, 6, 7); p.d(3, 3, 2); }),
    (p) => each([6, 18], (x, y) => { p.d(x, y, 5.6); p.hole(() => p.d(x, y, 2.7)); }),
    (p) => { for (let y = 0; y < 6; y++) for (let x = y % 2; x < 6; x += 2) p.r(x * 4, y * 4, 4, 4); },
    (p) => each([0, 6, 12, 18], (x, y) => p.poly(x, y + 6, x + 6, y + 6, x + 6, y)),
    (p) => { for (let k = 24; k > 0; k -= 6) { p.d(12, 12, k); p.hole(() => p.d(12, 12, k - 3)); } },
    (p) => p.turn(() => { for (let k = 0; k < 12; k += 4.8) p.poly(12, k + 2.4, 12, k, 24 - k, 12, 21.6 - k, 12); }),
    (p) => p.turn(() => p.poly(0, 0, 3.6, 0, 13.8, 10.2, 10.2, 13.8, 0, 3.6)),
    (p) => { each([6, 12, 18], (x, y) => p.d(x, y, 3.3)); p.turn(() => p.r(4, 4, 4, 4)); },
    (p) => p.turn(() => p.poly(12, 12, 12, 1.5, 5.5, 5.5)),
    (p) => { p.o(12, 12, 9.6); p.hole(() => p.o(12, 12, 6.8)); p.turn(() => p.d(0, 0, 4)); p.d(12, 12, 2.6); },
    (p) => { p.r(10.8, 0, 2.4, 24); p.r(0, 10.8, 24, 2.4); },
    (p) => p.turn(() => { p.r(2, 2, 7.5, 2.6); p.r(2, 2, 2.6, 7.5); p.r(7, 7, 3.2, 3.2); }),
    (p) => { p.r(5.5, 5.5, 13, 13); p.d(12, 12, 9.5); p.hole(() => p.d(12, 12, 4)); p.turn(() => p.d(0, 0, 3.4)); },
    (p) => p.turn(() => p.poly(0, 0, 12, 0, 12, 12)),
    (p) => { p.d(12, 12, 12); p.hole(() => p.r(8.6, 8.6, 6.8, 6.8)); },
    (p) => { p.r(3, 3, 18, 18); p.hole(() => p.r(6, 6, 12, 12)); p.r(9, 9, 6, 6); },
    (p) => p.turn(() => p.poly(12, 10.5, 6, 4.5, 8.5, 2, 12, 5.5, 15.5, 2, 18, 4.5)),
    (p) => { p.turn(() => { p.o(0, 0, 9.4); }); p.hole(() => p.turn(() => p.o(0, 0, 6.2))); p.o(12, 12, 3); },
    (p) => p.turn(() => { p.poly(0, 0, 7, 0, 0, 7); p.poly(12, 3, 16, 7, 12, 11, 8, 7); }),
    (p) => { for (let i = 0; i < 8; i += 2) p.turn(() => p.poly(12, 12, 6 + i, 0, 7.5 + i, 0), 4); p.d(12, 12, 3); },
  ];

  // 16×16 piksellik motifler; f(x, y, cx, cy) merkezden simetrik uzaklık alır
  const px = (f) => (p) => {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++)
        if (f(x, y, Math.abs(x - 7.5) - 0.5, Math.abs(y - 7.5) - 0.5)) p.r(x * 1.5, y * 1.5, 1.5, 1.5);
  };
  const PIKSEL = [
    px((x, y, a, b) => (a < 1 && b < 3) || (b < 1 && a < 3)),
    px((x, y, a, b) => Math.max(a, b) === 2 && a + b < 4),
    px((x, y, a, b) => a === b && a < 3),
    px((x, y) => { const u = x % 8, v = y % 8; return (u === 3 && v > 1 && v < 5) || (v === 3 && u > 1 && u < 5); }),
    px((x, y) => x % 4 === 1 && y % 4 === 1),
    px((x, y) => (x >> 1) % 2 === 0 && (y >> 1) % 2 === 0),
    px((x, y) => ((x >> 1) + (y >> 1)) % 2 === 0),
    px((x, y) => ((x >> 2) + (y >> 2)) % 2 === 0),
    px((x, y, a, b) => a + b < 9 && Math.max(a, b) > 1),
    px((x, y, a, b) => a < 4 || b < 4),
    px((x, y, a, b) => (a < 4 || b < 4) && Math.max(a, b) > 1),
    px((x, y) => { const u = x % 8, v = y % 8; return !((u === 3 && v > 1 && v < 5) || (v === 3 && u > 1 && u < 5)); }),
    px((x, y, a, b) => Math.max(a, b) < 6 && Math.max(a, b) > 1),
  ];

  const SETS = {
    azulejo: {
      motifs: AZULEJO, icons: [11, 18, 19, 22, 23, 24, 25, 26, 27, 28], pixel: 0, pick: 8, glaze: 1,
      ink: [0.045, 0.15, 0.6], paper: [0.905, 0.925, 0.945],
    },
    piksel: {
      motifs: PIKSEL, icons: [7, 8, 9, 10, 12], pixel: 16, pick: 3, glaze: 0,
      ink: [0.045, 0.02, 0.6], paper: [0.937, 0.957, 1],
    },
  };

  /* ───────────── Motif → SDF atlası ───────────── */

  // Felzenszwalb, 1B kare uzaklık dönüşümü
  function edt1d(g, off, stride, n, f, v, z) {
    for (let q = 0; q < n; q++) f[q] = g[off + q * stride];
    let k = 0;
    v[0] = 0; z[0] = -1e20; z[1] = 1e20;
    for (let q = 1; q < n; q++) {
      let s;
      do {
        const r = v[k];
        s = (f[q] - f[r] + q * q - r * r) / (2 * (q - r));
      } while (s <= z[k] && --k > -1);
      k++;
      v[k] = q; z[k] = s; z[k + 1] = 1e20;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      const r = v[k];
      g[off + q * stride] = f[r] + (q - r) * (q - r);
    }
  }

  function buildAtlas(set) {
    // Motif iki kat çözünürlükte çizilir, uzaklıklar 2×2 ortalanarak küçültülür
    const n = ATLAS * 2, count = set.motifs.length + 1, area = n * n, out = ATLAS * ATLAS;
    const data = new Uint8Array(out * count); // katman 0: boş karo
    const tiles = [];
    const c = Object.assign(document.createElement("canvas"), { width: n, height: n })
      .getContext("2d", { willReadFrequently: true });
    const outer = new Float64Array(area), inner = new Float64Array(area);
    const f = new Float64Array(n), z = new Float64Array(n + 1), v = new Uint16Array(n);
    const run = (g) => {
      for (let x = 0; x < n; x++) edt1d(g, x, n, n, f, v, z);
      for (let y = 0; y < n; y++) edt1d(g, y * n, 1, n, f, v, z);
    };

    set.motifs.forEach((draw, i) => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, n, n);
      c.setTransform(n / 24, 0, 0, n / 24, 0, 0);
      draw(pen(c));
      const img = c.getImageData(0, 0, n, n).data;
      let ink = 0;
      for (let k = 0; k < area; k++) {
        const on = img[k * 4 + 3] > 127;
        ink += on;
        outer[k] = on ? 0 : 1e10;
        inner[k] = on ? 1e10 : 0;
      }
      run(outer);
      run(inner);
      // Sınır, dolu ve boş piksel merkezlerinin tam ortasındadır (±0.5)
      const dist = (k) => (outer[k] > 0 ? 0.5 - Math.sqrt(outer[k]) : Math.sqrt(inner[k]) - 0.5);
      for (let y = 0, k = out * (i + 1); y < n; y += 2)
        for (let x = 0; x < n; x += 2, k++) {
          const q = y * n + x;
          const s = (dist(q) + dist(q + 1) + dist(q + n) + dist(q + n + 1)) / 8;
          data[k] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + s / (2 * RANGE))));
        }
      const density = ink / area;
      tiles.push({ code: (i + 1) * 2, density }, { code: (i + 1) * 2 + 1, density: 1 - density });
    });

    // Koyuluk → motif tablosu; uçlar düz karo
    const lut = new Uint8Array(LEVELS * VARIANTS);
    for (let l = 0; l < LEVELS; l++) {
      const t = l / (LEVELS - 1);
      const near = [...tiles]
        .sort((a, b) => Math.abs(a.density - t) - Math.abs(b.density - t))
        .slice(0, set.pick);
      for (let k = 0; k < VARIANTS; k++)
        lut[k * LEVELS + l] = l === 0 ? 0 : l === LEVELS - 1 ? 1 : near[k % near.length].code;
    }
    return { data, count, lut };
  }

  /* ───────────── Shader'lar ───────────── */

  const VERT = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;

  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray; precision highp usampler2D;
uint hashu(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v.x^v.z; }
float rnd(ivec3 v){ return float(hashu(uvec3(v+32768))>>8u)/16777216.; }
`;

  // A: (yeni motif, eski motif, ilerleme, gösterilen koyuluk)
  // B: (itilme x, itilme y, dalga yüksekliği, dalga hızı)
  const SIM = HEAD + `
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB;
uniform sampler2D uA,uB; uniform usampler2D uLut;
uniform ivec2 uGrid; uniform float uTime,uFlow,uDt,uPress; uniform vec4 uSeg; uniform float uRadius;
vec3 grad(ivec3 i){ uint h=hashu(uvec3(i+32768)); return vec3(h&1023u,(h>>10u)&1023u,(h>>20u)&1023u)/511.5-1.; }
float noise(vec3 p){
  ivec3 i=ivec3(floor(p)); vec3 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.); ivec2 e=ivec2(0,1);
  #define G(o) dot(grad(i+o),f-vec3(o))
  return mix(mix(mix(G(e.xxx),G(e.yxx),u.x),mix(G(e.xyx),G(e.yyx),u.x),u.y),
             mix(mix(G(e.xxy),G(e.yxy),u.x),mix(G(e.xyy),G(e.yyy),u.x),u.y),u.z);
}
float field(vec2 c){
  // Dikeyde uzun, damla gibi sarkan kütleler
  vec2 p=c*vec2(.088,.05)+vec2(0.,uFlow*.055);
  float t=uFlow*.075;
  vec2 w=vec2(noise(vec3(p*.8,t)),noise(vec3(p*.8+17.3,t+4.)));
  float n=noise(vec3(p+w*1.7,t*1.3+9.))+.42*noise(vec3(p*2.3+w*2.4,t*1.7+21.));
  return clamp(.5+n*2.25,0.,1.);
}
vec4 B(ivec2 c){ return texelFetch(uB,clamp(c,ivec2(0),uGrid-1),0); }
void main(){
  ivec2 c=ivec2(gl_FragCoord.xy); vec4 a=texelFetch(uA,c,0),b=B(c);
  vec4 sum=B(c+ivec2(1,0))+B(c-ivec2(1,0))+B(c+ivec2(0,1))+B(c-ivec2(0,1));

  // Mouse yolu: karonun bu adımdaki parçaya uzaklığı
  vec2 q=gl_FragCoord.xy, d=uSeg.zw-uSeg.xy;
  float len=length(d), k=clamp(dot(q-uSeg.xy,d)/max(dot(d,d),1e-5),0.,1.);
  float r=length(q-uSeg.xy-d*k)/uRadius, fall=exp(-r*r);

  vec2 disp=mix(b.xy,sum.xy*.25,.012)+d*fall*1.1;
  disp*=exp(-uDt*.4); disp*=min(1.,11./max(length(disp),1e-4));
  float hv=b.w+(190.*(sum.z-4.*b.z)-5.*b.z)*uDt+(uPress*uDt+min(len,2.)*.9)*fall;
  hv*=exp(-uDt*1.5); float h=clamp(b.z+hv*uDt,-1.5,1.5);
  oB=vec4(disp,h,hv);

  float tone=clamp(field(q-disp)+h*1.5,0.,1.);
  float seed=rnd(ivec3(c,7)), hurry=clamp(abs(hv)*.6+len*fall*4.,0.,1.);
  a.z=min(1.,a.z+uDt/mix(.45+.6*seed,.2,hurry));
  int tick=int(floor(uTime*.7+seed*9.));
  bool idle=rnd(ivec3(c,tick))<.05 && int(floor((uTime-uDt)*.7+seed*9.))!=tick;
  if(a.z>=1. && (abs(tone-a.w)>.025+.06*seed || idle)){
    float v=rnd(ivec3(c,tick+91));
    int lvl=int(tone*${LEVELS - 1}.+.5);
    // Düz alanlarda tek başına duran aykırı karo
    if((lvl==0||lvl==${LEVELS - 1}) && rnd(ivec3(c,tick/12+400))<.012) lvl=lvl==0?${LEVELS - 5}:4;
    float next=float(texelFetch(uLut,ivec2(lvl,int(v*${VARIANTS}.)),0).r);
    if(next!=a.x){ a.y=a.x; a.x=next; a.z=0.; }
    a.w=tone;
  }
  oA=a;
}`;

  const DRAW = HEAD + `
out vec4 o;
uniform sampler2D uA,uB; uniform sampler2DArray uAtlas;
uniform vec2 uRes,uOffset; uniform ivec2 uGrid; uniform float uTile,uPixel,uGlaze,uTime,uDpr;
uniform vec2 uLight; uniform vec3 uInk,uPaper;
float motif(vec2 uv,float code){ float l=floor(code*.5); float s=textureLod(uAtlas,vec3(uv,l),0.).r; return code-l*2.>.5?1.-s:s; }
void main(){
  vec2 g=(gl_FragCoord.xy+uOffset)/uTile; ivec2 c=ivec2(g); vec2 uv=fract(g);
  vec4 a=texelFetch(uA,c,0);
  vec2 suv=uPixel>0.?(floor(uv*uPixel)+.5)/uPixel:uv;
  float e=a.z*a.z*(3.-2.*a.z);
  float s=motif(suv,a.x); if(e<1.) s=mix(motif(suv,a.y),s,e);
  // Morph sırasında SDF eğimi yassılaşır; gerçek eğime bölmek kenarı keskin tutar
  float w=${ATLAS}./(${2 * RANGE}.*uTile), steep=length(vec2(dFdx(s),dFdy(s)));
  if(e<1.) w=clamp(steep,w*.08,w);
  float ink=uPixel>0.?step(.5,s):clamp((s-.5)/w+.5,0.,1.);
  vec3 col=mix(uPaper,uInk,ink);
  if(uGlaze>0.){
    // Elle sırlanmış yüzey: karo karo ton farkı, derz ve kırık yansıma
    float v=rnd(ivec3(c,3))-.5;
    col*=1.+v*mix(.05,.34,ink);
    vec2 pt=gl_FragCoord.xy/uDpr, m=pt+v*300.;
    vec2 bump=vec2(sin(m.x*.31+3.*sin(m.y*.17)),sin(m.y*.37+3.*sin(m.x*.13)));
    vec2 slope=vec2(textureLod(uB,(g+vec2(.6,0.))/vec2(uGrid),0.).z-textureLod(uB,(g-vec2(.6,0.))/vec2(uGrid),0.).z,
                    textureLod(uB,(g+vec2(0.,.6))/vec2(uGrid),0.).z-textureLod(uB,(g-vec2(0.,.6))/vec2(uGrid),0.).z);
    vec2 l=(pt-uLight+bump*26.+vec2(v*50.))/vec2(190.,240.);
    float shine=exp(-dot(l,l))*(.75+.25*bump.x*bump.y)+clamp(dot(slope,vec2(-.7,.7))*2.2,-.3,.6);
    col+=shine*mix(vec3(.05),vec3(.3)+uInk*.1,ink);
    vec2 edge=min(uv,1.-uv)*uTile;
    float grout=1.-smoothstep(.4,.6+.5*uDpr,min(edge.x,edge.y));
    col=mix(col,mix(uPaper*.8,uInk*.62,ink),grout*.55);
  }
  o=vec4(col,1.);
}`;

  /* ───────────── Motor ───────────── */

  class TileField {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.opt = { set: "azulejo", tile: 48, speed: 1, maxDpr: 2, maxFps: Infinity, ink: null, paper: null, ...options };
      this.pointer = { x: 0, y: 0, lx: 0, ly: 0, live: false, down: false, impulse: 0, sign: 1 };
      this.time = 40 + Math.random() * 400;
      this.flow = this.time;
      this.light = null;
      this.visible = true;
      this.reduced = matchMedia("(prefers-reduced-motion: reduce)");
      this.abort = new AbortController();

      const gl = (this.gl = canvas.getContext("webgl2", {
        alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance",
      }));
      if (!gl) throw new Error("This browser does not support WebGL2.");
      this.init();
      this.listen();
      this.raf = requestAnimationFrame((t) => this.frame(t));
    }

    init() {
      const gl = this.gl;
      if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float"))
        throw new Error("This GPU does not support float render targets.");
      this.sim = this.program(SIM, { uA: 0, uB: 1, uLut: 2 });
      this.draw = this.program(DRAW, { uA: 0, uB: 1, uAtlas: 3 });
      gl.bindVertexArray(gl.createVertexArray());
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      this.buffers = null;
      this.loadSet();
      this.resize();
    }

    program(frag, samplers) {
      const gl = this.gl, prog = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(prog, s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
          throw new Error(gl.getShaderInfoLog(s));
      }
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost())
        throw new Error(gl.getProgramInfoLog(prog));
      const u = {};
      const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < n; i++) {
        const { name } = gl.getActiveUniform(prog, i);
        u[name] = gl.getUniformLocation(prog, name);
      }
      gl.useProgram(prog);
      for (const k in samplers) gl.uniform1i(u[k], samplers[k]);
      return { prog, u };
    }

    texture(target, filter) {
      const gl = this.gl, t = gl.createTexture();
      gl.bindTexture(target, t);
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }

    loadSet() {
      const gl = this.gl;
      this.style = SETS[this.opt.set] || SETS.azulejo;
      const { data, count, lut } = (this.style.cache ||= buildAtlas(this.style));
      gl.deleteTexture(this.lut || null);
      gl.deleteTexture(this.atlas || null);
      gl.activeTexture(gl.TEXTURE2);
      this.lut = this.texture(gl.TEXTURE_2D, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8UI, LEVELS, VARIANTS, 0, gl.RED_INTEGER, gl.UNSIGNED_BYTE, lut);
      gl.activeTexture(gl.TEXTURE3);
      this.atlas = this.texture(gl.TEXTURE_2D_ARRAY, gl.LINEAR);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R8, ATLAS, ATLAS, count, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    }

    resize() {
      const gl = this.gl, cv = this.canvas;
      this.dpr = Math.min(devicePixelRatio || 1, this.opt.maxDpr);
      cv.width = Math.max(1, Math.round(cv.clientWidth * this.dpr));
      cv.height = Math.max(1, Math.round(cv.clientHeight * this.dpr));
      // Karo tam cihaz pikseline oturur; piksel setinde her motif pikseli eşit kalır
      const unit = this.style.pixel || 1;
      this.tile = Math.max(unit, Math.round((this.opt.tile * this.dpr) / unit) * unit);
      const cols = Math.ceil(cv.width / this.tile), rows = Math.ceil(cv.height / this.tile);
      this.offset = [Math.floor((cols * this.tile - cv.width) / 2), rows * this.tile - cv.height];
      if (this.buffers && this.cols === cols && this.rows === rows) return;
      this.cols = cols;
      this.rows = rows;
      this.freeBuffers();
      gl.activeTexture(gl.TEXTURE0);
      this.buffers = [0, 1].map(() => {
        const fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        const tex = [gl.NEAREST, gl.LINEAR].map((filter, i) => {
          const t = this.texture(gl.TEXTURE_2D, filter);
          gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, cols, rows);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
          return t;
        });
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        gl.clearBufferfv(gl.COLOR, 0, [0, 0, 1, -1]); // boş duvar; ilk adımda desen belirir
        gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]);
        return { fb, tex };
      });
      this.pointer.live = false;
    }

    freeBuffers() {
      for (const b of this.buffers || []) {
        b.tex.forEach((t) => this.gl.deleteTexture(t));
        this.gl.deleteFramebuffer(b.fb);
      }
      this.buffers = null;
    }

    listen() {
      const cv = this.canvas, p = this.pointer, on = { signal: this.abort.signal };
      const move = (e) => {
        const r = cv.getBoundingClientRect();
        p.x = e.clientX - r.left;
        p.y = e.clientY - r.top;
        if (!p.live) { p.lx = p.x; p.ly = p.y; p.live = true; }
      };
      cv.addEventListener("pointermove", move, on);
      cv.addEventListener("pointerdown", (e) => {
        p.live = false; // önceki dokunuştan buraya çizgi çekilmesin
        move(e);
        p.down = true;
        p.impulse = 1;
        p.sign = -p.sign;
        cv.setPointerCapture(e.pointerId);
      }, on);
      const up = () => { p.down = false; };
      cv.addEventListener("pointerup", up, on);
      cv.addEventListener("pointercancel", up, on);
      cv.addEventListener("pointerleave", () => { p.live = false; }, on);
      cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lost = true; }, on);
      cv.addEventListener("webglcontextrestored", () => {
        this.lut = this.atlas = this.buffers = null;
        this.init();
        this.lost = false;
      }, on);
      this.ro = new ResizeObserver(() => { this.dirty = true; });
      this.ro.observe(cv);
      this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; });
      this.io.observe(cv);
    }

    set(options) {
      const old = this.opt;
      this.opt = { ...old, ...options };
      if (this.opt.set !== old.set) {
        this.loadSet();
        this.freeBuffers();
      }
      this.dirty = true;
    }

    frame(now) {
      this.raf = requestAnimationFrame((t) => this.frame(t));
      if (now - this.last < 1000 / this.opt.maxFps - 1.5) return;
      const dt = Math.min(0.05, (now - (this.last ?? now)) / 1000);
      this.last = now;
      if (this.lost || !this.visible) return;
      if (this.dirty) { this.dirty = false; this.resize(); }
      this.render(dt);
    }

    render(dt) {
      this.acc = (this.acc || 0) + dt;
      const steps = Math.floor(this.acc / STEP);
      this.acc -= steps * STEP;
      if (steps) this.simulate(steps);
      this.paint(dt);
    }

    bindState() {
      const gl = this.gl, [a, b] = this.buffers[0].tex;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, a);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, b);
    }

    simulate(steps) {
      const gl = this.gl, { prog, u } = this.sim, p = this.pointer;
      const speed = this.opt.speed * (this.reduced.matches ? 0.1 : 1);
      const cell = (x, y) => [
        (x * this.dpr + this.offset[0]) / this.tile,
        (this.canvas.height - y * this.dpr + this.offset[1]) / this.tile,
      ];
      const from = cell(p.lx, p.ly), to = cell(p.x, p.y);
      gl.useProgram(prog);
      gl.viewport(0, 0, this.cols, this.rows);
      gl.uniform2i(u.uGrid, this.cols, this.rows);
      gl.uniform1f(u.uDt, STEP);
      gl.uniform1f(u.uRadius, Math.max(1.8, (85 * this.dpr) / this.tile));
      for (let i = 0; i < steps; i++) {
        this.time += STEP;
        this.flow += STEP * speed;
        const at = (k) => (p.live ? [0, 1].map((j) => from[j] + ((to[j] - from[j]) * k) / steps) : [-999, -999]);
        gl.uniform1f(u.uTime, this.time);
        gl.uniform1f(u.uFlow, this.flow);
        gl.uniform4f(u.uSeg, ...at(i), ...at(i + 1));
        gl.uniform1f(u.uPress, p.sign * ((p.impulse ? 9 / STEP : 0) + (p.down ? 10 : 0)));
        p.impulse = 0;
        this.bindState();
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffers[1].fb);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        this.buffers.reverse();
      }
      p.lx = p.x;
      p.ly = p.y;
    }

    paint(dt) {
      const gl = this.gl, { prog, u } = this.draw, cv = this.canvas, s = this.style, p = this.pointer;
      const w = cv.width / this.dpr, h = cv.height / this.dpr;
      // Yansıma kendi hâlinde gezer, mouse gelince onu yumuşakça izler
      const goal = p.live
        ? [p.x, h - p.y]
        : [w * (0.5 + 0.36 * Math.sin(this.flow * 0.11)), h * (0.5 + 0.3 * Math.cos(this.flow * 0.083))];
      const k = 1 - Math.exp(-dt * 2.5);
      this.light = this.light ? this.light.map((v, i) => v + (goal[i] - v) * k) : goal;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.useProgram(prog);
      this.bindState();
      gl.uniform2f(u.uOffset, ...this.offset);
      gl.uniform2i(u.uGrid, this.cols, this.rows);
      gl.uniform1f(u.uTile, this.tile);
      gl.uniform1f(u.uPixel, s.pixel);
      gl.uniform1f(u.uGlaze, s.glaze);
      gl.uniform1f(u.uDpr, this.dpr);
      gl.uniform2f(u.uLight, ...this.light);
      gl.uniform3f(u.uInk, ...(this.opt.ink || s.ink));
      gl.uniform3f(u.uPaper, ...(this.opt.paper || s.paper));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    destroy() {
      cancelAnimationFrame(this.raf);
      this.abort.abort();
      this.ro.disconnect();
      this.io.disconnect();
      this.gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  }

  /* Tek karoyu PNG data URL olarak çizer. pick: 0–1, küçük boyutta iyi duran motiflerden seçer */
  TileField.icon = ({ set = "azulejo", pick = Math.random(), ink = "#0b2699", paper = "#e9eef3", size = 64 } = {}) => {
    const { motifs, icons } = SETS[set] || SETS.azulejo;
    const cv = Object.assign(document.createElement("canvas"), { width: size, height: size });
    const c = cv.getContext("2d");
    c.scale(size / 24, size / 24);
    c.fillStyle = ink;
    motifs[icons[Math.min(icons.length - 1, Math.floor(pick * icons.length))]](pen(c));
    c.globalCompositeOperation = "destination-over";
    c.fillStyle = paper;
    c.fillRect(0, 0, 24, 24);
    return cv.toDataURL();
  };

  globalThis.TileField = TileField;
})();
