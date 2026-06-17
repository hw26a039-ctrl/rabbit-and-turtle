/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, 
  Volume2, 
  VolumeX, 
  RotateCcw, 
  HelpCircle, 
  Trophy, 
  Zap, 
  Shield, 
  ArrowRight, 
  Pause, 
  Gamepad2, 
  Check,
  ChevronRight,
  Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { audio } from './audio';
import { 
  CharacterType, 
  GameState, 
  Stage, 
  Player, 
  Obstacle, 
  Collectible, 
  Particle 
} from './types';

// Stages configuration
const STAGES: Stage[] = [
  {
    id: 'grassland',
    name: 'のどかな大草原',
    description: '平坦で走りやすい入門ステージ。にんじんとレタスがたくさん！',
    difficulty: 'EASY',
    length: 10000,
    gravity: 0.5,
    bgGradient: 'from-sky-300 via-sky-200 to-emerald-50',
    surfaceColor: '#10b981', // emerald-500
    obstacleSpawnRate: 0.12,
    lettuceCount: 15,
    carrotCount: 15
  },
  {
    id: 'rocky_mountain',
    name: 'がたがた岩山',
    description: '起伏が激しく、泥やトゲの障害物が多いトリッキーなコース。',
    difficulty: 'NORMAL',
    length: 14000,
    gravity: 0.55,
    bgGradient: 'from-sky-400 via-amber-100 to-amber-200',
    surfaceColor: '#78716c', // stone-500
    obstacleSpawnRate: 0.22,
    lettuceCount: 18,
    carrotCount: 18
  },
  {
    id: 'volcano',
    name: '嵐の火山ロード',
    description: '重力が強く、ジャンプ台（トランポリン）を活用して進む高難度コース。',
    difficulty: 'HARD',
    length: 18000,
    gravity: 0.65,
    bgGradient: 'from-slate-700 via-rose-950 to-orange-950',
    surfaceColor: '#a1a1aa', // zinc-400 (dust/volcanic)
    obstacleSpawnRate: 0.32,
    lettuceCount: 22,
    carrotCount: 22
  }
];

