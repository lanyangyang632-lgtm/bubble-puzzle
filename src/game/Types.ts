/**
 * Core type definitions for the Bubble Puzzle game
 */

// Position in 2D space
export interface Vector2 {
  x: number;
  y: number;
}

// Layout region
export interface LayoutRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Bubble color types (for future fragment matching)
export type BubbleColor = 'red' | 'blue' | 'green' | 'yellow' | 'purple' | 'orange';

// Bubble size variants
export type BubbleSize = 'small' | 'medium' | 'large' | 'xlarge';

// Bubble state
export type BubbleState = 'idle' | 'dragging' | 'falling' | 'merging' | 'exploding' | 'locked';

// Game phase
export type GamePhase = 'menu' | 'playing' | 'paused' | 'levelComplete' | 'gameOver';

// Direction for movement
export type Direction = 'up' | 'down' | 'left' | 'right';

// Merge result type
export type MergeResult = 'none' | 'merged' | 'chainReaction' | 'cleared';

// Collision detection result
export interface CollisionResult {
  collided: boolean;
  point?: Vector2;
  normal?: Vector2;
  bubbleId?: string;
}

// Fragment data for puzzle pieces
export interface FragmentData {
  id: string;
  position: Vector2;
  rotation: number;
  scale: number;
  imageId: string;
}

// Level data structure
export interface LevelData {
  id: string;
  name: string;
  width: number;
  height: number;
  bubbles: BubbleSpawnData[];
  timeLimit?: number;
  targetScore?: number;
}

// Bubble spawn configuration
export interface BubbleSpawnData {
  position: Vector2;
  color: BubbleColor;
  size: BubbleSize;
}

// Game configuration
export interface GameConfigData {
  canvasWidth: number;
  canvasHeight: number;
  bubbleRadius: number;
  gravity: number;
  friction: number;
  maxChainReactions: number;
}

// Generic interface for game objects
export interface GameObject {
  id: string;
  position: Vector2;
  velocity: Vector2;
  update(deltaTime: number): void;
  render(ctx: CanvasRenderingContext2D): void;
}

// Event types
export type GameEventType = 
  | 'bubble_click'
  | 'bubble_release'
  | 'bubble_merge'
  | 'bubble_clear'
  | 'level_complete'
  | 'game_over'
  | 'score_change';

// Game event
export interface GameEvent {
  type: GameEventType;
  data?: Record<string, unknown>;
  timestamp: number;
}
