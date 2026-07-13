import { LevelData, BubbleSpawnData } from '../game/Types';

/**
 * LevelConfig - configuration for individual levels
 * Defines bubble patterns and level parameters
 */
export class LevelConfig {
  public readonly id: string;
  public readonly name: string;
  public readonly width: number;
  public readonly height: number;
  public readonly bubbles: BubbleSpawnData[];
  public readonly timeLimit?: number;
  public readonly targetScore?: number;
  public readonly backgroundColor?: string;

  constructor(data: LevelData) {
    this.id = data.id;
    this.name = data.name;
    this.width = data.width;
    this.height = data.height;
    this.bubbles = data.bubbles;
    this.timeLimit = data.timeLimit;
    this.targetScore = data.targetScore;
    this.backgroundColor = undefined;
  }

  /**
   * Get bubble count for this level
   */
  getBubbleCount(): number {
    return this.bubbles.length;
  }

  /**
   * Get unique colors used in this level
   */
  getUniqueColors(): string[] {
    const colors = new Set(this.bubbles.map(b => b.color));
    return Array.from(colors);
  }

  /**
   * Convert to LevelData for serialization
   */
  toData(): LevelData {
    return {
      id: this.id,
      name: this.name,
      width: this.width,
      height: this.height,
      bubbles: [...this.bubbles],
      timeLimit: this.timeLimit,
      targetScore: this.targetScore
    };
  }

  /**
   * Create level from JSON data
   */
  static fromData(data: LevelData): LevelConfig {
    return new LevelConfig(data);
  }

  /**
   * Create a simple test level
   */
  static createTestLevel(): LevelConfig {
    const bubbles: BubbleSpawnData[] = [
      { position: { x: 100, y: 100 }, color: 'red', size: 'medium' },
      { position: { x: 150, y: 100 }, color: 'blue', size: 'medium' },
      { position: { x: 200, y: 100 }, color: 'green', size: 'medium' },
      { position: { x: 125, y: 140 }, color: 'yellow', size: 'medium' },
      { position: { x: 175, y: 140 }, color: 'purple', size: 'medium' },
    ];

    return new LevelConfig({
      id: 'test_level',
      name: 'Test Level',
      width: 800,
      height: 600,
      bubbles,
      targetScore: 100
    });
  }
}
