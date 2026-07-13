import { Game } from '../game/Game';
import { GameConfig } from '../game/GameConfig';

/**
 * Popup - displays modal dialogs
 * Game over, level complete, settings, etc.
 */
export class Popup {
  private game: Game;
  private overlay: HTMLDivElement;
  private content: HTMLDivElement;
  private isVisible: boolean;

  constructor(game: Game) {
    this.game = game;
    this.isVisible = false;

    // Create overlay
    this.overlay = document.createElement('div');
    this.overlay.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.7);
      display: none;
      justify-content: center;
      align-items: center;
      z-index: 100;
    `;

    // Create content container
    this.content = document.createElement('div');
    this.content.style.cssText = `
      background: linear-gradient(135deg, #2d2d44, #1a1a2e);
      border: 2px solid rgba(255, 255, 255, 0.3);
      border-radius: 15px;
      padding: 40px;
      text-align: center;
      color: white;
      font-family: ${GameConfig.UI_FONT_FAMILY};
      min-width: 300px;
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5);
    `;

    this.overlay.appendChild(this.content);
  }

  /**
   * Initialize popup system
   */
  init(parent: HTMLElement): void {
    parent.appendChild(this.overlay);
  }

  /**
   * Show popup with content
   */
  show(title: string, message: string, buttons?: { label: string; callback: () => void }[]): void {
    this.content.innerHTML = '';

    // Title
    const titleEl = document.createElement('h2');
    titleEl.textContent = title;
    titleEl.style.cssText = `
      margin: 0 0 20px 0;
      font-size: 28px;
      color: #4ecdc4;
    `;
    this.content.appendChild(titleEl);

    // Message
    const messageEl = document.createElement('p');
    messageEl.textContent = message;
    messageEl.style.cssText = `
      margin: 0 0 30px 0;
      font-size: 18px;
      color: #ffffff;
    `;
    this.content.appendChild(messageEl);

    // Buttons
    if (buttons && buttons.length > 0) {
      const buttonContainer = document.createElement('div');
      buttonContainer.style.cssText = `
        display: flex;
        gap: 15px;
        justify-content: center;
      `;

      buttons.forEach(btn => {
        const button = document.createElement('button');
        button.textContent = btn.label;
        button.style.cssText = `
          padding: 12px 30px;
          font-size: 16px;
          font-family: ${GameConfig.UI_FONT_FAMILY};
          background: linear-gradient(135deg, #4ecdc4, #44a08d);
          color: white;
          border: none;
          border-radius: 8px;
          cursor: pointer;
          transition: transform 0.2s, box-shadow 0.2s;
        `;

        button.addEventListener('mouseenter', () => {
          button.style.transform = 'scale(1.05)';
          button.style.boxShadow = '0 5px 20px rgba(78, 205, 196, 0.4)';
        });

        button.addEventListener('mouseleave', () => {
          button.style.transform = 'scale(1)';
          button.style.boxShadow = 'none';
        });

        button.addEventListener('click', () => {
          this.hide();
          btn.callback();
        });

        buttonContainer.appendChild(button);
      });

      this.content.appendChild(buttonContainer);
    }

    this.overlay.style.display = 'flex';
    this.isVisible = true;
  }

  /**
   * Hide popup
   */
  hide(): void {
    this.overlay.style.display = 'none';
    this.isVisible = false;
  }

  /**
   * Check if popup is visible
   */
  isShowing(): boolean {
    return this.isVisible;
  }

  /**
   * Show game over popup
   */
  showGameOver(score: number): void {
    this.show(
      'Game Over',
      `Final Score: ${score}`,
      [
        { label: 'Try Again', callback: () => this.handleTryAgain() },
        { label: 'Main Menu', callback: () => this.handleMainMenu() }
      ]
    );
  }

  /**
   * Show level complete popup
   */
  showLevelComplete(score: number, level: number): void {
    this.show(
      'Level Complete!',
      `Level ${level} cleared! Score: ${score}`,
      [
        { label: 'Next Level', callback: () => this.handleNextLevel() },
        { label: 'Replay', callback: () => this.handleReplay() }
      ]
    );
  }

  /**
   * Show pause popup
   */
  showPause(): void {
    this.show(
      'Paused',
      'Game is paused',
      [
        { label: 'Resume', callback: () => this.handleResume() },
        { label: 'Restart', callback: () => this.handleTryAgain() },
        { label: 'Menu', callback: () => this.handleMainMenu() }
      ]
    );
  }

  // Button handlers
  private handleTryAgain(): void {
    const state = this.game.getState();
    state.reset();
    state.phase = 'playing';
  }

  private handleReplay(): void {
    const state = this.game.getState();
    state.resetLevel();
    state.phase = 'playing';
  }

  private handleNextLevel(): void {
    const state = this.game.getState();
    state.level++;
    state.resetLevel();
    state.phase = 'playing';
  }

  private handleResume(): void {
    const state = this.game.getState();
    state.isPaused = false;
  }

  private handleMainMenu(): void {
    const state = this.game.getState();
    state.phase = 'menu';
  }

  /**
   * Dispose popup
   */
  dispose(): void {
    this.overlay.remove();
  }
}
