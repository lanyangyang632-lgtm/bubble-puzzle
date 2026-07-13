import { Game } from '../game/Game';
import { Bubble } from '../core/Bubble';
import { GameConfig } from '../game/GameConfig';
import { BubbleColor, BubbleSize, Vector2 } from '../game/Types';

/**
 * SpawnSystem - handles spawning new bubbles
 * Manages bubble creation and initial placement
 */
export class SpawnSystem {
  protected game: Game;
  private spawnQueue: Bubble[];
  private spawnPosition: Vector2;
  private currentBubble: Bubble | null;

  constructor(game: Game) {
    this.game = game;
    this.spawnQueue = [];
    this.spawnPosition = { x: 0, y: 0 };
    this.currentBubble = null;
  }

  /**
   * Initialize spawn system
   */
  init(): void {
    this.resetSpawnPosition();
  }

  /**
   * Reset spawn position to bottom center
   */
  resetSpawnPosition(): void {
    const canvas = this.game.getCanvas();
    this.spawnPosition = {
      x: canvas.width / 2,
      y: canvas.height - 50
    };
  }

  /**
   * Spawn a new bubble at the spawn position
   */
  spawnBubble(color?: BubbleColor, size?: BubbleSize): Bubble {
    const bubbleColor = color || this.getRandomColor();
    const bubble = new Bubble(this.spawnPosition, bubbleColor, size || 'medium');
    bubble.setState('idle');
    this.currentBubble = bubble;
    return bubble;
  }

  /**
   * Get random bubble color
   */
  private getRandomColor(): BubbleColor {
    const colors: BubbleColor[] = ['red', 'blue', 'green', 'yellow', 'purple', 'orange'];
    return colors[Math.floor(Math.random() * colors.length)];
  }

  /**
   * Add bubble to spawn queue
   */
  queueBubble(bubble: Bubble): void {
    this.spawnQueue.push(bubble);
  }

  /**
   * Process spawn queue
   */
  processQueue(): Bubble | null {
    if (this.spawnQueue.length > 0) {
      return this.spawnQueue.shift() || null;
    }
    return null;
  }

  /**
   * Get current bubble being aimed
   */
  getCurrentBubble(): Bubble | null {
    return this.currentBubble;
  }

  /**
   * Clear current bubble (after release)
   */
  clearCurrentBubble(): void {
    this.currentBubble = null;
    this.resetSpawnPosition();
  }

  /**
   * Update spawn system
   */
  update(deltaTime: number): void {
    // Spawn system update logic (e.g., spawn queue processing)
  }

  /**
   * Render spawn system elements
   */
  render(ctx: CanvasRenderingContext2D): void {
    // Draw spawn indicator
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.spawnPosition.x, this.spawnPosition.y, GameConfig.BUBBLE_RADIUS + 5, 0, Math.PI * 2);
    ctx.stroke();

    // Render current bubble if exists
    if (this.currentBubble) {
      this.currentBubble.render(ctx);
    }
  }
}
