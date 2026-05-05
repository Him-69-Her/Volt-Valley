
export enum BuildingType {
  RESIDENTIAL = 'RESIDENTIAL',
  PROSUMER = 'PROSUMER',
  COMMERCIAL = 'COMMERCIAL',
  SOLAR_ARRAY = 'SOLAR_ARRAY',
  CITY_HUB = 'CITY_HUB',
  EMPTY = 'EMPTY',
  ROAD = 'ROAD',
  INDUSTRIAL = 'INDUSTRIAL',
  FARMLAND = 'FARMLAND',
  WATER = 'WATER',
  SAND = 'SAND',
  MOUNTAIN = 'MOUNTAIN',
  BRIDGE = 'BRIDGE'
}

export interface GridCell {
  x: number;
  y: number;
  type: BuildingType;
  id: string;
  isPowered: boolean;
  energyDemand: number; // Base kW
  currentDemand?: number; // Dynamic kW
  energyProduction: number; // kW
  connectedTo: string[]; // List of neighbor IDs
  upgradeLevel: number;
  isSeller: boolean;
  sellRadius?: number;
}

export interface GameState {
  level: number; // 10 down to 1
  budget: number;
  cityHubBattery: number; // kWh
  maxBattery: number; // kWh
  timeOfDay: number; // 0 to 24 (hours)
  isDaytime: boolean;
  utilityRate: number; // Cost per kWh from grid
  grid: GridCell[][];
  isGameOver: boolean;
  totalIndependence: number; // 0 to 100 percentage
  playerPos: { x: number; y: number };
}

export type WeatherType = 'SUNNY' | 'CLOUDY' | 'HEATWAVE';
