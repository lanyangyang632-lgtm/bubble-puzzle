import { Game } from '../game/Game';
import { GameConfig } from '../game/GameConfig';

type ButtonCallback = () => void;

/**
 * ButtonBar - manages action buttons
 * Pause, restart, settings, etc.
 */
export class ButtonBar {
  private game: Game;
  private buttons: Map<string, HTMLButtonElement>;
  private container: HTMLDivElement;

  constructor(game: Game) {
    this.game = game;
    this.buttons = new Map();
    this.container = document.createElement('div');
  }

  /**
   * Initialize button bar
   */
  init(parent: HTMLElement): void {
    this.container.id = 'button-bar';
    this.container.style.cssText = `
      position: absolute;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      gap: 10px;
      padding: 10px;
    `;

    // Create buttons
    this.createButton('pause', 'Pause', () => this.handlePause());
    this.createButton('restart', 'Restart', () => this.handleRestart());
    this.createButton('menu', 'Menu', () => this.handleMenu());

    parent.appendChild(this.container);
  }

  /**
   * Create a button
   */
  private createButton(id: string, label: string, callback: ButtonCallback): void {
    const button = document.createElement('button');
    button.id = `btn-${id}`;
    button.textContent = label;
    button.style.cssText = `
      padding: 10px 20px;
      font-size: ${GameConfig.UI_FONT_SIZE}px;
      font-family: ${GameConfig.UI_FONT_FAMILY};
      background: rgba(255, 255, 255, 0.2);
      color: ${GameConfig.UI_COLOR};
      border: 2px solid rgba(255, 255, 255, 0.4);
      border-radius: 5px;
      cursor: pointer;
      transition: background 0.2s;
    `;

    button.addEventListener('mouseenter', () => {
      button.style.background = 'rgba(255, 255, 255, 0.4)';
    });

    button.addEventListener('mouseleave', () => {
      button.style.background = 'rgba(255, 255, 255, 0.2)';
    });

    button.addEventListener('click', callback);
    this.buttons.set(id, button);
    this.container.appendChild(button);
  }

  /**
   * Handle pause button
   */
  private handlePause(): void {
    const state = this.game.getState();
    state.isPaused = !state.isPaused;
    const pauseBtn = this.buttons.get('pause');
    if (pauseBtn) {
      pauseBtn.textContent = state.isPaused ? 'Resume' : 'Pause';
    }
  }

  /**
   * Handle restart button
   */
  private handleRestart(): void {
    const state = this.game.getState();
    state.reset();
    // Re-initialize game
  }

  /**
   * Handle menu button
   */
  private handleMenu(): void {
    const state = this.game.getState();
    state.phase = 'menu';
  }

  /**
   * Enable/disable all buttons
   */
  setEnabled(enabled: boolean): void {
    this.buttons.forEach(button => {
      button.disabled = !enabled;
      button.style.opacity = enabled ? '1' : '0.5';
    });
  }

  /**
   * Show/hide button bar
   */
  setVisible(visible: boolean): void {
    this.container.style.display = visible ? 'flex' : 'none';
  }

  /**
   * Dispose button bar
   */
  dispose(): void {
    this.buttons.forEach(button => {
      button.remove();
    });
    this.buttons.clear();
    this.container.remove();
  }
}
