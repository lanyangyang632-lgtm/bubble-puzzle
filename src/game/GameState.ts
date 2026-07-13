/**
 * Manages the current state of the game
 */
export class GameState {
  private _score: number = 0;
  private _level: number = 1;
  private _phase: import('../game/Types').GamePhase = 'menu';
  private _bubbles: import('../core/Bubble').Bubble[] = [];
  private _selectedBubble: import('../core/Bubble').Bubble | null = null;
  private _isPaused: boolean = false;
  private _combo: number = 0;
  private _chainCount: number = 0;

  get score(): number {
    return this._score;
  }

  set score(value: number) {
    this._score = Math.max(0, value);
  }

  get level(): number {
    return this._level;
  }

  set level(value: number) {
    this._level = Math.max(1, value);
  }

  get phase(): import('../game/Types').GamePhase {
    return this._phase;
  }

  set phase(value: import('../game/Types').GamePhase) {
    this._phase = value;
  }

  get bubbles(): import('../core/Bubble').Bubble[] {
    return this._bubbles;
  }

  get selectedBubble(): import('../core/Bubble').Bubble | null {
    return this._selectedBubble;
  }

  set selectedBubble(bubble: import('../core/Bubble').Bubble | null) {
    this._selectedBubble = bubble;
  }

  get isPaused(): boolean {
    return this._isPaused;
  }

  set isPaused(value: boolean) {
    this._isPaused = value;
  }

  get combo(): number {
    return this._combo;
  }

  set combo(value: number) {
    this._combo = Math.max(0, value);
  }

  get chainCount(): number {
    return this._chainCount;
  }

  set chainCount(value: number) {
    this._chainCount = Math.max(0, value);
  }

  /**
   * Add score with combo multiplier
   */
  addScore(baseScore: number): void {
    const multiplier = 1 + (this._combo * 0.1);
    this._score += Math.floor(baseScore * multiplier);
  }

  /**
   * Reset state for new game
   */
  reset(): void {
    this._score = 0;
    this._level = 1;
    this._phase = 'menu';
    this._bubbles = [];
    this._selectedBubble = null;
    this._isPaused = false;
    this._combo = 0;
    this._chainCount = 0;
  }

  /**
   * Reset for new level
   */
  resetLevel(): void {
    this._bubbles = [];
    this._selectedBubble = null;
    this._combo = 0;
    this._chainCount = 0;
  }

  /**
   * Increment combo counter
   */
  incrementCombo(): void {
    this._combo++;
  }

  /**
   * Reset combo
   */
  resetCombo(): void {
    this._combo = 0;
  }
}
