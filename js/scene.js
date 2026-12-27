/* =========================================================
   Underwater 3D scene — Three.js (r149, classic build)
   The whole page is a dive: scrolling takes the camera
   from just under the Zodiac down to the sea floor.
   ========================================================= */
(function () {
  "use strict";

  const canvas = document.getElementById("ocean");
  const Ocean = (window.Ocean = { ready: false, progress: 0, fire: function () {} });

  if (!window.THREE) { document.body.classList.add("no-webgl"); return; }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch (e) {
    document.body.classList.add("no-webgl");
    return;
  }

  const isMobile = matchMedia("(max-width: 700px)").matches;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding;

  const SURFACE_Y = 0;
  const FLOOR_Y = -36;
  const CAM_TOP = -2.6;
  const CAM_BOTTOM = -31;

  const shallow = new THREE.Color(0x0b6f8f);
  const deep = new THREE.Color(0x02101b);
  const waterColor = shallow.clone();

  const scene = new THREE.Scene();
  scene.background = waterColor;
  scene.fog = new THREE.FogExp2(waterColor, 0.045);

  const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.05, 160);
  camera.position.set(0, CAM_TOP, 6);
  scene.add(camera);

  /* ---------- lights ---------- */
  const hemi = new THREE.HemisphereLight(0x9fe9ff, 0x062030, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xd8fbff, 1.3);
  sun.position.set(4, 20, 2);
  scene.add(sun);

  const uTime = { value: 0 };
  const fogUniforms = {
    uFogColor: { value: waterColor },
    uFogDensity: { value: scene.fog.density },
  };

  const torchU = {
    uTorchPos: { value: new THREE.Vector3() },
    uTorchDir: { value: new THREE.Vector3(0, 0, -1) },
    uTorchI: { value: 0 },
  };
  const TORCH_GLSL = `
    uniform vec3 uTorchPos; uniform vec3 uTorchDir; uniform float uTorchI;
    float torchLight(vec3 w){
      vec3 d = w - uTorchPos; float dist = max(length(d), 0.001);
      float cone = smoothstep(0.78, 0.94, dot(d / dist, uTorchDir));
      return uTorchI * cone / (1.0 + dist * dist * 0.02);
    }
  `;
  const FOG_GLSL = `
    uniform vec3 uFogColor; uniform float uFogDensity;
    vec3 applyFog(vec3 c, float d){ float f = 1.0 - exp(-uFogDensity*uFogDensity*d*d); return mix(c, uFogColor, clamp(f,0.0,1.0)); }
  `;

  /* =========================================================
     Water surface seen from below
     ========================================================= */
  const surfaceMat = new THREE.ShaderMaterial({
    uniforms: { uTime },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      uniform float uTime; varying vec3 vW; varying float vH;
      void main(){
        vec3 p = position;
        float h = sin(p.x*0.35 + uTime*0.9)*0.25 + sin(p.y*0.5 - uTime*1.1)*0.18 + sin((p.x+p.y)*0.9 + uTime*1.7)*0.06;
        p.z += h; vH = h;
        vec4 w = modelMatrix * vec4(p,1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform float uTime; varying vec3 vW; varying float vH;
      void main(){
        vec2 q = vW.xz*0.35;
        float c = 0.0;
        for(int i=0;i<3;i++){
          float fi = float(i);
          q += vec2(sin(q.y*1.3 + uTime*0.6 + fi), cos(q.x*1.1 - uTime*0.5 + fi*1.7));
          c += 0.5 + 0.5*sin(q.x + q.y);
        }
        c /= 3.0;
        float glints = pow(c, 6.0)*1.6;
        vec3 col = mix(vec3(0.10,0.55,0.66), vec3(0.75,0.98,1.0), 0.35 + vH*0.8) + glints;
        float dist = length(vW.xz - cameraPosition.xz);
        float a = (0.85 - smoothstep(10.0, 70.0, dist)*0.7);
        gl_FragColor = vec4(col, a);
      }`,
  });
  const surfaceGeo = new THREE.PlaneGeometry(180, 180, 90, 90);
  const surface = new THREE.Mesh(surfaceGeo, surfaceMat);
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = SURFACE_Y;
  scene.add(surface);

  /* =========================================================
     God rays
     ========================================================= */
  const rayMat = new THREE.ShaderMaterial({
    uniforms: { uTime },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      void main(){
        float edge = smoothstep(0.0,0.5,vUv.x)*smoothstep(1.0,0.5,vUv.x);
        float fall = pow(vUv.y, 1.6);
        float flick = 0.65 + 0.35*sin(uTime*0.8 + vUv.x*6.0);
        gl_FragColor = vec4(vec3(0.62,0.95,1.0), edge*fall*flick*0.16);
      }`,
  });
  const rays = [];
  for (let i = 0; i < 14; i++) {
    const w = 1.2 + Math.random() * 2.6;
    const h = 26 + Math.random() * 18;
    const g = new THREE.PlaneGeometry(w, h);
    g.translate(0, -h / 2, 0);
    const m = new THREE.Mesh(g, rayMat);
    m.position.set((Math.random() - 0.5) * 40, SURFACE_Y, -Math.random() * 30 + 2);
    m.rotation.z = (Math.random() - 0.5) * 0.35 + 0.18;
    m.userData = { base: m.rotation.z, sp: 0.2 + Math.random() * 0.4, ph: Math.random() * 6 };
    rays.push(m);
    scene.add(m);
  }

  /* =========================================================
     Zodiac (inflatable boat) seen from below
     ========================================================= */
  const zodiac = new THREE.Group();
  {
    const pts = [
      [-1.05, 2.1], [-1.2, 0.8], [-1.15, -0.6], [-0.9, -1.7], [-0.45, -2.45], [0, -2.7],
      [0.45, -2.45], [0.9, -1.7], [1.15, -0.6], [1.2, 0.8], [1.05, 2.1],
    ].map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeMat = new THREE.MeshStandardMaterial({ color: 0x30363d, roughness: 0.65, metalness: 0.05 });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.36, 18, false), tubeMat);
    zodiac.add(tube);
    // tube caps
    [pts[0], pts[pts.length - 1]].forEach((p) => {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), tubeMat);
      cap.position.copy(p);
      zodiac.add(cap);
    });
    // orange rub strake
    const strake = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 80, 0.06, 8, false),
      new THREE.MeshStandardMaterial({ color: 0xff7a45, roughness: 0.5, emissive: 0x4a1505 })
    );
    strake.position.y = -0.12;
    strake.scale.set(1.12, 1, 1.04);
    zodiac.add(strake);
    // hull / floor
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-1.0, 2.1);
    hullShape.lineTo(-1.05, -0.6);
    hullShape.quadraticCurveTo(-0.6, -2.4, 0, -2.55);
    hullShape.quadraticCurveTo(0.6, -2.4, 1.05, -0.6);
    hullShape.lineTo(1.0, 2.1);
    hullShape.lineTo(-1.0, 2.1);
    const hull = new THREE.Mesh(
      new THREE.ExtrudeGeometry(hullShape, { depth: 0.18, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 }),
      new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.8 })
    );
    hull.rotation.x = Math.PI / 2;
    hull.position.y = -0.18;
    zodiac.add(hull);
    // keel
    const keel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 4.2), new THREE.MeshStandardMaterial({ color: 0x12161a }));
    keel.position.set(0, -0.42, 0);
    zodiac.add(keel);
    // outboard motor
    const motor = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x0d1114, roughness: 0.4, metalness: 0.4 });
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.6), dark);
    cowl.position.y = 0.4;
    motor.add(cowl);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 0.22), dark);
    leg.position.y = -0.3;
    motor.add(leg);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.5), dark);
    fin.position.set(0, -0.6, 0.05);
    motor.add(fin);
    const prop = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.12), new THREE.MeshStandardMaterial({ color: 0x8a959b, metalness: 0.8, roughness: 0.25 }));
      blade.position.y = 0.14;
      const holder = new THREE.Group();
      holder.rotation.z = (i / 3) * Math.PI * 2;
      blade.rotation.y = 0.5;
      holder.add(blade);
      prop.add(holder);
    }
    prop.rotation.y = Math.PI / 2;
    prop.position.set(0, -0.82, 0.18);
    motor.add(prop);
    motor.position.set(0, 0, 2.35);
    motor.rotation.x = -0.12;
    zodiac.add(motor);
    zodiac.userData.prop = prop;
  }
  zodiac.position.set(isMobile ? 1.2 : 2.6, SURFACE_Y - 0.05, isMobile ? -10 : -6);
  zodiac.rotation.y = -0.9;
  scene.add(zodiac);

  /* ---------- dive buoy with flag + line ---------- */
  const buoy = new THREE.Group();
  {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), new THREE.MeshStandardMaterial({ color: 0xff6a2c, roughness: 0.45, emissive: 0x5a1a04 }));
    buoy.add(ball);
    const ropeLen = -(FLOOR_Y + hNoise(-4.5, -9)) - 0.2;
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, ropeLen, 6), new THREE.MeshBasicMaterial({ color: 0xffd2b8, transparent: true, opacity: 0.6 }));
    line.position.y = -ropeLen / 2;
    const weight = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshStandardMaterial({ color: 0x2a3036, roughness: 0.6, metalness: 0.5 }));
    weight.position.y = -ropeLen;
    buoy.add(weight);
    buoy.add(line);
    buoy.userData = { ball, rope: line, burst: -1 }; // burst: seconds since the spear popped it (-1 = whole)
  }
  buoy.position.set(-4.5, SURFACE_Y - 0.15, -9);
  scene.add(buoy);

  /* =========================================================
     Fish — instanced, shader-animated swimming
     ========================================================= */
  function mergeGeos(geos) {
    const pos = [], nor = [];
    geos.forEach((g) => {
      const n = g.index ? g.toNonIndexed() : g;
      if (!n.attributes.normal) n.computeVertexNormals();
      pos.push(...n.attributes.position.array);
      nor.push(...n.attributes.normal.array);
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    return out;
  }

  // fish facing +Z, length ~1
  function makeFishGeometry(slim) {
    const body = new THREE.SphereGeometry(0.5, 18, 12);
    body.scale(slim ? 0.16 : 0.22, slim ? 0.3 : 0.42, 1);
    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    tailShape.lineTo(0.36, 0.24);
    tailShape.lineTo(0.28, 0);
    tailShape.lineTo(0.36, -0.24);
    tailShape.lineTo(0, 0);
    const tail = new THREE.ShapeGeometry(tailShape);
    tail.rotateY(Math.PI / 2);
    tail.translate(0, 0, -0.42);
    const dShape = new THREE.Shape();
    dShape.moveTo(-0.22, 0);
    dShape.lineTo(0.2, 0);
    dShape.lineTo(0.05, 0.16);
    dShape.lineTo(-0.22, 0);
    const dorsal = new THREE.ShapeGeometry(dShape);
    dorsal.rotateY(Math.PI / 2);
    dorsal.translate(0, slim ? 0.13 : 0.18, 0.02);
    const g = mergeGeos([body, tail, dorsal]);
    g.computeBoundingSphere();
    return g;
  }

  const fishMat = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uTime }, fogUniforms),
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 aColor; attribute float aPhase; attribute float aSpeed;
      uniform float uTime;
      varying vec3 vN; varying vec3 vC; varying float vD; varying float vY; varying float vZ;
      void main(){
        vec3 p = position;
        float k = 1.0 - smoothstep(-0.55, 0.35, p.z);
        p.x += sin(uTime*aSpeed + aPhase - p.z*4.0) * 0.14 * k;
        mat4 m = modelMatrix * instanceMatrix;
        vec4 w = m * vec4(p,1.0);
        vec4 mv = viewMatrix * w;
        gl_Position = projectionMatrix * mv;
        vN = normalize(mat3(m) * normal);
        vC = aColor; vD = -mv.z; vY = position.y; vZ = position.z;
      }`,
    fragmentShader: FOG_GLSL + `
      varying vec3 vN; varying vec3 vC; varying float vD; varying float vY; varying float vZ;
      void main(){
        vec3 L = normalize(vec3(0.25,1.0,0.35));
        float diff = abs(dot(normalize(vN), L));
        float rim = pow(1.0 - abs(normalize(vN).z), 2.0)*0.25;
        vec3 belly = vec3(0.86,0.93,0.96);
        vec3 col = mix(belly, vC, smoothstep(-0.06, 0.08, vY));
        // lateral stripe
        col = mix(col, vC*0.55, (1.0 - smoothstep(0.0,0.025,abs(vY-0.02)))*0.6);
        col *= 0.35 + 0.85*diff;
        col += rim*vec3(0.6,0.95,1.0);
        // eye
        if (vZ > 0.33 && vZ < 0.39 && abs(vY - 0.05) < 0.035) col = vec3(0.02);
        gl_FragColor = vec4(applyFog(col, vD), 1.0);
      }`,
  });

  const schools = [];
  function makeSchool(opts) {
    const geo = makeFishGeometry(opts.slim).clone();
    const n = opts.count;
    const colors = new Float32Array(n * 3);
    const phases = new Float32Array(n);
    const speeds = new Float32Array(n);
    const c = new THREE.Color();
    const fish = [];
    for (let i = 0; i < n; i++) {
      c.set(opts.colors[i % opts.colors.length]).offsetHSL(0, 0, (Math.random() - 0.5) * 0.08);
      colors.set([c.r, c.g, c.b], i * 3);
      phases[i] = Math.random() * 10;
      speeds[i] = opts.tailSpeed * (0.85 + Math.random() * 0.3);
      fish.push({
        a: Math.random() * Math.PI * 2,
        r: opts.radius * (0.65 + Math.random() * 0.55),
        y: (Math.random() - 0.5) * opts.height,
        w: opts.speed * (0.85 + Math.random() * 0.3) * (opts.dir || 1),
        s: opts.size * (0.8 + Math.random() * 0.4),
        bob: Math.random() * 6,
      });
    }
    geo.setAttribute("aColor", new THREE.InstancedBufferAttribute(colors, 3));
    geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phases, 1));
    geo.setAttribute("aSpeed", new THREE.InstancedBufferAttribute(speeds, 1));
    const mesh = new THREE.InstancedMesh(geo, fishMat, n);
    mesh.frustumCulled = false;
    scene.add(mesh);
    const school = Object.assign({ mesh, fish, scare: 0 }, opts);
    schools.push(school);
    return school;
  }

  const dummy = new THREE.Object3D();
  const tmp = new THREE.Vector3();
  function fishPos(s, f, a, out) {
    const wob = Math.sin(a * 2.0 + f.bob) * 0.6;
    out.set(
      s.center.x + Math.cos(a) * (f.r + wob) * s.stretch,
      s.center.y + f.y + Math.sin(a * 1.7 + f.bob) * 0.5,
      s.center.z + Math.sin(a) * (f.r + wob)
    );
    return out;
  }
  function updateSchools(dt, t) {
    schools.forEach((s) => {
      s.scare = Math.max(0, s.scare - dt * 0.8);
      const boost = 1 + s.scare * 4;
      s.fish.forEach((f, i) => {
        f.a += f.w * dt * boost;
        fishPos(s, f, f.a, dummy.position);
        fishPos(s, f, f.a + 0.05 * Math.sign(f.w), tmp);
        dummy.lookAt(tmp);
        dummy.scale.setScalar(f.s);
        dummy.updateMatrix();
        s.mesh.setMatrixAt(i, dummy.matrix);
      });
      s.mesh.instanceMatrix.needsUpdate = true;
    });
  }

  const fishScale = isMobile ? 0.6 : 1;
  makeSchool({ count: Math.round(90 * fishScale), center: new THREE.Vector3(-2, -6, -9), radius: 6, height: 3, stretch: 1.6, speed: 0.32, tailSpeed: 16, size: 0.42, slim: true, colors: [0x5f8fa8, 0x6aa0b8, 0x4c7d96] });
  makeSchool({ count: Math.round(60 * fishScale), center: new THREE.Vector3(3, -13, -10), radius: 7, height: 4, stretch: 1.3, speed: 0.22, tailSpeed: 12, size: 0.6, colors: [0xd9a441, 0xc98f2e, 0x7f8f99], dir: -1 });
  makeSchool({ count: Math.round(70 * fishScale), center: new THREE.Vector3(-3, -25, -9), radius: 6, height: 3, stretch: 1.5, speed: 0.28, tailSpeed: 15, size: 0.48, slim: true, colors: [0x3fc6c0, 0x2f9fb8, 0x6fd0e0] });

  /* =========================================================
     Sea floor with animated caustics
     ========================================================= */
  function hNoise(x, z) {
    return Math.sin(x * 0.18) * 1.2 + Math.cos(z * 0.21) * 1.0 + Math.sin((x + z) * 0.5) * 0.35 + Math.cos(x * 0.9 - z * 0.7) * 0.15;
  }
  const floorGeo = new THREE.PlaneGeometry(160, 160, isMobile ? 90 : 140, isMobile ? 90 : 140);
  floorGeo.rotateX(-Math.PI / 2);
  {
    const p = floorGeo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, hNoise(p.getX(i), p.getZ(i)));
    floorGeo.computeVertexNormals();
  }
  const floorMat = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uTime }, fogUniforms, torchU),
    vertexShader: `
      varying vec3 vW; varying vec3 vN; varying float vD;
      void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vN = normal; vec4 mv = viewMatrix*w; vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: FOG_GLSL + TORCH_GLSL + `
      uniform float uTime; varying vec3 vW; varying vec3 vN; varying float vD;
      float caustic(vec2 p, float t){
        vec2 i = p; float c = 1.0; float inten = 0.005;
        for (int n = 0; n < 4; n++){
          float tt = t * (1.0 - (3.5 / float(n+1)));
          i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
          c += 1.0/length(vec2(p.x / (sin(i.x+tt)/inten), p.y / (cos(i.y+tt)/inten)));
        }
        c /= 4.0; c = 1.17 - pow(c, 1.4);
        return clamp(pow(abs(c), 8.0), 0.0, 1.0);
      }
      void main(){
        vec3 sand = vec3(0.62,0.55,0.40);
        float grain = fract(sin(dot(floor(vW.xz*18.0), vec2(12.9898,78.233)))*43758.5453);
        sand *= 0.9 + grain*0.12;
        float ripple = sin(vW.x*3.0 + sin(vW.z*1.3)*1.5)*0.5+0.5;
        sand *= 0.92 + ripple*0.08;
        float l = 0.35 + 0.65*max(dot(normalize(vN), normalize(vec3(0.2,1.0,0.3))),0.0);
        float ca = caustic(vW.xz*0.35, uTime*0.45);
        vec3 col = sand*l + vec3(0.55,0.9,1.0)*ca*0.55;
        col += sand * vec3(1.0, 0.95, 0.85) * torchLight(vW) * 1.6;
        gl_FragColor = vec4(applyFog(col, vD), 1.0);
      }`,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = FLOOR_Y;
  scene.add(floor);

  // rocks — noise-shaped boulders with a stony texture, dark crevices and moss on top
  const rockTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = "#8c877c";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const v = (85 + Math.random() * 120) | 0;
      g.fillStyle = `rgba(${v},${v - 4},${v - 12},${0.2 + Math.random() * 0.4})`;
      g.beginPath();
      g.arc(Math.random() * 256, Math.random() * 256, 0.5 + Math.random() * 3, 0, 7);
      g.fill();
    }
    g.strokeStyle = "rgba(35,32,28,0.4)";
    for (let i = 0; i < 36; i++) {
      g.lineWidth = 0.3 + Math.random() * 1.4;
      g.beginPath();
      let x = Math.random() * 256, y = Math.random() * 256;
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 40; y += (Math.random() - 0.5) * 40; g.lineTo(x, y); }
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 2);
    t.encoding = THREE.sRGBEncoding;
    return t;
  })();
  const rockMat = new THREE.MeshStandardMaterial({ map: rockTex, bumpMap: rockTex, bumpScale: 0.035, vertexColors: true, roughness: 0.95, metalness: 0 });
  function rockNoise(x, y, z, s) {
    return Math.sin(x * 1.6 + s) * Math.sin(y * 1.9 + s * 1.7) * Math.sin(z * 1.7 + s * 0.6)
      + 0.45 * Math.sin(x * 3.9 + y * 2.7 + s * 2.3) * Math.sin(z * 3.3 - x * 1.1 + s)
      + 0.18 * Math.sin(x * 8.1 + s) * Math.sin(y * 7.3 - z * 6.1 + s);
  }
  function makeRock(size) {
    const seed = Math.random() * 100;
    const g = new THREE.IcosahedronGeometry(1, isMobile ? 3 : 4);
    const p = g.attributes.position;
    const sx = 0.85 + Math.random() * 0.5, sy = 0.5 + Math.random() * 0.35, sz = 0.85 + Math.random() * 0.5;
    const colors = new Float32Array(p.count * 3);
    const base = new THREE.Color().setHSL(0.07 + Math.random() * 0.06, 0.1 + Math.random() * 0.1, 0.3 + Math.random() * 0.1);
    const moss = new THREE.Color().setHSL(0.2 + Math.random() * 0.05, 0.35, 0.22);
    const dark = new THREE.Color(0x1b1916);
    const c = new THREE.Color(), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
      const n = rockNoise(v.x, v.y, v.z, seed);
      const d = 1 + 0.28 * n;
      let y = v.y * d * sy;
      if (y < -0.1) y = -0.1 + (y + 0.1) * 0.25; // flat base resting on the sand
      p.setXYZ(i, v.x * d * sx, y, v.z * d * sz);
      c.copy(base).lerp(dark, THREE.MathUtils.clamp(-n * 0.45, 0, 0.55)); // darker crevices
      c.lerp(moss, THREE.MathUtils.smoothstep(v.y + 0.15 * n, 0.3, 0.85) * 0.75); // moss on top
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const r = new THREE.Mesh(g, rockMat);
    r.scale.setScalar(size);
    r.rotation.set((Math.random() - 0.5) * 0.2, Math.random() * 6.28, (Math.random() - 0.5) * 0.2);
    return r;
  }
  for (let i = 0; i < 26; i++) {
    // keep the foreground clear so the grouper and soles stay visible
    let x = (Math.random() - 0.5) * 50;
    const z = -3 - Math.random() * 30;
    if (z > -13 && Math.abs(x) < 7) x = Math.sign(x || 1) * (7 + Math.random() * 6);
    const sz = 0.6 + Math.random() * 2.8;
    const r = makeRock(sz);
    r.position.set(x, FLOOR_Y + hNoise(x, z) + sz * 0.05, z);
    scene.add(r);
  }

  // seaweed / kelp — instanced ribbons swaying
  const kelpCount = isMobile ? 90 : 170;
  const kelpGeo = new THREE.PlaneGeometry(0.22, 1, 1, 14);
  kelpGeo.translate(0, 0.5, 0);
  const kPhase = new Float32Array(kelpCount);
  const kColor = new Float32Array(kelpCount * 3);
  const kelpMat = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uTime }, fogUniforms),
    side: THREE.DoubleSide,
    vertexShader: `
      attribute float aPhase; attribute vec3 aColor; uniform float uTime;
      varying float vY; varying vec3 vC; varying float vD;
      void main(){
        vec3 p = position;
        float k = p.y*p.y;
        p.x += sin(uTime*1.2 + aPhase + p.y*2.5)*0.35*k;
        p.z += cos(uTime*0.9 + aPhase + p.y*2.0)*0.25*k;
        p.x *= 1.0 - p.y*0.5;
        vec4 w = modelMatrix*instanceMatrix*vec4(p,1.0);
        vec4 mv = viewMatrix*w; vD = -mv.z;
        gl_Position = projectionMatrix*mv;
        vY = position.y; vC = aColor;
      }`,
    fragmentShader: FOG_GLSL + `
      varying float vY; varying vec3 vC; varying float vD;
      void main(){
        vec3 col = vC*(0.45 + vY*0.8);
        gl_FragColor = vec4(applyFog(col, vD), 1.0);
      }`,
  });
  const kelp = new THREE.InstancedMesh(kelpGeo, kelpMat, kelpCount);
  kelp.frustumCulled = false;
  {
    const c = new THREE.Color();
    for (let i = 0; i < kelpCount; i++) {
      const cluster = Math.floor(Math.random() * 9);
      const cx = Math.sin(cluster * 12.9) * 20;
      const cz = -Math.abs(Math.cos(cluster * 4.1)) * 26 + 2;
      const x = cx + (Math.random() - 0.5) * 5;
      const z = cz + (Math.random() - 0.5) * 5;
      const h = 2 + Math.random() * 6;
      dummy.position.set(x, FLOOR_Y + hNoise(x, z) - 0.1, z);
      dummy.rotation.set(0, Math.random() * Math.PI, 0);
      dummy.scale.set(1 + Math.random(), h, 1);
      dummy.updateMatrix();
      kelp.setMatrixAt(i, dummy.matrix);
      kPhase[i] = Math.random() * 6.28;
      c.setHSL(0.22 + Math.random() * 0.1, 0.55, 0.32 + Math.random() * 0.12);
      kColor.set([c.r, c.g, c.b], i * 3);
    }
    kelpGeo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(kPhase, 1));
    kelpGeo.setAttribute("aColor", new THREE.InstancedBufferAttribute(kColor, 3));
  }
  scene.add(kelp);

  /* =========================================================
     Particles: bubbles + marine snow
     ========================================================= */
  function makePoints(count, opts) {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const rnd = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * opts.w;
      pos[i * 3 + 1] = Math.random() * opts.h;
      pos[i * 3 + 2] = (Math.random() - 0.5) * opts.d - opts.dz;
      rnd[i] = Math.random();
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aRnd", new THREE.BufferAttribute(rnd, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime, uH: { value: opts.h }, uBase: { value: opts.base }, uPx: { value: renderer.getPixelRatio() } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aRnd; uniform float uTime; uniform float uH; uniform float uBase; uniform float uPx;
        varying float vA;
        void main(){
          vec3 p = position;
          ${opts.vertex}
          vec4 mv = modelViewMatrix*vec4(p,1.0);
          gl_PointSize = ${opts.size} * uPx * (12.0 / -mv.z);
          vA = clamp(1.0 - (-mv.z)/40.0, 0.0, 1.0);
          gl_Position = projectionMatrix*mv;
        }`,
      fragmentShader: `
        varying float vA;
        void main(){
          vec2 c = gl_PointCoord - 0.5; float d = length(c);
          if (d > 0.5) discard;
          ${opts.fragment}
        }`,
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    scene.add(pts);
    return pts;
  }
  // bubbles rise and wrap
  makePoints(isMobile ? 220 : 420, {
    w: 30, h: 36, d: 26, dz: 6, base: FLOOR_Y, size: "(2.0 + aRnd*5.0)",
    vertex: `
      p.y = uBase + mod(p.y + uTime*(0.8 + aRnd*1.6), uH);
      p.x += sin(uTime*2.0 + aRnd*30.0)*0.15;`,
    fragment: `
      float ring = smoothstep(0.5,0.42,d) - smoothstep(0.36,0.22,d)*0.75;
      float hl = smoothstep(0.16,0.0,length(c - vec2(-0.15,-0.15)));
      gl_FragColor = vec4(vec3(0.8,0.97,1.0), (ring*0.55 + hl*0.8)*vA);`,
  });
  // marine snow drifting
  makePoints(isMobile ? 700 : 1600, {
    w: 40, h: 36, d: 34, dz: 6, base: FLOOR_Y, size: "(0.8 + aRnd*1.4)",
    vertex: `
      p.y = uBase + mod(p.y - uTime*(0.05 + aRnd*0.1), uH);
      p.x += sin(uTime*0.3 + aRnd*40.0)*0.6;
      p.z += cos(uTime*0.25 + aRnd*20.0)*0.4;`,
    fragment: `gl_FragColor = vec4(vec3(0.85,0.95,1.0), smoothstep(0.5,0.0,d)*0.55*vA);`,
  });

  /* =========================================================
     Speargun (attached to camera) — click to fire
     ========================================================= */
  const gun = new THREE.Group();
  const spear = new THREE.Group();
  {
    const carbon = new THREE.MeshStandardMaterial({ color: 0x15191c, roughness: 0.35, metalness: 0.5 });
    const steel = new THREE.MeshStandardMaterial({ color: 0xc9d4d9, roughness: 0.2, metalness: 0.95 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.55, emissive: 0x3a0e02 });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.6, 16), carbon);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -1.0;
    gun.add(barrel);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 2.5), carbon);
    rail.position.set(0, 0.05, -1.0);
    gun.add(rail);
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.14), carbon);
    muzzle.position.z = -2.28;
    gun.add(muzzle);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.36, 0.14), carbon);
    grip.position.set(0, -0.18, 0.05);
    grip.rotation.x = 0.35;
    gun.add(grip);
    const trigger = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 16, Math.PI), carbon);
    trigger.position.set(0, -0.06, -0.12);
    trigger.rotation.set(0, Math.PI / 2, Math.PI);
    gun.add(trigger);
    // bands (two loops from muzzle back to the spear notch)
    [-1, 1].forEach((side) => {
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.08, 0, -2.28),
        new THREE.Vector3(side * 0.12, 0.04, -1.6),
        new THREE.Vector3(side * 0.07, 0.1, -1.05),
        new THREE.Vector3(0, 0.12, -0.95),
      ]);
      const band = new THREE.Mesh(new THREE.TubeGeometry(c, 20, 0.018, 8), rubber);
      band.userData.band = true;
      gun.add(band);
    });
    // spear shaft + tip
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.9, 8), steel);
    shaft.rotation.x = Math.PI / 2;
    spear.add(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.18, 10), steel);
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = -1.54;
    spear.add(tip);
    const flopper = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.05, 0.16), steel);
    flopper.position.set(0, 0.03, -1.3);
    flopper.rotation.x = 0.25;
    spear.add(flopper);
    spear.position.set(0, 0.1, -1.0);
    gun.add(spear);
  }
  gun.position.set(0.55, -0.55, -0.6);
  gun.rotation.set(0.04, 0.12, 0);
  gun.scale.setScalar(0.62);
  camera.add(gun);

  const spearHome = spear.position.clone();

  /* ---------- dive torch in the left hand (bottom only) ---------- */
  const torch = new THREE.Group();
  {
    const yellow = new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.45, metalness: 0.2 });
    const black = new THREE.MeshStandardMaterial({ color: 0x15191c, roughness: 0.5, metalness: 0.4 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.42, 20), yellow);
    body.rotation.x = Math.PI / 2;
    body.position.z = 0.16;
    torch.add(body);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.16, 20), black);
    grip.rotation.x = Math.PI / 2;
    grip.position.z = 0.24;
    torch.add(grip);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.055, 0.12, 24), black);
    head.rotation.x = Math.PI / 2;
    head.position.z = -0.1;
    torch.add(head);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.068, 24), new THREE.MeshBasicMaterial({ color: 0xfff6e0 }));
    lens.position.z = -0.161;
    lens.rotation.y = Math.PI;
    torch.add(lens);
    // light beam
    const beamGeo = new THREE.ConeGeometry(2.4, 11, 32, 1, true);
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.translate(0, 0, -5.5 - 0.16);
    const beam = new THREE.Mesh(beamGeo, new THREE.ShaderMaterial({
      uniforms: { uI: torchU.uTorchI },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying float vT; void main(){ vT = clamp(-(position.z + 0.16) / 11.0, 0.0, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uI; varying float vT; void main(){ gl_FragColor = vec4(vec3(1.0, 0.95, 0.8), pow(1.0 - vT, 1.8) * 0.13 * uI); }`,
    }));
    beam.frustumCulled = false;
    torch.add(beam);
    const spot = new THREE.SpotLight(0xfff1d6, 0, 28, 0.42, 0.6, 1.1);
    spot.position.z = -0.17;
    spot.target.position.set(0, 0, -6);
    torch.add(spot, spot.target);
    torch.userData.spot = spot;
  }
  torch.position.set(-0.55, -0.9, -0.75);
  torch.scale.setScalar(0.72);
  torch.visible = false;
  camera.add(torch);
  const torchTmp = new THREE.Vector3(), torchQ = new THREE.Quaternion();
  const raycaster = new THREE.Raycaster();
  const aimTarget = new THREE.Vector3();
  const V = () => new THREE.Vector3();
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  /* =========================================================
     Illustrated fish (sprites) swimming back and forth
     ========================================================= */
  const FISH_TYPES = [
    { id: "loup", fr: "Loup (bar)", en: "Sea bass", len: 2.0, kg: [1.5, 7], speed: 1.5 },
    { id: "saint-pierre", fr: "Saint-Pierre", en: "John Dory", len: 1.3, kg: [0.8, 3], speed: 0.8 },
    { id: "turbot", fr: "Sole", en: "Sole", len: 1.7, kg: [0.4, 2.5], speed: 0.45, wig: 0.12, zone: "sand" },
    { id: "dorade", fr: "Dorade royale", en: "Gilthead bream", len: 1.4, kg: [0.6, 3], speed: 1.2 },
    { id: "emissole", fr: "Émissole", en: "Smooth-hound shark", len: 3.4, kg: [3, 12], speed: 1.4 },
    { id: "calamar", fr: "Calamar", en: "Squid", len: 1.6, kg: [0.3, 2], speed: 1.1, backward: true, wig: 0.25, ink: true },
    { id: "boulbrade", fr: "Boulbrade3", en: "Boulbrade3 (zebra seabream)", len: 1.5, kg: [0.5, 2.5], speed: 1.1 },
    { id: "badekhou", fr: "Badekhou", en: "Badekhou (dusky grouper)", len: 2.1, kg: [3, 20], speed: 0.3, wig: 0.6, zone: "rocks" },
    { id: "pageot-royal", fr: "Pageot royal", en: "Royal pandora (red sea bream)", len: 1.6, kg: [0.6, 3], speed: 1.1 },
    { id: "marbre", fr: "Marbré", en: "Marbré (sand steenbras)", len: 1.5, kg: [0.4, 2.5], speed: 0.55, wig: 0.8, zone: "rocks" },
    { id: "poulpe", fr: "Poulpe", en: "Octopus", len: 1.9, kg: [1, 6], speed: 0.3, wig: 0.3, zone: "octo", ink: true },
    { id: "sar", fr: "Sar commun", en: "White seabream", len: 1.2, kg: [0.4, 2], speed: 1.2 },
    { id: "pageot", fr: "Pageot", en: "Pandora", len: 1.2, kg: [0.4, 1.8], speed: 1.1 },
    { id: "courbine", fr: "Courbine", en: "Meagre", len: 3.0, kg: [8, 40], speed: 1.0 },
    { id: "mahi", fr: "Mahi-mahi (coryphène)", en: "Mahi-mahi", len: 2.6, kg: [5, 20], speed: 2.6, fight: { run: 8.5, dur: 3.8, jump: true } },
    { id: "seriole", fr: "Sériole", en: "Amberjack", len: 2.6, kg: [8, 35], speed: 1.8, fight: { run: 6, dur: 1.6 } },
    { id: "merou", fr: "Mérou", en: "Grouper", len: 2.3, kg: [5, 30], speed: 0.35, wig: 0.6, zone: "rocks" },
    { id: "dib", fr: "Dib (baliste)", en: "Dib (grey triggerfish)", len: 1.4, kg: [0.5, 2.5], speed: 0.8, wig: 0.5, top: true },
    { id: "dente", fr: "Denté", en: "Dentex", len: 1.8, kg: [1, 8], speed: 1.4, top: true },
    { id: "bonite", fr: "Bonite", en: "Atlantic bonito", len: 1.9, kg: [1, 6], speed: 2.1, top: true, vibrate: true },
    { id: "sar-tambour", fr: "Sar tambour", en: "Banded seabream", len: 1.2, kg: [0.5, 2.5], speed: 1.2 },
  ];
  const IMAGES = window.FISH_IMAGES || {};
  const sprites = [];
  const spriteMeshes = [];
  const fishGeo = new THREE.PlaneGeometry(1, 1, 24, 1);
  const rnd = (a, b) => a + Math.random() * (b - a);

  function loadType(type) {
    if (type.ready) return type.ready;
    type.ready = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        type.aspect = img.width / img.height;
        const tex = new THREE.Texture(img);
        tex.encoding = THREE.sRGBEncoding;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
        type.tex = tex;
        // low-res alpha map for pixel-accurate hits
        const w = 128, h = Math.max(8, Math.round(128 / type.aspect));
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        try { type.alpha = { w, h, d: ctx.getImageData(0, 0, w, h).data }; } catch (e) { type.alpha = null; }
        resolve(type);
      };
      img.onerror = () => resolve(null);
      img.src = IMAGES[type.id] || "assets/fish/" + type.id + ".webp";
    });
    return type.ready;
  }

  function makeSprite(type, opts) {
    const group = new THREE.Group();
    const flip = new THREE.Group();
    group.add(flip);
    const wig = { value: new THREE.Vector3(rnd(5, 7) * (type.speed > 1 ? 1.2 : 0.9), rnd(0, 6), 0.07 * type.len * (type.wig || 1)) };
    const mat = new THREE.MeshBasicMaterial({ map: type.tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, color: 0xd6eaf0 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.uniforms.uWig = wig;
      Object.assign(sh.uniforms, torchU);
      sh.fragmentShader = "varying vec3 vTW;\n" + TORCH_GLSL + sh.fragmentShader.replace(
        "#include <fog_fragment>",
        "gl_FragColor.rgb *= 1.0 + torchLight(vTW) * 2.4;\n#include <fog_fragment>"
      );
      sh.vertexShader = "uniform float uTime; uniform vec3 uWig; varying vec3 vTW;\n" + sh.vertexShader.replace(
        "#include <begin_vertex>",
        `vec3 transformed = vec3(position);
         float tailK = pow(clamp((0.65 - uv.x) / 0.65, 0.0, 1.0), 1.6);
         float headK = smoothstep(0.75, 1.0, uv.x) * 0.25;
         transformed.z += sin(uTime * uWig.x + uWig.y - uv.x * 5.0) * uWig.z * (tailK + headK);
         vTW = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );
    };
    const mesh = new THREE.Mesh(fishGeo, mat);
    mesh.scale.set(type.len, type.len / type.aspect, 1);
    flip.add(mesh);
    scene.add(group);
    const f = Object.assign({ type, group, flip, mesh, mat, wig, baseWig: wig.value.clone(), state: "swim", alive: true }, opts);
    mesh.userData.sprite = f;
    spriteMeshes.push(mesh);
    sprites.push(f);
    spawn(f, true);
    return f;
  }

  // half of the visible width at a given depth into the scene (to know when a fish is out of sight)
  const viewHalf = (z) => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.max(1, camera.position.z - z) * camera.aspect;
  function spawn(f, initial) {
    if (f.wound) { f.group.remove(f.wound); f.wound.material.dispose(); f.wound = null; }
    f.dir = Math.random() > 0.5 ? 1 : -1;
    if (f.pass) {
      // a passing fish: new depth, new height, and it comes in from outside the picture
      f.z = rnd(-14, -5);
      f.baseY = rnd(f.band[0], f.band[1]);
      const edge = viewHalf(f.z) + f.type.len;
      f.x = initial ? rnd(-edge, edge) : -f.dir * (edge + rnd(0, 2));
    } else {
      f.x = initial ? rnd(f.xMin, f.xMax) : (f.dir > 0 ? f.xMin - 3 : f.xMax + 3);
    }
    f.y = f.baseY;
    f.speed = f.type.speed * rnd(0.8, 1.2);
    f.phase = rnd(0, 6.28);
    f.state = "swim";
    f.alive = true;
    f.group.visible = true;
    f.group.scale.setScalar(1);
    f.group.quaternion.identity();
    f.flip.scale.x = f.dir * (f.type.backward ? -1 : 1);
    f.wig.value.copy(f.baseWig);
    f.group.position.set(f.x, f.y, f.z);
  }

  function updateSprites(dt, t) {
    sprites.forEach((f) => {
      if (f.state !== "swim") return;
      if (f.pass && f.away > 0) {
        // out of sight: after a short while another one comes in somewhere else
        if ((f.away -= dt) <= 0) spawn(f, false);
        return;
      }
      const scare = f.scare ? (f.scare = Math.max(0, f.scare - dt)) : 0;
      const sp = f.speed * (1 + scare * 2.5);
      f.x += f.dir * sp * dt * (0.35 + 0.65 * Math.abs(f.flip.scale.x));
      if (f.pass) {
        // keeps going the same way until it has left the picture, never turns back
        if (f.dir * f.x > viewHalf(f.z) + f.type.len) { f.group.visible = false; f.away = rnd(0.5, 3); return; }
      } else {
        if (f.x > f.xMax && f.dir > 0) f.dir = -1;
        if (f.x < f.xMin && f.dir < 0) f.dir = 1;
      }
      const face = f.dir * (f.type.backward ? -1 : 1);
      if (f.zone === "sand") {
        // a flatfish doesn't flip over: it turns around on the sand
        f.flip.scale.x = f.type.backward ? -1 : 1;
        const want = f.dir > 0 ? 0 : Math.PI;
        f.yaw = f.yaw ?? want;
        f.yaw += (want - f.yaw) * Math.min(1, dt * 1.6);
      } else {
        f.flip.scale.x += (face - f.flip.scale.x) * Math.min(1, dt * 2.2);
      }
      if (f.zone === "sand") {
        // flatfish lying flat on the sand, gliding just above it
        const half = f.type.len * 0.5;
        const sand = Math.max(hNoise(f.x, f.z), hNoise(f.x - half, f.z), hNoise(f.x + half, f.z));
        f.group.position.set(f.x, FLOOR_Y + sand + 0.05 + Math.max(0, Math.sin(t * 0.7 + f.phase)) * 0.025, f.z);
        f.group.rotation.set(-Math.PI / 2, f.yaw, 0, "YXZ");
      } else if (f.zone === "octo") {
        // octopus crawling on the bottom
        const crawl = Math.sin(t * 1.6 + f.phase);
        f.group.position.set(f.x, FLOOR_Y + hNoise(f.x, f.z) + f.lift + Math.max(0, crawl) * 0.1, f.z);
        f.group.rotation.z = crawl * 0.04;
        f.flip.scale.y = 1 + crawl * 0.05;
      } else if (f.zone === "rocks") {
        // grouper hovering slowly between its rocks
        f.group.position.set(f.x, FLOOR_Y + hNoise(f.x, f.z) + f.lift + Math.sin(t * 0.6 + f.phase) * 0.12, f.z + Math.sin(t * 0.25 + f.phase) * 0.3);
        f.group.rotation.z = Math.sin(t * 0.3 + f.phase) * 0.04;
      } else {
        const yOff = Math.sin(t * 0.45 + f.phase) * 0.35;
        f.group.position.set(f.x, f.baseY + yOff, f.z + Math.sin(t * 0.3 + f.phase) * 0.6);
        f.group.rotation.z = Math.cos(t * 0.45 + f.phase) * 0.06 * f.dir;
      }
      f.wig.value.x = f.baseWig.x * (1 + scare * 1.5);
    });
  }

  /* ---------- the diver going down along the buoy line ---------- */
  const diver = new THREE.Group();
  // the diver only joins between the captain section and the FAQ (set from the page layout by app.js)
  const diverRange = { start: 0.12, end: 0.86 };
  Ocean.setDiverRange = (s, e) => { diverRange.start = s; diverRange.end = e; };
  const diverFx = { y: 12, light: 0, flick: 0, wasOn: false, beam: null, glow: null, lamp: null };
  scene.add(diver);
  (function makeDiver() {
    const img = new Image();
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.encoding = THREE.sRGBEncoding;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      const H = 4.3, W = (H * img.width) / img.height;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, color: 0xd2e4ea });
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = uTime;
        sh.vertexShader = "uniform float uTime;\n" + sh.vertexShader.replace(
          "#include <begin_vertex>",
          `vec3 transformed = vec3(position);
           // fin kicks: the legs are in the upper-left corner of the picture
           float legK = (1.0 - smoothstep(0.0, 0.42, uv.x)) * smoothstep(0.55, 1.0, uv.y);
           float kick = sin(uTime * 3.2 + (1.0 - uv.y) * 4.0);
           transformed.x += kick * 0.10 * legK;
           transformed.y += kick * 0.05 * legK;
           transformed.z += kick * 0.16 * legK;`
        );
      };
      diver.add(new THREE.Mesh(new THREE.PlaneGeometry(W, H, 16, 16), mat));

      // his torch: lens and direction measured on the picture (uv)
      const lens = new THREE.Vector3((0.873 - 0.5) * W, (0.288 - 0.5) * H, 0.03);
      const back = new THREE.Vector3((0.789 - 0.5) * W, (0.350 - 0.5) * H, 0.03);
      const dir = lens.clone().sub(back).normalize();
      const beamGeo = new THREE.ConeGeometry(1.8, 8, 28, 1, true);
      beamGeo.translate(0, -4, 0); // tip at the lens, opening along -y
      const beam = new THREE.Mesh(beamGeo, new THREE.ShaderMaterial({
        uniforms: { uI: { value: 0 } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `varying float vT; void main(){ vT = clamp(-position.y / 8.0, 0.0, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float uI; varying float vT; void main(){ gl_FragColor = vec4(1.0, 0.95, 0.78, pow(1.0 - vT, 1.6) * 0.17 * uI); }`,
      }));
      beam.position.copy(lens);
      beam.rotation.z = Math.atan2(dir.y, dir.x) + Math.PI / 2;
      beam.frustumCulled = false;
      diver.add(beam);
      const gc = document.createElement("canvas");
      gc.width = gc.height = 64;
      const g = gc.getContext("2d");
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(255,250,230,1)");
      gr.addColorStop(0.25, "rgba(255,240,200,0.6)");
      gr.addColorStop(1, "rgba(255,240,200,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
      glow.position.copy(lens).add(new THREE.Vector3(0, 0, 0.05));
      glow.scale.setScalar(1.1);
      diver.add(glow);
      const lamp = new THREE.PointLight(0xfff0d0, 0, 12, 1.4);
      lamp.position.copy(lens).addScaledVector(dir, 2.2);
      diver.add(lamp);
      Object.assign(diverFx, { beam, glow, lamp });
    };
    img.src = IMAGES.plongeur || "assets/fish/plongeur.webp";
  })();

  function updateDiver(dt, t) {
    if (!diverFx.beam) return;
    // waits above the screen, swims down into view after the captain section,
    // follows the dive a little below the camera and stops at the FAQ depth
    const camAt = (p) => CAM_TOP + (CAM_BOTTOM - CAM_TOP) * p;
    const camY = camAt(progress);
    const active = progress >= diverRange.start;
    const target = active
      ? THREE.MathUtils.clamp(camY - 1.0, Math.max(FLOOR_Y + 4.4, camAt(diverRange.end) - 1.0), -3.2)
      : camY + 9;
    diverFx.y += (target - diverFx.y) * Math.min(1, dt * 1.4);
    diver.visible = active || diverFx.y < camY + 7.5;
    diver.position.set(-3.1 + Math.sin(t * 0.5) * 0.12, diverFx.y + Math.sin(t * 1.1) * 0.08, -8.6);
    diver.rotation.z = Math.sin(t * 0.6) * 0.04;
    // torch switches on when it gets dark (with a little flicker)
    const on = diverFx.y < -16;
    if (on && !diverFx.wasOn) diverFx.flick = 0.6;
    diverFx.wasOn = on;
    diverFx.flick = Math.max(0, diverFx.flick - dt);
    diverFx.light += ((on ? 1 : 0) - diverFx.light) * Math.min(1, dt * (on ? 6 : 3));
    let L = diverFx.light;
    if (diverFx.flick > 0) L *= Math.sin(t * 70) > 0.2 ? 1 : 0.1;
    diverFx.beam.material.uniforms.uI.value = L;
    diverFx.glow.material.opacity = L;
    diverFx.lamp.intensity = L * 2.2;
    diverFx.beam.visible = diverFx.glow.visible = L > 0.01;
  }

  Promise.all(FISH_TYPES.map(loadType)).then((types) => {
    const all = types.filter(Boolean);
    if (!all.length) return;
    const ok = all.filter((ty) => !ty.zone); // open-water swimmers
    const byId = (id) => all.find((ty) => ty.id === id);
    // hero zone: one of each, visible while the speargun is out
    ok.forEach((type, i) => {
      const big = type.len > 2.5;
      const z = big ? rnd(-13, -10) : rnd(-9, -3.5);
      const reach = 9 + Math.abs(z) * 0.35;
      // "top" fish cruise just under the surface
      const baseY = type.top ? -1.9 - Math.random() * 0.5 : -2.3 - (i % 5) * 1.0 - Math.random() * 0.4;
      makeSprite(type, { z, baseY, xMin: -reach, xMax: reach });
    });
    // deeper decoration along the dive
    const deep = isMobile ? 6 : 10;
    for (let i = 0; i < deep; i++) {
      const type = ok[(i * 3 + 1) % ok.length];
      const z = rnd(-14, -5);
      // these ones only pass through: straight across, then another appears elsewhere
      makeSprite(type, { z, baseY: -9 - i * 1.7 - Math.random(), xMin: -12, xMax: 12, pass: true, band: [-9 - deep * 1.7, -8.5] });
    }
    // sea floor: the grouper lives between rocks, soles glide on the sand
    const merou = byId("merou");
    if (merou) {
      [[-5.6, -7.6, 1.6], [0.4, -7.8, 1.3], [-2.6, -9.6, 2.4], [-4.6, -5.2, 0.7], [-0.6, -5.4, 0.55]].forEach(([x, z, sc]) => addRock(x, z, sc));
      makeSprite(merou, { zone: "rocks", z: -6.4, lift: 1.05, xMin: -3.8, xMax: -1.4 });
    }
    const sole = byId("turbot");
    if (sole) {
      makeSprite(sole, { zone: "sand", z: -4.2, xMin: 1.2, xMax: 4.5 });
      makeSprite(sole, { zone: "sand", z: -9.5, xMin: 1, xMax: 5 });
    }
    // badekhou between the rocks, marbré cruising just above the sand next to the soles
    const badekhou = byId("badekhou");
    if (badekhou) {
      addRock(1.8, -10.4, 1.6);
      makeSprite(badekhou, { zone: "rocks", z: -9, lift: 0.95, xMin: -1.4, xMax: 1.2 });
    }
    const marbre = byId("marbre");
    if (marbre) makeSprite(marbre, { zone: "rocks", z: -5.6, lift: 0.5, xMin: 1.4, xMax: 4.6 });
    const poulpe = byId("poulpe");
    if (poulpe) {
      [[7.2, -8.2, 1.5], [4.2, -10.2, 1.2], [8.4, -5.6, 0.8]].forEach(([x, z, sc]) => addRock(x, z, sc));
      makeSprite(poulpe, { zone: "octo", z: -7.4, lift: 0.55, xMin: 4.2, xMax: 6.4 });
    }
  });

  function addRock(x, z, s) {
    const r = makeRock(s);
    r.position.set(x, FLOOR_Y + hNoise(x, z) + s * 0.05, z);
    scene.add(r);
  }

  /* squid ink */
  const inkTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    for (let i = 0; i < 22; i++) {
      const x = 64 + (Math.random() - 0.5) * 56, y = 64 + (Math.random() - 0.5) * 56, r = 18 + Math.random() * 30;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, "rgba(4,2,12,0.85)");
      gr.addColorStop(0.5, "rgba(8,6,20,0.45)");
      gr.addColorStop(1, "rgba(6,4,16,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
    }
    return new THREE.CanvasTexture(c);
  })();
  /* blood: a red cloud in the water and a small wound mark where the spear went in */
  const bloodTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    for (let i = 0; i < 16; i++) {
      const x = 64 + (Math.random() - 0.5) * 50, y = 64 + (Math.random() - 0.5) * 50, r = 14 + Math.random() * 28;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, "rgba(105,0,6,0.8)");
      gr.addColorStop(0.5, "rgba(80,0,4,0.4)");
      gr.addColorStop(1, "rgba(60,0,3,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
    }
    return new THREE.CanvasTexture(c);
  })();
  const woundTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    const blob = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(80,0,4,${a})`); gr.addColorStop(0.6, `rgba(125,2,8,${a * 0.85})`); gr.addColorStop(1, "rgba(125,2,8,0)"); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill(); };
    blob(32, 30, 13, 0.95);
    blob(24, 26, 6, 0.8); blob(41, 34, 5, 0.8); blob(30, 40, 6, 0.85);
    // a short drip running down
    g.fillStyle = "rgba(105,0,6,0.9)";
    g.beginPath(); g.moveTo(29, 38); g.quadraticCurveTo(28, 52, 31, 58); g.quadraticCurveTo(34, 50, 33, 38); g.fill();
    blob(31, 58, 3, 0.9);
    return new THREE.CanvasTexture(c);
  })();
  const seepTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    for (let i = 0; i < 14; i++) {
      const x = 64 + (Math.random() - 0.5) * 44, y = 64 + (Math.random() - 0.5) * 44, r = 16 + Math.random() * 26;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, "rgba(200,30,40,0.55)");
      gr.addColorStop(0.55, "rgba(185,25,35,0.25)");
      gr.addColorStop(1, "rgba(170,20,30,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
    }
    return new THREE.CanvasTexture(c);
  })();
  function emitBlood(pos, n, spread, size) { emitInk(pos, n, spread, size, bloodTex, 0.75); }
  /* blood slowly pouring out of the wound, drifting down and away like a thin cloud */
  function seepBlood(pos, size) {
    emitInk(pos, 1, 0.03, size, seepTex, 0.6, {
      life: rnd(2.6, 3.8), s0: size * 0.15,
      vel: V().set(rnd(-0.12, 0.12), rnd(-0.32, -0.16), rnd(-0.08, 0.08)),
    });
  }
  function addWound(f, localPoint) {
    if (f.wound) f.group.remove(f.wound);
    const w = new THREE.Sprite(new THREE.SpriteMaterial({ map: woundTex, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
    const s = Math.min(0.55, 0.16 * f.type.len + 0.18);
    w.scale.set(s, s, 1);
    w.position.copy(localPoint);
    w.position.z += 0.06; // just in front of the fish
    w.renderOrder = 3;
    f.group.add(w);
    f.wound = w;
  }
  const inks = [];
  function emitInk(pos, n, spread, size, tex = inkTex, alpha = 1, opt = null) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
      m.position.copy(pos).add(V().set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(spread));
      m.material.rotation = rnd(0, 6.28);
      m.userData = { t: 0, life: rnd(2.2, 3.4), s0: size * 0.25, s1: size * rnd(0.8, 1.4), vel: V().set(rnd(-0.6, 0.6), rnd(-0.1, 0.5), rnd(-0.4, 0.2)), spin: rnd(-0.4, 0.4), alpha };
      if (opt) Object.assign(m.userData, opt, { vel: opt.vel.clone() });
      scene.add(m);
      inks.push(m);
    }
  }
  function updateInk(dt) {
    for (let i = inks.length - 1; i >= 0; i--) {
      const m = inks[i], u = m.userData;
      u.t += dt;
      const p = u.t / u.life;
      m.scale.setScalar(u.s0 + (u.s1 - u.s0) * (1 - Math.pow(1 - Math.min(p, 1), 3)));
      m.material.opacity = (u.alpha ?? 1) * Math.min(1, p / 0.06) * Math.pow(1 - p, 0.7);
      m.material.rotation += u.spin * dt;
      m.position.addScaledVector(u.vel, dt);
      u.vel.multiplyScalar(1 - dt * 0.6);
      if (p >= 1) { scene.remove(m); m.material.dispose(); inks.splice(i, 1); }
    }
  }

  /* surface splash (droplets + foam ring) */
  const dropTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const g = c.getContext("2d");
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.45, "rgba(220,248,255,0.8)");
    gr.addColorStop(1, "rgba(220,248,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
  })();
  const splashes = [];
  function emitSplash(pos, n) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: dropTex, transparent: true, depthWrite: false }));
      m.position.set(pos.x + rnd(-0.6, 0.6), SURFACE_Y + 0.05, pos.z + rnd(-0.4, 0.4));
      m.scale.setScalar(rnd(0.2, 0.6));
      m.renderOrder = 7;
      m.userData = { t: 0, life: rnd(0.8, 1.5), vel: V().set(rnd(-2.6, 2.6), rnd(3, 7.5), rnd(-1.2, 1.2)) };
      scene.add(m);
      splashes.push(m);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.75, 40), new THREE.MeshBasicMaterial({ color: 0xeafcff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 7;
    ring.position.set(pos.x, SURFACE_Y + 0.08, pos.z);
    ring.userData = { t: 0, life: 1.4, ring: true };
    scene.add(ring);
    splashes.push(ring);
  }
  function updateSplash(dt) {
    for (let i = splashes.length - 1; i >= 0; i--) {
      const m = splashes[i], u = m.userData;
      u.t += dt;
      const p = u.t / u.life;
      if (u.ring) {
        m.scale.setScalar(1 + p * 4);
        m.material.opacity = 0.8 * (1 - p);
      } else {
        u.vel.y -= 11 * dt;
        m.position.addScaledVector(u.vel, dt);
        m.material.opacity = 1 - p;
      }
      if (p >= 1) { scene.remove(m); m.material.dispose(); if (u.ring) m.geometry.dispose(); splashes.splice(i, 1); }
    }
  }

  /* the buoy bursts like a balloon when the spear hits it, and a new one inflates a little later */
  const BUOY_R = 0.42, BUOY_BACK = 5;
  const popBubbleTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    const gr = g.createRadialGradient(32, 32, 14, 32, 32, 30);
    gr.addColorStop(0, "rgba(220,250,255,0.08)");
    gr.addColorStop(0.75, "rgba(220,250,255,0.35)");
    gr.addColorStop(0.92, "rgba(240,254,255,0.95)");
    gr.addColorStop(1, "rgba(240,254,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = "rgba(255,255,255,0.9)";
    g.beginPath(); g.arc(23, 22, 4.5, 0, 6.29); g.fill();
    return new THREE.CanvasTexture(c);
  })();
  const pops = [];
  function popBuoy(dir) {
    const { ball } = buoy.userData;
    if (buoy.userData.burst >= 0) return;
    buoy.userData.burst = 0;
    ball.visible = false;
    const at = ball.getWorldPosition(V());
    fadeTitle(2800);
    const add = (m, u) => { m.userData = Object.assign({ t: 0 }, u); scene.add(m); pops.push(m); };
    // torn pieces of the skin, thrown outwards and a little along the shot
    const cols = 6, rows = 4;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const geo = new THREE.SphereGeometry(BUOY_R, 4, 3, (i / cols) * Math.PI * 2 + rnd(0, 0.3), rnd(0.55, 1.05), (j / rows) * Math.PI, rnd(0.45, 0.8));
      geo.computeBoundingBox();
      const c = geo.boundingBox.getCenter(V());
      geo.translate(-c.x, -c.y, -c.z);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: j % 2 ? 0xff6a2c : 0xf2541b, side: THREE.DoubleSide, transparent: true, fog: false }));
      m.position.copy(at).add(c);
      m.renderOrder = 8;
      m.scale.setScalar(rnd(1.1, 1.7));
      add(m, { kind: "skin", life: rnd(1.8, 3), vel: c.clone().normalize().multiplyScalar(rnd(5, 12)).addScaledVector(dir, 2), spin: V().set(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14)) });
    }
    // the air inside
    for (let i = 0; i < (isMobile ? 16 : 30); i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: popBubbleTex, transparent: true, depthWrite: false, fog: false }));
      const out = V().set(rnd(-1, 1), rnd(-1, 0.6), rnd(-1, 1));
      m.position.copy(at).addScaledVector(out, 0.25);
      m.scale.setScalar(rnd(0.12, 0.5));
      m.renderOrder = 8;
      add(m, { kind: "air", life: rnd(0.9, 2), vel: out.multiplyScalar(rnd(3, 8)), ph: rnd(0, 6) });
    }
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: dropTex, transparent: true, depthWrite: false, fog: false }));
    flash.position.copy(at);
    flash.renderOrder = 8;
    add(flash, { kind: "flash", life: 0.28 });
    emitSplash(at, 26);
    // the bang frightens everything around
    schools.forEach((sc) => { if (Math.abs(sc.center.y - at.y) < 9) sc.scare = 1; });
    sprites.forEach((f) => { if (f.state === "swim" && f.group.position.distanceTo(at) < 9) f.scare = 1.4; });
    document.dispatchEvent(new CustomEvent("ocean:hit"));
  }
  function updateBuoy(dt) {
    for (let i = pops.length - 1; i >= 0; i--) {
      const m = pops[i], u = m.userData;
      u.t += dt;
      const p = Math.min(1, u.t / u.life);
      if (u.kind === "flash") {
        m.scale.setScalar(1.2 + p * 3.6);
        m.material.opacity = 1 - p;
      } else {
        const air = m.position.y > SURFACE_Y;
        u.vel.multiplyScalar(Math.max(0, 1 - dt * (air ? 0.6 : 3.2))); // water slows them down at once
        if (u.kind === "skin") {
          u.vel.y -= (air ? 11 : 1.6) * dt;
          m.rotation.x += u.spin.x * dt; m.rotation.y += u.spin.y * dt; m.rotation.z += u.spin.z * dt;
          u.spin.multiplyScalar(Math.max(0, 1 - dt * 1.2));
          m.material.opacity = Math.min(1, (1 - p) * 2.5);
        } else {
          u.vel.y += 4 * dt;
          m.position.x += Math.sin(u.t * 9 + u.ph) * 0.3 * dt;
          m.material.opacity = Math.min(1, (1 - p) * 2);
          if (air) u.t = u.life; // a bubble ends at the surface
        }
        m.position.addScaledVector(u.vel, dt);
      }
      if (u.t >= u.life) { scene.remove(m); m.material.dispose(); if (u.kind === "skin") m.geometry.dispose(); pops.splice(i, 1); }
    }
    const b = buoy.userData;
    if (b.burst < 0) return;
    b.burst += dt;
    const ropeHome = -b.rope.geometry.parameters.height / 2;
    if (b.burst < BUOY_BACK) {
      // nothing holds the rope any more: it sinks
      b.rope.position.y = ropeHome - Math.min(b.burst, 3) * 1.6;
      b.rope.material.opacity = 0.6 * Math.max(0, 1 - b.burst / 2.2);
      return;
    }
    const k = Math.min(1, (b.burst - BUOY_BACK) / 1.1);
    b.ball.visible = true;
    b.ball.scale.setScalar(Math.max(0.01, k < 1 ? 1 + Math.pow(2, -9 * k) * Math.sin((k * 9 - 0.75) * 2.0944) : 1));
    b.rope.position.y = ropeHome;
    b.rope.material.opacity = 0.6 * k;
    if (k === 1) b.burst = -1;
  }
  /* the spear hits the Zodiac: it stays stuck a moment, the boat rocks and the captain gets angry */
  function boatTest(ndcX, ndcY) {
    if (progress > 0.5) return null;
    raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
    return (raycaster.intersectObject(zodiac, true)[0] || {}).point || null;
  }
  /* the captain hides in the Zodiac: first only his eyes come over the edge, then he jumps up and shouts.
     The boat really hides the rest of him (depth test); the picture is cut at its base, so nothing shows under the hull */
  const captain = { t: -1, w: 0, H: isMobile ? 2.5 : 2.7, up: 0 };
  {
    const loader = new THREE.TextureLoader();
    const make = (src) => {
      const tex = loader.load(src);
      tex.encoding = THREE.sRGBEncoding;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
      sp.renderOrder = 7; // over the water surface
      sp.visible = false;
      scene.add(sp);
      return sp;
    };
    captain.man = make("assets/icons/captain-angry.webp");
    captain.man.center.set(0.5, 0);
    captain.bubble = make("assets/icons/captain-bubble.webp");
    captain.bubble.center.set(0.35, 0);
  }
  const backOut = (x) => { x = THREE.MathUtils.clamp(x, 0, 1) - 1; return 1 + 2.4 * x * x * x + 1.4 * x * x; };
  function updateCaptain(dt) {
    const c = captain;
    // he goes back down when a fish is speared or the visitor dives
    if (c.t >= 0 && c.t < 4.3 && (hunt.camW > 0 || hunt.state === "struck" || hunt.state === "reel" || progress > 0.12)) c.t = 4.3;
    if (c.t >= 0) c.t += dt;
    const on = c.t >= 0;
    c.w += ((on && c.t < 4.3 ? 1 : 0) - c.w) * Math.min(1, dt * 3);
    if (c.w < 0.001) c.w = 0;
    const EYES = 0.6, FULL = 0.86; // how much of the picture is out of the boat floor
    let up = 0;
    if (on) {
      up = EYES * ease(THREE.MathUtils.clamp((c.t - 0.35) / 0.4, 0, 1));
      up += (FULL - EYES) * backOut((c.t - 1.25) / 0.4);
      up *= 1 - ease(THREE.MathUtils.clamp((c.t - 4.3) / 0.4, 0, 1));
      if (c.t > 4.75) { c.t = -1; fadeTitle(0); }
    }
    const seen = on && up > 0.01;
    c.man.visible = seen;
    c.bubble.visible = seen && c.t > 1.5;
    if (!seen) return;
    const yell = c.t > 1.25 && c.t < 4.3;
    const map = c.man.material.map;
    map.repeat.y = Math.min(1, up);
    map.offset.y = 1 - map.repeat.y;
    c.man.scale.set(c.H * 698 / 803, c.H * map.repeat.y, 1);
    c.man.material.rotation = yell ? Math.sin(c.t * 24) * 0.035 * Math.max(0, 1 - (c.t - 1.25) / 1.6) : 0;
    // on the visitor's side of the boat
    c.man.position.copy(zodiac.position).add(tmpB.set(-0.1, -0.05, 0.35));
    const b = THREE.MathUtils.clamp(c.t < 4.3 ? backOut((c.t - 1.5) / 0.35) : 1 - (c.t - 4.3) / 0.15, 0.001, 1.2);
    const bw = c.H * 0.6;
    c.bubble.scale.set(bw * b, bw * b * 226 / 289, 1);
    c.bubble.position.copy(c.man.position);
    c.bubble.position.y += c.H * up + 0.02 + Math.sin(c.t * 5) * 0.03;
  }
  // hides the title for a while; the time starts again at the moment of the hit
  function fadeTitle(ms) {
    clearTimeout(hunt.fade);
    document.body.classList.add("hunting");
    hunt.fade = setTimeout(() => { if (hunt.state === "idle" || hunt.state === "flying") document.body.classList.remove("hunting"); }, ms);
  }
  function hitBoat() {
    // the title stays hidden until the captain is back down (updateCaptain)
    clearTimeout(hunt.fade);
    document.body.classList.add("hunting");
    captain.t = 0;
    hunt.stuck = true;
    zodiac.attach(spear);
    zodiac.userData.hit = 1;
    emitSplash(hunt.boatPoint, 16);
    schools.forEach((sc) => { if (Math.abs(sc.center.y) < 9) sc.scare = 1; });
    document.dispatchEvent(new CustomEvent("ocean:boat"));
  }
  // where the shot meets the buoy (a slightly generous target), or null
  const buoySphere = new THREE.Sphere();
  function buoyTest(ndcX, ndcY) {
    if (buoy.userData.burst >= 0 || progress > 0.5) return null;
    raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
    buoySphere.center.copy(buoy.position);
    buoySphere.radius = BUOY_R * 1.3;
    return raycaster.ray.intersectSphere(buoySphere, V());
  }

  function hitTest(ndcX, ndcY) {
    raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
    const deep = progress > 0.5;
    const hits = raycaster.intersectObjects(spriteMeshes.filter((m) => {
      const f = m.userData.sprite;
      return f.state === "swim" && f.group.visible && (deep ? !!f.zone : !f.zone);
    }), false);
    for (const h of hits) {
      if (h.distance > 32) break;
      const f = h.object.userData.sprite;
      const a = f.type.alpha;
      if (!a || !h.uv) return { f, point: h.point };
      const cx = Math.floor(h.uv.x * (a.w - 1)), cy = Math.floor((1 - h.uv.y) * (a.h - 1));
      const r = 5; // generous aim
      for (let y = Math.max(0, cy - r); y <= Math.min(a.h - 1, cy + r); y++)
        for (let x = Math.max(0, cx - r); x <= Math.min(a.w - 1, cx + r); x++)
          if (a.d[(y * a.w + x) * 4 + 3] > 90) return { f, point: h.point };
    }
    return null;
  }
  Ocean.aim = function (ndcX, ndcY) {
    if (hunt.state !== "idle" || gun.userData.hidden) return false;
    return !!hitTest(ndcX, ndcY) || !!buoyTest(ndcX, ndcY) || !!boatTest(ndcX, ndcY);
  };

  /* =========================================================
     Hunt: fire → hit → reel in → up to the Zodiac → back
     ========================================================= */
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([V(), V()]),
    new THREE.LineBasicMaterial({ color: 0xe8f6fa, transparent: true, opacity: 0.75 })
  );
  line.frustumCulled = false;
  line.visible = false;
  scene.add(line);

  const hunt = {
    state: "idle", t: 0, fish: null, localHit: V(), start: V(), dir: V(),
    camW: 0, camPos: V(), camLook: V(), reelFrom: V(), reelScale: 1,
  };
  Ocean.hunting = () => hunt.state !== "idle";

  Ocean.fire = function (ndcX, ndcY) {
    if (hunt.state !== "idle" || gun.userData.hidden) return false;
    let hit = hitTest(ndcX, ndcY);
    // fish, buoy or boat: the nearest one takes the spear
    const ballAt = buoyTest(ndcX, ndcY), boatAt = boatTest(ndcX, ndcY);
    const far = (p) => (p ? camera.position.distanceTo(p) : Infinity);
    const near = Math.min(far(hit && hit.point), far(ballAt), far(boatAt));
    const onBuoy = !!ballAt && far(ballAt) === near;
    const onBoat = !onBuoy && !!boatAt && far(boatAt) === near;
    if (onBuoy || onBoat) hit = null;
    raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
    aimTarget.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, 30);
    if (hit) aimTarget.copy(hit.point);
    if (onBuoy) aimTarget.copy(buoy.position);
    if (onBoat) aimTarget.copy(boatAt);
    // detach spear into world space
    const wp = V();
    spear.getWorldPosition(wp);
    gun.remove(spear);
    scene.add(spear);
    spear.position.copy(wp);
    spear.scale.setScalar(0.62);
    spear.lookAt(aimTarget);
    spear.rotateY(Math.PI); // the shaft points along -z locally
    hunt.state = "flying";
    hunt.t = 0;
    hunt.start.copy(wp);
    hunt.dir.copy(aimTarget).sub(wp).normalize();
    hunt.fish = hit ? hit.f : null;
    hunt.buoyAt = onBuoy ? wp.distanceTo(aimTarget) - 0.55 : 0; // distance at which the tip reaches the buoy
    hunt.boatAt = onBoat ? Math.max(0.01, wp.distanceTo(aimTarget) - 0.75) : 0;
    hunt.boatPoint = boatAt;
    hunt.stuck = false;
    if (hit) {
      hunt.localHit.copy(hit.point);
      hit.f.group.worldToLocal(hunt.localHit);
    }
    // the title fades so the burst (or the angry captain) can be seen
    if (onBuoy) fadeTitle(4000);
    gun.userData.recoil = 1;
    schools.forEach((s) => { if (Math.abs(s.center.y - camera.position.y) < 9) s.scare = 1; });
    sprites.forEach((s) => { if (s !== hunt.fish && s.group.position.distanceTo(aimTarget) < 6) s.scare = 1.2; });
    return true;
  };

  function reloadSpear() {
    if (spear.parent) spear.parent.remove(spear);
    spear.position.copy(spearHome).add(new THREE.Vector3(0, 0, 1.2));
    spear.rotation.set(0, 0, 0);
    spear.scale.setScalar(1);
    gun.add(spear);
    gun.userData.reload = 1;
    line.visible = false;
  }

  function setState(s) { hunt.state = s; hunt.t = 0; }

  const tmpA = V(), tmpB = V(), tmpQ = new THREE.Quaternion();
  const HOLD = new THREE.Vector3(0.15, -0.3, -2.4);

  function updateHunt(dt, t) {
    if (hunt.state === "idle") return;
    hunt.t += dt;
    const f = hunt.fish;

    // abort if the visitor scrolls away mid-fight
    if (gun.userData.hidden && (hunt.state === "flying" || hunt.state === "struck" || hunt.state === "reel")) {
      if (f) spawn(f, false);
      reloadSpear();
      hunt.fish = null;
      setState(hunt.camW > 0 ? "return" : "idle");
      if (hunt.state === "idle") document.body.classList.remove("hunting");
      return;
    }

    if (hunt.state === "flying") {
      if (f) {
        const target = f.group.localToWorld(tmpA.copy(hunt.localHit));
        const toT = tmpB.copy(target).sub(spear.position);
        const dist = toT.length();
        const step = 34 * dt;
        toT.normalize();
        // spear centre stops 0.55 before the hit point so the tip goes through
        if (dist - 0.55 <= step) {
          spear.position.addScaledVector(toT, dist - 0.55);
          f.state = "struck";
          const sgn = Math.sign(f.flip.scale.x) || 1;
          f.flip.scale.x = sgn;
          f.dir = sgn * (f.type.backward ? -1 : 1);
          if (f.type.fight && f.type.fight.jump && Math.abs(f.group.position.x) > 2) {
            f.dir = -Math.sign(f.group.position.x);
            f.flip.scale.x = f.dir * (f.type.backward ? -1 : 1);
          }
          f.group.attach(spear);
          if (!f.type.ink) {
            addWound(f, hunt.localHit);
            emitBlood(target, 6, 0.15, f.wound.scale.x * 2.2);
          }
          hunt.blood = 0;
          hunt.ink = 0;
          hunt.y0 = f.group.position.y;
          hunt.prevY = f.group.position.y;
          hunt.splashed = 0;
          if (f.type.ink) emitInk(f.group.position, 22, 0.6, 3.6);
          setState("struck");
          document.dispatchEvent(new CustomEvent("ocean:hit"));
          document.body.classList.add("hunting");
        } else {
          spear.position.addScaledVector(toT, step);
          spear.lookAt(target);
          spear.rotateY(Math.PI);
        }
      } else {
        if (!hunt.stuck) {
          const gone = hunt.t * 34;
          spear.position.copy(hunt.start).addScaledVector(hunt.dir, hunt.boatAt ? Math.min(gone, hunt.boatAt) : gone);
          if (hunt.boatAt && gone >= hunt.boatAt) hitBoat();
        }
        if (hunt.buoyAt && hunt.t * 34 >= hunt.buoyAt) { hunt.buoyAt = 0; popBuoy(hunt.dir); }
        if (hunt.t > (hunt.boatAt ? 1.8 : 0.9)) { reloadSpear(); setState("idle"); }
      }
    } else if (hunt.state === "struck") {
      // thrashing on the spear — strong fish bolt away dragging the line
      const fight = f.type.fight;
      const dur = fight ? fight.dur : 0.9;
      const k = Math.max(0, 1 - hunt.t / dur);
      f.wig.value.set(f.baseWig.x * (fight ? 4.5 : 3), f.wig.value.y, f.baseWig.z * 3);
      f.group.rotation.z = Math.sin(t * 28) * 0.18 * k;
      if (fight && fight.jump) {
        // mahi-mahi: run → leap out of the water → run again
        const T = hunt.t, P1 = 1.0, P2 = 2.4;
        const pos = f.group.position;
        let run = fight.run;
        if (T < P1) {
          const a = T / P1;
          pos.y = hunt.y0 + (-0.25 - hunt.y0) * a * a; // accelerate up toward the surface
        } else if (T < P2) {
          const sj = (T - P1) / (P2 - P1);
          pos.y = -0.25 + 4 * 2.3 * sj * (1 - sj); // parabola above the water
          run *= 0.75;
          if (hunt.splashed === 0) { hunt.splashed = 1; emitSplash(pos, 40); }
        } else {
          if (hunt.splashed === 1) { hunt.splashed = 2; emitSplash(pos, 50); }
          const a = Math.min(1, (T - P2) / 0.8);
          pos.y = -0.25 + (hunt.y0 - 0.6 + 0.25) * (1 - Math.pow(1 - a, 2));
          run *= 1 - Math.max(0, (T - P2 - 0.6) / (dur - P2)) * 0.6;
        }
        pos.x += f.dir * run * dt;
        pos.z += (-7 - pos.z) * Math.min(1, dt * 1.6); // comes closer for the show
        // stay in view: turn around at the edges of the screen
        if (Math.abs(pos.x) > 8.5 && Math.sign(pos.x) === f.dir) {
          f.dir = -f.dir;
          f.flip.scale.x = f.dir * (f.type.backward ? -1 : 1);
        }
        const vy = (pos.y - hunt.prevY) / Math.max(dt, 1e-3);
        hunt.prevY = pos.y;
        f.group.rotation.z = Math.atan2(vy, run) * f.dir * 0.8 + Math.sin(t * 30) * 0.06;
        // from below the surface we lose sight of it while it is in the air
        f.group.visible = pos.y < -0.2;
        gun.userData.crank = 0.6 + Math.sin(t * 45) * 0.4;
      } else if (fight) {
        const run = fight.run * (0.3 + 0.7 * k);
        f.group.position.x = THREE.MathUtils.clamp(f.group.position.x + f.dir * run * dt, -17, 17);
        f.group.position.z -= run * 0.2 * dt;
        f.group.position.y += Math.sin(t * 5 + 1) * dt * 1.4;
        gun.userData.crank = 0.6 + Math.sin(t * 45) * 0.4;
      } else {
        f.group.position.x += Math.sin(t * 17) * 0.02;
      }
      if (f.type.ink && (hunt.ink += dt) > 0.12) { hunt.ink = 0; emitInk(f.group.position, 3, 0.25, 2.0); }
      if (f.wound && (hunt.blood += dt) > 0.32 && f.group.visible) { hunt.blood = 0; seepBlood(f.wound.getWorldPosition(tmpB), f.wound.scale.x * 2.4); }
      if (hunt.t > dur) {
        f.group.visible = true;
        gun.userData.crank = 0;
        hunt.reelFrom.copy(f.group.position);
        hunt.reelScale = Math.min(1, 1.35 / f.type.len);
        hunt.fromQ = f.group.quaternion.clone();
        setState("reel");
      }
    } else if (hunt.state === "reel") {
      const dur = f.type.fight ? 3.0 : 2.4;
      const p = ease(Math.min(1, hunt.t / dur));
      if (f.type.ink && p < 0.75 && (hunt.ink += dt) > 0.1) { hunt.ink = 0; emitInk(f.group.position, 2, 0.15, 1.3 - p); }
      if (f.wound && p < 0.7 && (hunt.blood += dt) > 0.4) { hunt.blood = 0; seepBlood(f.wound.getWorldPosition(tmpB), f.wound.scale.x * 2.2 * (1 - p)); }
      camera.localToWorld(tmpA.copy(HOLD));
      f.group.position.lerpVectors(hunt.reelFrom, tmpA, p);
      f.group.quaternion.copy(hunt.fromQ).slerp(camera.quaternion, p);
      f.group.rotateZ(Math.sin(t * 22) * (f.type.fight ? 0.32 : 0.2) * (1 - p * 0.8));
      f.group.scale.setScalar(1 + (hunt.reelScale - 1) * p);
      f.wig.value.x = f.baseWig.x * (3 - p);
      gun.userData.crank = Math.sin(t * 30) * 0.5 + 0.5; // reel vibration
      if (hunt.t >= dur) {
        gun.userData.crank = 0;
        // head for the Zodiac
        hunt.camPos.copy(zodiac.position).add(tmpB.set(-2.6, -1.5, 6.2));
        hunt.camLook.copy(zodiac.position).add(tmpB.set(0, -0.1, 0));
        hunt.fromDeep = camera.position.y < -15;
        setState("lift");
      }
    } else if (hunt.state === "lift") {
      const dur = hunt.fromDeep ? 4.2 : 2.6;
      hunt.camW = ease(Math.min(1, hunt.t / dur));
      if (hunt.t >= dur) {
        hunt.dropFrom = f.group.position.clone();
        setState("release");
        const kg = (f.type.kg[0] + Math.random() * (f.type.kg[1] - f.type.kg[0])).toFixed(1);
        document.dispatchEvent(new CustomEvent("ocean:catch", { detail: { id: f.type.id, fr: f.type.fr, en: f.type.en, kg, img: IMAGES[f.type.id], vibrate: !!f.type.vibrate } }));
      }
    } else if (hunt.state === "release") {
      // the catch goes up into the boat and disappears
      const dur = 0.8;
      const p = ease(Math.min(1, hunt.t / dur));
      f.group.position.lerpVectors(hunt.dropFrom, tmpA.copy(zodiac.position).add(tmpB.set(0, 0.6, 0)), p);
      f.group.scale.setScalar(hunt.reelScale * (1 - p));
      f.group.rotateZ(dt * 4);
      if (hunt.t >= dur) {
        reloadSpear();
        f.group.visible = false;
        f.flip.position.set(0, 0, 0);
        f.flip.rotation.z = 0;
        f.state = "gone";
        setTimeout(() => spawn(f, false), 3500);
        hunt.fish = null;
        setState("return");
      }
    } else if (hunt.state === "return") {
      const dur = hunt.fromDeep ? 3.8 : 2.2;
      hunt.camW = 1 - ease(Math.min(1, hunt.t / dur));
      if (hunt.t >= dur) { hunt.camW = 0; setState("idle"); document.body.classList.remove("hunting"); }
    }

    // a bonito keeps a small shiver from the moment it is speared until it drops in the boat
    if (f && f.type.vibrate && (hunt.state === "struck" || hunt.state === "reel" || hunt.state === "lift" || hunt.state === "release")) {
      const L = f.type.len;
      f.flip.position.set(Math.sin(t * 70) * 0.008 * L, Math.sin(t * 89 + 1.3) * 0.006 * L, 0);
      f.flip.rotation.z = Math.sin(t * 63) * 0.015;
      f.wig.value.x = f.baseWig.x * 2.5;
      f.wig.value.z = f.baseWig.z * 1.2;
    }

    // while held, the fish stays in front of the diver
    if (f && hunt.state === "lift") {
      camera.localToWorld(tmpA.copy(HOLD));
      f.group.position.copy(tmpA);
      f.group.quaternion.copy(camera.quaternion);
      f.group.rotateZ(Math.sin(t * 6) * 0.05);
    }

    // line from the muzzle to the back of the spear
    if (spear.parent !== gun) {
      const pos = line.geometry.attributes.position;
      gun.localToWorld(tmpA.set(0, 0.1, -2.3));
      spear.localToWorld(tmpB.set(0, 0, 1.45));
      pos.setXYZ(0, tmpA.x, tmpA.y, tmpA.z);
      pos.setXYZ(1, tmpB.x, tmpB.y, tmpB.z);
      pos.needsUpdate = true;
      line.visible = true;
    }
  }

  /* =========================================================
     Interaction: scroll / pointer / resize
     ========================================================= */
  let targetProgress = 0, progress = 0;
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };

  function readScroll() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    targetProgress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
  }
  window.addEventListener("scroll", readScroll, { passive: true });
  window.addEventListener("pointermove", (e) => {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
  }, { passive: true });
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    readScroll();
  });
  readScroll();

  /* =========================================================
     Render loop
     ========================================================= */
  const clock = new THREE.Clock();
  const lookAt = new THREE.Vector3();
  let visible = true;
  document.addEventListener("visibilitychange", () => { visible = !document.hidden; if (visible) clock.getDelta(); });

  function tick() {
    requestAnimationFrame(tick);
    if (!visible) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = (uTime.value += dt * (reduceMotion ? 0.3 : 1));

    progress += (targetProgress - progress) * Math.min(1, dt * 3.2);
    Ocean.progress = progress;

    // camera dive path
    mouse.sx += (mouse.x - mouse.sx) * dt * 2.5;
    mouse.sy += (mouse.y - mouse.sy) * dt * 2.5;
    const camY = CAM_TOP + (CAM_BOTTOM - CAM_TOP) * progress;
    camera.position.set(
      Math.sin(progress * Math.PI * 2) * 2.2 + mouse.sx * 0.6,
      camY + Math.sin(t * 0.6) * 0.08 + mouse.sy * 0.3,
      6 - progress * 3
    );
    const lookUp = progress < 0.08 ? 1.6 * (1 - progress / 0.08) : 0;
    const lookDown = THREE.MathUtils.smoothstep(progress, 0.88, 1) * 3.2; // look at the sea floor at the end
    lookAt.set(mouse.sx * 3, camY + lookUp + mouse.sy * 1.5 - progress * 1.2 - lookDown, -10);
    if (hunt.camW > 0) {
      camera.position.lerp(hunt.camPos, hunt.camW);
      lookAt.lerp(hunt.camLook, hunt.camW);
    }
    // swim closer to the boat to see the captain
    updateCaptain(dt);
    if (captain.w > 0 && !reduceMotion) {
      const w = ease(captain.w) * 0.85;
      camera.position.lerp(tmpA.copy(zodiac.position).add(tmpB.set(-0.6, -1.25, isMobile ? 7.6 : 6)), w);
      lookAt.lerp(tmpA.copy(zodiac.position).add(tmpB.set(-0.3, 1, 0)), w);
    }
    camera.lookAt(lookAt);
    camera.rotation.z += Math.sin(t * 0.4) * 0.008;

    // water colour gets darker with depth
    const k = Math.pow(THREE.MathUtils.clamp((camera.position.y - CAM_TOP) / (CAM_BOTTOM - CAM_TOP), 0, 1), 0.85);
    waterColor.copy(shallow).lerp(deep, k);
    scene.fog.density = 0.045 + k * 0.03;
    scene.fog.color.copy(waterColor); // FogExp2 keeps its own copy of the colour
    hemi.intensity = 0.9 - k * 0.55;
    fogUniforms.uFogDensity.value = scene.fog.density;
    sun.intensity = 1.3 - k * 0.9;

    // rays sway
    rays.forEach((r) => {
      r.lookAt(camera.position.x, r.position.y, camera.position.z);
      r.rotateZ(r.userData.base + Math.sin(t * r.userData.sp + r.userData.ph) * 0.06);
    });

    // zodiac bob
    zodiac.position.y = SURFACE_Y - 0.05 + Math.sin(t * 1.1) * 0.08;
    zodiac.rotation.z = Math.sin(t * 0.9) * 0.04;
    zodiac.rotation.x = Math.cos(t * 0.7) * 0.03;
    const hitK = (zodiac.userData.hit = Math.max(0, (zodiac.userData.hit || 0) - dt * 0.8));
    if (hitK) {
      zodiac.rotation.z += Math.sin(t * 15) * 0.16 * hitK * hitK;
      zodiac.position.y += Math.abs(Math.sin(t * 9)) * 0.16 * hitK * hitK;
    }
    zodiac.userData.prop.rotation.x += dt * 2.5;
    buoy.position.y = SURFACE_Y - 0.15 + Math.sin(t * 1.3 + 1) * 0.1;

    updateSchools(dt * (reduceMotion ? 0.3 : 1), t);
    updateSprites(dt, t);

    // speargun: aim at the mouse, hide when leaving the hero
    const hide = hunt.state === "idle" || hunt.state === "flying" ? Math.min(1, progress / 0.06, (1 - progress) / 0.06) : 0;
    gun.userData.hidden = hide > 0.9;
    gun.visible = hide < 1;
    gun.userData.recoil = Math.max(0, (gun.userData.recoil || 0) - dt * 4);
    gun.userData.reload = Math.max(0, (gun.userData.reload || 0) - dt * 2);
    gun.position.set(0.55 + mouse.sx * 0.06, -0.55 - hide * 0.8 + Math.sin(t * 1.2) * 0.012, -0.6 + gun.userData.recoil * 0.12);
    gun.rotation.set(0.04 + mouse.sy * 0.25 + gun.userData.recoil * 0.15, 0.12 - mouse.sx * 0.35, Math.sin(t * 0.8) * 0.02);
    if (spear.parent === gun) spear.position.z = spearHome.z + gun.userData.reload * 1.2;
    gun.children.forEach((c) => { if (c.userData.band) c.visible = spear.parent === gun; });
    if (gun.userData.crank) gun.position.y += gun.userData.crank * 0.012;

    updateHunt(dt, t);
    updateInk(dt);
    updateSplash(dt);
    updateBuoy(dt);
    updateDiver(dt, t);

    // dive torch: comes out in the dark, aims with the mouse
    const dark = THREE.MathUtils.clamp((-camera.position.y - 18) / 9, 0, 1);
    torch.visible = dark > 0.01;
    torch.position.set(-0.44 + mouse.sx * 0.04, -0.62 + dark * 0.36 + Math.sin(t * 1.1 + 1) * 0.008, -0.72);
    torch.rotation.set(0.05 + mouse.sy * 0.3, 0.22 - mouse.sx * 0.42, 0.15);
    torchU.uTorchI.value = dark;
    torch.userData.spot.intensity = dark * 5.0;
    torch.getWorldPosition(torchU.uTorchPos.value);
    torch.getWorldQuaternion(torchQ);
    torchU.uTorchDir.value.set(0, 0, -1).applyQuaternion(torchQ);

    renderer.render(scene, camera);

    if (!Ocean.ready) {
      Ocean.ready = true;
      document.dispatchEvent(new Event("ocean:ready"));
    }
  }
  tick();
})();
