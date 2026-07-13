import { Game } from '../game/Game';
import { GameConfig } from '../game/GameConfig';

/**
 * RenderSystem - handles all game rendering
 * Manages rendering order and visual effects
 */
export class RenderSystem {
  protected game: Game;

  constructor(game: Game) {
    this.game = game;
  }

  /**
   * Initialize render system
   */
  init(): void {
    // Initialize render resources
  }

  /**
   * Main render method
   */
  render(ctx: CanvasRenderingContext2D): void {
    const state = this.game.getState();
    const canvas = this.game.getCanvas();

    // Clear canvas
    this.clearCanvas(ctx);

    // Render in order: background -> bubbles -> effects -> UI
    this.renderBackground(ctx);
    this.renderBubbles(ctx, state.bubbles);
    this.renderEffects(ctx);
    this.renderUI(ctx);
  }

  /**
   * Clear the canvas
   */
  private clearCanvas(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = GameConfig.BACKGROUND_COLOR;
    ctx.fillRect(0, 0, this.game.getCanvas().width, this.game.getCanvas().height);
  }

  /**
   * Render background
   */
  private renderBackground(ctx: CanvasRenderingContext2D): void {
    // Placeholder for background rendering
    // Will add gradient/pattern later
  }

  /**
   * Render all bubbles
   */
  private renderBubbles(ctx: CanvasRenderingContext2D, bubbles: import('../core/Bubble').Bubble[]): void {
    for (const bubble of bubbles) {
      bubble.render(ctx);
    }
  }

  /**
   * Render visual effects
   */
  private renderEffects(ctx: CanvasRenderingContext2D): void {
    // Placeholder for particle effects, animations, etc.
  }

  /**
   * Render UI elements
   */
  private renderUI(ctx: CanvasRenderingContext2D): void {
    const state = this.game.getState();
    const canvas = this.game.getCanvas();

    ctx.fillStyle = GameConfig.UI_COLOR;
    ctx.font = `bold ${GameConfig.UI_FONT_SIZE * 1.5}px ${GameConfig.UI_FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // Render score
    ctx.fillText(`Score: ${state.score}`, canvas.width / 2, 20);

    // Render level
    ctx.font = `${GameConfig.UI_FONT_SIZE}px ${GameConfig.UI_FONT_FAMILY}`;
    ctx.textAlign = 'left';
    ctx.fillText(`Level: ${state.level}`, 20, 20);

    // Render combo if active
    if (state.combo > 0) {
      ctx.fillStyle = '#ffcc00';
      ctx.fillText(`Combo: x${state.combo}`, 20, 45);
    }

    // Render pause indicator
    if (state.isPaused) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${GameConfig.UI_FONT_SIZE * 2}px ${GameConfig.UI_FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
    }
  }

  /**
   * Render a line/rope from shooter to current bubble
   */
  renderAimLine(ctx: CanvasRenderingContext2D, startX: number, startY: number, endX: number, endY: number): void {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /**
   * Render game over screen
   */
  renderGameOver(ctx: CanvasRenderingContext2D): void {
    const canvas = this.game.getCanvas();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${GameConfig.UI_FONT_SIZE * 3}px ${GameConfig.UI_FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GAME OVER', canvas.width / 2, canvas.height / 2 - 30);
    ctx.font = `${GameConfig.UI_FONT_SIZE * 1.5}px ${GameConfig.UI_FONT_FAMILY}`;
    ctx.fillText(`Final Score: ${this.game.getState().score}`, canvas.width / 2, canvas.height / 2 + 30);
  }

  /**
   * Render level complete screen
   */
  renderLevelComplete(ctx: CanvasRenderingContext2D): void {
    const canvas = this.game.getCanvas();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#4ecdc4';
    ctx.font = `bold ${GameConfig.UI_FONT_SIZE * 3}px ${GameConfig.UI_FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LEVEL COMPLETE!', canvas.width / 2, canvas.height / 2 - 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = `${GameConfig.UI_FONT_SIZE * 1.5}px ${GameConfig.UI_FONT_FAMILY}`;
    ctx.fillText(`Score: ${this.game.getState().score}`, canvas.width / 2, canvas.height / 2 + 30);
  }
}
