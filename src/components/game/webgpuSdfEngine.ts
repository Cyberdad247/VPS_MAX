import {
  GLSL_SDF_FRAGMENT_SOURCE,
  GLSL_SDF_VERTEX_SOURCE,
  WGSL_SDF_SCENE_SOURCE
} from './sdfShaders';

export type GpuBackendKind = 'webgpu' | 'webgl2' | 'canvas2d';

export interface SdfRendererHandle {
  backend: GpuBackendKind;
  isSoftwareGl: boolean;
  render: (uniforms: Float32Array) => void;
  waitForGpu: () => Promise<void>;
  dispose: () => void;
}

// Type-safe minimal WebGPU interfaces so TypeScript compiles without @webgpu/types
interface MinimalGpuDevice {
  createShaderModule: (desc: { code: string }) => unknown;
  createRenderPipeline: (desc: unknown) => { getBindGroupLayout: (idx: number) => unknown };
  createBuffer: (desc: { size: number; usage: number }) => { destroy?: () => void };
  createBindGroup: (desc: unknown) => unknown;
  createCommandEncoder: () => {
    beginRenderPass: (desc: unknown) => {
      setPipeline: (p: unknown) => void;
      setBindGroup: (idx: number, bg: unknown) => void;
      draw: (count: number) => void;
      end: () => void;
    };
    finish: () => unknown;
  };
  queue: {
    writeBuffer: (buf: unknown, offset: number, data: Float32Array) => void;
    submit: (cmds: unknown[]) => void;
    onSubmittedWorkDone: () => Promise<void>;
  };
  destroy?: () => void;
}

interface MinimalGpuContext {
  configure: (cfg: { device: MinimalGpuDevice; format: string; alphaMode: string }) => void;
  getCurrentTexture: () => { createView: () => unknown };
}

interface MinimalNavigatorGpu {
  requestAdapter: () => Promise<{ requestDevice: () => Promise<MinimalGpuDevice> } | null>;
  getPreferredCanvasFormat: () => string;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

async function tryInitWebGpu(canvas: HTMLCanvasElement): Promise<SdfRendererHandle | null> {
  const navGpu = (navigator as unknown as { gpu?: MinimalNavigatorGpu }).gpu;
  if (!navGpu) return null;

  try {
    const adapter = await navGpu.requestAdapter();
    if (!adapter) return null;
    const device = await adapter.requestDevice();
    const ctx = canvas.getContext('webgpu') as unknown as MinimalGpuContext | null;
    if (!ctx) return null;

    const format = navGpu.getPreferredCanvasFormat();
    ctx.configure({ device, format, alphaMode: 'opaque' });

    let wgslCode = WGSL_SDF_SCENE_SOURCE;
    try {
      const resp = await fetch('/shaders/scene.wgsl');
      if (resp.ok) {
        const fetched = await resp.text();
        if (fetched.includes('fn fs_main')) wgslCode = fetched;
      }
    } catch {
      // Embedded WGSL source is identical zero-404 fallback
    }

    const module = device.createShaderModule({ code: wgslCode });
    const pipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'vs_main' },
      fragment: { module, entryPoint: 'fs_main', targets: [{ format }] },
      primitive: { topology: 'triangle-list' }
    });

    // GPUBufferUsage.UNIFORM (0x40) | GPUBufferUsage.COPY_DST (0x08) = 0x48
    const uniformBuf = device.createBuffer({
      size: 256,
      usage: 0x40 | 0x08
    });

    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: uniformBuf } }]
    });

    return {
      backend: 'webgpu',
      isSoftwareGl: false,
      render: (uniforms: Float32Array) => {
        device.queue.writeBuffer(uniformBuf, 0, uniforms);
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: ctx.getCurrentTexture().createView(),
              clearValue: { r: 0.014, g: 0.028, b: 0.042, a: 1 },
              loadOp: 'clear',
              storeOp: 'store'
            }
          ]
        });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindGroup);
        pass.draw(3);
        pass.end();
        device.queue.submit([encoder.finish()]);
      },
      waitForGpu: () => device.queue.onSubmittedWorkDone(),
      dispose: () => {
        uniformBuf.destroy?.();
        device.destroy?.();
      }
    };
  } catch (err) {
    console.warn('[WebGPU SDF] Falling back to WebGL2 GLSL:', err);
    return null;
  }
}

