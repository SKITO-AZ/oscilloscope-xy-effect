/**
 * 신호 생성기 - 리사주 도형, 스파이럴 등 다양한 파형 생성
 */

export class SignalGenerator {
  constructor() {
    this.time = 0;
    this.freqX = 3;
    this.freqY = 4;
    this.phase = Math.PI / 2;
    this.samples = 2048;
  }
  
  /**
   * 리사주 도형 생성
   * x = sin(a*t + δ), y = sin(b*t)
   */
  generateLissajous(samples = this.samples) {
    const xData = new Float32Array(samples);
    const yData = new Float32Array(samples);
    
    for (let i = 0; i < samples; i++) {
      const t = (i / samples) * Math.PI * 2 * Math.max(this.freqX, this.freqY);
      xData[i] = Math.sin(this.freqX * t + this.phase);
      yData[i] = Math.sin(this.freqY * t);
    }
    
    return { x: xData, y: yData };
  }
  
  /**
   * 스파이럴 패턴 생성
   */
  generateSpiral(samples = this.samples) {
    const xData = new Float32Array(samples);
    const yData = new Float32Array(samples);
    
    const baseTime = this.time;
    const spiralSpeed = this.freqX * 0.5;
    const rotations = this.freqY;
    
    for (let i = 0; i < samples; i++) {
      const progress = i / samples;
      const angle = progress * Math.PI * 2 * rotations + baseTime * spiralSpeed;
      const radius = progress * 0.9;
      
      // 스파이럴 + 약간의 진동
      const wobble = Math.sin(progress * 20 + baseTime * 5) * 0.05;
      
      xData[i] = Math.cos(angle) * (radius + wobble);
      yData[i] = Math.sin(angle) * (radius + wobble);
    }
    
    return { x: xData, y: yData };
  }
  
  /**
   * 원형 패턴 (기본 테스트용)
   */
  generateCircle(samples = this.samples) {
    const xData = new Float32Array(samples);
    const yData = new Float32Array(samples);
    
    for (let i = 0; i < samples; i++) {
      const angle = (i / samples) * Math.PI * 2;
      xData[i] = Math.cos(angle + this.time) * 0.8;
      yData[i] = Math.sin(angle + this.time) * 0.8;
    }
    
    return { x: xData, y: yData };
  }
  
  /**
   * 하트 모양 커브
   */
  generateHeart(samples = this.samples) {
    const xData = new Float32Array(samples);
    const yData = new Float32Array(samples);
    
    for (let i = 0; i < samples; i++) {
      const t = (i / samples) * Math.PI * 2;
      // 하트 파라메트릭 방정식
      xData[i] = 16 * Math.pow(Math.sin(t), 3) / 18;
      yData[i] = (13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t)) / 18;
    }
    
    return { x: xData, y: yData };
  }
  
  /**
   * 복잡한 조화 패턴
   */
  generateHarmonic(samples = this.samples) {
    const xData = new Float32Array(samples);
    const yData = new Float32Array(samples);
    
    const a = this.freqX;
    const b = this.freqY;
    const c = a + b;
    
    for (let i = 0; i < samples; i++) {
      const t = (i / samples) * Math.PI * 2 * 4 + this.time;
      
      // 복합 조화 함수
      xData[i] = Math.sin(a * t) * 0.5 + Math.sin(c * t + this.phase) * 0.3 + Math.sin((a + c) * t) * 0.2;
      yData[i] = Math.sin(b * t) * 0.5 + Math.cos(c * t) * 0.3 + Math.cos((b + c) * t + this.phase) * 0.2;
    }
    
    return { x: xData, y: yData };
  }
  
  update(deltaTime) {
    this.time += deltaTime;
  }
  
  setFrequency(axis, value) {
    if (axis === 'x') this.freqX = value;
    else if (axis === 'y') this.freqY = value;
  }
  
  setPhase(value) {
    this.phase = value * Math.PI / 180; // 도 -> 라디안
  }
  
  setSamples(value) {
    this.samples = value;
  }
}

/**
 * 오디오 분석기 - 마이크/오디오 입력을 XY 신호로 변환
 */
export class AudioAnalyzer {
  constructor() {
    this.audioContext = null;
    this.analyserL = null;
    this.analyserR = null;
    this.source = null;
    this.stream = null;
    this.connected = false;
    this.bufferSize = 2048;
    
    this.dataL = new Float32Array(this.bufferSize);
    this.dataR = new Float32Array(this.bufferSize);
  }
  
