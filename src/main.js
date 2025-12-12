/**
 * 아날로그 오실로스코프 XY 모드 - 메인 진입점
 */

import { Oscilloscope } from './oscilloscope.js';
import { SignalGenerator, AudioAnalyzer, TabAudioCapture, VideoToXY } from './signals.js';

class App {
  constructor() {
    this.canvas = document.getElementById('oscilloscope');
    this.oscilloscope = new Oscilloscope(this.canvas);
    this.signalGenerator = new SignalGenerator();
    this.audioAnalyzer = new AudioAnalyzer();
    this.tabAudioCapture = new TabAudioCapture();
    this.videoToXY = new VideoToXY();
    
    this.currentSource = 'lissajous';
    this.isRunning = false;
    this.lastTime = 0;
    
    // YouTube 관련
    this.youtubePlayer = null;
    this.youtubeReady = false;
    
    this.init();
  }
  
  init() {
    this.setupControls();
    this.setupYouTube();
    this.setupVideoCapture();
    this.start();
    
    // 윈도우 리사이즈 처리
    window.addEventListener('resize', () => {
      this.oscilloscope.resize();
    });
  }
  
  setupYouTube() {
    // YouTube IFrame API가 이미 로드되었는지 확인
    if (window.YT && window.YT.Player) {
      this.youtubeReady = true;
      console.log('YouTube IFrame API 이미 준비됨');
    } else {
      // 아직 로드되지 않았으면 콜백 설정
      const previousCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (previousCallback) previousCallback();
        this.youtubeReady = true;
        console.log('YouTube IFrame API 준비 완료');
      };
      
      // 폴백: 주기적으로 체크 (API가 이미 로드됐는데 콜백이 안 불린 경우)
      const checkYT = setInterval(() => {
        if (window.YT && window.YT.Player) {
          this.youtubeReady = true;
          console.log('YouTube IFrame API 준비 완료 (폴링)');
          clearInterval(checkYT);
        }
      }, 100);
      
      // 10초 후 체크 중단
      setTimeout(() => clearInterval(checkYT), 10000);
    }
    
    // URL 입력 & 로드 버튼
    const loadBtn = document.getElementById('loadYoutube');
    const urlInput = document.getElementById('youtubeUrl');
    
    loadBtn?.addEventListener('click', () => {
      const url = urlInput.value.trim();
      if (url) {
        this.loadYouTubeVideo(url);
      }
    });
    
