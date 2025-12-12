/**
 * Analog Oscilloscope XY Mode - WebGL Renderer
 * 인광 효과, 잔상, additive blending을 구현한 아날로그 오실로스코프 시뮬레이터
 */

// 버텍스 셰이더 - 선 렌더링용
const lineVertexShader = `
  attribute vec2 a_position;
  attribute float a_intensity;
  
  varying float v_intensity;
  
  void main() {
    v_intensity = a_intensity;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

// 프래그먼트 셰이더 - 선 렌더링용 (인광 색상)
const lineFragmentShader = `
  precision mediump float;
  
  uniform vec3 u_color;
  uniform float u_intensity;
  
  varying float v_intensity;
  
  void main() {
    float brightness = v_intensity * u_intensity;
    gl_FragColor = vec4(u_color * brightness, brightness);
  }
`;

// 버텍스 셰이더 - 전체 화면 쿼드
const quadVertexShader = `
  attribute vec2 a_position;
  attribute vec2 a_texCoord;
  
  varying vec2 v_texCoord;
  
  void main() {
    v_texCoord = a_texCoord;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

// 프래그먼트 셰이더 - 페이드(잔상) 효과
const fadeFragmentShader = `
  precision mediump float;
  
  uniform sampler2D u_texture;
  uniform float u_fade;
  
  varying vec2 v_texCoord;
  
  void main() {
    vec4 color = texture2D(u_texture, v_texCoord);
    gl_FragColor = color * u_fade;
  }
`;

// 프래그먼트 셰이더 - 블러 (글로우 효과)
const blurFragmentShader = `
  precision mediump float;
  
  uniform sampler2D u_texture;
  uniform vec2 u_resolution;
  uniform vec2 u_direction;
  uniform float u_glowAmount;
  
  varying vec2 v_texCoord;
  
  void main() {
    vec4 color = vec4(0.0);
    vec2 off1 = vec2(1.3846153846) * u_direction / u_resolution;
    vec2 off2 = vec2(3.2307692308) * u_direction / u_resolution;
    
    color += texture2D(u_texture, v_texCoord) * 0.2270270270;
    color += texture2D(u_texture, v_texCoord + off1) * 0.3162162162;
    color += texture2D(u_texture, v_texCoord - off1) * 0.3162162162;
    color += texture2D(u_texture, v_texCoord + off2) * 0.0702702703;
    color += texture2D(u_texture, v_texCoord - off2) * 0.0702702703;
    
    gl_FragColor = color * u_glowAmount;
  }
`;

// 프래그먼트 셰이더 - 합성 (메인 + 글로우)
const compositeFragmentShader = `
  precision mediump float;
  
  uniform sampler2D u_mainTexture;
  uniform sampler2D u_glowTexture;
  uniform float u_glowStrength;
  
  varying vec2 v_texCoord;
  
  void main() {
    vec4 main = texture2D(u_mainTexture, v_texCoord);
    vec4 glow = texture2D(u_glowTexture, v_texCoord);
    
    // Additive blending with glow
    vec4 result = main + glow * u_glowStrength;
    
    // Slight bloom/HDR effect
    result = 1.0 - exp(-result * 1.5);
    
    gl_FragColor = vec4(result.rgb, 1.0);
  }
`;

// 인광 색상 프리셋
const PHOSPHOR_COLORS = {
  green: [0.2, 1.0, 0.4],   // P1 - 클래식 녹색
  blue: [0.3, 0.5, 1.0],    // P7 - 청색
  amber: [1.0, 0.7, 0.2],   // P3 - 호박색
  white: [0.9, 0.95, 1.0]   // P4 - 백색
};

export class Oscilloscope {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      preserveDrawingBuffer: false
    });
    
    if (!this.gl) {
      throw new Error('WebGL을 지원하지 않는 브라우저입니다.');
    }
    
    // 설정
    this.config = {
      intensity: 1.0,
      persistence: 0.94,
      glow: 1.5,
      lineWidth: 2.0,
      samples: 2048,
      phosphorColor: 'green'
    };
    
    // 데이터 버퍼
    this.pointCount = 0;
    this.positions = new Float32Array(this.config.samples * 2);
    this.intensities = new Float32Array(this.config.samples);
    
    this.init();
  }
  
  init() {
    const gl = this.gl;
    
    // 캔버스 크기 설정
    this.resize();
    
    // 셰이더 프로그램 컴파일
    this.lineProgram = this.createProgram(lineVertexShader, lineFragmentShader);
    this.fadeProgram = this.createProgram(quadVertexShader, fadeFragmentShader);
    this.blurProgram = this.createProgram(quadVertexShader, blurFragmentShader);
    this.compositeProgram = this.createProgram(quadVertexShader, compositeFragmentShader);
    
    // 버퍼 생성
    this.positionBuffer = gl.createBuffer();
    this.intensityBuffer = gl.createBuffer();
    this.quadBuffer = this.createQuadBuffer();
    
    // 프레임버퍼 생성
    this.createFramebuffers();
    
    // WebGL 상태 설정
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE); // Additive blending
    gl.clearColor(0, 0, 0, 1);
    
    // 선 두께 확장 활성화 시도
    const ext = gl.getExtension('OES_standard_derivatives');
  }
  
  createShader(type, source) {
    const gl = this.gl;
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('셰이더 컴파일 오류:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    
    return shader;
  }
  
  createProgram(vertexSource, fragmentSource) {
    const gl = this.gl;
    const vertexShader = this.createShader(gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = this.createShader(gl.FRAGMENT_SHADER, fragmentSource);
    
    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('프로그램 링크 오류:', gl.getProgramInfoLog(program));
      return null;
    }
    
    return program;
  }
  
  createQuadBuffer() {
    const gl = this.gl;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    
    // 전체 화면 쿼드 (position + texCoord)
    const vertices = new Float32Array([
      -1, -1,  0, 0,
       1, -1,  1, 0,
      -1,  1,  0, 1,
       1,  1,  1, 1
    ]);
    
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    return buffer;
  }
  
  createFramebuffers() {
    const gl = this.gl;
    const width = this.canvas.width;
    const height = this.canvas.height;
    
    // 메인 프레임버퍼 (잔상용)
    this.mainFB = this.createFramebuffer(width, height);
    this.prevFB = this.createFramebuffer(width, height);
    
    // 글로우 패스용 프레임버퍼
    this.glowFB1 = this.createFramebuffer(width / 2, height / 2);
    this.glowFB2 = this.createFramebuffer(width / 2, height / 2);
  }
  
  createFramebuffer(width, height) {
    const gl = this.gl;
    
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    
    return { framebuffer, texture, width, height };
  }
  
  resize() {
    const dpr = window.devicePixelRatio || 1;
    const displayWidth = this.canvas.clientWidth;
    const displayHeight = this.canvas.clientHeight;
    
    const width = Math.floor(displayWidth * dpr);
    const height = Math.floor(displayHeight * dpr);
    
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.gl.viewport(0, 0, width, height);
      
      // 프레임버퍼가 있으면 재생성
      if (this.mainFB) {
        this.createFramebuffers();
      }
    }
  }
  
  setPoints(xData, yData) {
    const count = Math.min(xData.length, yData.length, this.config.samples);
    this.pointCount = count;
    
    for (let i = 0; i < count; i++) {
      // -1 ~ 1 범위로 정규화 (여백 고려)
      this.positions[i * 2] = xData[i] * 0.9;
      this.positions[i * 2 + 1] = yData[i] * 0.9;
      
      // 인텐시티 (속도 기반 밝기 변화 시뮬레이션)
      if (i > 0) {
        const dx = xData[i] - xData[i - 1];
        const dy = yData[i] - yData[i - 1];
        const speed = Math.sqrt(dx * dx + dy * dy);
        // 느리게 움직이는 부분이 더 밝게
        this.intensities[i] = Math.min(1.0, 0.3 + 0.7 / (1 + speed * 50));
      } else {
        this.intensities[i] = 1.0;
      }
    }
  }
  
  render() {
    const gl = this.gl;
    
    // 1. 이전 프레임 페이드 (잔상 효과)
    this.renderFade();
    
    // 2. 새 선 그리기
    this.renderLines();
    
    // 3. 글로우 효과 생성
    this.renderGlow();
    
    // 4. 최종 합성
    this.renderComposite();
    
    // 프레임버퍼 스왑
    [this.mainFB, this.prevFB] = [this.prevFB, this.mainFB];
  }
  
  renderFade() {
    const gl = this.gl;
    
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mainFB.framebuffer);
    gl.viewport(0, 0, this.mainFB.width, this.mainFB.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    
    gl.useProgram(this.fadeProgram);
    gl.blendFunc(gl.ONE, gl.ZERO); // 덮어쓰기
    
    // 유니폼
    const fadeLocation = gl.getUniformLocation(this.fadeProgram, 'u_fade');
    gl.uniform1f(fadeLocation, this.config.persistence);
    
    // 텍스처
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.prevFB.texture);
    gl.uniform1i(gl.getUniformLocation(this.fadeProgram, 'u_texture'), 0);
    
    // 쿼드 그리기
    this.drawQuad(this.fadeProgram);
    
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE); // Additive blending 복구
  }
  
  renderLines() {
    const gl = this.gl;
    
    if (this.pointCount < 2) return;
    
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mainFB.framebuffer);
    gl.viewport(0, 0, this.mainFB.width, this.mainFB.height);
    
    gl.useProgram(this.lineProgram);
    
    // 색상 설정
    const color = PHOSPHOR_COLORS[this.config.phosphorColor] || PHOSPHOR_COLORS.green;
    const colorLocation = gl.getUniformLocation(this.lineProgram, 'u_color');
    gl.uniform3fv(colorLocation, color);
    
    // 인텐시티
    const intensityLocation = gl.getUniformLocation(this.lineProgram, 'u_intensity');
    gl.uniform1f(intensityLocation, this.config.intensity);
    
    // 위치 버퍼
    const positionLocation = gl.getAttribLocation(this.lineProgram, 'a_position');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.positions.subarray(0, this.pointCount * 2), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
    
    // 인텐시티 버퍼
    const intensityAttrLocation = gl.getAttribLocation(this.lineProgram, 'a_intensity');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.intensityBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.intensities.subarray(0, this.pointCount), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(intensityAttrLocation);
    gl.vertexAttribPointer(intensityAttrLocation, 1, gl.FLOAT, false, 0, 0);
    
    // 선 그리기 (여러 패스로 두께 표현)
    const passes = Math.ceil(this.config.lineWidth);
    for (let p = 0; p < passes; p++) {
      gl.lineWidth(Math.max(1, this.config.lineWidth - p * 0.5));
      gl.drawArrays(gl.LINE_STRIP, 0, this.pointCount);
    }
    
    // 점도 그려서 더 밝게
    gl.drawArrays(gl.POINTS, 0, this.pointCount);
  }
  
  renderGlow() {
    const gl = this.gl;
    
    gl.blendFunc(gl.ONE, gl.ZERO);
    
    // 수평 블러
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.glowFB1.framebuffer);
    gl.viewport(0, 0, this.glowFB1.width, this.glowFB1.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    
    gl.useProgram(this.blurProgram);
    
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.mainFB.texture);
    gl.uniform1i(gl.getUniformLocation(this.blurProgram, 'u_texture'), 0);
    
    gl.uniform2f(gl.getUniformLocation(this.blurProgram, 'u_resolution'), this.glowFB1.width, this.glowFB1.height);
    gl.uniform2f(gl.getUniformLocation(this.blurProgram, 'u_direction'), 1.0, 0.0);
    gl.uniform1f(gl.getUniformLocation(this.blurProgram, 'u_glowAmount'), 1.0);
    
    this.drawQuad(this.blurProgram);
    
    // 수직 블러
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.glowFB2.framebuffer);
    gl.viewport(0, 0, this.glowFB2.width, this.glowFB2.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    
    gl.bindTexture(gl.TEXTURE_2D, this.glowFB1.texture);
    gl.uniform2f(gl.getUniformLocation(this.blurProgram, 'u_direction'), 0.0, 1.0);
    
    this.drawQuad(this.blurProgram);
    
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  }
  
  renderComposite() {
    const gl = this.gl;
    
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    
    gl.blendFunc(gl.ONE, gl.ZERO);
    gl.useProgram(this.compositeProgram);
    
    // 메인 텍스처
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.mainFB.texture);
    gl.uniform1i(gl.getUniformLocation(this.compositeProgram, 'u_mainTexture'), 0);
    
    // 글로우 텍스처
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.glowFB2.texture);
    gl.uniform1i(gl.getUniformLocation(this.compositeProgram, 'u_glowTexture'), 1);
    
    gl.uniform1f(gl.getUniformLocation(this.compositeProgram, 'u_glowStrength'), this.config.glow);
    
    this.drawQuad(this.compositeProgram);
    
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  }
  
  drawQuad(program) {
    const gl = this.gl;
    
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    
    const positionLocation = gl.getAttribLocation(program, 'a_position');
    const texCoordLocation = gl.getAttribLocation(program, 'a_texCoord');
    
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 16, 0);
    
    if (texCoordLocation >= 0) {
      gl.enableVertexAttribArray(texCoordLocation);
      gl.vertexAttribPointer(texCoordLocation, 2, gl.FLOAT, false, 16, 8);
    }
    
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  
  setConfig(key, value) {
    if (key in this.config) {
      this.config[key] = value;
      
      if (key === 'samples') {
        this.positions = new Float32Array(value * 2);
        this.intensities = new Float32Array(value);
      }
    }
  }
  
  clear() {
    const gl = this.gl;
    
    [this.mainFB, this.prevFB, this.glowFB1, this.glowFB2].forEach(fb => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb.framebuffer);
      gl.clear(gl.COLOR_BUFFER_BIT);
    });
    
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
}