  async connectMicrophone() {
    try {
      // 이전 연결 정리
      this.disconnect();
      
      // 오디오 컨텍스트 생성
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      
      // 마이크 스트림 가져오기
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      });
      
      // 스테레오 분리를 위한 설정
      this.source = this.audioContext.createMediaStreamSource(this.stream);
      const splitter = this.audioContext.createChannelSplitter(2);
      
      // 좌/우 채널 분석기
      this.analyserL = this.audioContext.createAnalyser();
      this.analyserR = this.audioContext.createAnalyser();
      
      this.analyserL.fftSize = this.bufferSize * 2;
      this.analyserR.fftSize = this.bufferSize * 2;
      this.analyserL.smoothingTimeConstant = 0;
      this.analyserR.smoothingTimeConstant = 0;
      
      // 연결
      this.source.connect(splitter);
      splitter.connect(this.analyserL, 0);
      splitter.connect(this.analyserR, 1);
      
      this.connected = true;
      console.log('마이크 연결 완료');
      
      return true;
    } catch (error) {
      console.error('마이크 연결 실패:', error);
      return false;
    }
  }
  
  async connectAudioElement(audioElement) {
    try {
      this.disconnect();
      
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      this.source = this.audioContext.createMediaElementSource(audioElement);
      
      const splitter = this.audioContext.createChannelSplitter(2);
      
      this.analyserL = this.audioContext.createAnalyser();
      this.analyserR = this.audioContext.createAnalyser();
      
      this.analyserL.fftSize = this.bufferSize * 2;
      this.analyserR.fftSize = this.bufferSize * 2;
      
      this.source.connect(splitter);
      splitter.connect(this.analyserL, 0);
      splitter.connect(this.analyserR, 1);
      
      // 오디오도 출력
      this.source.connect(this.audioContext.destination);
      
      this.connected = true;
      return true;
    } catch (error) {
      console.error('오디오 연결 실패:', error);
      return false;
    }
  }
  
  getData(samples = this.bufferSize) {
    if (!this.connected || !this.analyserL || !this.analyserR) {
      return null;
    }
    
    const xData = new Float32Array(samples);
    const yData = new Float32Array(samples);
    
    // 시간 도메인 데이터 가져오기
    this.analyserL.getFloatTimeDomainData(this.dataL);
    this.analyserR.getFloatTimeDomainData(this.dataR);
    
    // 샘플 수 조정
    const step = this.bufferSize / samples;
    for (let i = 0; i < samples; i++) {
      const idx = Math.floor(i * step);
      xData[i] = this.dataL[idx] || 0;
      yData[i] = this.dataR[idx] || 0;
    }
    
    return { x: xData, y: yData };
  }
  
  disconnect() {
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
    
    this.analyserL = null;
    this.analyserR = null;
    this.connected = false;
  }
  
  isConnected() {
    return this.connected;
  }
  
  setBufferSize(size) {
    this.bufferSize = size;
    this.dataL = new Float32Array(size);
    this.dataR = new Float32Array(size);
    
    if (this.analyserL) this.analyserL.fftSize = size * 2;
    if (this.analyserR) this.analyserR.fftSize = size * 2;
  }
}

/**
 * 탭/시스템 오디오 캡처 - 유튜브 등 브라우저 오디오를 캡처
 */
export class TabAudioCapture {
  constructor() {
    this.audioContext = null;
    this.analyserL = null;
    this.analyserR = null;
    this.source = null;
    this.stream = null;
    this.connected = false;
    this.bufferSize = 2048;
    
    this.dataL = new Float32Array(this.bufferSize);
    this.dataR = new Float32Array(this.bufferSize);
  }
  
  /**
   * 탭 오디오 캡처 시작
   * getDisplayMedia를 사용하여 탭/화면의 오디오를 캡처
   */
  async startCapture() {
    try {
      this.disconnect();
      
      // 탭 오디오 캡처 요청 (다른 탭도 선택 가능)
      this.stream = await navigator.mediaDevices.getDisplayMedia({
        video: true, // 비디오 필수 (나중에 중지)
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          sampleRate: 48000
        },
        systemAudio: 'include'
      });
      
      // 비디오 트랙은 필요없으므로 중지
      const videoTrack = this.stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.stop();
      }
      
      // 오디오 트랙 확인
      const audioTrack = this.stream.getAudioTracks()[0];
      if (!audioTrack) {
        throw new Error('오디오 트랙을 찾을 수 없습니다. 탭 오디오 공유를 선택해주세요.');
      }
      