    // Enter 키로도 로드
    urlInput?.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        const url = urlInput.value.trim();
        if (url) {
          this.loadYouTubeVideo(url);
        }
      }
    });
    
    // 오디오 캡처 버튼
    const captureBtn = document.getElementById('captureAudio');
    captureBtn?.addEventListener('click', async () => {
      await this.toggleAudioCapture();
    });
  }
  
  setupVideoCapture() {
    // 비디오 캡처 버튼
    const captureVideoBtn = document.getElementById('captureVideo');
    captureVideoBtn?.addEventListener('click', async () => {
      await this.toggleVideoCapture();
    });
    
    // 비디오 모드 선택
    const videoModeSelect = document.getElementById('videoMode');
    videoModeSelect?.addEventListener('change', (e) => {
      this.videoToXY.setMode(e.target.value);
    });
    
    // 임계값 슬라이더
    const thresholdSlider = document.getElementById('videoThreshold');
    thresholdSlider?.addEventListener('input', (e) => {
      const value = parseInt(e.target.value);
      this.videoToXY.setThreshold(value);
      document.getElementById('videoThreshold-value').textContent = value;
    });
    
    // 반전 체크박스
    const invertCheckbox = document.getElementById('videoInvert');
    invertCheckbox?.addEventListener('change', (e) => {
      this.videoToXY.setInvert(e.target.checked);
    });
  }
  
  async toggleVideoCapture() {
    const captureBtn = document.getElementById('captureVideo');
    const captureStatus = document.getElementById('videoCaptureStatus');
    
    if (this.videoToXY.isConnected()) {
      // 캡처 중지
      this.videoToXY.disconnect();
      captureBtn.textContent = '🎬 영상 캡처 시작';
      captureBtn.classList.remove('active');
      captureStatus.textContent = '';
      captureStatus.classList.remove('connected');
    } else {
      // 캡처 시작
      captureBtn.textContent = '⏳ 연결 중...';
      
      const success = await this.videoToXY.startCapture();
      
      if (success) {
        captureBtn.textContent = '🔴 캡처 중지';
        captureBtn.classList.add('active');
        captureStatus.textContent = '● 캡처 중';
        captureStatus.classList.add('connected');
      } else {
        captureBtn.textContent = '🎬 영상 캡처 시작';
        captureBtn.classList.remove('active');
        captureStatus.textContent = '캡처 실패';
        captureStatus.classList.remove('connected');
        
        alert('비디오 캡처에 실패했습니다.\n\n영상이 재생 중인 탭을 선택해주세요.');
      }
    }
  }
  
  /**
   * YouTube URL에서 비디오 ID 추출
   */
  extractVideoId(url) {
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
      /^([a-zA-Z0-9_-]{11})$/
    ];
    
    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match) {
        return match[1];
      }
    }
    
    return null;
  }
  
  /**
   * YouTube 영상 로드
   */
  loadYouTubeVideo(url) {
    const videoId = this.extractVideoId(url);
    
    if (!videoId) {
      alert('올바른 YouTube URL을 입력해주세요.');
      return;
    }
    
    if (!this.youtubeReady) {
      alert('YouTube 플레이어가 아직 준비되지 않았습니다. 잠시 후 다시 시도해주세요.');
      return;
    }
    
    // 기존 플레이어가 있으면 영상만 변경
    if (this.youtubePlayer) {
      this.youtubePlayer.loadVideoById(videoId);
    } else {
      // 새 플레이어 생성
      this.youtubePlayer = new YT.Player('youtubePlayer', {
        videoId: videoId,
        playerVars: {
          autoplay: 1,
          controls: 1,
          modestbranding: 1,
          rel: 0,
          fs: 0
        },
        events: {
          onReady: (event) => {
            console.log('YouTube 플레이어 준비 완료');
            event.target.playVideo();
          },
          onStateChange: (event) => {
            if (event.data === YT.PlayerState.PLAYING) {
              console.log('영상 재생 중');
            }
          },
          onError: (event) => {
            console.error('YouTube 오류:', event.data);
            alert('영상을 로드할 수 없습니다. URL을 확인해주세요.');
          }
        }
      });
    }
  }
  
  /**
   * 오디오 캡처 토글
   */
  async toggleAudioCapture() {
    const captureBtn = document.getElementById('captureAudio');
    const captureStatus = document.getElementById('captureStatus');
    
    if (this.tabAudioCapture.isConnected()) {
      // 캡처 중지
      this.tabAudioCapture.disconnect();
      captureBtn.textContent = '🎵 오디오 캡처 시작';
      captureBtn.classList.remove('active');
      captureStatus.textContent = '';
      captureStatus.classList.remove('connected');
    } else {
      // 캡처 시작
      captureBtn.textContent = '⏳ 연결 중...';
      
      const success = await this.tabAudioCapture.startCapture();
      
      if (success) {
        captureBtn.textContent = '🔴 캡처 중지';
        captureBtn.classList.add('active');
        captureStatus.textContent = '● 캡처 중';
        captureStatus.classList.add('connected');
      } else {
        captureBtn.textContent = '🎵 오디오 캡처 시작';
        captureBtn.classList.remove('active');
        captureStatus.textContent = '캡처 실패';
        captureStatus.classList.remove('connected');
        
        alert('오디오 캡처에 실패했습니다.\n\n화면 공유 창에서 "탭 오디오 공유"를 체크해주세요.');
      }
    }
  }
  
  setupControls() {
    // 입력 소스 버튼
    document.querySelectorAll('.source-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const source = e.target.dataset.source;
        
        // 활성 버튼 변경
        document.querySelectorAll('.source-btn').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        
        await this.setSource(source);
      });
    });
    
    // 주파수 컨트롤
    this.setupSlider('freqX', (value) => {
      this.signalGenerator.setFrequency('x', parseInt(value));
      document.getElementById('freqX-value').textContent = `${value} Hz`;
    });
    
    this.setupSlider('freqY', (value) => {
      this.signalGenerator.setFrequency('y', parseInt(value));
      document.getElementById('freqY-value').textContent = `${value} Hz`;
    });
    
    this.setupSlider('phase', (value) => {
      this.signalGenerator.setPhase(parseFloat(value));
      document.getElementById('phase-value').textContent = `${value}°`;
    });
    
    // 디스플레이 컨트롤
    this.setupSlider('intensity', (value) => {
      this.oscilloscope.setConfig('intensity', parseFloat(value));
      document.getElementById('intensity-value').textContent = parseFloat(value).toFixed(1);
    });
    
    this.setupSlider('persistence', (value) => {
      this.oscilloscope.setConfig('persistence', parseFloat(value));
      document.getElementById('persistence-value').textContent = parseFloat(value).toFixed(2);
    });
    
    this.setupSlider('glow', (value) => {
      this.oscilloscope.setConfig('glow', parseFloat(value));
      document.getElementById('glow-value').textContent = parseFloat(value).toFixed(1);
    });
    
    // 색상 선택
    document.getElementById('phosphorColor').addEventListener('change', (e) => {
      this.oscilloscope.setConfig('phosphorColor', e.target.value);
      this.oscilloscope.clear();
      this.updateThemeColor(e.target.value);
    });
    
    // 품질 설정
    this.setupSlider('samples', (value) => {
      const samples = parseInt(value);
      this.oscilloscope.setConfig('samples', samples);
      this.signalGenerator.setSamples(samples);
      document.getElementById('samples-value').textContent = samples;
    });
    
    this.setupSlider('lineWidth', (value) => {
      this.oscilloscope.setConfig('lineWidth', parseFloat(value));
      document.getElementById('lineWidth-value').textContent = parseFloat(value).toFixed(1);
    });
  }
  
  setupSlider(id, callback) {
    const slider = document.getElementById(id);
    if (slider) {
      slider.addEventListener('input', (e) => callback(e.target.value));
      // 초기값 적용
      callback(slider.value);
    }
  }
  
  async setSource(source) {
    this.currentSource = source;
    
    // 섹션 표시/숨김
    const youtubeSection = document.getElementById('youtubeSection');
    const videoSection = document.getElementById('videoSection');
    
    if (youtubeSection) {
      youtubeSection.style.display = source === 'youtube' ? 'block' : 'none';
    }
    if (videoSection) {
      videoSection.style.display = source === 'video' ? 'block' : 'none';
    }
    
    // 소스별 처리
    if (source === 'youtube') {
      // YouTube 모드 - 캡처가 활성화되어 있지 않으면 기본 신호 사용
    } else if (source === 'video') {
      // 비디오 모드 - 캡처 버튼을 눌러야 시작
    } else if (source === 'audio') {
      // 마이크 연결
      const connected = await this.audioAnalyzer.connectMicrophone();
      if (!connected) {
        alert('마이크 연결에 실패했습니다. 브라우저의 마이크 권한을 확인해주세요.');
        this.currentSource = 'lissajous';
        document.querySelector('[data-source="lissajous"]').classList.add('active');
        document.querySelector('[data-source="audio"]').classList.remove('active');
      }
    } else {
      // 다른 소스로 전환 시 오디오 연결 해제
      if (this.audioAnalyzer.isConnected()) {
        this.audioAnalyzer.disconnect();
      }
    }
    
    // YouTube/Video가 아닌 소스로 전환시 캡처 해제
    if (source !== 'youtube' && this.tabAudioCapture.isConnected()) {
      this.tabAudioCapture.disconnect();
      const captureBtn = document.getElementById('captureAudio');
      const captureStatus = document.getElementById('captureStatus');
      if (captureBtn) {
        captureBtn.textContent = '🎵 오디오 캡처 시작';
        captureBtn.classList.remove('active');
      }
      if (captureStatus) {
        captureStatus.textContent = '';
        captureStatus.classList.remove('connected');
      }
    }
    
    if (source !== 'video' && this.videoToXY.isConnected()) {
      this.videoToXY.disconnect();
      const captureBtn = document.getElementById('captureVideo');
      const captureStatus = document.getElementById('videoCaptureStatus');
      if (captureBtn) {
        captureBtn.textContent = '🎬 영상 캡처 시작';
        captureBtn.classList.remove('active');
      }
      if (captureStatus) {
        captureStatus.textContent = '';
        captureStatus.classList.remove('connected');
      }
    }
    
    // 화면 초기화
    this.oscilloscope.clear();
  }
  
  updateThemeColor(color) {
    const colors = {
      green: '#00ff66',
      blue: '#6688ff',
      amber: '#ffaa33',
      white: '#eeeeff'
    };
    
    document.documentElement.style.setProperty('--accent-green', colors[color] || colors.green);
    document.documentElement.style.setProperty('--accent-glow', (colors[color] || colors.green) + '44');
    document.documentElement.style.setProperty('--knob-fill', colors[color] || colors.green);
  }
  
  start() {
    this.isRunning = true;
    this.lastTime = performance.now();
    this.animate();
  }
  
  stop() {
    this.isRunning = false;
  }
  
  animate() {
    if (!this.isRunning) return;
    
    const now = performance.now();
    const deltaTime = (now - this.lastTime) / 1000;
    this.lastTime = now;
    
    // 신호 업데이트
    this.signalGenerator.update(deltaTime);
    
    // 데이터 생성
    let data;
    switch (this.currentSource) {
      case 'youtube':
        // 탭 오디오 캡처가 활성화되어 있으면 사용
        if (this.tabAudioCapture.isConnected()) {
          data = this.tabAudioCapture.getData(this.signalGenerator.samples);
        }
        // 캡처가 없거나 데이터가 없으면 기본 신호
        if (!data) {
          data = this.signalGenerator.generateLissajous();
        }
        break;
        
      case 'video':
        // 비디오 캡처가 활성화되어 있으면 사용
        if (this.videoToXY.isConnected()) {
          data = this.videoToXY.getData(this.signalGenerator.samples);
        }
        if (!data) {
          data = this.signalGenerator.generateLissajous();
        }
        break;
        
      case 'audio':
        data = this.audioAnalyzer.getData(this.signalGenerator.samples);
        if (!data) {
          data = this.signalGenerator.generateLissajous();
        }
        break;
        
      case 'spiral':
        data = this.signalGenerator.generateSpiral();
        break;
        
      case 'lissajous':
      default:
        data = this.signalGenerator.generateLissajous();
        break;
    }
    
    // 오실로스코프 업데이트
    this.oscilloscope.setPoints(data.x, data.y);
    this.oscilloscope.render();
    
    requestAnimationFrame(() => this.animate());
  }
}

// 앱 시작
document.addEventListener('DOMContentLoaded', () => {
  window.app = new App();
});
