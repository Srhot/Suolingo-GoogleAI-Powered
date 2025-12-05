
/**
 * Decodes base64 string to Uint8Array
 */
function decodeBase64(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

/**
 * Decodes raw PCM data from Gemini TTS into an AudioBuffer
 */
export async function decodeAudioData(
  base64Data: string,
  ctx: AudioContext,
  sampleRate: number = 24000
): Promise<AudioBuffer> {
  const bytes = decodeBase64(base64Data);
  // Gemini TTS returns raw PCM 16-bit mono
  const dataInt16 = new Int16Array(bytes.buffer);
  const numChannels = 1;
  const frameCount = dataInt16.length;
  
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);
  const channelData = buffer.getChannelData(0);
  
  for (let i = 0; i < frameCount; i++) {
    // Convert 16-bit integer to float [-1.0, 1.0]
    channelData[i] = dataInt16[i] / 32768.0;
  }
  
  return buffer;
}

/**
 * Handles browser microphone recording with Silence Detection
 */
export class AudioRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private microphone: MediaStreamAudioSourceNode | null = null;
  private silenceStart: number | null = null;
  private isRecording: boolean = false;
  private rafId: number | null = null;
  private recordingStartTime: number = 0;
  
  // Smart Detection State
  private hasSpoken: boolean = false; 
  
  // Configuration
  private readonly SILENCE_THRESHOLD = 0.01; // Lowered threshold for better sensitivity
  private readonly SILENCE_DURATION = 1000; // Stop after 1s of silence (once speaking started)
  private readonly MAX_WAIT_FOR_SPEECH = 8000; // Wait 8s for user to start talking

  async start(): Promise<void> {
    await this.startWithSilenceDetection(null);
  }

  async startWithSilenceDetection(onSilenceDetected: (() => void) | null): Promise<void> {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    
    // 1. Setup MediaRecorder
    let mimeType = 'audio/webm';
    if (typeof MediaRecorder.isTypeSupported === 'function') {
        if (MediaRecorder.isTypeSupported('audio/webm')) {
            mimeType = 'audio/webm';
        } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
            mimeType = 'audio/mp4';
        } else {
             mimeType = ''; 
        }
    }

    const options = mimeType ? { mimeType } : undefined;
    this.mediaRecorder = new MediaRecorder(stream, options);
    this.audioChunks = [];
    
    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        this.audioChunks.push(event.data);
      }
    };

    // 2. Setup AudioContext for Silence Detection
    if (onSilenceDetected) {
      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }

      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 2048;
      this.microphone = this.audioContext.createMediaStreamSource(stream);
      this.microphone.connect(this.analyser);
      
      this.isRecording = true;
      this.hasSpoken = false; // Reset speech flag
      this.recordingStartTime = Date.now();
      this.silenceStart = null;
      
      this.detectSilence(onSilenceDetected);
    }
    
    this.mediaRecorder.start();
  }
  
  private detectSilence(onSilenceDetected: () => void) {
    if (!this.isRecording || !this.analyser) return;

    const bufferLength = this.analyser.fftSize;
    const dataArray = new Float32Array(bufferLength);
    this.analyser.getFloatTimeDomainData(dataArray);

    // Calculate RMS (Root Mean Square) volume
    let sum = 0;
    for (let i = 0; i < bufferLength; i++) {
      sum += dataArray[i] * dataArray[i];
    }
    const rms = Math.sqrt(sum / bufferLength);

    // Logic:
    // 1. If user hasn't spoken yet, wait until they do (RMS > Threshold)
    // 2. Once they speak (hasSpoken = true), start looking for silence
    // 3. If they never speak within MAX_WAIT_FOR_SPEECH, stop anyway

    if (rms > this.SILENCE_THRESHOLD) {
        this.hasSpoken = true;
        this.silenceStart = null; // Reset silence timer since we hear sound
    }

    if (this.hasSpoken) {
        // User has started talking, now check for silence to auto-send
        if (rms < this.SILENCE_THRESHOLD) {
            if (this.silenceStart === null) {
                this.silenceStart = Date.now();
            } else if (Date.now() - this.silenceStart > this.SILENCE_DURATION) {
                console.log("Speech finished (silence detected), stopping...");
                this.isRecording = false;
                onSilenceDetected();
                return;
            }
        }
    } else {
        // User hasn't spoken yet
        // Check timeout to prevent infinite recording of silence
        if (Date.now() - this.recordingStartTime > this.MAX_WAIT_FOR_SPEECH) {
             console.log("No speech detected for too long, stopping...");
             this.isRecording = false;
             onSilenceDetected();
             return;
        }
    }

    if (this.isRecording) {
      this.rafId = requestAnimationFrame(() => this.detectSilence(onSilenceDetected));
    }
  }
  
  async stop(): Promise<{ base64Audio: string, mimeType: string }> {
    return new Promise((resolve, reject) => {
      this.isRecording = false; 
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }

      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        resolve({ base64Audio: '', mimeType: 'audio/webm' });
        return;
      }
      
      const mimeType = this.mediaRecorder.mimeType || 'audio/webm';

      this.mediaRecorder.onstop = () => {
        this.finalizeStop(mimeType, resolve);
      };
      
      this.mediaRecorder.stop();
    });
  }

  private finalizeStop(mimeType: string, resolve: (value: { base64Audio: string, mimeType: string }) => void) {
      const audioBlob = new Blob(this.audioChunks, { type: mimeType });
      const reader = new FileReader();
      reader.readAsDataURL(audioBlob);
      reader.onloadend = () => {
        const base64String = reader.result as string;
        if (!base64String) {
             resolve({ base64Audio: '', mimeType });
             return;
        }
        const base64Data = base64String.split(',')[1];
        resolve({ base64Audio: base64Data, mimeType });
      };

      this.mediaRecorder?.stream.getTracks().forEach(track => track.stop());
      
      if (this.audioContext) {
        this.audioContext.close().catch(e => console.warn("Error closing AudioContext", e));
        this.audioContext = null;
      }
  }
}