      // 오디오 컨텍스트 생성
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)({
        sampleRate: 48000
      });
      
      // 스트림 소스 생성
      this.source = this.audioContext.createMediaStreamSource(this.stream);
      
      // 스테레오 분리
      const splitter = this.audioContext.createChannelSplitter(2);
      
      // 좌/우 채널 분석기
      this.analyserL = this.audioContext.createAnalyser();
      this.analyserR = this.audioContext.createAnalyser();
      
      this.analyserL.fftSize = this.bufferSize * 2;
      this.analyserR.fftSize = this.bufferSize * 2;
      this.analyserL.smoothingTimeConstant = 0;
      this.analyserR.smoothingTimeConstant = 0;
      
      // 연결
      this.source.connect(splitter);
      splitter.connect(this.analyserL, 0);
      splitter.connect(this.analyserR, 1);
      
      // 스트림 종료 이벤트
      audioTrack.addEventListener('ended', () => {
        console.log('오디오 캡처 종료됨');
        this.connected = false;
      });
      
      this.connected = true;
      console.log('탭 오디오 캡처 시작');
      
      return true;
    } catch (error) {
      console.error('탭 오디오 캡처 실패:', error);
      this.disconnect();
      return false;
    }
  }
  
  getData(samples = this.bufferSize) {
    if (!this.connected || !this.analyserL || !this.analyserR) {
      return null;
    }
    
    const xData = new Float32Array(samples);
    const yData = new Float32Array(samples);
    
    // 시간 도메인 데이터 가져오기
    this.analyserL.getFloatTimeDomainData(this.dataL);
    this.analyserR.getFloatTimeDomainData(this.dataR);
    
    // 샘플 수 조정 및 스케일링
    const step = this.bufferSize / samples;
    for (let i = 0; i < samples; i++) {
      const idx = Math.floor(i * step);
      // 오디오 신호 증폭 (일반적으로 -1~1 범위가 작음)
      xData[i] = (this.dataL[idx] || 0) * 2;
      yData[i] = (this.dataR[idx] || 0) * 2;
    }
    
    return { x: xData, y: yData };
  }
  
  disconnect() {
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
    
    this.analyserL = null;
    this.analyserR = null;
    this.connected = false;
  }
  
  isConnected() {
    return this.connected;
  }
  
  setBufferSize(size) {
    this.bufferSize = size;
    this.dataL = new Float32Array(size);
    this.dataR = new Float32Array(size);
    
    if (this.analyserL) this.analyserL.fftSize = size * 2;
    if (this.analyserR) this.analyserR.fftSize = size * 2;
  }
}

/**
 * 비디오 → XY 변환기
 * 탭 캡처로 비디오 프레임을 가져와서 에지 검출 후 XY 좌표로 변환
 */
export class VideoToXY {
  constructor() {
    this.stream = null;
    this.video = null;
    this.canvas = null;
    this.ctx = null;
    this.connected = false;
    
    this.width = 320;
    this.height = 240;
    this.threshold = 30;
    this.maxPoints = 4096;
    this.mode = 'edge';
    this.invert = false;
  }
  
