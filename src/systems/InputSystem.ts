import { Game } from '../game/Game';
import { Bubble } from '../core/Bubble';
import { Vector2 } from '../game/Types';

/**
 * InputSystem - handles all user input
 * Mouse events, touch events, and keyboard input
 */
export class InputSystem {
  protected game: Game;
  private isMouseDown: boolean;
  private isDragging: boolean;
  private dragStartPosition: Vector2 | null;
  private currentPosition: Vector2;
  private selectedBubble: Bubble | null;

  constructor(game: Game) {
    this.game = game;
    this.isMouseDown = false;
    this.isDragging = false;
    this.dragStartPosition = null;
    this.currentPosition = { x: 0, y: 0 };
    this.selectedBubble = null;
  }

  /**
   * Initialize input system
   */
  init(): void {
    // Add keyboard listeners
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  /**
   * Update input state
   */
  update(deltaTime: number): void {
    // Update input state if needed
  }

  /**
   * Handle mouse click
   */
  handleClick(x: number, y: number): void {
    const state = this.game.getState();
    const bubbles = state.bubbles;

    // Check if clicked on a bubble
    for (const bubble of bubbles) {
      if (bubble.containsPoint({ x, y })) {
        console.log('Clicked on bubble:', bubble.id);
        return;
      }
    }
  }

  /**
   * Handle mouse down
   */
  handleMouseDown(x: number, y: number): void {
    this.isMouseDown = true;
    this.dragStartPosition = { x, y };
    this.currentPosition = { x, y };

    // Check if clicking on existing bubble
    const state = this.game.getState();
    for (const bubble of state.bubbles) {
      if (bubble.containsPoint({ x, y })) {
        this.selectedBubble = bubble;
        bubble.setState('dragging');
        state.selectedBubble = bubble;
        return;
      }
    }
  }

  /**
   * Handle mouse move
   */
  handleMouseMove(x: number, y: number): void {
    this.currentPosition = { x, y };

    if (this.isMouseDown && this.selectedBubble) {
      this.isDragging = true;
      this.selectedBubble.position = { x, y };
    }
  }

  /**
   * Handle mouse up
   */
  handleMouseUp(x: number, y: number): void {
    if (this.selectedBubble && this.isDragging) {
      // Release bubble
      this.selectedBubble.setState('idle');
      this.selectedBubble.velocity = {
        x: (x - (this.dragStartPosition?.x || 0)) * 0.1,
        y: (y - (this.dragStartPosition?.y || 0)) * 0.1
      };
    }

    this.isMouseDown = false;
    this.isDragging = false;
    this.selectedBubble = null;
    this.dragStartPosition = null;
    this.game.getState().selectedBubble = null;
  }

  /**
   * Handle keyboard down
   */
  private handleKeyDown = (e: KeyboardEvent): void => {
    switch (e.key) {
      case 'Escape':
        this.handleEscape();
        break;
      case ' ':
        this.handleSpace();
        break;
      case 'p':
      case 'P':
        this.handlePause();
        break;
    }
  };

  /**
   * Handle keyboard up
   */
  private handleKeyUp = (e: KeyboardEvent): void => {
    // Handle key release if needed
  };

  /**
   * Handle escape key
   */
  private handleEscape(): void {
    // Cancel current action
    if (this.selectedBubble) {
      this.selectedBubble.setState('idle');
      this.selectedBubble = null;
      this.isDragging = false;
    }
  }

  /**
   * Handle space key
   */
  private handleSpace(): void {
    // Space action (e.g., shoot bubble)
  }

  /**
   * Handle pause key
   */
  private handlePause(): void {
    const state = this.game.getState();
    state.isPaused = !state.isPaused;
  }

  /**
   * Get current drag state
   */
  isCurrentlyDragging(): boolean {
    return this.isDragging;
  }

  /**
   * Get current position
   */
  getCurrentPosition(): Vector2 {
    return { ...this.currentPosition };
  }

  /**
   * Clean up event listeners
   */
  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
  }
}
