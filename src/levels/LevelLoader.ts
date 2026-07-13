import { LevelConfig } from './LevelConfig';
import { LevelData } from '../game/Types';

/**
 * LevelLoader - loads level data from files
 * Handles level validation and preprocessing
 */
export class LevelLoader {
  private loadedLevels: Map<string, LevelConfig>;
  private currentLevel: LevelConfig | null;

  constructor() {
    this.loadedLevels = new Map();
    this.currentLevel = null;
  }

  /**
   * Load level from JSON object
   */
  loadLevel(data: LevelData): LevelConfig {
    if (!this.validateLevelData(data)) {
      throw new Error(`Invalid level data: ${data.id}`);
    }

    const level = LevelConfig.fromData(data);
    this.loadedLevels.set(data.id, level);
    return level;
  }

  /**
   * Load level from JSON string
   */
  loadLevelFromString(json: string): LevelConfig {
    const data = JSON.parse(json) as LevelData;
    return this.loadLevel(data);
  }

  /**
   * Validate level data
   */
  private validateLevelData(data: LevelData): boolean {
    if (!data.id || typeof data.id !== 'string') {
      console.error('Level must have a valid id');
      return false;
    }

    if (!data.name || typeof data.name !== 'string') {
      console.error('Level must have a valid name');
      return false;
    }

    if (!data.width || !data.height || data.width <= 0 || data.height <= 0) {
      console.error('Level must have valid dimensions');
      return false;
    }

    if (!Array.isArray(data.bubbles)) {
      console.error('Level must have bubbles array');
      return false;
    }

    // Validate each bubble
    for (const bubble of data.bubbles) {
      if (!bubble.position || typeof bubble.position.x !== 'number' || typeof bubble.position.y !== 'number') {
        console.error('Each bubble must have a valid position');
        return false;
      }
      if (!bubble.color || typeof bubble.color !== 'string') {
        console.error('Each bubble must have a valid color');
        return false;
      }
    }

    return true;
  }

  /**
   * Get loaded level by id
   */
  getLevel(id: string): LevelConfig | undefined {
    return this.loadedLevels.get(id);
  }

  /**
   * Set current level
   */
  setCurrentLevel(level: LevelConfig): void {
    this.currentLevel = level;
  }

  /**
   * Get current level
   */
  getCurrentLevel(): LevelConfig | null {
    return this.currentLevel;
  }

  /**
   * Get all loaded level ids
   */
  getLoadedLevelIds(): string[] {
    return Array.from(this.loadedLevels.keys());
  }

  /**
   * Clear all loaded levels
   */
  clear(): void {
    this.loadedLevels.clear();
    this.currentLevel = null;
  }

  /**
   * Create predefined levels
   */
  createPredefinedLevels(): LevelConfig[] {
    const levels: LevelConfig[] = [];

    // Level 1 - Easy
    levels.push(this.loadLevel({
      id: 'level_001',
      name: 'Getting Started',
      width: 800,
      height: 600,
      bubbles: [
        { position: { x: 400, y: 100 }, color: 'red', size: 'medium' },
        { position: { x: 450, y: 100 }, color: 'blue', size: 'medium' },
        { position: { x: 350, y: 100 }, color: 'green', size: 'medium' },
        { position: { x: 425, y: 140 }, color: 'yellow', size: 'medium' },
        { position: { x: 375, y: 140 }, color: 'purple', size: 'medium' },
      ],
      targetScore: 50
    }));

    // Level 2 - Medium
    levels.push(this.loadLevel({
      id: 'level_002',
      name: 'Color Mix',
      width: 800,
      height: 600,
      bubbles: [
        { position: { x: 300, y: 100 }, color: 'red', size: 'medium' },
        { position: { x: 350, y: 100 }, color: 'red', size: 'medium' },
        { position: { x: 400, y: 100 }, color: 'blue', size: 'medium' },
        { position: { x: 450, y: 100 }, color: 'blue', size: 'medium' },
        { position: { x: 325, y: 140 }, color: 'green', size: 'medium' },
        { position: { x: 375, y: 140 }, color: 'yellow', size: 'medium' },
        { position: { x: 425, y: 140 }, color: 'green', size: 'medium' },
      ],
      targetScore: 100
    }));

    return levels;
  }
}
