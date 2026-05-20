/* =================================================================
   Cosmos background — WebGPU compute-shader starfield
   Skill reference: github.com/dgreenheck/webgpu-sample
   ----------------------------------------------------------------
   • Uses a WGSL compute shader to advance ~6,000 stars per frame
     (parallax drift, twinkle, slow rotation) on the GPU.
   • Reads positions back via a storage buffer that a fragment
     pass renders as additive points.
   • If WebGPU is unavailable we gracefully fall back to a Canvas2D
     starfield (visually similar, slightly cheaper).
   ================================================================= */

const STAR_COUNT = 6000;

/* ---------- Canvas2D fallback ---------- */
function startCanvas2D(canvas) {
  const ctx = canvas.getContext('2d', { alpha: true });
  let w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
  const stars = [];
  const palette = ['#7AA2FF', '#B794FF', '#8BFFB4', '#FFFFFF', '#FFD27A'];

  function resize() {
    w = canvas.width = Math.floor(window.innerWidth * dpr);
    h = canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
  }
  function init() {
    stars.length = 0;
    for (let i = 0; i < STAR_COUNT; i++) {
      stars.push({
        x: Math.random() * w,
        y: Math.random() * h,
        z: Math.random() * 0.9 + 0.1,
        r: Math.random() * 1.2 + 0.2,
        c: palette[(Math.random() * palette.length) | 0],
        s: Math.random() * Math.PI * 2,         // twinkle phase
        v: 0.4 + Math.random() * 0.8,           // twinkle speed
      });
    }
  }
  resize(); init();
  window.addEventListener('resize', () => { resize(); init(); });

  let mx = 0, my = 0;
  window.addEventListener('mousemove', (e) => {
    mx = (e.clientX / window.innerWidth - 0.5);
    my = (e.clientY / window.innerHeight - 0.5);
  }, { passive: true });

  let scrollY = 0;
  window.addEventListener('scroll', () => { scrollY = window.scrollY; }, { passive: true });

  let t0 = performance.now();
  function frame(t) {
    const dt = (t - t0) / 1000; t0 = t;
    ctx.clearRect(0, 0, w, h);

    // Soft nebula wash (drawn on top of CSS gradients — keeps fidelity cheap)
    const g = ctx.createRadialGradient(w * 0.2, h * 0.1, 0, w * 0.2, h * 0.1, w * 0.6);
    g.addColorStop(0, 'rgba(122,162,255,0.06)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

    const parX = mx * 30 * dpr;
    const parY = my * 30 * dpr + (scrollY * 0.05 * dpr);

    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      s.s += dt * s.v;
      const tw = 0.55 + Math.sin(s.s) * 0.45;
      const px = (s.x + parX * s.z) % w;
      const py = (s.y + parY * s.z) % h;
      ctx.globalAlpha = tw * (0.4 + s.z * 0.6);
      ctx.fillStyle = s.c;
      ctx.beginPath();
      ctx.arc(px < 0 ? px + w : px, py < 0 ? py + h : py, s.r * dpr * (0.7 + s.z * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/* ---------- WebGPU path ---------- */
async function startWebGPU(canvas) {
  if (!navigator.gpu) return false;
  let adapter, device;
  try {
    adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return false;
    device = await adapter.requestDevice();
  } catch { return false; }

  const ctx = canvas.getContext('webgpu');
  if (!ctx) return false;
  const format = navigator.gpu.getPreferredCanvasFormat();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  function configure() {
    canvas.width  = Math.floor(window.innerWidth  * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width  = window.innerWidth  + 'px';
    canvas.style.height = window.innerHeight + 'px';
    ctx.configure({ device, format, alphaMode: 'premultiplied' });
  }
  configure();
  window.addEventListener('resize', configure);

  // Star data: position(xy), velocity-phase(zw)
  const stars = new Float32Array(STAR_COUNT * 4);
  for (let i = 0; i < STAR_COUNT; i++) {
    stars[i*4+0] = Math.random() * 2 - 1;       // x in NDC
    stars[i*4+1] = Math.random() * 2 - 1;       // y in NDC
    stars[i*4+2] = Math.random() * 0.9 + 0.1;   // depth
    stars[i*4+3] = Math.random() * 6.283;       // phase
  }
  const starBuf = device.createBuffer({
    size: stars.byteLength,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(starBuf, 0, stars);

  // Uniforms: time, mouseX, mouseY, scroll, aspect
  const uniformBuf = device.createBuffer({
    size: 32,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });

  /* ---------- Compute shader (advances stars / twinkle) ---------- */
  const compute = device.createShaderModule({ code: /* wgsl */ `
    struct Star { p: vec4f };
    struct U {
      t: f32, mx: f32, my: f32, scroll: f32,
      aspect: f32, _pad0: f32, _pad1: f32, _pad2: f32,
    };
    @group(0) @binding(0) var<storage, read_write> stars: array<Star>;
    @group(0) @binding(1) var<uniform> u: U;

    @compute @workgroup_size(64)
    fn main(@builtin(global_invocation_id) gid: vec3u) {
      let i = gid.x;
      if (i >= arrayLength(&stars)) { return; }
      var s = stars[i].p;

      // Slow parallax drift + gentle rotation around z
      let depth = s.z;
      let phase = s.w + u.t * (0.4 + depth * 0.6);
      let drift = vec2f(sin(phase) * 0.0004, cos(phase * 0.7) * 0.0003) * depth;

      s.x = s.x + drift.x;
      s.y = s.y + drift.y;

      // Wrap to [-1, 1]
      if (s.x >  1.05) { s.x = -1.05; }
      if (s.x < -1.05) { s.x =  1.05; }
      if (s.y >  1.05) { s.y = -1.05; }
      if (s.y < -1.05) { s.y =  1.05; }

      s.w = phase;
      stars[i].p = s;
    }
  ` });

  /* ---------- Render shaders (point sprites with twinkle) ---------- */
  const render = device.createShaderModule({ code: /* wgsl */ `
    struct U {
      t: f32, mx: f32, my: f32, scroll: f32,
      aspect: f32, _pad0: f32, _pad1: f32, _pad2: f32,
    };
    @group(0) @binding(0) var<uniform> u: U;

    struct VSOut {
      @builtin(position) pos : vec4f,
      @location(0) col : vec4f,
      @location(1) uv  : vec2f,
    };

    // 6 verts per star (two triangles forming a quad)
    @vertex
    fn vs(@builtin(vertex_index) vi: u32,
          @location(0) star: vec4f) -> VSOut {
      let quad = array<vec2f, 6>(
        vec2f(-1.0, -1.0), vec2f( 1.0, -1.0), vec2f(-1.0,  1.0),
        vec2f(-1.0,  1.0), vec2f( 1.0, -1.0), vec2f( 1.0,  1.0)
      );
      let q = quad[vi];

      let depth = star.z;
      let parX  = u.mx * 0.08 * depth;
      let parY  = (u.my * 0.08 + u.scroll * 0.0003) * depth;

      // size in NDC — larger for closer stars
      let size = (0.0010 + depth * 0.0030);

      var p = vec2f(star.x + parX, star.y + parY);
      p = p + q * vec2f(size / u.aspect, size);

      // Twinkle alpha
      let tw = 0.55 + 0.45 * sin(star.w * 1.6 + u.t * 1.3);
      let alpha = tw * (0.3 + depth * 0.7);

      // Color depends on depth/phase
      let palette = array<vec3f, 5>(
        vec3f(0.478, 0.635, 1.000),  // photon
        vec3f(0.717, 0.580, 1.000),  // plasma
        vec3f(0.545, 1.000, 0.705),  // aurora
        vec3f(1.000, 0.823, 0.478),  // solar
        vec3f(1.000, 1.000, 1.000)
      );
      let idx = u32(abs(star.w) * 7.0) % 5u;
      let base = palette[idx];

      var out: VSOut;
      out.pos = vec4f(p, 0.0, 1.0);
      out.col = vec4f(base, alpha);
      out.uv  = q;
      return out;
    }

    @fragment
    fn fs(in: VSOut) -> @location(0) vec4f {
      let d = length(in.uv);
      let core = smoothstep(1.0, 0.0, d);
      let halo = smoothstep(1.4, 0.0, d) * 0.4;
      let a = (core + halo) * in.col.a;
      return vec4f(in.col.rgb * (core + halo * 0.6), a);
    }
  ` });

  const computeBGL = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
    ],
  });
  const renderBGL = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } },
    ],
  });

  const computePipeline = device.createComputePipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [computeBGL] }),
    compute: { module: compute, entryPoint: 'main' },
  });

  const renderPipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [renderBGL] }),
    vertex: {
      module: render, entryPoint: 'vs',
      buffers: [{
        arrayStride: 16,
        stepMode: 'instance',
        attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }],
      }],
    },
    fragment: {
      module: render, entryPoint: 'fs',
      targets: [{
        format,
        blend: {
          color: { srcFactor: 'src-alpha', dstFactor: 'one', operation: 'add' },
          alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
        },
      }],
    },
    primitive: { topology: 'triangle-list' },
  });

  const computeBindGroup = device.createBindGroup({
    layout: computeBGL,
    entries: [
      { binding: 0, resource: { buffer: starBuf } },
      { binding: 1, resource: { buffer: uniformBuf } },
    ],
  });
  const renderBindGroup = device.createBindGroup({
    layout: renderBGL,
    entries: [
      { binding: 0, resource: { buffer: uniformBuf } },
    ],
  });

  // Interaction
  let mx = 0, my = 0, scroll = 0;
  window.addEventListener('mousemove', (e) => {
    mx = (e.clientX / window.innerWidth)  * 2 - 1;
    my = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });
  window.addEventListener('scroll', () => { scroll = window.scrollY; }, { passive: true });

  // Frame loop
  const t0 = performance.now();
  const uniformData = new Float32Array(8);

  function frame() {
    const t = (performance.now() - t0) / 1000;
    const aspect = canvas.width / canvas.height;
    uniformData[0] = t;
    uniformData[1] = mx;
    uniformData[2] = my;
    uniformData[3] = scroll;
    uniformData[4] = aspect;
    device.queue.writeBuffer(uniformBuf, 0, uniformData);

    const enc = device.createCommandEncoder();

    // Compute: advance stars
    const cpass = enc.beginComputePass();
    cpass.setPipeline(computePipeline);
    cpass.setBindGroup(0, computeBindGroup);
    cpass.dispatchWorkgroups(Math.ceil(STAR_COUNT / 64));
    cpass.end();

    // Render: draw stars
    const view = ctx.getCurrentTexture().createView();
    const rpass = enc.beginRenderPass({
      colorAttachments: [{
        view, loadOp: 'clear', storeOp: 'store',
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
      }],
    });
    rpass.setPipeline(renderPipeline);
    rpass.setBindGroup(0, renderBindGroup);
    rpass.setVertexBuffer(0, starBuf);
    rpass.draw(6, STAR_COUNT, 0, 0);
    rpass.end();

    device.queue.submit([enc.finish()]);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return true;
}

/* ---------- Bootstrap ---------- */
export async function initCosmos(canvas) {
  // Try WebGPU first; fall back to Canvas2D on any failure.
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return startCanvas2D(canvas); // canvas2d still draws static stars; cheap enough
  }
  try {
    const ok = await startWebGPU(canvas);
    if (!ok) startCanvas2D(canvas);
  } catch (e) {
    console.info('[cosmos] WebGPU unavailable, falling back to Canvas2D:', e?.message || e);
    startCanvas2D(canvas);
  }
}