function tryInitWebGl2(canvas: HTMLCanvasElement, isSoftwareGl: boolean): SdfRendererHandle | null {
  const gl = canvas.getContext('webgl2', {
    antialias: !isSoftwareGl,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance'
  });
  if (!gl) return null;

  const compile = (type: number, src: string): WebGLShader | null => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('[WebGL2 SDF] Shader compile error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };

  const vs = compile(gl.VERTEX_SHADER, GLSL_SDF_VERTEX_SOURCE);
  const fs = compile(gl.FRAGMENT_SHADER, GLSL_SDF_FRAGMENT_SOURCE);
  if (!vs || !fs) return null;

  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error('[WebGL2 SDF] Program link error:', gl.getProgramInfoLog(prog));
    return null;
  }

  const vao = gl.createVertexArray();
  const uDataLoc = gl.getUniformLocation(prog, 'u_data');

  return {
    backend: 'webgl2',
    isSoftwareGl,
    render: (uniforms: Float32Array) => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.uniform4fv(uDataLoc, uniforms);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    waitForGpu: () =>
      new Promise<void>((resolve) => {
        if (!isSoftwareGl) {
          gl.flush();
          resolve();
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        if (!sync) {
          resolve();
          return;
        }
        const poll = () => {
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            resolve();
          }
        };
        window.setTimeout(poll, 5);
      }),
    dispose: () => {
      gl.deleteVertexArray(vao);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    }
  };
}

function initCanvas2dFallback(canvas: HTMLCanvasElement): SdfRendererHandle {
  const ctx = canvas.getContext('2d');
  return {
    backend: 'canvas2d',
    isSoftwareGl: true,
    render: (u: Float32Array) => {
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      const t = u[0];
      const r = Math.round(u[8] * 255);
      const g = Math.round(u[9] * 255);
      const b = Math.round(u[10] * 255);

      ctx.fillStyle = '#04090d';
      ctx.fillRect(0, 0, w, h);

      // Stylized procedural ring fallback if neither WebGPU nor WebGL2 is available
      const cx = w * 0.5;
      const cy = h * 0.5;
      const radius = Math.min(w, h) * (0.22 + 0.03 * u[7]);
      ctx.strokeStyle = `rgba(${r},${g},${b},0.85)`;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius, radius * 0.55, Math.sin(t * 0.6) * 0.4, 0, Math.PI * 2);
      ctx.stroke();

      // Entities
      for (let i = 0; i < 6; i++) {
        const base = 24 + i * 4;
        const ew = u[base + 3];
        if (Math.abs(ew) < 0.01) continue;
        const ez = Math.max(0.5, u[base + 2] - u[6]);
        const sx = cx + (u[base] / ez) * w * 0.45;
        const sy = cy - (u[base + 1] / ez) * h * 0.45;
        const sr = Math.max(6, (Math.abs(ew) / ez) * 260);
        ctx.fillStyle = ew > 0 ? '#f43f5e' : '#34d399';
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    waitForGpu: async () => undefined,
    dispose: () => undefined
  };
}

export async function createSdfRenderer(canvas: HTMLCanvasElement): Promise<SdfRendererHandle> {
  const isSoftwareGl = detectSoftwareWebGL();
  const webgpu = await tryInitWebGpu(canvas);
  if (webgpu) return webgpu;

  const webgl2 = tryInitWebGl2(canvas, isSoftwareGl);
  if (webgl2) return webgl2;

  return initCanvas2dFallback(canvas);
}
