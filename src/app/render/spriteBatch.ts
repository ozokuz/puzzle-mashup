import type { Color } from "../assets/assets";

/** A picture in the atlas, as texture coordinates. */
interface Sprite {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

type Paint = (context: CanvasRenderingContext2D) => void;

const ATLAS_SIZE = 2048;
const PADDING = 4;
const FLOATS = 13;

const VERTEX = `#version 300 es
layout(location=0) in vec4 box;
layout(location=1) in vec4 uv;
layout(location=2) in vec4 color;
layout(location=3) in float white;
uniform vec2 screen;
out vec2 texturePoint;
out vec4 tint;
out float whiteness;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 point = (box.xy + corner * box.zw) / screen;
  gl_Position = vec4(point.x * 2.0 - 1.0, 1.0 - point.y * 2.0, 0.0, 1.0);
  texturePoint = mix(uv.xy, uv.zw, corner);
  tint = vec4(color.rgb * color.a, color.a);
  whiteness = white;
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
uniform sampler2D atlas;
in vec2 texturePoint;
in vec4 tint;
in float whiteness;
out vec4 pixel;
void main() {
  pixel = texture(atlas, texturePoint);
  // Colors are multiplied by their alpha already, so white is as much as the alpha.
  pixel.rgb = mix(pixel.rgb, vec3(pixel.a), whiteness);
  pixel *= tint;
}`;

/**
 * Draws any number of tinted pictures in one instanced call. Pictures are painted once with canvas
 * 2D into a shared atlas, the first time their key is used.
 */
export class SpriteBatch {
  private readonly gl: WebGL2RenderingContext;
  private readonly atlas = document.createElement("canvas");
  private readonly painter: CanvasRenderingContext2D;
  private readonly sprites = new Map<string, Sprite>();
  private shelf = { x: 0, y: 0, height: 0 };
  private atlasChanged = true;
  private data = new Float32Array(4096 * FLOATS);
  private count = 0;
  /** From what is asked for to the screen. */
  private view = { x: 0, y: 0, scale: 1 };
  private screenUniform: WebGLUniformLocation | null = null;
  private white!: Sprite;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
    if (!gl) throw new Error("This computer can't draw the game: WebGL 2 is unavailable");
    this.gl = gl;
    this.atlas.width = this.atlas.height = ATLAS_SIZE;
    this.painter = this.atlas.getContext("2d")!;
    this.forget();
    canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => this.setUp());
    this.setUp();
  }

  /** Forgets every painted picture, so that each is painted anew when it is next used. Not between `begin` and `end`. */
  forget(): void {
    this.sprites.clear();
    this.shelf = { x: 0, y: 0, height: 0 };
    this.painter.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
    this.white = this.sprite("white", 8, 8, (c) => {
      c.fillStyle = "#fff";
      c.fillRect(-PADDING, -PADDING, 8 + PADDING * 2, 8 + PADDING * 2);
    });
  }

  /** Starts a picture sized to the window. Returns its size in CSS pixels. */
  begin(background: Color): { width: number; height: number } {
    const scale = window.devicePixelRatio;
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const pixelWidth = Math.round(width * scale);
    const pixelHeight = Math.round(height * scale);
    if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
    }
    this.gl.viewport(0, 0, pixelWidth, pixelHeight);
    this.gl.clearColor(background[0], background[1], background[2], 1);
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
    this.gl.uniform2f(this.screenUniform, width, height);
    this.count = 0;
    return { width, height };
  }

  /** Everything that `draw` draws is this much larger or smaller, with its origin at x, y. */
  scaled(x: number, y: number, scale: number, draw: () => void): void {
    this.view = { x, y, scale };
    draw();
    this.view = { x: 0, y: 0, scale: 1 };
  }

  rect(x: number, y: number, width: number, height: number, color: Color): void {
    this.push(this.white, x, y, width, height, color);
  }

  /**
   * `paint` draws into a square of this size, or a rectangle, and runs only the first time `key` is seen. `white` is how far the
   * picture turns white, from 0 to 1, before it is tinted.
   */
  picture(key: string, size: number | readonly [width: number, height: number], paint: Paint, x: number, y: number, width: number, height: number, tint: Color, white = 0): void {
    const [paintWidth, paintHeight] = typeof size === "number" ? [size, size] : size;
    this.push(this.sprite(key, paintWidth, paintHeight, paint), x, y, width, height, tint, white);
  }

  /** One line with its top at y. Shrinks to fit `maxWidth`. */
  text(
    text: string,
    x: number,
    y: number,
    size: number,
    color: Color,
    options: { font: string; align?: "left" | "center" | "right"; outline?: boolean; maxWidth?: number },
  ): void {
    const paintSize = 64;
    const font = options.font.replace("{size}", String(paintSize));
    const chars = [...text];
    this.painter.font = font;
    const widths = chars.map((char) => this.painter.measureText(char).width);
    const paintedWidth = widths.reduce((sum, w) => sum + w, 0);
    const scale = Math.min(size / paintSize, (options.maxWidth ?? Infinity) / paintedWidth);
    const total = paintedWidth * scale;
    const start = options.align === "center" ? x - total / 2 : options.align === "right" ? x - total : x;
    const margin = 10;

    const drawAll = (style: string, paint: (c: CanvasRenderingContext2D, char: string) => void) => {
      let left = start;
      chars.forEach((char, i) => {
        const width = Math.ceil(widths[i]!) + margin * 2;
        const height = Math.ceil(paintSize * 1.3) + margin * 2;
        const glyph = this.sprite(`${style} ${char}`, width, height, (c) => {
          c.font = font;
          c.textBaseline = "alphabetic";
          paint(c, char);
        });
        this.push(glyph, left - margin * scale, y - margin * scale, width * scale, height * scale, color);
        left += widths[i]! * scale;
      });
    };
    // Every outline goes under every letter, so neighbors don't cover each other.
    if (options.outline) {
      drawAll("outline", (c, char) => {
        c.lineJoin = "round";
        c.lineWidth = 14;
        c.strokeStyle = "#0b0920";
        c.strokeText(char, margin, margin + paintSize);
      });
    }
    drawAll("letter", (c, char) => {
      c.fillStyle = "#fff";
      c.fillText(char, margin, margin + paintSize);
    });
  }

  end(): void {
    const { gl } = this;
    if (this.atlasChanged) {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.atlas);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.atlasChanged = false;
    }
    gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, this.count * FLOATS), gl.STREAM_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
  }

  private push(s: Sprite, x: number, y: number, width: number, height: number, color: Color, white = 0): void {
    if ((this.count + 1) * FLOATS > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    const d = this.data;
    let i = this.count++ * FLOATS;
    const { view } = this;
    d[i++] = view.x + x * view.scale;
    d[i++] = view.y + y * view.scale;
    d[i++] = width * view.scale;
    d[i++] = height * view.scale;
    d[i++] = s.u0;
    d[i++] = s.v0;
    d[i++] = s.u1;
    d[i++] = s.v1;
    d[i++] = color[0];
    d[i++] = color[1];
    d[i++] = color[2];
    d[i++] = color[3];
    d[i] = white;
  }

  private sprite(key: string, width: number, height: number, paint: Paint): Sprite {
    const known = this.sprites.get(key);
    if (known) return known;
    const outerWidth = width + PADDING * 2;
    const outerHeight = height + PADDING * 2;
    if (this.shelf.x + outerWidth > ATLAS_SIZE) this.shelf = { x: 0, y: this.shelf.y + this.shelf.height, height: 0 };
    if (this.shelf.y + outerHeight > ATLAS_SIZE) throw new Error("The picture atlas is full");
    const x = this.shelf.x + PADDING;
    const y = this.shelf.y + PADDING;
    this.shelf.x += outerWidth;
    this.shelf.height = Math.max(this.shelf.height, outerHeight);
    this.painter.save();
    this.painter.translate(x, y);
    paint(this.painter);
    this.painter.restore();
    const sprite = {
      u0: x / ATLAS_SIZE,
      v0: y / ATLAS_SIZE,
      u1: (x + width) / ATLAS_SIZE,
      v1: (y + height) / ATLAS_SIZE,
    };
    this.sprites.set(key, sprite);
    this.atlasChanged = true;
    return sprite;
  }

  private setUp(): void {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(`Shader failed: ${gl.getProgramInfoLog(program)}`);
    }
    gl.useProgram(program);
    this.screenUniform = gl.getUniformLocation(program, "screen");

    gl.bindVertexArray(gl.createVertexArray());
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    for (const [i, size] of [4, 4, 4, 1].entries()) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, FLOATS * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.atlasChanged = true;
  }
}
