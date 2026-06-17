/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

class AudioService {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private bgmOscillator: OscillatorNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmInterval: any = null;
  private currentBgmStage: string = '';

  constructor() {
    // Lazy initialized when user first interacts to bypass browser's autoplay policies
  }

  private init() {
    if (!this.ctx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        this.ctx = new AudioContextClass();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopBgm();
    } else {
      this.init();
    }
    return this.muted;
  }

  isMuted() {
    return this.muted;
  }

  private playTone(freqs: number[], duration: number, type: OscillatorType = 'sine', volume: number = 0.1) {
    this.init();
    if (this.muted || !this.ctx) return;

    try {
      const now = this.ctx.currentTime;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      gain.connect(this.ctx.destination);

      freqs.forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + (idx * (duration / freqs.length)));
        osc.connect(gain);
        osc.start(now + (idx * (duration / freqs.length)));
        osc.stop(now + duration);
      });
    } catch (e) {
      console.warn('Audio play failed', e);
    }
  }

  playJump() {
    this.playTone([200, 400, 600, 800], 0.15, 'triangle', 0.15);
  }

  playDash() {
    this.playTone([800, 1000, 1200], 0.2, 'sawtooth', 0.08);
  }

  playSleep() {
    this.playTone([400, 350, 300], 0.4, 'sine', 0.1);
  }

  playSnore() {
    this.playTone([150, 160, 150], 0.3, 'triangle', 0.08);
  }

  playHit() {
    this.playTone([300, 150, 80], 0.25, 'sawtooth', 0.2);
  }

  playCollect() {
    this.playTone([523.25, 659.25, 783.99, 1046.50], 0.18, 'sine', 0.15); // C5-E5-G5-C6 arpeggio
  }

  playSkill1() {
    this.playTone([400, 600, 800, 1000, 1200], 0.3, 'sawtooth', 0.1);
  }

  playSkill2() {
    this.playTone([300, 450, 300, 600, 450, 800], 0.4, 'sine', 0.12);
  }

  playWin() {
    this.playTone([523.3, 587.3, 659.3, 698.5, 784.0, 880.0, 987.8, 1046.5, 1318.5], 0.8, 'triangle', 0.2);
  }

  playLose() {
    this.playTone([400, 350, 300, 250, 200, 150], 0.8, 'sawtooth', 0.2);
  }

  playStageStart() {
    this.playTone([293.7, 349.2, 440.0, 587.3], 0.4, 'sine', 0.15);
  }

  startBgm() {
    this.init();
    if (this.muted || !this.ctx) return;
    this.stopBgm();

    // Fun retro 16-bit-like sequence player
    let step = 0;
    // C major/A minor scale groovy melody notes
    const notes = [
      261.63, 293.66, 329.63, 349.23, 392.00, 440.00, 493.88, 523.25,
      130.81, 146.83, 164.81, 196.00, 220.00
    ];
    const sequence = [
      8, 12, 10, 12, 8, 12, 10, 12, // Bass walk
      0, 2, 4, 0, 4, 5, 7, 4,       // Melody
      9, 12, 11, 12, 9, 12, 11, 12, // High bass walk
      7, 5, 4, 2, 0, 2, 0, 2        // Resolution
    ];

    const delay = 180; // BPM 166-ish (180ms per tick)

    this.bgmInterval = setInterval(() => {
      if (this.muted || !this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const gainNode = this.ctx.createGain();
        gainNode.gain.setValueAtTime(0.04, now);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
        gainNode.connect(this.ctx.destination);

        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        const noteIndex = sequence[step % sequence.length];
        osc.frequency.setValueAtTime(notes[noteIndex] || 261.63, now);
        
        // Add double voice sometimes
        if (step % 4 === 0) {
          const osc2 = this.ctx.createOscillator();
          osc2.type = 'sine';
          osc2.frequency.setValueAtTime((notes[noteIndex] || 261.63) * 2, now);
          const gainNode2 = this.ctx.createGain();
          gainNode2.gain.setValueAtTime(0.015, now);
          gainNode2.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
          gainNode2.connect(this.ctx.destination);
          osc2.connect(gainNode2);
          osc2.start(now);
          osc2.stop(now + 0.15);
        }

        osc.connect(gainNode);
        osc.start(now);
        osc.stop(now + 0.15);
        step++;
      } catch (e) {
        // Safe check
      }
    }, delay);
  }

  stopBgm() {
    if (this.bgmInterval) {
      clearInterval(this.bgmInterval);
      this.bgmInterval = null;
    }
  }
}

export const audio = new AudioService();