export default function App() {
  const [gameState, setGameState] = useState<GameState>('START');
  const [selectedChar, setSelectedChar] = useState<CharacterType>('rabbit');
  const [selectedStageId, setSelectedStageId] = useState<string>('grassland');
  const [isMuted, setIsMuted] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [countDown, setCountDown] = useState<number | string>('');
  const countDownRef = useRef<number | string>('');

  // Sync state into ref for the requestAnimationFrame loop to access real-time state values
  useEffect(() => {
    countDownRef.current = countDown;
  }, [countDown]);
  
  // Game results
  const [gameResult, setGameResult] = useState<{
    winner: CharacterType;
    playerTime: number;
    cpuTime: number;
    starsCollected: number;
    score: number;
    isWin: boolean;
  } | null>(null);

  // Audio mute handler
  const handleToggleMute = () => {
    const isMutedNow = audio.toggleMute();
    setIsMuted(isMutedNow);
  };

  // Canvas and game loop refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const requestRef = useRef<number | null>(null);

  // Keep live copies of game states in refs to be read safely inside requestAnimationFrame loop
  const gameStateRef = useRef<GameState>('START');
  const stageRef = useRef<Stage>(STAGES[0]);
  
  // Players state refs
  const playerRef = useRef<Player>({
    x: 100, y: 300, vx: 0, vy: 0, width: 60, height: 50, isGrounded: false,
    characterType: 'rabbit', isCpu: false, speedMultiplier: 1.0, jumpForce: 13,
    stamina: 100, sleepiness: 0, isSleeping: false, sleepTimer: 0,
    isShellSpinning: false, shellSpinTimer: 0, isInvincible: false, invincibleTimer: 0,
    boostTimer: 0, mudSlowTimer: 0, skill1Cooldown: 0, skill2Cooldown: 0,
    skill1MaxCooldown: 180, skill2MaxCooldown: 300, score: 0
  });

  const cpuRef = useRef<Player>({
    x: 100, y: 300, vx: 0, vy: 0, width: 60, height: 50, isGrounded: false,
    characterType: 'turtle', isCpu: true, speedMultiplier: 1.0, jumpForce: 12,
    stamina: 100, sleepiness: 0, isSleeping: false, sleepTimer: 0,
    isShellSpinning: false, shellSpinTimer: 0, isInvincible: false, invincibleTimer: 0,
    boostTimer: 0, mudSlowTimer: 0, skill1Cooldown: 0, skill2Cooldown: 0,
    skill1MaxCooldown: 180, skill2MaxCooldown: 300, score: 0
  });

  // Game objects refs
  const obstaclesRef = useRef<Obstacle[]>([]);
  const collectiblesRef = useRef<Collectible[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const cameraXRef = useRef<number>(0);
  const timeElapsedRef = useRef<number>(0); // in frames or milliseconds
  
  // Real-time HUD stats for display
  const [hudStats, setHudStats] = useState({
    playerStamina: 100,
    playerX: 0,
    cpuX: 0,
    stageLength: 10000,
    skill1CD: 0,
    skill1MaxCD: 150,
    skill2CD: 0,
    skill2MaxCD: 240,
    score: 0,
    speed: 0
  });

  // Handle game states updates in refs
  useEffect(() => {
    gameStateRef.current = gameState;
    if (gameState === 'PLAYING') {
      audio.startBgm();
    } else {
      audio.stopBgm();
    }
  }, [gameState]);

  // Handle stage configuration selection updates in refs
  useEffect(() => {
    const stage = STAGES.find(s => s.id === selectedStageId) || STAGES[0];
    stageRef.current = stage;
  }, [selectedStageId]);

  // Keys state
  const keysPressed = useRef<{ [key: string]: boolean }>({});

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      keysPressed.current[e.code] = true;
      keysPressed.current[e.key] = true;

      if (gameStateRef.current === 'PLAYING') {
        // Block player control inputs if counting down
        const currCount = countDownRef.current;
        const isCounting = currCount !== '' && currCount !== 'GO!';
        if (isCounting) return;

        const p = playerRef.current;
        // Space / ArrowUp / KeyW for jump
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
          triggerJump(p);
          e.preventDefault();
        }
        // Skill 1 (Z or KeyI)
        if (e.code === 'KeyZ' || e.code === 'KeyI') {
          triggerSkill1(p);
        }
        // Skill 2 (X or KeyO)
        if (e.code === 'KeyX' || e.code === 'KeyO') {
          triggerSkill2(p);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current[e.code] = false;
      keysPressed.current[e.key] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Set up game elements
  const initGame = () => {
    const stage = stageRef.current;
    
    // Choose player types
    const playerChar = selectedChar;
    const cpuChar = selectedChar === 'rabbit' ? 'turtle' : 'rabbit';

    // Player default properties
    playerRef.current = {
      x: 100,
      y: 100,
      vx: 0,
      vy: 0,
      width: 55,
      height: 45,
      isGrounded: false,
      characterType: playerChar,
      isCpu: false,
      speedMultiplier: playerChar === 'rabbit' ? 1.3 : 0.95,
      jumpForce: playerChar === 'rabbit' ? 13.5 : 11.5,
      stamina: 100,
      sleepiness: 0,
      isSleeping: false,
      sleepTimer: 0,
      isShellSpinning: false,
      shellSpinTimer: 0,
      isInvincible: false,
      invincibleTimer: 0,
      boostTimer: 0,
      mudSlowTimer: 0,
      skill1Cooldown: 0,
      skill2Cooldown: 0,
      skill1MaxCooldown: playerChar === 'rabbit' ? 150 : 160, // Turtle skill cooldown reduced slightly
      skill2MaxCooldown: playerChar === 'rabbit' ? 240 : 320, // Turtle skill cooldown reduced slightly
      score: 0
    };

    // CPU default properties
    cpuRef.current = {
      x: 80,
      y: 100,
      vx: 0,
      vy: 0,
      width: 55,
      height: 45,
      isGrounded: false,
      characterType: cpuChar,
      isCpu: true,
      speedMultiplier: cpuChar === 'rabbit' ? 1.15 : 1.05, // CPU Turtle is significantly stronger
      jumpForce: cpuChar === 'rabbit' ? 13 : 11.8,
      stamina: 100,
      sleepiness: 0,
      isSleeping: false,
      sleepTimer: 0,
      isShellSpinning: false,
      shellSpinTimer: 0,
      isInvincible: false,
      invincibleTimer: 0,
      boostTimer: 0,
      mudSlowTimer: 0,
      skill1Cooldown: 0,
      skill2Cooldown: 0,
      skill1MaxCooldown: cpuChar === 'rabbit' ? 150 : 160,
      skill2MaxCooldown: cpuChar === 'rabbit' ? 240 : 320,
      score: 0
    };

    // Generate obstacles
    const obs: Obstacle[] = [];
    const minDistanceBetweenObstacles = 450;
    let nextSpawnX = 600;

    while (nextSpawnX < stage.length - 800) {
      const spacingRand = Math.random() * 300 + minDistanceBetweenObstacles;
      nextSpawnX += spacingRand;

      // Determine obstacle type based on difficulty/rates
      const types: ('rock' | 'mud' | 'spike' | 'speed_boost' | 'trampoline')[] = ['rock', 'mud', 'speed_boost'];
      if (stage.difficulty !== 'EASY') {
        types.push('spike');
      }
      if (stage.id === 'volcano' || Math.random() > 0.4) {
        types.push('trampoline');
      }

      const selectedType = types[Math.floor(Math.random() * types.length)];
      let w = 40;
      let h = 40;
      let y = 310; // near standard ground (usually ground is y=350, so box stands on 310-350)
      let color = '#78716c';

      if (selectedType === 'mud') {
        w = 90;
        h = 12;
        y = 338; // mud puddle directly on surface
        color = '#7c2d12'; // ochre/dark brown
      } else if (selectedType === 'rock') {
        w = 40 + Math.random() * 20;
        h = 35 + Math.random() * 15;
        y = 350 - h;
        color = '#a8a29e';
      } else if (selectedType === 'spike') {
        w = 35;
        h = 30;
        y = 350 - h;
        color = '#ef4444';
      } else if (selectedType === 'speed_boost') {
        w = 55;
        h = 8;
        y = 342;
        color = '#06b6d4';
      } else if (selectedType === 'trampoline') {
        w = 40;
        h = 24;
        y = 350 - h;
        color = '#f43f5e';
      }

      obs.push({
        id: `obs_${nextSpawnX}`,
        x: nextSpawnX,
        y,
        width: w,
        height: h,
        type: selectedType,
        color
      });
    }
    obstaclesRef.current = obs;

    // Generate collectibles (Carrots, Lettuces, Stars)
    const colls: Collectible[] = [];
    const entityTypes: ('carrot' | 'lettuce' | 'star')[] = ['carrot', 'lettuce', 'star'];
    let nextCollX = 400;

    while (nextCollX < stage.length - 400) {
      nextCollX += Math.random() * 200 + 180;
      const t = entityTypes[Math.floor(Math.random() * entityTypes.length)];
      // Floating height: sometimes high, sometimes near soil
      const floatingY = 320 - (Math.random() * 100);
      let color = '#f97316'; // orange carrot

      if (t === 'lettuce') color = '#22c55e'; // green lettuce
      if (t === 'star') color = '#eab308'; // gold star

      colls.push({
        id: `coll_${nextCollX}`,
        x: nextCollX,
        y: floatingY,
        width: 24,
        height: 24,
        type: t,
        color,
        isCollected: false
      });
    }
    collectiblesRef.current = colls;

    // Reset camera & indicators
    cameraXRef.current = 0;
    particlesRef.current = [];
    timeElapsedRef.current = 0;
    setGameResult(null);
  };

  // Actions for players
  const triggerJump = (p: Player) => {
    if (p.isGrounded && !p.isSleeping) {
      p.vy = -p.jumpForce;
      p.isGrounded = false;
      if (!p.isCpu) audio.playJump();
      
      // Spawn dust particles
      spawnParticles(p.x + p.width/2, p.y + p.height, 'dust', p.width / 5, '#ffffff');
    }
  };

  // Skill 1 Activations
  const triggerSkill1 = (p: Player) => {
    if (p.skill1Cooldown > 0 || p.isSleeping) return;

    if (p.characterType === 'rabbit') {
      // Rabbit Skill: 瞬足ダッシュ (Burst Dash) - Spikes speed instantly forward, consumes stamina
      p.vx = 22;
      p.boostTimer = 45; // 45 frames of speed boost
      p.stamina = Math.max(0, p.stamina - 25);
      p.skill1Cooldown = p.skill1MaxCooldown;
      if (!p.isCpu) audio.playDash();
      spawnParticles(p.x, p.y + p.height/2, 'spark', 15, '#fb923c');
    } else {
      // Turtle Skill: こうらスピン (Shell Spin) - Withdraw into shell, gains heavy speed, breaks rocks
      p.isShellSpinning = true;
      p.shellSpinTimer = 120; // 2 seconds (120 frames)
      p.skill1Cooldown = p.skill1MaxCooldown;
      if (!p.isCpu) audio.playSkill1();
      spawnParticles(p.x + p.width/2, p.y + p.height/2, 'bubble', 12, '#38bdf8');
    }
  };

  // Skill 2 Activations
  const triggerSkill2 = (p: Player) => {
    if (p.skill2Cooldown > 0 || p.isSleeping) return;

    if (p.characterType === 'rabbit') {
      // Rabbit Skill 2: にんじんバリア (Carrot Barrier) - Invincibility & Restores Stamina
      p.isInvincible = true;
      p.invincibleTimer = 180; // 3 seconds
      p.stamina = Math.min(100, p.stamina + 45);
      p.skill2Cooldown = p.skill2MaxCooldown;
      if (!p.isCpu) audio.playSkill2();
      spawnParticles(p.x + p.width/2, p.y + p.height/2, 'star', 15, '#eab308');
    } else {
      // Turtle Skill 2: ウォータージェット (Water Jet) - Launches forward & pushes trailing players
      // Jet boost
      p.vx += 19; // Stronger launch speed
      p.vy = -4.5; // Slanted lift
      p.boostTimer = 70; // Slightly longer boost
      p.skill2Cooldown = p.skill2MaxCooldown;
      if (!p.isCpu) audio.playSkill2();

      // Launch blue bubbles backwards
      for (let i = 0; i < 20; i++) {
        particlesRef.current.push({
          x: p.x,
          y: p.y + p.height/2 + (Math.random()*16 - 8),
          vx: -(Math.random() * 8 + 6),
          vy: Math.random() * 4 - 2,
          size: Math.random() * 6 + 3,
          color: '#38bdf8',
          alpha: 1.0,
          life: 40,
          maxLife: 40,
          type: 'bubble'
        });
      }
    }
  };

  // Particle generator
  const spawnParticles = (x: number, y: number, type: 'dust' | 'spark' | 'bubble' | 'sleep' | 'star', count: number, color: string) => {
    for (let i = 0; i < count; i++) {
      particlesRef.current.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 6,
        vy: (Math.random() - 0.5) * 6,
        size: Math.random() * 6 + 2,
        color,
        alpha: 1.0,
        life: 50,
        maxLife: 50,
        type
      });
    }
  };

  // Countdown and startup
  const startRace = () => {
    setCountDown(3);
    setGameState('PLAYING');
    initGame();
    audio.playStageStart();

    const order = [3, 2, 1, 'GO!'];
    let currentIdx = 0;

    const interval = setInterval(() => {
      currentIdx++;
      if (currentIdx < order.length) {
        setCountDown(order[currentIdx]);
      } else {
        setCountDown('');
        clearInterval(interval);
      }
    }, 1000);
  };

  // Loop runner
  useEffect(() => {
    const handleLoop = () => {
      if (gameStateRef.current === 'PLAYING') {
        updateGame();
        drawGame();
      } else if (gameStateRef.current === 'PAUSED') {
        drawGame(); // Just keep rendering static
      }
      requestRef.current = requestAnimationFrame(handleLoop);
    };

    requestRef.current = requestAnimationFrame(handleLoop);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, []);

  // Update Game Logic (Physics, Obstacles, Collectibles)
  const updateGame = () => {
    const stage = stageRef.current;
    timeElapsedRef.current += 1;

    // If countdown is active, freeze character horizontal movement but simulate gravity
    const currCount = countDownRef.current;
    const isCounting = currCount !== '' && currCount !== 'GO!';

    // Process both player and cpu
    const entities = [playerRef.current, cpuRef.current];

    entities.forEach((ent) => {
      // Manage cooldowns
      if (ent.skill1Cooldown > 0) ent.skill1Cooldown--;
      if (ent.skill2Cooldown > 0) ent.skill2Cooldown--;

      // Managed timers
      if (ent.invincibleTimer > 0) ent.invincibleTimer--;
      else ent.isInvincible = false;

      if (ent.boostTimer > 0) ent.boostTimer--;
      if (ent.mudSlowTimer > 0) ent.mudSlowTimer--;

      // Sleeping logic (for rabbit)
      if (ent.characterType === 'rabbit') {
        // High Speed runs deplete stamina
        const currentSpeed = Math.abs(ent.vx);
        if (currentSpeed > 5) {
          ent.stamina = Math.max(0, ent.stamina - (ent.boostTimer > 0 ? 0.08 : 0.05));
        } else {
          ent.stamina = Math.min(100, ent.stamina + 0.05); // slight passive regeneration
        }

        // If stamina hits 0, fall asleep
        if (ent.stamina <= 0 && !ent.isSleeping) {
          ent.isSleeping = true;
          ent.sleepTimer = 150; // sleep for 2.5 seconds (150 frames)
          if (!ent.isCpu) audio.playSleep();
        }

        // Sleeping countdown
        if (ent.isSleeping) {
          ent.sleepTimer--;
          ent.vx *= 0.8; // brake heavily
          
          // Emit sleep bubbles
          if (timeElapsedRef.current % 15 === 0) {
            particlesRef.current.push({
              x: ent.x + ent.width / 2,
              y: ent.y - 10,
              vx: Math.random() * 1.5 - 0.5,
              vy: -(Math.random() * 2 + 1),
              size: Math.random() * 8 + 6,
              color: '#38bdf8',
              alpha: 0.8,
              life: 80,
              maxLife: 80,
              type: 'sleep'
            });
            if (!ent.isCpu && timeElapsedRef.current % 45 === 0) {
              audio.playSnore();
            }
          }

          if (ent.sleepTimer <= 0) {
            ent.isSleeping = false;
            ent.stamina = 50; // Awake with some stamina
          }
        }
      }

      // Shell spin logic (for turtle)
      if (ent.characterType === 'turtle' && ent.isShellSpinning) {
        ent.shellSpinTimer--;
        // While spinning, lock to ground height, go faster, and make immune to standard limits
        ent.vx = 14.5; // Upgraded from 11 for faster spin dash
        if (ent.shellSpinTimer <= 0) {
          ent.isShellSpinning = false;
        }
        // Dust spin visual effect
        if (timeElapsedRef.current % 4 === 0) {
          particlesRef.current.push({
            x: ent.x + ent.width/2,
            y: ent.y + ent.height,
            vx: -Math.random()*4,
            vy: -Math.random()*2,
            size: Math.random()*5 + 2,
            color: '#71717a',
            alpha: 0.9,
            life: 25,
            maxLife: 25,
            type: 'dust'
          });
        }
      }

      // CPU AI Logic
      if (ent.isCpu && !isCounting) {
        simulateCPU(ent, playerRef.current);
      }

      // Acceleration & Friction
      if (!ent.isSleeping && !isCounting) {
        let targetAcc = 0;
        
        if (ent.isCpu) {
          // CPU moves automatically base pace
          targetAcc = 0.35 * ent.speedMultiplier;
        } else {
          // Human Controls: Hold Right/D to move forward, Left/A to steer back
          if (keysPressed.current['ArrowRight'] || keysPressed.current['KeyD']) {
            targetAcc = 0.45;
          } else if (keysPressed.current['ArrowLeft'] || keysPressed.current['KeyA']) {
            targetAcc = -0.35;
          } else {
            // Decelerate naturally
            ent.vx *= 0.94;
          }
        }

        // Apply muddy slowness
        if (ent.mudSlowTimer > 0 && !(ent.characterType === 'turtle' && ent.isShellSpinning)) {
          targetAcc *= 0.3;
          ent.vx = Math.min(ent.vx, 2.5); // caps speed
        }

        ent.vx += targetAcc;
        
        // Boost modifiers
        let maxAllowedSpeed = 8 * ent.speedMultiplier;
        if (ent.boostTimer > 0) {
          maxAllowedSpeed *= 1.8;
        }

        // Bind velocity boundaries
        if (ent.vx > maxAllowedSpeed) {
          ent.vx = Math.max(ent.vx * 0.96, maxAllowedSpeed);
        }
        if (ent.vx < -4) ent.vx = -4;
      }

      // Gravity and jumping physics
      if (!ent.isGrounded && !isCounting) {
        ent.vy += stage.gravity;
      }
      
      if (!isCounting) {
        ent.x += ent.vx;
        ent.y += ent.vy;
      } else {
        ent.vx = 0;
        ent.vy = 0;
        ent.y = 350 - ent.height;
        ent.isGrounded = true;
      }

      // Ground Collisions
      const groundY = 350 - ent.height;
      if (ent.y >= groundY) {
        ent.y = groundY;
        ent.vy = 0;
        if (!ent.isGrounded) {
          ent.isGrounded = true;
          // Spawn landing puff
          spawnParticles(ent.x + ent.width/2, ent.y + ent.height, 'dust', 6, '#e4e4e7');
        }
      }

      // Bound within map starting boundaries
      if (ent.x < 10) {
        ent.x = 10;
        ent.vx = 0;
      }

      // Bullet items collection check
      collectiblesRef.current.forEach((coll) => {
        if (!coll.isCollected && checkRectangleCollision(ent, coll)) {
          coll.isCollected = true;
          ent.score += 150;
          
          if (!ent.isCpu) {
            audio.playCollect();
          }

          if (coll.type === 'carrot') {
            ent.stamina = Math.min(100, ent.stamina + 20);
            spawnParticles(coll.x, coll.y, 'spark', 10, '#fb923c');
          } else if (coll.type === 'lettuce') {
            // Speed mini boost
            ent.boostTimer = 70;
            spawnParticles(coll.x, coll.y, 'bubble', 10, '#34d399');
          } else if (coll.type === 'star') {
            // Points heavy
            ent.score += 500;
            spawnParticles(coll.x, coll.y, 'star', 12, '#fbbf24');
          }
        }
      });

      // Obstacles collision check
      obstaclesRef.current.forEach((obs) => {
        if (checkRectangleCollision(ent, obs)) {
          // Resolve special terrain collision logic
          if (obs.type === 'mud') {
            if (!(ent.characterType === 'turtle' && ent.isShellSpinning)) {
              ent.mudSlowTimer = 30; // slow down for 30 frames
              if (timeElapsedRef.current % 12 === 0) {
                spawnParticles(ent.x + ent.width/2, groundY + ent.height, 'dust', 2, '#451a03'); // Brown sparks
              }
            }
          } else if (obs.type === 'rock') {
            // If Turtle is Spinning, destroy rock!
            if (ent.characterType === 'turtle' && ent.isShellSpinning) {
              obstaclesRef.current = obstaclesRef.current.filter(o => o.id !== obs.id);
              ent.score += 300;
              if (!ent.isCpu) audio.playHit();
              spawnParticles(obs.x + obs.width/2, obs.y + obs.height/2, 'dust', 15, '#78716c');
              return;
            }

            // Normal collision: knock back
            if (!ent.isInvincible) {
              ent.vx = -4;
              ent.vy = -3;
              ent.y -= 2;
              ent.isGrounded = false;
              ent.mudSlowTimer = 15;
              ent.isInvincible = true;
              ent.invincibleTimer = 50; // Invincibility frames
              ent.score = Math.max(0, ent.score - 100);
              if (!ent.isCpu) audio.playHit();
              spawnParticles(ent.x + ent.width/2, ent.y + ent.height/2, 'spark', 10, '#ef4444');
            }
          } else if (obs.type === 'spike') {
            if (!ent.isInvincible && !(ent.characterType === 'turtle' && ent.isShellSpinning)) {
              ent.vx = -6;
              ent.vy = -4;
              ent.y -= 2;
              ent.isGrounded = false;
              ent.isInvincible = true;
              ent.invincibleTimer = 80;
              ent.mudSlowTimer = 40; // longer slow Down
              ent.score = Math.max(0, ent.score - 200);
              if (!ent.isCpu) audio.playHit();
              spawnParticles(ent.x + ent.width/2, ent.y + ent.height/2, 'spark', 15, '#ef4444');
            }
          } else if (obs.type === 'speed_boost') {
            ent.vx = Math.max(ent.vx, 15);
            ent.boostTimer = 60;
            if (timeElapsedRef.current % 10 === 0) {
              spawnParticles(ent.x + ent.width/2, ent.y + ent.height/2, 'spark', 5, '#06b6d4');
            }
          } else if (obs.type === 'trampoline') {
            ent.vy = -17; // Super bounce!
            ent.isGrounded = false;
            ent.y -= 5;
            if (!ent.isCpu) audio.playJump();
            spawnParticles(obs.x + obs.width/2, obs.y, 'dust', 8, '#f43f5e');
          }
        }
      });

      // Goal criteria check
      if (ent.x >= stage.length) {
        // We found a race winner!
        handleGameEnd(ent.isCpu ? 'cpu' : 'player');
      }
    });

    // Camera follow player: dynamically look ahead depending on velocity
    const player = playerRef.current;
    // As speed increases, push the player more to the left (targetOffset gets smaller) to reveal more oncoming track
    const targetOffset = Math.max(130, 240 - player.vx * 15);
    const targetCameraX = Math.max(0, player.x - targetOffset);
    // Smooth camera transition
    cameraXRef.current += (targetCameraX - cameraXRef.current) * 0.08;

    // Update particles physics
    particlesRef.current.forEach((part) => {
      part.x += part.vx;
      part.y += part.vy;
      part.life--;
      part.alpha = part.life / part.maxLife;
    });

    particlesRef.current = particlesRef.current.filter((p) => p.life > 0);

    // Sync state stats directly into React HUD in lighter frequency
    if (timeElapsedRef.current % 3 === 0) {
      setHudStats({
        playerStamina: Math.round(player.stamina),
        playerX: player.x,
        cpuX: cpuRef.current.x,
        stageLength: stage.length,
        skill1CD: player.skill1Cooldown,
        skill1MaxCD: player.skill1MaxCooldown,
        skill2CD: player.skill2Cooldown,
        skill2MaxCD: player.skill2MaxCooldown,
        score: player.score,
        speed: Math.round(player.vx * 10)
      });
    }
  };

  // CPU Behaviour AI Simulation logic
  const simulateCPU = (cpu: Player, human: Player) => {
    // Basic auto-jumping over upcoming obstacles
    const upcomingObstacles = obstaclesRef.current.filter(
      (obs) => obs.x > cpu.x && obs.x < cpu.x + 180
    );

    if (upcomingObstacles.length > 0) {
      const obstacleMatch = upcomingObstacles[0];
      // Only jump over dangerous things (rocks, spikes, mud) if not in shell spin or safe state
      if (obstacleMatch.type === 'rock' || obstacleMatch.type === 'spike' || obstacleMatch.type === 'mud') {
        const distanceToJump = cpu.characterType === 'rabbit' ? 140 : 100;
        
        if (obstacleMatch.x - cpu.x < distanceToJump) {
          // If turtle can spin and destroy rock, maybe do shell spin instead
          if (cpu.characterType === 'turtle' && obstacleMatch.type === 'rock' && cpu.skill1Cooldown === 0 && Math.random() > 0.4) {
            triggerSkill1(cpu);
          } else {
            // Trigger standard jump
            triggerJump(cpu);
          }
        }
      }
    }

    // Floating Collectibles handling
    const upcomingCollectibles = collectiblesRef.current.filter(
      (coll) => !coll.isCollected && coll.x > cpu.x && coll.x < cpu.x + 150
    );

    if (upcomingCollectibles.length > 0) {
      const coll = upcomingCollectibles[0];
      // If collectible is floating up, try to jump
      if (coll.y < 280 && cpu.isGrounded && Math.random() > 0.5) {
        triggerJump(cpu);
      }
    }

    // Skill Activations
    // Rabbit CPU usage
    if (cpu.characterType === 'rabbit') {
      // Dash skill: if stamina is high and not sleeping, dash
      if (cpu.stamina > 40 && cpu.skill1Cooldown === 0 && Math.random() < 0.015) {
        triggerSkill1(cpu);
      }
      // Carrot Barrier: if stamina is low
      if (cpu.stamina < 20 && cpu.skill2Cooldown === 0 && Math.random() < 0.05) {
        triggerSkill2(cpu);
      }
    } else {
      // Turtle CPU usage (Smart & Aggressive)
      // Shell Spin: if player is ahead or very close
      if (human.x > cpu.x - 100 && cpu.skill1Cooldown === 0 && Math.random() < 0.02) {
        triggerSkill1(cpu);
      }
      // Water jet: if player is noticeably far ahead to catch up, or randomly to maintain lead
      if (cpu.skill2Cooldown === 0) {
        if (human.x - cpu.x > 150 && Math.random() < 0.035) {
          triggerSkill2(cpu);
        } else if (Math.random() < 0.01) {
          triggerSkill2(cpu);
        }
      }
    }
  };

  // Rectangle layout colliders handler
  const checkRectangleCollision = (rect1: { x: number; y: number; width: number; height: number }, rect2: { x: number; y: number; width: number; height: number }) => {
    return (
      rect1.x < rect2.x + rect2.width &&
      rect1.x + rect1.width > rect2.x &&
      rect1.y < rect2.y + rect2.height &&
      rect1.y + rect1.height > rect2.y
    );
  };

  // Declare winner and set end metrics
  const handleGameEnd = (winner: 'player' | 'cpu') => {
    setGameState('GAMEOVER');
    if (winner === 'player') {
      audio.playWin();
    } else {
      audio.playLose();
    }

    const calculatedScore = playerRef.current.score + Math.max(0, 10000 - Math.round(timeElapsedRef.current * 10));

    setGameResult({
      winner: winner === 'player' ? playerRef.current.characterType : cpuRef.current.characterType,
      playerTime: parseFloat((timeElapsedRef.current / 60).toFixed(2)),
      cpuTime: parseFloat(((timeElapsedRef.current / 60) + (winner === 'player' ? Math.random() * 5 + 2 : -Math.random() * 3)).toFixed(2)),
      starsCollected: collectiblesRef.current.filter(c => c.isCollected && c.type === 'star').length,
      score: winner === 'player' ? calculatedScore : Math.round(calculatedScore * 0.4),
      isWin: winner === 'player'
    });
  };

  // Graphics Painting on Canvas
  const drawGame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const camX = cameraXRef.current;
    const stage = stageRef.current;

    // 1. Draw beautiful Sky & Horizon Background Gradients
    // Depending on the stage, we draw colors
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    if (stage.id === 'grassland') {
      grad.addColorStop(0, '#bae6fd'); // sky-200
      grad.addColorStop(0.6, '#f0fdf4'); // green-50
      grad.addColorStop(1, '#dcfce7'); // green-100
    } else if (stage.id === 'rocky_mountain') {
      grad.addColorStop(0, '#fed7aa'); // orange-200
      grad.addColorStop(0.6, '#fafaf9'); // stone-50
      grad.addColorStop(1, '#f5f5f4'); // stone-100
    } else { // volcano
      grad.addColorStop(0, '#111827'); // slate-900
      grad.addColorStop(0.5, '#450a0a'); // red-950
      grad.addColorStop(1, '#1c1917'); // stone-900
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // 2. Parallax Far layer (Mountains / Distant lines)
    ctx.save();
    ctx.fillStyle = stage.id === 'grassland' ? '#a7f3d0' : stage.id === 'rocky_mountain' ? '#d6d3d1' : '#dc2626';
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 4; i++) {
      const hillWidth = 800;
      const xPos = (i * hillWidth - camX * 0.25) % (width + hillWidth);
      ctx.beginPath();
      ctx.moveTo(xPos - hillWidth/2, height);
      ctx.lineTo(xPos, height - 160);
      ctx.lineTo(xPos + hillWidth/2, height);
      ctx.fill();
    }
    ctx.restore();

    // 3. Parallax Near layer (Trees / Clouds / Rocks)
    ctx.save();
    ctx.fillStyle = stage.id === 'grassland' ? '#059669' : stage.id === 'rocky_mountain' ? '#a8a29e' : '#f97316';
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 5; i++) {
      const treeWidth = 400;
      const xPos = (i * treeWidth - camX * 0.5) % (width + treeWidth);
      ctx.beginPath();
      ctx.moveTo(xPos - treeWidth/3, height);
      ctx.lineTo(xPos, height - 90);
      ctx.lineTo(xPos + treeWidth/3, height);
      ctx.fill();
    }
    ctx.restore();

    // 4. Draw Obstacles
    obstaclesRef.current.forEach((obs) => {
      // Draw object only if on-screen
      if (obs.x + obs.width - camX > -50 && obs.x - camX < width + 50) {
        ctx.save();
        
        const screenX = obs.x - camX;

        // Base glow effect for highly visible items
        if (obs.type === 'speed_boost') {
          ctx.shadowBlur = 12;
          ctx.shadowColor = '#06b6d4';
        } else if (obs.type === 'trampoline') {
          ctx.shadowBlur = 10;
          ctx.shadowColor = '#f43f5e';
        } else if (obs.type === 'spike') {
          ctx.shadowBlur = 8;
          ctx.shadowColor = '#dc2626';
        }

        // --- Draw the actual obstacle body ---
        ctx.fillStyle = obs.color;
        // Outline setup for clear boundaries
        ctx.strokeStyle = '#1e293b'; // Slate 800 for high-contrast border
        ctx.lineWidth = 3.5;

        if (obs.type === 'mud') {
          // Draw bold rounded clay puddle
          ctx.beginPath();
          ctx.ellipse(screenX + obs.width/2, obs.y + obs.height/2, obs.width/2 - 2, obs.height/2 - 2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Mud gloss curves & bubbles
          ctx.fillStyle = '#451a03';
          ctx.beginPath();
          ctx.arc(screenX + obs.width * 0.3, obs.y + 5, 4, 0, Math.PI * 2);
          ctx.arc(screenX + obs.width * 0.7, obs.y + 6, 3, 0, Math.PI * 2);
          ctx.fill();

          // Draw small splash bubbles
          ctx.strokeStyle = '#f97316';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(screenX + obs.width * 0.5, obs.y + 4, 2, 0, Math.PI * 2);
          ctx.stroke();

        } else if (obs.type === 'rock') {
          // Polygonal rock formation
          ctx.beginPath();
          ctx.moveTo(screenX + 2, obs.y + obs.height);
          ctx.lineTo(screenX + obs.width * 0.15, obs.y + obs.height * 0.25);
          ctx.lineTo(screenX + obs.width * 0.5, obs.y + 2);
          ctx.lineTo(screenX + obs.width * 0.85, obs.y + obs.height * 0.35);
          ctx.lineTo(screenX + obs.width - 2, obs.y + obs.height);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Rock crack markings
          ctx.strokeStyle = '#3f3f46';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(screenX + obs.width * 0.5, obs.y + 4);
          ctx.lineTo(screenX + obs.width * 0.3, obs.y + obs.height * 0.5);
          ctx.moveTo(screenX + obs.width * 0.5, obs.y + obs.height * 0.3);
          ctx.lineTo(screenX + obs.width * 0.7, obs.y + obs.height * 0.7);
          ctx.stroke();

        } else if (obs.type === 'spike') {
          // Sharp, hazardous spikes
          ctx.fillStyle = '#ef4444'; // Bright Red
          ctx.beginPath();
          const spikesCount = 4;
          const sw = obs.width / spikesCount;
          for (let s = 0; s <= spikesCount; s++) {
            const sx = screenX + s * sw;
            if (s === 0) ctx.moveTo(sx, obs.y + obs.height);
            else {
              ctx.lineTo(sx - sw/2, obs.y + 2);
              ctx.lineTo(sx, obs.y + obs.height);
            }
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Highlighting specular shines on tips
          ctx.fillStyle = '#ffffff';
          for (let s = 0; s < spikesCount; s++) {
            ctx.beginPath();
            ctx.arc(screenX + (s * sw) + sw/2, obs.y + 6, 2, 0, Math.PI * 2);
            ctx.fill();
          }

        } else if (obs.type === 'speed_boost') {
          // Glimmering bright energy pad
          ctx.globalAlpha = 0.85 + Math.sin(timeElapsedRef.current * 0.15) * 0.15;
          ctx.fillRect(screenX, obs.y, obs.width, obs.height);
          ctx.strokeRect(screenX, obs.y, obs.width, obs.height);

          // Arrowheads
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(screenX + 10, obs.y + 1);
          ctx.lineTo(screenX + 22, obs.y + obs.height/2);
          ctx.lineTo(screenX + 10, obs.y + obs.height - 1);
          
          ctx.moveTo(screenX + 26, obs.y + 1);
          ctx.lineTo(screenX + 38, obs.y + obs.height/2);
          ctx.lineTo(screenX + 26, obs.y + obs.height - 1);
          ctx.fill();

        } else if (obs.type === 'trampoline') {
          // Steel/spring jump-pad
          ctx.fillRect(screenX, obs.y + obs.height - 8, obs.width, 8);
          ctx.strokeRect(screenX, obs.y + obs.height - 8, obs.width, 8);

          // Coils / Springs draw
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(screenX + 8, obs.y + obs.height - 8);
          ctx.lineTo(screenX + 14, obs.y + 4);
          ctx.moveTo(screenX + obs.width - 8, obs.y + obs.height - 8);
          ctx.lineTo(screenX + obs.width - 14, obs.y + 4);
          ctx.stroke();

          // Platform top pad
          ctx.fillStyle = '#f43f5e'; // Rose platform
          ctx.fillRect(screenX + 3, obs.y, obs.width - 6, 7);
          ctx.strokeRect(screenX + 3, obs.y, obs.width - 6, 7);
        }

        ctx.restore();
      }
    });

    // 4b. Draw Incoming Off-screen Obstacle Warning Badges
    const pX = playerRef.current.x;
    obstaclesRef.current.forEach((obs) => {
      const screenX = obs.x - camX;
      // If obstacle is coming up ahead but still offscreen (within 800px)
      if (screenX > width && screenX < width + 800) {
        ctx.save();
        // Position warning indicator gracefully on the right edge of the screen
        const warningY = Math.min(320, Math.max(90, obs.y));
        const blink = Math.floor(timeElapsedRef.current / 5) % 2 === 0;

        let badgeColor = '#94a3b8'; // Slate
        let labelIcon = '⚠️';
        let isHazard = true;

        if (obs.type === 'mud') {
          badgeColor = '#b45309'; // amber-700
          labelIcon = '泥';
        } else if (obs.type === 'rock') {
          badgeColor = '#4b5563'; // gray-600
          labelIcon = '岩';
        } else if (obs.type === 'spike') {
          badgeColor = '#dc2626'; // red-600
          labelIcon = '棘';
        } else if (obs.type === 'speed_boost') {
          badgeColor = '#06b6d4'; // cyan-600
          labelIcon = '▶';
          isHazard = false;
        } else if (obs.type === 'trampoline') {
          badgeColor = '#ec4899'; // pink-500
          labelIcon = '▲';
          isHazard = false;
        }

        const distanceM = Math.round((obs.x - pX) / 10);
        if (distanceM > 0) {
          // Glow or highlight for hazard blinking
          if (isHazard && blink) {
            ctx.shadowBlur = 10;
            ctx.shadowColor = badgeColor;
          }

          // Draw a small indicator arrow pointing right/left
          ctx.fillStyle = badgeColor;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;

          const badgeX = width - 60;
          const badgeWidth = 52;
          const badgeHeight = 22;

          // Draw container pill
          ctx.beginPath();
          ctx.roundRect(badgeX, warningY - 11, badgeWidth, badgeHeight, 6);
          ctx.fill();
          ctx.stroke();

          // Draw small triangle index tag
          ctx.fillStyle = badgeColor;
          ctx.beginPath();
          ctx.moveTo(badgeX - 4, warningY);
          ctx.lineTo(badgeX, warningY - 5);
          ctx.lineTo(badgeX, warningY + 5);
          ctx.closePath();
          ctx.fill();

          // Text inside label
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${labelIcon} ${distanceM}m`, badgeX + 26, warningY + 1);
        }

        ctx.restore();
      }
    });

    // 5. Draw Collectibles
    collectiblesRef.current.forEach((coll) => {
      if (!coll.isCollected && coll.x + coll.width - camX > -30 && coll.x - camX < width + 30) {
        ctx.save();
        const screenX = coll.x - camX;
        // Hover float animation sine effect
        const hoverOffsetY = Math.sin(timeElapsedRef.current * 0.08 + coll.x) * 6;
        const currentY = coll.y + hoverOffsetY;

        if (coll.type === 'carrot') {
          // Draw Orange Carrot
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.moveTo(screenX + coll.width/2, currentY + coll.height);
          ctx.quadraticCurveTo(screenX + coll.width, currentY + coll.height * 0.3, screenX + coll.width, currentY);
          ctx.lineTo(screenX, currentY);
          ctx.quadraticCurveTo(screenX, currentY + coll.height * 0.3, screenX + coll.width/2, currentY + coll.height);
          ctx.fill();
          // Green leaves
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.ellipse(screenX + coll.width/2 - 4, currentY - 6, 4, 8, -Math.PI / 6, 0, Math.PI * 2);
          ctx.ellipse(screenX + coll.width/2 + 4, currentY - 6, 4, 8, Math.PI / 6, 0, Math.PI * 2);
          ctx.fill();
        } else if (coll.type === 'lettuce') {
          // Green Lettuce
          ctx.fillStyle = '#10b981';
          ctx.beginPath();
          ctx.arc(screenX + coll.width/2, currentY + coll.height/2, coll.width/2, 0, Math.PI * 2);
          ctx.fill();
          // Ruffled lettuce edges
          ctx.fillStyle = '#34d399';
          ctx.beginPath();
          ctx.arc(screenX + 5, currentY + 12, 6, 0, Math.PI*2);
          ctx.arc(screenX + 19, currentY + 12, 6, 0, Math.PI*2);
          ctx.arc(screenX + 12, currentY + 5, 6, 0, Math.PI*2);
          ctx.fill();
        } else if (coll.type === 'star') {
          // Shiny Gold Star
          ctx.fillStyle = '#eab308';
          ctx.shadowBlur = 10;
          ctx.shadowColor = '#facc15';
          ctx.beginPath();
          const pCount = 5;
          const cx = screenX + coll.width/2;
          const cy = currentY + coll.height/2;
          const outerRad = coll.width/2;
          const innerRad = coll.width/4;
          let rot = Math.PI / 2 * 3;
          let stepAngle = Math.PI / pCount;

          ctx.moveTo(cx, cy - outerRad);
          for (let i = 0; i < pCount; i++) {
            ctx.lineTo(cx + Math.cos(rot) * outerRad, cy + Math.sin(rot) * outerRad);
            rot += stepAngle;
            ctx.lineTo(cx + Math.cos(rot) * innerRad, cy + Math.sin(rot) * innerRad);
            rot += stepAngle;
          }
          ctx.closePath();
          ctx.fill();
        }

        ctx.restore();
      }
    });

    // 6. Draw Goal flags & ending checkpoint layout
    const goalScreenX = stage.length - camX;
    if (goalScreenX > -500) {
      ctx.save();
      // Draw Goal posts
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(goalScreenX, 350);
      ctx.lineTo(goalScreenX, 150);
      ctx.stroke();

      // Chequered flag
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(goalScreenX, 150, 100, 60);
      ctx.fillStyle = '#000000';
      const boxSize = 10;
      for (let fy = 0; fy < 60; fy += boxSize) {
        for (let fx = 0; fx < 100; fx += boxSize) {
          if (((fx / boxSize) + (fy / boxSize)) % 2 === 0) {
            ctx.fillRect(goalScreenX + fx, 150 + fy, boxSize, boxSize);
          }
        }
      }

      // Goal text label
      ctx.fillStyle = '#374151';
      ctx.font = 'bold 20px "Inter", sans-serif';
      ctx.fillText('FINISH!', goalScreenX + 10, 130);
      ctx.restore();
    }

    // 7. Draw Characters (Rabbit and Turtle)
    const drawChar = (char: Player) => {
      const sx = char.x - camX;
      const sy = char.y;

      ctx.save();

      // Damage flashing effect
      if (char.isInvincible && Math.floor(timeElapsedRef.current / 4) % 2 === 0) {
        ctx.globalAlpha = 0.45;
      }

      // Draw specialized assets based on character type
      if (char.characterType === 'rabbit') {
        // --- RABBIT (うさぎ) RENDERING ---
        const bobOffset = Math.sin(timeElapsedRef.current * 0.2) * 2;
        
        // Glow if invulnerable / dashing
        if (char.boostTimer > 0) {
          ctx.shadowBlur = 15;
          ctx.shadowColor = '#f97316';
        } else if (char.isInvincible) {
          ctx.shadowBlur = 8;
          ctx.shadowColor = '#eab308';
        }

        // Sleeping state modifier
        if (char.isSleeping) {
          ctx.translate(sx + char.width / 2, sy + char.height / 2);
          ctx.rotate(0.2); // slight tip-over
          ctx.translate(-(sx + char.width/2), -(sy + char.height/2));
        }

        // Fluffy body tails
        ctx.fillStyle = '#f4f4f5'; // zinc-100
        ctx.beginPath();
        ctx.arc(sx + 12, sy + char.height - 18 + bobOffset, 9, 0, Math.PI * 2); // Tail
        ctx.fill();

        // Main body torso
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(sx + char.width * 0.5, sy + char.height * 0.6 + bobOffset, char.width * 0.4, char.height * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();

        // Fluffy head
        ctx.beginPath();
        ctx.arc(sx + char.width * 0.72, sy + char.height * 0.35 + bobOffset, 14, 0, Math.PI * 2);
        ctx.fill();

        // Pink ears
        ctx.fillStyle = '#fee2e2'; // Light pink core
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5;
        
        ctx.beginPath();
        // Left Ear
        ctx.ellipse(sx + char.width * 0.62, sy + char.height * 0.1 - bobOffset, 4, 12, -Math.PI / 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fill();

        ctx.beginPath();
        // Right Ear
        ctx.ellipse(sx + char.width * 0.75, sy + char.height * 0.1 - bobOffset, 4, 12, Math.PI / 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fill();

        // Eyes
        ctx.fillStyle = '#0f172a';
        if (char.isSleeping) {
          // Closed sleeping eye
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(sx + char.width * 0.75, sy + char.height * 0.35, 3, 0, Math.PI);
          ctx.stroke();
        } else {
          // Lively running eyes
          ctx.beginPath();
          ctx.arc(sx + char.width * 0.78, sy + char.height * 0.34 + bobOffset, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Mud spots if slowed
        if (char.mudSlowTimer > 0) {
          ctx.fillStyle = '#7c2d12';
          ctx.beginPath();
          ctx.arc(sx + char.width * 0.45, sy + char.height * 0.65, 5, 0, Math.PI * 2);
          ctx.arc(sx + char.width * 0.6, sy + char.height * 0.6, 3, 0, Math.PI * 2);
          ctx.fill();
        }

      } else {
        // --- TURTLE (かめ) RENDERING ---
        if (char.isShellSpinning) {
          // Spinning green disk shell
          ctx.translate(sx + char.width/2, sy + char.height/2);
          ctx.rotate(timeElapsedRef.current * 0.18);
          
          // Draw outer shell ridges in rotation
          ctx.fillStyle = '#15803d'; // green-700
          ctx.beginPath();
          ctx.arc(0, 0, char.width * 0.46, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#16a34a'; // green-600
          ctx.beginPath();
          ctx.arc(0, 0, char.width * 0.4, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#15803d';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(-15, 0);
          ctx.lineTo(15, 0);
          ctx.moveTo(0, -15);
          ctx.lineTo(0, 15);
          ctx.stroke();
          
        } else {
          // Normal Running Turtle
          const bounceOffset = Math.sin(timeElapsedRef.current * 0.24) * 1.5;
          
          // Legs
          ctx.fillStyle = '#fef08a'; // yellow-200 flesh
          ctx.beginPath();
          // Front leg
          ctx.ellipse(sx + char.width * 0.7, sy + char.height * 0.82 + Math.max(0, bounceOffset), 6, 8, Math.PI / 12, 0, Math.PI * 2);
          // Back leg
          ctx.ellipse(sx + char.width * 0.25, sy + char.height * 0.82 - Math.min(0, bounceOffset), 6, 8, -Math.PI / 12, 0, Math.PI * 2);
          ctx.fill();

          // Turtle Head
          ctx.beginPath();
          ctx.arc(sx + char.width * 0.8, sy + char.height * 0.4 + bounceOffset, 10, 0, Math.PI * 2);
          ctx.fill();

          // Eye
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(sx + char.width * 0.83, sy + char.height * 0.38 + bounceOffset, 2, 0, Math.PI * 2);
          ctx.fill();

          // Outer hard shell
          ctx.fillStyle = '#16a34a'; // green-600
          ctx.beginPath();
          // Half dome shell shape
          ctx.arc(sx + char.width * 0.45, sy + char.height * 0.58, char.width * 0.36, Math.PI, 0, false);
          ctx.lineTo(sx + char.width * 0.81, sy + char.height * 0.58);
          ctx.closePath();
          ctx.fill();

          // Shell rim
          ctx.strokeStyle = '#15803d'; // green-700
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(sx + char.width * 0.08, sy + char.height * 0.58);
          ctx.lineTo(sx + char.width * 0.82, sy + char.height * 0.58);
          ctx.stroke();

          // Shell plate decals
          ctx.fillStyle = '#15803d';
          ctx.beginPath();
          ctx.arc(sx + char.width * 0.35, sy + char.height * 0.42, 6, 0, Math.PI * 2);
          ctx.arc(sx + char.width * 0.55, sy + char.height * 0.44, 5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Mud markings
        if (char.mudSlowTimer > 0) {
          ctx.fillStyle = '#7c2d12';
          ctx.beginPath();
          ctx.arc(sx + char.width * 0.4, sy + char.height * 0.5, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw Player pointer label (CPU vs YOU)
      ctx.restore();
      ctx.save();
      ctx.fillStyle = char.isCpu ? '#64748b' : '#3b82f6';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        char.isCpu ? '相手(CPU)' : 'あなた',
        sx + char.width / 2,
        sy - 15
      );
      // Small pointer caret
      ctx.beginPath();
      ctx.moveTo(sx + char.width/2 - 4, sy - 11);
      ctx.lineTo(sx + char.width/2 + 4, sy - 11);
      ctx.lineTo(sx + char.width/2, sy - 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    drawChar(cpuRef.current);
    drawChar(playerRef.current);

    // 8. Draw active Particles FX
    particlesRef.current.forEach((part) => {
      ctx.save();
      ctx.fillStyle = part.color;
      ctx.globalAlpha = part.alpha;

      const screenX = part.x - camX;

      if (part.type === 'sleep') {
        // Draw letter Z
        ctx.font = `bold ${part.size * 1.5}px sans-serif`;
        ctx.fillText('Z', screenX, part.y);
      } else if (part.type === 'star') {
        ctx.beginPath();
        ctx.arc(screenX, part.y, part.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Simple pixelated/circular spark
        ctx.beginPath();
        ctx.arc(screenX, part.y, part.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    });

    // 9. Ground concrete/grass line drawing
    ctx.save();
    ctx.fillStyle = stage.surfaceColor;
    ctx.fillRect(0, 350, width, height - 350);

    // Draw grid/soil markings for continuous movement scroll perception
    ctx.strokeStyle = stage.id === 'grassland' ? '#047857' : stage.id === 'rocky_mountain' ? '#57534e' : '#27272a';
    ctx.lineWidth = 3;
    const interval = 120;
    const offset = camX % interval;
    for (let x = -interval; x < width + interval; x += interval) {
      ctx.beginPath();
      ctx.moveTo(x - offset, 350);
      ctx.lineTo(x - offset - 15, height);
      ctx.stroke();
    }
    
    // Draw surface top high-contrast line
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 350);
    ctx.lineTo(width, 350);
    ctx.stroke();
    ctx.restore();
  };

  // Re-fit canvas layout size safely on resize events
  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;
      canvas.width = container.clientWidth;
      canvas.height = 430; // standard custom height
      drawGame();
    };

    const observer = new ResizeObserver(() => {
      handleResize();
    });

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      observer.disconnect();
    };
  }, [gameState, selectedStageId]);

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 font-sans text-stone-800 antialiased select-none">
      {/* HEADER BAR */}
      <header className="sticky top-0 z-50 flex items-center justify-between border-b border-stone-200 bg-white/95 px-6 py-4 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-emerald-100 p-2 text-emerald-700">
            <Gamepad2 className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-sans text-lg font-bold tracking-tight text-stone-900">
              うさぎとかめ 障害物大レース
            </h1>
            <p className="text-xs text-stone-500">アクション2Dスキル・レース</p>
          </div>
        </div>

        {/* TOP STATUS UTILITIES */}
        <div className="flex items-center gap-2">
          {/* HELP TRIGGER */}
          <button
            onClick={() => setShowHelp(!showHelp)}
            className="flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-stone-600 transition hover:bg-stone-50 active:scale-95"
          >
            <HelpCircle className="h-4 w-4" />
            <span>遊び方</span>
          </button>

          {/* MUTE TOGGLER */}
          <button
            onClick={handleToggleMute}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition active:scale-95 ${
              isMuted 
                ? 'border-red-200 bg-red-50 text-red-600 hover:bg-red-100' 
                : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
            }`}
          >
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            <span>{isMuted ? '消音' : '音量'}</span>
          </button>
        </div>
      </header>

      {/* CORE VIEWPORT */}
      <main className="flex-1 flex flex-col items-center justify-center p-4">
        <AnimatePresence mode="wait">
          {/* 1. START MENU SCREEN */}
          {gameState === 'START' && (
            <motion.div
              layoutId="mainCard"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="w-full max-w-2xl overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl"
            >
              <div className="relative p-8 md:p-12 text-center overflow-hidden">
                {/* Visual background decals */}
                <div className="absolute -left-20 -top-20 h-48 w-48 rounded-full bg-emerald-50 opacity-60 pointer-events-none" />
                <div className="absolute -right-20 -bottom-20 h-56 w-56 rounded-full bg-orange-50 opacity-60 pointer-events-none" />

                <motion.div
                  initial={{ scale: 0.9 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 100 }}
                  className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg"
                >
                  <Trophy className="h-10 w-10" />
                </motion.div>

                <h2 className="mb-4 text-3xl font-extrabold tracking-tight text-stone-900 md:text-4xl">
                  うさぎとかめ <span className="text-emerald-600">障害物大レース</span>
                </h2>
                <p className="mx-auto mb-8 max-w-lg text-stone-600">
                  イソップ寓話の「ウサギとカメ」が超高速2Dアクションレースになって復活！
                  それぞれの弱点やスキルをうまく使いこなして、ライバルに勝利しよう。
                </p>

                <div className="flex flex-col justify-center sm:flex-row gap-4">
                  <button
                    onClick={() => {
                      audio.playStageStart();
                      setGameState('SELECT_CHARACTER');
                    }}
                    className="group flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-8 py-4 font-bold text-white shadow-md transition hover:bg-emerald-700 hover:shadow-lg active:scale-95"
                  >
                    <span>ゲームを始める</span>
                    <ArrowRight className="h-5 w-5 transition group-hover:translate-x-1" />
                  </button>

                  <button
                    onClick={() => setShowHelp(true)}
                    className="flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-8 py-4 font-semibold text-stone-700 transition hover:bg-stone-50 active:scale-95"
                  >
                    <Info className="h-5 w-5 text-stone-500" />
                    <span>特徴・操作説明</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* 2. CHARACTER SELECTION SCREEN */}
          {gameState === 'SELECT_CHARACTER' && (
            <motion.div
              layoutId="mainCard"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="w-full max-w-3xl rounded-2xl border border-stone-200 bg-white p-6 shadow-xl md:p-8"
            >
              <h3 className="mb-2 text-2xl font-extrabold tracking-tight text-stone-900">
                1. キャラクターを選ぼう
              </h3>
              <p className="mb-6 text-sm text-stone-500">
                キャラクターによってベース性能、スキル効果、プレイスタイルが完全に異なります。
              </p>

              <div className="grid gap-6 md:grid-cols-2">
                {/* RABBIT CARD */}
                <button
                  onClick={() => {
                    setSelectedChar('rabbit');
                    audio.playJump();
                  }}
                  className={`relative flex flex-col rounded-2xl border-2 p-6 text-left transition-all ${
                    selectedChar === 'rabbit'
                      ? 'border-emerald-600 bg-emerald-50/40 shadow-md ring-2 ring-emerald-600/20'
                      : 'border-stone-200 bg-white hover:border-stone-300'
                  }`}
                >
                  {selectedChar === 'rabbit' && (
                    <span className="absolute right-4 top-4 rounded-full bg-emerald-600 p-1 text-white">
                      <Check className="h-4 w-4" />
                    </span>
                  )}
                  
                  <div className="mb-4 flex items-center gap-3">
                    <span className="text-4xl">🐇</span>
                    <div>
                      <h4 className="text-xl font-bold text-stone-900">うさぎ (Rabbit)</h4>
                      <span className="text-xs font-semibold text-orange-600">ハイリスク・ハイスピード</span>
                    </div>
                  </div>

                  <p className="mb-4 text-sm text-stone-600">
                    素早いダッシュ力と高い跳躍力が魅力！
                    しかし、**スタミナ制限**があり、にんじんを食べないと途中で眠ってしまいます。
                  </p>

                  <div className="space-y-2 border-t border-stone-200/60 pt-4">
                    <div className="flex items-center gap-1.5 text-xs text-stone-700">
                      <Zap className="h-4 w-4 text-amber-500" />
                      <strong className="font-semibold text-stone-900">スキル1「瞬足ダッシュ」:</strong> 
                      超急加速（要スタミナ）
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-stone-700">
                      <Shield className="h-4 w-4 text-teal-500" />
                      <strong className="font-semibold text-stone-900">スキル2「にんじんバリア」:</strong> 
                      無敵化 ＆ スタミナ回復
                    </div>
                  </div>
                </button>

                {/* TURTLE CARD */}
                <button
                  onClick={() => {
                    setSelectedChar('turtle');
                    audio.playSkill1();
                  }}
                  className={`relative flex flex-col rounded-2xl border-2 p-6 text-left transition-all ${
                    selectedChar === 'turtle'
                      ? 'border-emerald-600 bg-emerald-50/40 shadow-md ring-2 ring-emerald-600/20'
                      : 'border-stone-200 bg-white hover:border-stone-300'
                  }`}
                >
                  {selectedChar === 'turtle' && (
                    <span className="absolute right-4 top-4 rounded-full bg-emerald-600 p-1 text-white">
                      <Check className="h-4 w-4" />
                    </span>
                  )}

                  <div className="mb-4 flex items-center gap-3">
                    <span className="text-4xl">🐢</span>
                    <div>
                      <h4 className="text-xl font-bold text-stone-900">かめ (Turtle)</h4>
                      <span className="text-xs font-semibold text-blue-600">安定重視・障害物クラッシャー</span>
                    </div>
                  </div>

                  <p className="mb-4 text-sm text-stone-600">
                    基本走行はゆっくりですが、スタミナ制限なく安定！
                    専用スキルで障害物をなぎ倒しながら、粘り強く進めます。
                  </p>

                  <div className="space-y-2 border-t border-stone-200/60 pt-4">
                    <div className="flex items-center gap-1.5 text-xs text-stone-700">
                      <Zap className="h-4 w-4 text-amber-500" />
                      <strong className="font-semibold text-stone-900">スキル1「こうらスピン」:</strong> 
                      こうらに籠もり急発進、岩を粉砕！
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-stone-700">
                      <Shield className="h-4 w-4 text-teal-500" />
                      <strong className="font-semibold text-stone-900">スキル2「ウォータージェット」:</strong> 
                      後方に水を吹き出し斜め上へ飛び出す
                    </div>
                  </div>
                </button>
              </div>

              <div className="mt-8 flex justify-end gap-3">
                <button
                  onClick={() => setGameState('START')}
                  className="rounded-xl border border-stone-300 bg-white px-6 py-3 font-semibold text-stone-600 transition hover:bg-stone-50 active:scale-95"
                >
                  戻る
                </button>
                <button
                  onClick={() => setGameState('SELECT_STAGE')}
                  className="flex items-center gap-1.5 rounded-xl bg-stone-900 px-6 py-3 font-bold text-white transition hover:bg-stone-800 active:scale-95"
                >
                  <span>ステージ選択へ</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}

          {/* 3. STAGE SELECTION SCREEN */}
          {gameState === 'SELECT_STAGE' && (
            <motion.div
              layoutId="mainCard"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="w-full max-w-3xl rounded-2xl border border-stone-200 bg-white p-6 shadow-xl md:p-8"
            >
              <h3 className="mb-2 text-2xl font-extrabold tracking-tight text-stone-900">
                2. レースコースを選ぼう
              </h3>
              <p className="mb-6 text-sm text-stone-500">
                各コースには特殊な重力と、特有の障害物・隠しギミックが用意されています。
              </p>

              <div className="flex flex-col gap-4">
                {STAGES.map((stg) => {
                  const isSelected = selectedStageId === stg.id;
                  return (
                    <button
                      key={stg.id}
                      onClick={() => {
                        setSelectedStageId(stg.id);
                        audio.playJump();
                      }}
                      className={`flex flex-col justify-between rounded-xl border-2 p-5 text-left transition-all md:flex-row md:items-center ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50/40 shadow-sm'
                          : 'border-stone-200 bg-white hover:border-stone-300'
                      }`}
                    >
                      <div className="flex-1">
                        <div className="mb-1 flex items-center gap-3">
                          <h4 className="text-lg font-bold text-stone-900">{stg.name}</h4>
                          <span className={`rounded-full px-2.5 py-0.5 text-xxs font-bold tracking-wider ${
                            stg.difficulty === 'EASY' 
                              ? 'bg-emerald-100 text-emerald-800' 
                              : stg.difficulty === 'NORMAL' 
                              ? 'bg-amber-100 text-amber-800' 
                              : 'bg-rose-100 text-rose-800'
                          }`}>
                            {stg.difficulty}
                          </span>
                        </div>
                        <p className="text-sm text-stone-600">{stg.description}</p>
                        <div className="mt-2 flex gap-4 text-xs text-stone-500">
                          <span>コース総長: {stg.length}m</span>
                          <span>重力加速度: {stg.gravity}g</span>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-end md:mt-0">
                        {isSelected ? (
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-white shadow">
                            <Check className="h-5 w-5" />
                          </span>
                        ) : (
                          <div className="h-8 w-8 rounded-full border border-stone-300 bg-stone-50" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-8 flex justify-between gap-3">
                <button
                  onClick={() => setGameState('SELECT_CHARACTER')}
                  className="rounded-xl border border-stone-300 bg-white px-6 py-3 font-semibold text-stone-600 transition hover:bg-stone-50"
                >
                  戻る
                </button>
                <button
                  onClick={startRace}
                  className="flex items-center gap-2 rounded-xl bg-emerald-600 px-8 py-3.5 font-bold text-white shadow-md transition hover:bg-emerald-700 active:scale-95"
                >
                  <span>レース開始！</span>
                  <Play className="h-5 w-5" />
                </button>
              </div>
            </motion.div>
          )}

          {/* 4. ACTIVE PLAYING CANVAS / HUD */}
          {gameState === 'PLAYING' && (
            <motion.div
              layoutId="mainCard"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="relative w-full max-w-5xl rounded-2xl border border-stone-200 bg-white p-4 shadow-2xl md:p-5"
            >
              {/* HUD PROGRESS BAR */}
              <div className="mb-4 flex flex-col gap-3 rounded-xl bg-stone-50 p-3 md:flex-row md:items-center md:justify-between">
                {/* Mini track positioning */}
                <div className="flex-1">
                  <div className="mb-1 flex items-center justify-between text-xs font-semibold text-stone-500">
                    <span>スタート (0m)</span>
                    <span className="text-stone-700 font-bold">コース進捗状況</span>
                    <span>ゴール ({hudStats.stageLength}m)</span>
                  </div>
                  <div className="relative h-4 rounded-full bg-stone-200 overflow-hidden">
                    {/* CPU location caret */}
                    <div 
                      className="absolute top-1/2 -translate-y-1/2 z-10 text-base leading-none transition-all duration-300"
                      style={{ left: `${Math.min(95, (hudStats.cpuX / hudStats.stageLength) * 100)}%` }}
                    >
                      {selectedChar === 'rabbit' ? '🐢' : '🐇'}
                    </div>
                    {/* PLAYER location caret */}
                    <div 
                      className="absolute top-1/2 -translate-y-1/2 z-20 text-lg leading-none transition-all duration-300"
                      style={{ left: `${Math.min(95, (hudStats.playerX / hudStats.stageLength) * 100)}%` }}
                    >
                      {selectedChar === 'rabbit' ? '🐇' : '🐢'}
                    </div>
                    {/* Fill line for player */}
                    <div 
                      className="h-full rounded-full bg-emerald-500/20"
                      style={{ width: `${Math.min(100, (hudStats.playerX / hudStats.stageLength) * 100)}%` }}
                    />
                  </div>
                </div>

                {/* Score & HUD controls */}
                <div className="flex items-center gap-4 justify-between md:justify-end border-t border-stone-200/60 pt-2.5 md:border-none md:pt-0">
                  <div className="flex gap-4">
                    <div className="text-center">
                      <span className="block text-xxs font-bold text-stone-400">SCORE</span>
                      <strong className="font-mono text-base font-bold text-stone-800">{hudStats.score}</strong>
                    </div>
                    <div className="text-center">
                      <span className="block text-xxs font-bold text-stone-400">SPEED</span>
                      <strong className="font-mono text-base font-bold text-stone-800">{hudStats.speed} km/h</strong>
                    </div>
                  </div>

                  <button
                    onClick={() => setGameState('PAUSED')}
                    className="rounded-lg bg-stone-100 p-2 text-stone-600 transition hover:bg-stone-200 active:scale-95"
                  >
                    <Pause className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* GAME STAGE CANVAS CONTAINER */}
              <div 
                ref={containerRef}
                className="relative overflow-hidden rounded-xl border border-stone-200/80 bg-sky-100"
              >
                {/* Real-time countdown overlay */}
                {countDown !== '' && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/30 backdrop-blur-xxs z-40">
                    <motion.div
                      key={countDown}
                      initial={{ scale: 0.2, opacity: 0 }}
                      animate={{ scale: 1.2, opacity: 1 }}
                      exit={{ scale: 2.0, opacity: 0 }}
                      transition={{ duration: 0.35, ease: "easeOut" }}
                      className="font-mono text-7xl font-black italic text-yellow-400 drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)] md:text-8xl"
                    >
                      {countDown}
                    </motion.div>
                  </div>
                )}

                {/* Character notifications (Sleepy warning, Spin active) */}
                <div className="absolute left-4 top-4 z-30 flex flex-col gap-2">
                  {selectedChar === 'rabbit' && hudStats.playerStamina < 25 && (
                    <div className="animate-pulse rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white shadow">
                      💤 睡魔注意！にんじんを取ろう！
                    </div>
                  )}
                </div>

                <canvas 
                  ref={canvasRef}
                  className="block w-full cursor-pointer touch-none"
                />

                {/* Rabbit Stamina bar overlay on top left */}
                {selectedChar === 'rabbit' && (
                  <div className="absolute left-4 bottom-4 z-30 w-44 rounded-lg bg-black/40 p-2.5 backdrop-blur-xs text-white">
                    <div className="mb-1 flex items-center justify-between text-xs font-semibold">
                      <span>スタミナ</span>
                      <span className={hudStats.playerStamina < 30 ? 'text-red-300 font-bold animate-pulse' : 'text-orange-300'}>
                        {hudStats.playerStamina}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/20 overflow-hidden">
                      <div 
                        className={`h-full rounded-full transition-all duration-150 ${
                          hudStats.playerStamina < 30 ? 'bg-red-500' : 'bg-orange-500'
                        }`}
                        style={{ width: `${hudStats.playerStamina}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* CONTROLS AREA WITH EXTRA DETAILS */}
              <div className="mt-5 grid p-3 gap-5 border border-stone-200 bg-stone-50 rounded-xl md:grid-cols-3">
                {/* JUMP ACTION BUTTON */}
                <div className="flex flex-col items-center justify-center">
                  <button
                    onMouseDown={() => triggerJump(playerRef.current)}
                    onTouchStart={(e) => {
                      e.preventDefault();
                      triggerJump(playerRef.current);
                    }}
                    className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 font-bold text-white shadow-md hover:bg-stone-800 active:scale-95 transition-all text-lg"
                  >
                    <span>ジャンプ</span>
                    <span className="block text-xxs bg-white/20 px-2 py-0.5 rounded uppercase font-semibold">Space / ▲</span>
                  </button>
                  <p className="mt-1 text-xxs text-stone-400">障害物の回避、空中コイン集めに</p>
                </div>

                {/* SKILL 1 ACTION BUTTON */}
                <div className="flex flex-col items-center justify-center">
                  <button
                    disabled={hudStats.skill1CD > 0}
                    onMouseDown={() => triggerSkill1(playerRef.current)}
                    onTouchStart={(e) => {
                      e.preventDefault();
                      triggerSkill1(playerRef.current);
                    }}
                    className={`relative flex h-16 w-full flex-col items-center justify-center rounded-2xl font-bold border shadow-xs transition-all active:scale-95 ${
                      hudStats.skill1CD > 0 
                        ? 'bg-stone-200 border-stone-300 text-stone-400 cursor-not-allowed'
                        : 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600'
                    }`}
                  >
                    {hudStats.skill1CD > 0 && (
                      <div 
                        className="absolute bottom-0 left-0 h-1 bg-stone-400 rounded-b-2xl transition-all"
                        style={{ width: `${(hudStats.skill1CD / hudStats.skill1MaxCD) * 100}%` }}
                      />
                    )}
                    <span className="text-sm font-bold flex items-center gap-1">
                      <Zap className="h-4 w-4" />
                      {selectedChar === 'rabbit' ? '瞬足ダッシュ (Z)' : 'こうらスピン (Z)'}
                    </span>
                    <span className="text-xxs opacity-85 font-semibold">
                      {hudStats.skill1CD > 0 ? `リキャスト: ${Math.round(hudStats.skill1CD / 6)}s` : '即時発動可能'}
                    </span>
                  </button>
                  <p className="mt-1 text-center text-xxs text-stone-400">
                    {selectedChar === 'rabbit' 
                      ? '瞬時に超高速ダッシュ（スタミナ消費大）' 
                      : '高速移動しながら岩をバリバリ粉砕！'
                    }
                  </p>
                </div>

                {/* SKILL 2 ACTION BUTTON */}
                <div className="flex flex-col items-center justify-center">
                  <button
                    disabled={hudStats.skill2CD > 0}
                    onMouseDown={() => triggerSkill2(playerRef.current)}
                    onTouchStart={(e) => {
                      e.preventDefault();
                      triggerSkill2(playerRef.current);
                    }}
                    className={`relative flex h-16 w-full flex-col items-center justify-center rounded-2xl font-bold border shadow-xs transition-all active:scale-95 ${
                      hudStats.skill2CD > 0 
                        ? 'bg-stone-200 border-stone-300 text-stone-400 cursor-not-allowed'
                        : 'bg-emerald-500 hover:bg-emerald-600 text-white border-emerald-600'
                    }`}
                  >
                    {hudStats.skill2CD > 0 && (
                      <div 
                        className="absolute bottom-0 left-0 h-1 bg-stone-400 rounded-b-2xl transition-all"
                        style={{ width: `${(hudStats.skill2CD / hudStats.skill2MaxCD) * 100}%` }}
                      />
                    )}
                    <span className="text-sm font-bold flex items-center gap-1">
                      <Shield className="h-4 w-4" />
                      {selectedChar === 'rabbit' ? 'にんじんバリア (X)' : '水流ブースター (X)'}
                    </span>
                    <span className="text-xxs opacity-85 font-semibold">
                      {hudStats.skill2CD > 0 ? `リキャスト: ${Math.round(hudStats.skill2CD / 6)}s` : '即時発動可能'}
                    </span>
                  </button>
                  <p className="mt-1 text-center text-xxs text-stone-400">
                    {selectedChar === 'rabbit' 
                      ? '無敵シールド展開 ＆ スタミナ大量回復' 
                      : '強烈なウォータージェットで空中に跳ね上がる'
                    }
                  </p>
                </div>
              </div>

              {/* QUICK KEYBOARD HINT */}
              <div className="mt-3 text-center text-xs text-stone-400">
                💡 PCの場合はキーボードの 【 左右矢印 】:加速・微減速 | 【 Space / 上矢印 】:ジャンプ | 【 Z / X 】:スキル でより快適に遊べます。
              </div>
            </motion.div>
          )}

          {/* 5. PAUSED MODAL SCREEN */}
          {gameState === 'PAUSED' && (
            <motion.div
              layoutId="mainCard"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-2xl"
            >
              <h3 className="mb-4 text-2xl font-extrabold tracking-tight text-stone-900">
                ポーズ中 (一時停止)
              </h3>
              <p className="mb-6 text-stone-600">
                ちょっと一息つきましょう。
                心の準備ができたら再開してください！
              </p>

              <div className="flex flex-col gap-3">
                <button
                  onClick={() => setGameState('PLAYING')}
                  className="rounded-xl bg-emerald-600 py-3.5 font-bold text-white transition hover:bg-emerald-700 active:scale-95"
                >
                  レースに戻る
                </button>
                <button
                  onClick={() => {
                    initGame();
                    setGameState('PLAYING');
                  }}
                  className="rounded-xl border border-stone-200 py-3 font-semibold text-stone-700 transition hover:bg-stone-50"
                >
                  最初からやり直す
                </button>
                <button
                  onClick={() => setGameState('START')}
                  className="rounded-xl border border-stone-250 bg-stone-50 py-3 text-sm font-semibold text-stone-600 transition hover:bg-stone-100"
                >
                  タイトル画面へ
                </button>
              </div>
            </motion.div>
          )}

          {/* 6. GAMEOVER RESULTS SCREEN */}
          {gameState === 'GAMEOVER' && gameResult && (
            <motion.div
              layoutId="mainCard"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-8 shadow-2xl"
            >
              <div className="text-center">
                <span className="text-5xl">{gameResult.isWin ? '👑' : '🏁'}</span>
                <h3 className={`mt-3 text-3xl font-black tracking-tight ${
                  gameResult.isWin ? 'text-emerald-600' : 'text-stone-700'
                }`}>
                  {gameResult.isWin ? 'レース勝利！' : 'レース終了！'}
                </h3>
                <p className="mt-1 text-sm text-stone-500">
                  {gameResult.isWin 
                    ? '見事なスキル捌きでゴールイン！' 
                    : 'ライバルに一歩届きませんでした...'
                  }
                </p>
              </div>

              {/* RATING DETAILS BOARD */}
              <div className="my-6 space-y-3.5 rounded-xl bg-stone-50 p-5">
                <div className="flex justify-between border-b border-stone-200/50 pb-2 text-sm font-medium">
                  <span className="text-stone-500">操作キャラクター:</span>
                  <span className="font-bold text-stone-800">
                    {selectedChar === 'rabbit' ? '🐇 うさぎ' : '🐢 かめ'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-stone-200/50 pb-2 text-sm font-medium">
                  <span className="text-stone-500">あなたのタイム:</span>
                  <span className="font-mono font-bold text-stone-900">{gameResult.playerTime} 秒</span>
                </div>
                <div className="flex justify-between border-b border-stone-200/50 pb-2 text-sm font-medium">
                  <span className="text-stone-500">ライバルタイム:</span>
                  <span className="font-mono font-bold text-stone-500">{gameResult.cpuTime} 秒</span>
                </div>
                <div className="flex justify-between pt-1 text-sm font-medium">
                  <span className="text-stone-600 font-extrabold text-md">最終総合スコア:</span>
                  <span className="font-mono text-lg font-black text-emerald-600">{gameResult.score} 点</span>
                </div>
              </div>

              {/* RETRY ACTIONS */}
              <div className="flex flex-col gap-3">
                <button
                  onClick={() => {
                    startRace();
                  }}
                  className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 font-bold text-white shadow-md transition hover:bg-emerald-700 active:scale-95"
                >
                  <RotateCcw className="h-5 w-5" />
                  <span>もう一度走る</span>
                </button>
                <button
                  onClick={() => setGameState('SELECT_CHARACTER')}
                  className="rounded-xl border border-stone-300 bg-white py-3 font-semibold text-stone-700 transition hover:bg-stone-50"
                >
                  キャラ・ステージ選択に戻る
                </button>
                <button
                  onClick={() => setGameState('START')}
                  className="rounded-xl bg-stone-100 py-2.5 text-xs font-semibold text-stone-600 transition hover:bg-stone-200"
                >
                  タイトル画面へ
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* DETAILED INSTRUCTIONS DRAWER DIALOGOVERLAY */}
      <AnimatePresence>
        {showHelp && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
            onClick={() => setShowHelp(false)}
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl overflow-y-auto max-h-[90vh]"
            >
              <div className="mb-4 flex items-center justify-between border-b border-stone-100 pb-3">
                <h4 className="text-xl font-extrabold text-stone-900 flex items-center gap-2">
                  <HelpCircle className="h-5 w-5 text-emerald-600" />
                  <span>ゲーム内容 ＆ 操作ルール</span>
                </h4>
                <button
                  onClick={() => setShowHelp(false)}
                  className="rounded-full bg-stone-100 p-1.5 text-stone-500 hover:bg-stone-200"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-4 text-xs text-stone-600 leading-relaxed">
                <div>
                  <h5 className="mb-1 text-sm font-bold text-stone-800">🎯 勝敗判定</h5>
                  <p>
                    ライバル「CPU」より先に、右側のゴールライン（Chequered Flag）にたどり着いた方が勝者です！
                  </p>
                </div>

                <div>
                  <h5 className="mb-1 text-sm font-bold text-stone-800">🐇 うさぎのプレイスタイル</h5>
                  <ul className="list-disc pl-4 space-y-1">
                    <li><strong className="text-stone-800">メリット:</strong> ベース走力が圧倒的に速く、ジャンプも非常に高い。</li>
                    <li><strong className="text-stone-800">デメリット:</strong> 走り続けると画面下の「スタミナ」が消耗。ゼロになると、2.5秒間その場で熟睡してしまいます。</li>
                    <li><strong className="text-stone-800">にんじん（オレンジ）:</strong> 食べるとスタミナ回復。</li>
                  </ul>
                </div>

                <div>
                  <h5 className="mb-1 text-sm font-bold text-stone-800">🐢 かめのプレイスタイル</h5>
                  <ul className="list-disc pl-4 space-y-1">
                    <li><strong className="text-stone-800">メリット:</strong> スタミナ限界なし。スキル「こうらスピン」で岩などの障害物を砕いて進めます。</li>
                    <li><strong className="text-stone-800">デメリット:</strong> 基本走行がゆっくり。水流ブーストや正確な障害物回避でカバーしよう。</li>
                    <li><strong className="text-stone-800">レタス（グリーン）:</strong> 食べると移動速度が大きくブースト。</li>
                  </ul>
                </div>

                <div>
                  <h5 className="mb-1 text-sm font-bold text-stone-800">⚠️ ギミック・障害物</h5>
                  <ul className="list-disc pl-4 space-y-1">
                    <li><strong className="text-stone-800">ドロ沼（茶色）:</strong> 触れると一定時間移動速度がガクンと遅くなります。</li>
                    <li><strong className="text-stone-800">岩（グレー）:</strong> ぶつかると跳ね返され短時間の硬直。</li>
                    <li><strong className="text-stone-800">赤いトゲ:</strong> 痛恨！ 大きくノックバックされ、スコアも減少。</li>
                    <li><strong className="text-stone-800">加速パネル（青）:</strong> 触れると超高速移動ブーストがかかります！</li>
                    <li><strong className="text-stone-800">トランポリン:</strong> 上に乗ると大ジャンプ。高い位置のアイテムを回収するチャンス。</li>
                  </ul>
                </div>

                <div>
                  <h5 className="mb-1 text-sm font-bold text-stone-800">⌨️ キーボード操作</h5>
                  <div className="grid grid-cols-2 gap-2 bg-stone-50 p-2.5 rounded-lg border border-stone-200 text-xxs font-mono">
                    <div>【 左右 矢印 】 or 【 A / D 】</div>
                    <div className="text-stone-500">左右旋回・加速調整</div>
                    <div>【 Space 】 or 【 W / 上 】</div>
                    <div className="text-stone-500">ジャンプ</div>
                    <div>【 Z キー 】</div>
                    <div className="text-stone-500">スキル 1 発動</div>
                    <div>【 X キー 】</div>
                    <div className="text-stone-500">スキル 2 発動</div>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setShowHelp(false)}
                className="mt-6 w-full rounded-xl bg-stone-900 py-3 font-semibold text-white hover:bg-stone-800"
              >
                理解しました！閉じる
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* FOOTER */}
      <footer className="border-t border-stone-200 bg-white py-4 text-center text-xs text-stone-400">
        うさぎとかめ 障害物大レース © 2026. すべてのデータは安全にローカルで永続処理されます。
      </footer>
    </div>
  );
}
