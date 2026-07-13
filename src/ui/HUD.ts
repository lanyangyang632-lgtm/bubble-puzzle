import { Game } from '../game/Game';
import { GameConfig } from '../game/GameConfig';

/**
 * HUD - Heads Up Display
 * Renders score, level, and other game info
 */
export class HUD {
  private game: Game;
  private elements: Map<string, HTMLElement>;

  constructor(game: Game) {
    this.game = game;
    this.elements = new Map();
  }

  /**
   * Initialize HUD elements
   */
  init(container: HTMLElement): void {
    // Create HUD container
    const hudContainer = document.createElement('div');
    hudContainer.id = 'hud';
    hudContainer.style.cssText = `
      position: absolute;
      top: 10px;
      left: 10px;
      right: 10px;
      display: flex;
      justify-content: space-between;
      pointer-events: none;
      font-family: ${GameConfig.UI_FONT_FAMILY};
      color: ${GameConfig.UI_COLOR};
    `;

    // Score display
    const scoreElement = document.createElement('div');
    scoreElement.id = 'score';
    scoreElement.style.cssText = `
      font-size: ${GameConfig.UI_FONT_SIZE * 1.5}px;
      font-weight: bold;
    `;
    scoreElement.textContent = 'Score: 0';
    hudContainer.appendChild(scoreElement);
    this.elements.set('score', scoreElement);

    // Level display
    const levelElement = document.createElement('div');
    levelElement.id = 'level';
    levelElement.style.cssText = `
      font-size: ${GameConfig.UI_FONT_SIZE}px;
    `;
    levelElement.textContent = 'Level: 1';
    hudContainer.appendChild(levelElement);
    this.elements.set('level', levelElement);

    container.appendChild(hudContainer);
  }

  /**
   * Update HUD values
   */
  update(): void {
    const state = this.game.getState();
    const scoreEl = this.elements.get('score');
    const levelEl = this.elements.get('level');

    if (scoreEl) {
      scoreEl.textContent = `Score: ${state.score}`;
    }
    if (levelEl) {
      levelEl.textContent = `Level: ${state.level}`;
    }
  }

  /**
   * Show combo indicator
   */
  showCombo(combo: number): void {
    // Combo display logic
  }

  /**
   * Show score popup at position
   */
  showScorePopup(points: number, x: number, y: number): void {
    // Score popup animation
  }

  /**
   * Reset HUD
   */
  reset(): void {
    const scoreEl = this.elements.get('score');
    const levelEl = this.elements.get('level');
    if (scoreEl) scoreEl.textContent = 'Score: 0';
    if (levelEl) levelEl.textContent = 'Level: 1';
  }

  /**
   * Dispose HUD
   */
  dispose(): void {
    this.elements.clear();
  }
}