  async startCapture() {
    try {
      this.disconnect();
      
      // 다른 탭도 선택 가능하도록 설정
      this.stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 }
        },
        audio: false
      });
      
      this.video = document.createElement('video');
      this.video.srcObject = this.stream;
      this.video.muted = true;
      this.video.playsInline = true;
      await this.video.play();
      
      this.canvas = document.createElement('canvas');
      this.canvas.width = this.width;
      this.canvas.height = this.height;
      this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
      
      const videoTrack = this.stream.getVideoTracks()[0];
      videoTrack.addEventListener('ended', () => {
        console.log('비디오 캡처 종료됨');
        this.connected = false;
      });
      
      this.connected = true;
      console.log('비디오 캡처 시작');
      
      return true;
    } catch (error) {
      console.error('비디오 캡처 실패:', error);
      this.disconnect();
      return false;
    }
  }
  
  getData(samples = 2048) {
    if (!this.connected || !this.video || !this.ctx) {
      return null;
    }
    
    this.ctx.drawImage(this.video, 0, 0, this.width, this.height);
    const imageData = this.ctx.getImageData(0, 0, this.width, this.height);
    const pixels = imageData.data;
    const gray = this.toGrayscale(pixels);
    
    let points;
    switch (this.mode) {
      case 'edge':
        points = this.extractEdges(gray);
        break;
      case 'brightness':
        points = this.extractBrightness(gray);
        break;
      case 'scanline':
        points = this.extractScanlines(gray);
        break;
      default:
        points = this.extractEdges(gray);
    }
    
    return this.pointsToXY(points, samples);
  }
  
  toGrayscale(pixels) {
    const gray = new Uint8Array(this.width * this.height);
    for (let i = 0; i < gray.length; i++) {
      const r = pixels[i * 4];
      const g = pixels[i * 4 + 1];
      const b = pixels[i * 4 + 2];
      gray[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    }
    return gray;
  }
  
  extractEdges(gray) {
    const points = [];
    const w = this.width;
    const h = this.height;
    
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        
        const gx = 
          -gray[idx - w - 1] + gray[idx - w + 1] +
          -2 * gray[idx - 1] + 2 * gray[idx + 1] +
          -gray[idx + w - 1] + gray[idx + w + 1];
        
        const gy = 
          -gray[idx - w - 1] - 2 * gray[idx - w] - gray[idx - w + 1] +
          gray[idx + w - 1] + 2 * gray[idx + w] + gray[idx + w + 1];
        
        const magnitude = Math.sqrt(gx * gx + gy * gy);
        
        if (magnitude > this.threshold) {
          points.push({ x, y, intensity: Math.min(magnitude / 255, 1) });
        }
      }
    }
    
    return points;
  }
  
  extractBrightness(gray) {
    const points = [];
    const w = this.width;
    const h = this.height;
    const thresh = this.invert ? (255 - this.threshold * 2) : (this.threshold * 2);
    
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        const brightness = gray[y * w + x];
        const condition = this.invert ? (brightness < thresh) : (brightness > thresh);
        
        if (condition) {
          points.push({
            x, y,
            intensity: this.invert ? (255 - brightness) / 255 : brightness / 255
          });
        }
      }
    }
    
    return points;
  }
  
  extractScanlines(gray) {
    const points = [];
    const w = this.width;
    const h = this.height;
    const scanlineGap = 4;
    
    for (let y = 0; y < h; y += scanlineGap) {
      let prevBrightness = gray[y * w];
      
      for (let x = 0; x < w; x++) {
        const brightness = gray[y * w + x];
        const delta = Math.abs(brightness - prevBrightness);
        
        if (delta > this.threshold || brightness > 128) {
          points.push({ x, y, intensity: brightness / 255 });
        }
        
        prevBrightness = brightness;
      }
    }
    
    return points;
  }
  
  pointsToXY(points, samples) {
    const xData = new Float32Array(samples);
    const yData = new Float32Array(samples);
    
    if (points.length === 0) {
      return { x: xData, y: yData };
    }
    
    let sampledPoints = points;
    if (points.length > this.maxPoints) {
      const step = points.length / this.maxPoints;
      sampledPoints = [];
      for (let i = 0; i < this.maxPoints; i++) {
        sampledPoints.push(points[Math.floor(i * step)]);
      }
    }
    
    const sortedPoints = this.sortPointsByProximity(sampledPoints);
    const step = sortedPoints.length / samples;
    
    for (let i = 0; i < samples; i++) {
      const idx = Math.floor(i * step) % sortedPoints.length;
      const point = sortedPoints[idx];
      
      xData[i] = (point.x / this.width) * 2 - 1;
      yData[i] = -((point.y / this.height) * 2 - 1);
    }
    
    return { x: xData, y: yData };
  }
  
  sortPointsByProximity(points) {
    if (points.length <= 1) return points;
    
    const sorted = [points[0]];
    const remaining = new Set(points.slice(1));
    
    while (remaining.size > 0) {
      const last = sorted[sorted.length - 1];
      let nearest = null;
      let minDist = Infinity;
      
      for (const point of remaining) {
        const dx = point.x - last.x;
        const dy = point.y - last.y;
        const dist = dx * dx + dy * dy;
        
        if (dist < minDist) {
          minDist = dist;
          nearest = point;
        }
      }
      
      if (nearest) {
        sorted.push(nearest);
        remaining.delete(nearest);
      }
    }
    
    return sorted;
  }
  
  disconnect() {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
      this.video = null;
    }
    
    this.canvas = null;
    this.ctx = null;
    this.connected = false;
  }
  
  isConnected() {
    return this.connected;
  }
  
  setMode(mode) {
    this.mode = mode;
  }
  
  setThreshold(value) {
    this.threshold = value;
  }
  
  setInvert(value) {
    this.invert = value;
  }
  
  setResolution(width, height) {
    this.width = width;
    this.height = height;
    if (this.canvas) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  }
}

