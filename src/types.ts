/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type CharacterType = 'rabbit' | 'turtle';

export type GameState = 'START' | 'SELECT_CHARACTER' | 'SELECT_STAGE' | 'PLAYING' | 'PAUSED' | 'GAMEOVER' | 'TUTORIAL';

export interface Stage {
  id: string;
  name: string;
  description: string;
  difficulty: 'EASY' | 'NORMAL' | 'HARD';
  length: number; // in pixels (e.g., 8000)
  gravity: number;
  bgGradient: string;
  surfaceColor: string;
  obstacleSpawnRate: number; // higher = more obstacles
  lettuceCount: number;
  carrotCount: number;
}

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  isGrounded: boolean;
  characterType: CharacterType;
  isCpu: boolean;
  
  // Stats
  speedMultiplier: number;
  jumpForce: number;
  
  // Mechanics - Rabbit
  stamina: number; // 0 to 100
  sleepiness: number; // 0 to 100
  isSleeping: boolean;
  sleepTimer: number; // remaining sleep frames
  
  // Mechanics - Turtle
  isShellSpinning: boolean;
  shellSpinTimer: number;
  
  // Common state
  isInvincible: boolean;
  invincibleTimer: number;
  boostTimer: number;
  mudSlowTimer: number;
  
  // Skills Cooldown (in ms or frames, let's use frames assuming 60fps)
  skill1Cooldown: number;
  skill2Cooldown: number;
  skill1MaxCooldown: number;
  skill2MaxCooldown: number;
  
  score: number;
}

export interface Obstacle {
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'rock' | 'mud' | 'spike' | 'speed_boost' | 'trampoline';
  id: string;
  color: string;
}

export interface Collectible {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'carrot' | 'lettuce' | 'star';
  isCollected: boolean;
  color: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number; // remaining life frames
  maxLife: number;
  type: 'dust' | 'spark' | 'bubble' | 'sleep' | 'star';
}
