/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import * as THREE from 'three';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Sun, 
  Moon, 
  Battery, 
  Zap, 
  TrendingUp, 
  AlertTriangle, 
  Home, 
  ShoppingBag, 
  Cpu, 
  Coins, 
  ChevronRight,
  RefreshCw,
  Trophy,
  User,
  Sprout,
  Warehouse,
  Wind,
  Store,
  Play,
  RotateCcw,
  ZapOff
} from 'lucide-react';
import { BuildingType, GridCell, GameState } from './types';
import { getLevelGrid, POWER_CONSTANTS } from './constants';

const GRID_SIZE = 25;
const Fe = 2; // Voxel Size

export default function App() {
  const [level, setLevel] = useState(10);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [showIntro, setShowIntro] = useState(true);
  const [introTimer, setIntroTimer] = useState(120);

  const containerRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const threeRef = React.useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    voxels: Map<string, THREE.Mesh>;
    player: THREE.Group;
    raycaster: THREE.Raycaster;
  } | null>(null);

  // Initialize Level
  const initLevel = useCallback((l: number) => {
    const rawGrid = getLevelGrid(l);
    
    // Categorization: 2 Mega, 3 Large, 5 Medium, 10 Small
    const businessPool = [
       ...Array(2).fill('MEGA'),
       ...Array(3).fill('LARGE'),
       ...Array(5).fill('MEDIUM'),
       ...Array(10).fill('SMALL')
    ];
    // Shuffle the pool for variety
    for (let i = businessPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [businessPool[i], businessPool[j]] = [businessPool[j], businessPool[i]];
    }

    let bIdx = 0;

    const grid: GridCell[][] = rawGrid.map((row, y) => 
      row.map((val, x) => {
        let type = BuildingType.EMPTY;
        if (val === 1) type = BuildingType.RESIDENTIAL;
        else if (val === 2) type = BuildingType.ROAD;
        else if (val === 3) type = BuildingType.WATER;
        else if (val === 4) type = BuildingType.COMMERCIAL;
        else if (val === 5) type = BuildingType.INDUSTRIAL;
        else if (val === 6) type = BuildingType.FARMLAND;
        else if (val === 7) type = BuildingType.SAND;
        else if (val === 8) type = BuildingType.MOUNTAIN;
        else if (val === 9) type = BuildingType.BRIDGE;
        
        let demand = 0;
        let prod = 0;
        let isSeller = false;
        let sellRadius = 0;

        if (type === BuildingType.RESIDENTIAL) {
          demand = POWER_CONSTANTS.RESIDENTIAL_DEMAND;
        } else if (type === BuildingType.COMMERCIAL) {
          const bCategory = businessPool[bIdx++] || 'SMALL';
          if (bCategory === 'MEGA') {
            // One Factory (INDUSTRIAL), one Walmart (COMMERCIAL)
            if (bIdx % 2 === 0) {
              type = BuildingType.INDUSTRIAL;
            } else {
              type = BuildingType.COMMERCIAL;
            }
            demand = POWER_CONSTANTS.BUSINESS_MEGA_DEMAND;
            prod = POWER_CONSTANTS.BUSINESS_MEGA_PROD;
          } else if (bCategory === 'LARGE') {
            type = BuildingType.FARMLAND;
            demand = POWER_CONSTANTS.BUSINESS_LARGE_DEMAND;
            prod = POWER_CONSTANTS.BUSINESS_LARGE_PROD;
          } else if (bCategory === 'MEDIUM') {
            type = BuildingType.COMMERCIAL;
            demand = POWER_CONSTANTS.BUSINESS_MEDIUM_DEMAND;
            prod = POWER_CONSTANTS.BUSINESS_MEDIUM_PROD;
          } else {
            type = BuildingType.COMMERCIAL;
            demand = POWER_CONSTANTS.BUSINESS_SMALL_DEMAND;
            prod = POWER_CONSTANTS.BUSINESS_SMALL_PROD;
          }
          isSeller = true; // Businesses are always sellers
          sellRadius = 15; // Large radius for businesses
        }

        return {
          x, y, id: `${x}-${y}`,
          type,
          isPowered: false,
          energyDemand: demand,
          energyProduction: prod,
          connectedTo: [],
          upgradeLevel: 0,
          isSeller: isSeller,
          sellRadius: sellRadius
        };
      })
    );

    // Initial player and hub position
    const startX = level === 10 ? 18 : 0;
    const startY = level === 10 ? 22 : 0;
    
    grid[startY][startX] = { 
      ...grid[startY][startX], 
      type: BuildingType.CITY_HUB, 
      id: `${startX}-${startY}`, 
      energyDemand: 0, 
      energyProduction: 0, 
      isPowered: true 
    };

    setGameState({
      level: l,
      budget: l === 10 ? 10000 : POWER_CONSTANTS.INITIAL_BUDGET, // Extra for large map
      cityHubBattery: 100,
      maxBattery: 500,
      timeOfDay: 6,
      isDaytime: true,
      utilityRate: POWER_CONSTANTS.UTILITY_BASE_RATE,
      grid,
      isGameOver: false,
      totalIndependence: 0,
      playerPos: { x: startX, y: startY }
    });
  }, [level]);

  useEffect(() => {
    initLevel(level);
  }, [level, initLevel]);

  // Rebuild Voxel World when grid changes
  useEffect(() => {
    if (!canvasRef.current || !gameState) return;

    if (!threeRef.current) {
      // Setup Scene
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#110D21');
      scene.fog = new THREE.FogExp2('#110D21', 0.01);

      // Setup Camera
      const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
      camera.position.set(0, 40, 60);
      camera.lookAt(0, 0, 0);

      // Setup Renderer
      const renderer = new THREE.WebGLRenderer({ 
        canvas: canvasRef.current, 
        antialias: true,
        alpha: true 
      });
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;

      // Setup Lights
      const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
      scene.add(ambientLight);

      const sunLight = new THREE.DirectionalLight(0xffffff, 1.5);
      sunLight.position.set(50, 100, 50);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      scene.add(sunLight);

      // Player Mock
      const playerGroup = new THREE.Group();
      const playerBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 1.2, 0.5),
        new THREE.MeshStandardMaterial({ color: '#ffcc00' })
      );
      playerBody.position.y = 0.6;
      playerBody.castShadow = true;
      playerGroup.add(playerBody);
      scene.add(playerGroup);

      threeRef.current = {
        scene,
        camera,
        renderer,
        voxels: new Map(),
        player: playerGroup,
        raycaster: new THREE.Raycaster()
      };
    }

    const { scene, voxels } = threeRef.current;
    
    // Clear old voxels
    voxels.forEach(mesh => scene.remove(mesh));
    voxels.clear();

    const geometry = new THREE.BoxGeometry(Fe, Fe, Fe);
    
    gameState.grid.forEach((row, y) => {
      row.forEach((cell, x) => {
        let color = '#2d6a4f'; // Default grass
        let emissive = '#000000';
        let opacity = 1.0;
        let transparent = false;

        if (cell.type === BuildingType.WATER) { color = '#4fa3e3'; opacity = 0.6; transparent = true; }
        else if (cell.type === BuildingType.SAND) color = '#f5e08d';
        else if (cell.type === BuildingType.ROAD || cell.type === BuildingType.BRIDGE) color = '#5c6975';
        else if (cell.type === BuildingType.MOUNTAIN) color = '#94a3b8';
        else if (cell.type === BuildingType.RESIDENTIAL) {
           color = cell.isPowered ? '#3b82f6' : '#2980b9';
           if (cell.upgradeLevel > 0) emissive = '#3b82f6';
        }
        else if (cell.type === BuildingType.COMMERCIAL || cell.type === BuildingType.INDUSTRIAL) color = '#f43f5e';
        else if (cell.type === BuildingType.FARMLAND) color = '#d97706';
        else if (cell.type === BuildingType.CITY_HUB) { color = '#10b981'; emissive = '#10b981'; }

        if (cell.type !== BuildingType.EMPTY) {
           const material = new THREE.MeshStandardMaterial({ 
             color, 
             emissive, 
             emissiveIntensity: cell.isPowered ? 1.5 : 0.2,
             transparent,
             opacity
           });
           const mesh = new THREE.Mesh(geometry, material);
           mesh.position.set(
             (x - GRID_SIZE/2) * Fe, 
             0, 
             (y - GRID_SIZE/2) * Fe
           );
           mesh.receiveShadow = true;
           mesh.castShadow = true;
           scene.add(mesh);
           voxels.set(cell.id, mesh);
        }
      });
    });

    // Update Player Position in 3D
    threeRef.current.player.position.set(
      (gameState.playerPos.x - GRID_SIZE/2) * Fe,
      Fe/2,
      (gameState.playerPos.y - GRID_SIZE/2) * Fe
    );

    // Animation Frame
    let frameId: number;
    const animate = () => {
      if (!threeRef.current) return;
      const { renderer, scene, camera, player } = threeRef.current;
      
      // Smooth Camera Follow
      const targetPos = player.position.clone().add(new THREE.Vector3(20, 30, 40));
      camera.position.lerp(targetPos, 0.05);
      camera.lookAt(player.position);
      
      renderer.render(scene, camera);
      frameId = requestAnimationFrame(animate);
    };
    animate();

    return () => cancelAnimationFrame(frameId);
  }, [gameState?.level, gameState?.grid, gameState?.playerPos]);

  // Handle Resize
  useEffect(() => {
    const handleResize = () => {
       if (threeRef.current) {
         const { camera, renderer } = threeRef.current;
         camera.aspect = window.innerWidth / window.innerHeight;
         camera.updateProjectionMatrix();
         renderer.setSize(window.innerWidth, window.innerHeight);
       }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Intro Countdown
  useEffect(() => {
    if (!showIntro) return;
    const timer = setInterval(() => {
      setIntroTimer(prev => {
        if (prev <= 1) {
          setShowIntro(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [showIntro]);

  // Movement Logic
  useEffect(() => {
    if (showIntro || !gameState || gameState.isGameOver || isPaused) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      setGameState(prev => {
        if (!prev) return null;
        let { x, y } = prev.playerPos;
        if (e.key === 'ArrowUp' || e.key === 'w') y = Math.max(0, y - 1);
        if (e.key === 'ArrowDown' || e.key === 's') y = Math.min(GRID_SIZE - 1, y + 1);
        if (e.key === 'ArrowLeft' || e.key === 'a') x = Math.max(0, x - 1);
        if (e.key === 'ArrowRight' || e.key === 'd') x = Math.min(GRID_SIZE - 1, x + 1);
        return { ...prev, playerPos: { x, y } };
      });
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showIntro, gameState?.isGameOver, isPaused]);

  // Game Loop
  useEffect(() => {
    if (showIntro || !gameState || gameState.isGameOver || isPaused) return;

    const timer = setInterval(() => {
      setGameState(prev => {
        if (!prev) return null;

        let nextTime = prev.timeOfDay + 0.1;
        if (nextTime >= 24) nextTime = 0;
        
        const isDay = nextTime > 6 && nextTime < 18;
        
        let weatherModifier = 1.0;
        let demandModifier = 1.0;
        const isHeatwave = prev.level <= 5 && prev.timeOfDay > 12 && prev.timeOfDay < 17 && Math.random() > 0.98;
        const isCloudy = prev.level <= 5 && Math.sin(prev.timeOfDay / 2) > 0.7;

        if (isCloudy) weatherModifier = 0.3;
        if (isHeatwave) {
          demandModifier = 2.5;
          setMessage("HEATWAVE! Energy demand is soaring!");
        }

        const solarMultiplier = isDay ? Math.sin((nextTime - 6) / 12 * Math.PI) * weatherModifier : 0;
        
        let totalProduction = 0;
        let totalDemand = 0;

        const currentRate = prev.level === 1 
          ? POWER_CONSTANTS.UTILITY_SURGE_RATE * 5 
          : (Math.random() > 0.95 ? POWER_CONSTANTS.UTILITY_SURGE_RATE : POWER_CONSTANTS.UTILITY_BASE_RATE);

        const newGrid = prev.grid.map(row => row.map(cell => {
          if (cell.type === BuildingType.EMPTY || cell.type === BuildingType.ROAD || cell.type === BuildingType.WATER || cell.type === BuildingType.MOUNTAIN || cell.type === BuildingType.SAND) return cell;
          
          let prod = cell.energyProduction * solarMultiplier;
          let demand = cell.energyDemand * demandModifier;
          
          if (cell.type === BuildingType.RESIDENTIAL && cell.upgradeLevel > 0) {
            prod = (cell.upgradeLevel * 2) * solarMultiplier;
          }

          totalProduction += prod;
          totalDemand += demand;

          return { ...cell, energyProduction: prod, currentDemand: demand };
        }));

        // Find all peer sellers
        const peerSellers: GridCell[] = [];
        newGrid.forEach(row => row.forEach(cell => {
           if (cell.isSeller && (cell.energyProduction > 0)) {
             peerSellers.push(cell);
           }
        }));

        // P2P Distribution: Local first
        newGrid.forEach(row => row.forEach(cell => {
          if (cell.type === BuildingType.RESIDENTIAL && cell.currentDemand! > 0) {
            // Find closest seller with surplus
            for (const seller of peerSellers) {
               const dist = Math.sqrt(Math.pow(cell.x - seller.x, 2) + Math.pow(cell.y - seller.y, 2));
               if (dist <= seller.sellRadius!) {
                 const supply = Math.min(cell.currentDemand!, seller.energyProduction);
                 cell.currentDemand! -= supply;
                 totalDemand -= supply; // Reduced demand from hub
                 // We don't deduct from seller energyProduction here because multiple neighbors can share it
                 // in this simplified model, or we can make it a pool. 
                 // For now, let's say sellers are infinite within their capacity per tick.
               }
               if (cell.currentDemand! <= 0) break;
            }
          }
        }));

        let nextBattery = prev.cityHubBattery + ((totalProduction - totalDemand) / 10);
        let nextBudget = prev.budget;

        if (nextBattery < 0) {
          nextBudget -= Math.abs(nextBattery) * currentRate;
          nextBattery = 0;
        } else if (nextBattery > prev.maxBattery) {
          nextBattery = prev.maxBattery;
        }

        const allPowered = nextBattery > 0 || (p2pProduction - totalDemand) >= 0;
        newGrid.forEach(row => row.forEach(c => {
          if (c.type !== BuildingType.EMPTY) c.isPowered = allPowered;
        }));

        const independence = totalDemand > 0 ? Math.min(100, Math.round((totalProduction / totalDemand) * 100)) : 100;

        if (nextBudget <= 0) return { ...prev, isGameOver: true, budget: 0 };

        return {
          ...prev,
          timeOfDay: nextTime,
          isDaytime: isDay,
          utilityRate: currentRate,
          budget: nextBudget,
          cityHubBattery: nextBattery,
          grid: newGrid,
          totalIndependence: independence
        };
      });
    }, 200);

    return () => clearInterval(timer);
  }, [showIntro, gameState?.isGameOver, isPaused]);

  const upgradeSelected = () => {
    if (showIntro || !gameState) return;
    const { x, y } = gameState.playerPos;
    const cell = gameState.grid[y][x];
    
    if (cell.type === BuildingType.RESIDENTIAL && gameState.budget >= POWER_CONSTANTS.UPGRADE_COST) {
      const newGrid = [...gameState.grid];
      const newLevel = cell.upgradeLevel + 1;
      const isNowSeller = newLevel >= POWER_CONSTANTS.SELL_RADIUS_MIN_LEVEL;
      
      newGrid[y][x] = { 
        ...cell, 
        upgradeLevel: newLevel,
        isSeller: isNowSeller,
        sellRadius: isNowSeller ? 5 : 0,
        energyDemand: cell.energyDemand * 0.9 // Efficiency gain
      };
      
      setGameState({ ...gameState, grid: newGrid, budget: gameState.budget - POWER_CONSTANTS.UPGRADE_COST });
      setMessage(isNowSeller ? "Level 3 reached! This home is now a Local Seller." : `Home upgraded to Level ${newLevel}.`);
    } else if (cell.type === BuildingType.EMPTY && gameState.budget >= POWER_CONSTANTS.SOLAR_COST) {
      const newGrid = [...gameState.grid];
      newGrid[y][x] = { 
        ...cell, 
        type: BuildingType.SOLAR_ARRAY, 
        energyDemand: 0, 
        energyProduction: 10,
        upgradeLevel: 1,
        isSeller: true,
        sellRadius: 10
      };
      setGameState({ ...gameState, grid: newGrid, budget: gameState.budget - POWER_CONSTANTS.SOLAR_COST });
      setMessage("A new community array rises above the fields.");
    }
  };

  const nextLevel = () => {
    if (level > 1) setLevel(level - 1);
  };

  const formatTime = (time: number) => {
    const h = Math.floor(time);
    const m = Math.floor((time % 1) * 60);
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  };

  if (!gameState) return null;

  const currentCell = gameState.grid[gameState.playerPos.y][gameState.playerPos.x];

  const HUD = (
    <div className="fixed top-12 left-1/2 -translate-x-1/2 z-50 flex items-center gap-8 px-12 py-6 glass-panel border-amber-500/20 shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
       <div className="text-center group cursor-pointer">
          <div className="text-[10px] font-mono text-amber-500/50 mb-1 group-hover:text-amber-400 transition-colors">CURRENT_STAGE</div>
          <div className="text-4xl font-black font-mono text-white tracking-tighter">10_1</div>
       </div>

       <div className="h-12 w-px bg-white/10" />

       <div className="text-center">
          <div className="text-[10px] font-mono text-amber-500/50 mb-1">LOCAL_HARVEST</div>
          <div className="text-4xl font-black font-mono text-emerald-400 tracking-tighter">
            {gameState.totalIndependence}%
          </div>
       </div>

       <div className="h-12 w-px bg-white/10" />

       <div className="text-center">
          <div className="text-[10px] font-mono text-amber-500/50 mb-1">TIME_LIMIT</div>
          <div className="text-4xl font-black font-mono text-rose-500 tracking-tighter tabular-nums">
             {Math.floor(introTimer / 60)}:{(introTimer % 60).toString().padStart(2, '0')}
          </div>
       </div>
    </div>
  );

  return (
    <div className="w-full h-screen relative bg-[#110D21] overflow-hidden" ref={containerRef}>
      {/* 3D WORLD CANVAS */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-screen cursor-grab active:cursor-grabbing" />
      {/* CINEMATIC BARS */}
      <div className={`cinematic-bar top ${showIntro ? '' : 'open'}`} />
      <div className={`cinematic-bar bottom ${showIntro ? '' : 'open'}`} />

      {/* CENTER HUD */}
      {HUD}

      {/* CORNER INFOGRAPHICS */}
      <div className="fixed top-12 left-12 z-50 flex flex-col gap-4">
        <div className="glass-panel w-64 animate-in slide-in-from-left duration-700">
           <div className="flex justify-between items-center mb-1">
             <span className="text-[10px] font-mono text-amber-500/70">HARVEST_YIELD</span>
             <span className="text-[10px] font-mono text-white">{gameState.totalIndependence}%</span>
           </div>
           <div className="h-6 w-full bg-white/5 rounded-sm border border-white/10 overflow-hidden relative">
              <motion.div 
                className="absolute inset-0 bg-gradient-to-r from-emerald-600 to-emerald-400"
                animate={{ width: `${gameState.totalIndependence}%` }}
              />
              <div className="absolute inset-0 opacity-20 pointer-events-none" style={{ backgroundImage: 'linear-gradient(90deg, transparent 0%, white 50%, transparent 100%)', backgroundSize: '10px 100%' }} />
           </div>
        </div>

        <div className="glass-panel w-48 animate-in slide-in-from-left duration-1000 delay-200">
           <div className="flex items-center gap-3">
              <div className={`w-3 h-3 rounded-full ${gameState.isDaytime ? 'bg-amber-400 shadow-[0_0_10px_#fbbf24]' : 'bg-blue-400 shadow-[0_0_10px_#60a5fa]'}`} />
              <div className="font-mono text-lg flex items-center gap-2">
                 {formatTime(gameState.timeOfDay)}
                 {gameState.isDaytime ? <Sun size={14}/> : <Moon size={14}/>}
              </div>
           </div>
        </div>
      </div>

      <div className="fixed top-12 right-12 z-50 flex flex-col items-end gap-4">
         <div className="glass-panel text-right animate-in slide-in-from-right duration-700">
            <div className="text-[10px] font-mono text-amber-500/70 mb-1 uppercase tracking-widest">City_Battery</div>
            <div className="flex items-center gap-3">
               <div className="h-4 w-32 bg-white/5 border border-white/10 rounded-sm overflow-hidden flex-1 relative">
                  <motion.div 
                    className={`absolute inset-0 ${gameState.cityHubBattery > 50 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                    animate={{ width: `${(gameState.cityHubBattery / gameState.maxBattery) * 100}%` }}
                  />
               </div>
               <span className="font-mono text-sm">{Math.round(gameState.cityHubBattery)}kWh</span>
            </div>
         </div>

         <div className="glass-panel text-right flex items-center gap-4 animate-in slide-in-from-right duration-1000 delay-200">
            <div className="text-right">
               <div className="text-[10px] font-mono text-amber-500/70 uppercase tracking-widest">Revenue</div>
               <div className="text-2xl font-mono text-emerald-400 font-black">${Math.floor(gameState.budget)}</div>
            </div>
            <button onClick={() => setIsPaused(!isPaused)} className="w-12 h-12 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center hover:bg-white/10 transition-colors">
               {isPaused ? <Play size={20}/> : <RefreshCw size={20} className={isPaused ? '' : 'animate-spin-slow'}/>}
            </button>
         </div>
      </div>

      {/* BOTTOM ACTION BAR */}
      <div className="fixed bottom-12 left-1/2 -translate-x-1/2 z-50 flex items-center gap-4 w-full max-w-4xl px-8">
        <button 
          onClick={upgradeSelected}
          className={`
            flex-1 py-8 rounded-2xl font-mono text-2xl transition-all active:scale-95 flex items-center justify-center gap-4 border-b-8
            ${(currentCell.type === BuildingType.RESIDENTIAL || currentCell.type === BuildingType.EMPTY) 
              ? 'bg-amber-500 text-black border-amber-800 hover:bg-amber-400 shadow-2xl' 
              : 'bg-white/5 text-white/20 border-white/5 cursor-not-allowed opacity-50'}
          `}
        >
          {currentCell.type === BuildingType.RESIDENTIAL ? (
            <>
              <Zap size={28}/> UPGRADE_NODE
            </>
          ) : currentCell.type === BuildingType.EMPTY ? (
            <>
              <Sun size={28}/> INSTALL_SOLAR
            </>
          ) : (
            <>
              <ZapOff size={28}/> NO_ACTION
            </>
          )}
        </button>

        <div className="glass-panel w-72 h-28 flex flex-col justify-center">
           <div className="text-[10px] font-mono text-amber-500/50 mb-2 flex justify-between uppercase tracking-widest">
             <span>Inspector_V2</span>
             <span className="text-white/30">{currentCell.id}</span>
           </div>
           <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-white/5 rounded-xl flex items-center justify-center border border-white/10">
                 {currentCell.type === BuildingType.RESIDENTIAL && <Home size={24} className="text-blue-400"/>}
                 {currentCell.type === BuildingType.CITY_HUB && <Cpu size={24} className="text-emerald-400"/>}
                 {currentCell.type === BuildingType.SOLAR_ARRAY && <Zap size={24} className="text-amber-400"/>}
                 {currentCell.type === BuildingType.EMPTY && <div className="w-6 h-6 border-2 border-dashed border-white/20" />}
              </div>
              <div className="flex-1 overflow-hidden">
                 <div className="text-lg font-mono truncate text-white leading-tight uppercase tracking-tight">{currentCell.type.replace('_', ' ')}</div>
                 <div className="text-[10px] text-amber-500/70 flex justify-between mt-1 font-mono uppercase tracking-tighter">
                    <span>-{currentCell.energyDemand}kW</span>
                    <span>+{currentCell.energyProduction}kW</span>
                 </div>
              </div>
           </div>
        </div>
      </div>

      {/* MODALS */}
      <AnimatePresence>
        {showIntro && (
          <motion.div 
            className="fixed inset-0 z-[100] bg-[#1c0a00]/95 backdrop-blur-md flex items-center justify-center p-8 text-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div className="max-w-2xl space-y-8 wood-panel border-8 border-[#451a03] p-16 rounded-[40px] relative beveled shadow-2xl">
              <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-[#451a03] text-amber-500 px-10 py-3 rounded-full font-mono text-xl border-4 border-[#92400e] beveled shadow-xl animate-bounce">
                {introTimer}s
              </div>
              
              <div className="space-y-8">
                <h1 className="text-6xl font-mono text-white tracking-tighter drop-shadow-2xl">
                  FARM_TOWN
                  <span className="block text-2xl text-amber-500 mt-2 tracking-widest uppercase">Energy Harvest</span>
                </h1>
                
                <p className="text-amber-100 text-lg font-sans leading-relaxed px-4">
                  The central grid is draining our village. To survive the countdown from <span className="text-amber-400 font-mono">10 to 1</span>, you must decentralize and trade per-to-peer.
                </p>

                <div className="grid grid-cols-2 gap-8 text-left text-[11px] font-mono bg-[#1c0a00]/50 p-8 rounded-3xl border-4 border-[#451a03] beveled">
                   <div className="space-y-3">
                     <div className="text-amber-500 uppercase tracking-widest border-b border-[#92400e]/30 pb-1">Controls</div>
                     <div className="text-white flex items-center gap-2"><div className="w-1.5 h-1.5 bg-emerald-500 rounded-full" /> WASD TO MOVE</div>
                     <div className="text-white flex items-center gap-2"><div className="w-1.5 h-1.5 bg-emerald-500 rounded-full" /> MOUSE TO PAN</div>
                   </div>
                   <div className="space-y-3">
                     <div className="text-amber-500 uppercase tracking-widest border-b border-[#92400e]/30 pb-1">Objective</div>
                     <div className="text-white flex items-center gap-2"><div className="w-1.5 h-1.5 bg-amber-500 rounded-full" /> UPGRADE HOMES</div>
                     <div className="text-white flex items-center gap-2"><div className="w-1.5 h-1.5 bg-amber-500 rounded-full" /> HIT 80% HARVEST</div>
                   </div>
                </div>

                <div className="pt-4">
                   <button onClick={() => setShowIntro(false)} className="px-12 py-5 bg-[#92400e] hover:bg-amber-600 text-white rounded-2xl border-b-8 border-[#451a03] font-mono text-lg transition-all active:translate-y-1 beveled active:border-b-0">
                      START_REVOLUTION
                   </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {gameState.isGameOver && (
          <motion.div 
            className="fixed inset-0 z-[100] bg-rose-950/95 flex items-center justify-center p-8 text-center" 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }}
          >
            <div className="max-w-md space-y-8 wood-panel border-8 border-rose-950 p-12 rounded-[40px] beveled shadow-2xl">
              <AlertTriangle className="mx-auto text-rose-500 drop-shadow-[0_0_15px_rgba(244,63,94,0.5)]" size={100} />
              <h2 className="text-4xl font-mono text-white uppercase tracking-tighter">Foreclosure</h2>
              <p className="text-amber-100 font-sans">The utility company repossessed the township. Our community wealth hit zero.</p>
              <button onClick={() => initLevel(level)} className="w-full py-5 bg-rose-600 hover:bg-rose-500 rounded-2xl font-mono text-white text-xl border-b-8 border-rose-950 beveled">
                REBOOT_MICROGRID
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        .grid-cols-25 { grid-template-columns: repeat(25, minmax(0, 1fr)); }
      `}</style>
    </div>
  );
}
