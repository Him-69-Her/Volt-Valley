
import { BuildingType } from './types';

// Simple grid layouts for numbers 10 through 1 (using 10x10 subgrid in 15x15)
// 1 = Building, 0 = Empty/Landscape
const DIGITS: Record<number, number[][]> = {
  1: [
    [0,0,1,0,0],
    [0,1,1,0,0],
    [0,0,1,0,0],
    [0,0,1,0,0],
    [0,1,1,1,0]
  ],
  2: [
    [0,1,1,1,0],
    [1,0,0,0,1],
    [0,0,0,1,0],
    [0,0,1,0,0],
    [1,1,1,1,1]
  ],
  3: [
     [1,1,1,1,1],
     [0,0,0,1,0],
     [0,1,1,1,0],
     [0,0,0,1,0],
     [1,1,1,1,1]
  ],
  4: [
    [1,0,0,1,0],
    [1,0,0,1,0],
    [1,1,1,1,1],
    [0,0,0,1,0],
    [0,0,0,1,0]
  ],
  5: [
    [1,1,1,1,1],
    [1,0,0,0,0],
    [1,1,1,1,0],
    [0,0,0,0,1],
    [1,1,1,1,0]
  ],
  6: [
    [1,1,1,1,1],
    [1,0,0,0,0],
    [1,1,1,1,1],
    [1,0,0,0,1],
    [1,1,1,1,1]
  ],
  7: [
    [1,1,1,1,1],
    [0,0,0,0,1],
    [0,0,0,1,0],
    [0,0,1,0,0],
    [0,1,0,0,0]
  ],
  8: [
    [1,1,1,1,1],
    [1,0,0,0,1],
    [1,1,1,1,1],
    [1,0,0,0,1],
    [1,1,1,1,1]
  ],
  9: [
    [1,1,1,1,1],
    [1,0,0,0,1],
    [1,1,1,1,1],
    [0,0,0,0,1],
    [1,1,1,1,1]
  ],
  0: [
    [1,1,1,1,1],
    [1,0,0,0,1],
    [1,0,0,0,1],
    [1,0,0,0,1],
    [1,1,1,1,1]
  ]
};

export const getLevelGrid = (level: number) => {
  const size = 25;
  const grid: number[][] = Array(size).fill(0).map(() => Array(size).fill(0));
  
  // Legend:
  // 0: EMPTY, 1: RESIDENTIAL, 2: ROAD, 3: WATER, 4: COMMERCIAL, 5: INDUSTRIAL, 6: FARMLAND, 7: SAND, 8: MOUNTAIN, 9: BRIDGE

  if (level === 10) {
    // 1. OCEAN (Far Right)
    for (let y = 0; y < size; y++) {
      for (let x = 20; x < size; x++) {
        grid[y][x] = 3; // Water (Ocean)
      }
      grid[y][19] = 7; // Beach
    }

    // 2. MOUNTAINS / Background (Far Left)
    for (let y = 0; y < size; y++) {
      grid[y][0] = 8;
    }

    // 3. WAVY RIVER (Center)
    for (let y = 0; y < size; y++) {
      const offsetX = Math.round(Math.sin(y / 4) * 2);
      const riverCenter = 12 + offsetX;
      for (let x = riverCenter - 1; x <= riverCenter + 1; x++) {
        grid[y][x] = 3;
      }
      // River banks
      grid[y][riverCenter - 2] = 7;
      grid[y][riverCenter + 2] = 7;
    }

    // --- THE NUMBER "0" --- (Homes: 25 total) - LEFT SIDE (x: 1-10)
    const centerX_0 = 6;
    const centerY_0 = 12;
    const radius = 4;
    let homesPlaced = 0;

    // Road Circle
    for (let angle = 0; angle < 360; angle += 15) {
      const rx = Math.round(centerX_0 + Math.cos(angle * Math.PI / 180) * radius);
      const ry = Math.round(centerY_0 + Math.sin(angle * Math.PI / 180) * radius);
      if (rx >= 0 && rx < size && ry >= 0 && ry < size) {
        grid[ry][rx] = 2; // Road ring
      }
    }

    // Place exactly 25 homes around the circle (0)
    for (let angle = 0; angle < 360 && homesPlaced < 25; angle += (360 / 25)) {
      const rx = centerX_0 + Math.cos(angle * Math.PI / 180) * (radius + 1.2);
      const ry = centerY_0 + Math.sin(angle * Math.PI / 180) * (radius + 1.2);
      const ix = Math.round(rx);
      const iy = Math.round(ry);
      if (ix >= 1 && ix < 11 && iy >= 0 && iy < size && grid[iy][ix] === 0) {
        grid[iy][ix] = BuildingType.RESIDENTIAL;
        homesPlaced++;
      }
    }

    // --- THE NUMBER "1" --- (Businesses: 20 total) - RIGHT SIDE (x: 14-20)
    const one_x = 16;
    let businessesPlaced = 0;
    
    for (let y = 4; y <= 20; y++) {
      grid[y][one_x] = 2; // Vertical road for "1"
      
      if (businessesPlaced < 20) {
        grid[y][one_x - 1] = 4; // Commercial on left of stem
        businessesPlaced++;
      }
      if (businessesPlaced < 20 && y > 6) {
        grid[y][one_x + 1] = 4; // Commercial on right of stem
        businessesPlaced++;
      }
    }

    // Base of "1"
    for (let x = one_x - 2; x <= one_x + 2; x++) {
       if (grid[20][x] === 0) grid[20][x] = 2;
    }

    // --- THE BRIDGE --- (Connecting 0 and 1)
    const bridgeY = 12;
    for (let x = 10; x < 16; x++) {
       if (grid[bridgeY][x] === 3 || grid[bridgeY][x] === 7 || grid[bridgeY][x] === 0) {
         grid[bridgeY][x] = (grid[bridgeY][x] === 3) ? 9 : 2;
       }
    }

  } else {
    // Simple fallback for other levels
    const digit = DIGITS[level];
    digit.forEach((row, y) => row.forEach((val, x) => grid[y+5][x+5] = val ? 1 : 0));
  }
  
  return grid;
};

export const POWER_CONSTANTS = {
  RESIDENTIAL_DEMAND: 3.0,
  BUSINESS_MEGA_DEMAND: 100,
  BUSINESS_MEGA_PROD: 50,
  BUSINESS_LARGE_DEMAND: 50,
  BUSINESS_LARGE_PROD: 30,
  BUSINESS_MEDIUM_DEMAND: 20,
  BUSINESS_MEDIUM_PROD: 15,
  BUSINESS_SMALL_DEMAND: 8,
  BUSINESS_SMALL_PROD: 5,
  
  INITIAL_BUDGET: 10000,
  UTILITY_BASE_RATE: 0.18,
  UTILITY_SURGE_RATE: 0.85,
  UPGRADE_COST: 500,
  SOLAR_COST: 1200,
  SELL_RADIUS_MIN_LEVEL: 3,
};
