import { STRIDE, type Bounds, type MeshBuilder } from './mesh';
export type GL = WebGL2RenderingContext;

export class Program {
  p: WebGLProgram; private loc = new Map<string, WebGLUniformLocation | null>();
  constructor(private gl: GL, vs: string, fs: string) {
    const sh = (t: number, s: string) => {
      const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(o));
      return o;
    };
    this.p = gl.createProgram()!;
    gl.attachShader(this.p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(this.p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(this.p);
    if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(this.p));
  }
  use() { this.gl.useProgram(this.p); return this; }
  u(n: string) { let l = this.loc.get(n); if (l === undefined) { l = this.gl.getUniformLocation(this.p, n); this.loc.set(n, l); } return l; }
  f(n: string, ...v: number[]) { const g = this.gl, l = this.u(n); if (v.length === 1) g.uniform1f(l, v[0]); else if (v.length === 2) g.uniform2f(l, v[0], v[1]); else if (v.length === 3) g.uniform3f(l, v[0], v[1], v[2]); else g.uniform4f(l, v[0], v[1], v[2], v[3]); return this; }
  v3(n: string, v: readonly number[]) { this.gl.uniform3f(this.u(n), v[0], v[1], v[2]); return this; }
  i(n: string, v: number) { this.gl.uniform1i(this.u(n), v); return this; }
  m(n: string, v: Float32Array) { this.gl.uniformMatrix4fv(this.u(n), false, v); return this; }
}

export class Mesh {
  vao: WebGLVertexArrayObject; vbo: WebGLBuffer; count = 0;
  bounds: Bounds = { x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0 };
  constructor(private gl: GL, b?: MeshBuilder | { data(): Uint8Array; n: number; bounds: Bounds }, private dynamic = false) {
    this.vao = gl.createVertexArray()!; this.vbo = gl.createBuffer()!;
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, STRIDE, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, STRIDE, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, STRIDE, 24);
    gl.enableVertexAttribArray(4); gl.vertexAttribIPointer(4, 4, gl.UNSIGNED_BYTE, STRIDE, 28);
    gl.bindVertexArray(null);
    if (b) this.set(b);
  }
  set(b: { data(): Uint8Array; n: number; bounds: Bounds }) {
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, b.data(), this.dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    this.count = b.n; this.bounds = b.bounds;
  }
  draw() { if (!this.count) return 0; this.gl.bindVertexArray(this.vao); this.gl.drawArrays(this.gl.TRIANGLES, 0, this.count); return this.count; }
}
