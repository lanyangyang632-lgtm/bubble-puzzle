import { Game } from '../game/Game';
import { Bubble } from '../core/Bubble';
import { GameConfig } from '../game/GameConfig';
import { MergeResult, Vector2 } from '../game/Types';

/**
 * MergeSystem - handles bubble merging mechanics
 * Detects when bubbles should merge and creates new bubbles
 */
export class MergeSystem {
  protected game: Game;
  private mergeQueue: Bubble[];
  private chainReactions: number;

  constructor(game: Game) {
    this.game = game;
    this.mergeQueue = [];
    this.chainReactions = 0;
  }

  /**
   * Initialize merge system
   */
  init(): void {
    this.mergeQueue = [];
    this.chainReactions = 0;
  }

  /**
   * Update merge system
   */
  update(deltaTime: number): void {
    // Process any pending merges
    this.processMergeQueue();
  }

  /**
   * Check if two bubbles should merge
   */
  shouldMerge(a: Bubble, b: Bubble): boolean {
    // Same color check
    if (a.color !== b.color) return false;

    // Distance check
    const dx = b.position.x - a.position.x;
    const dy = b.position.y - a.position.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const threshold = GameConfig.BUBBLE_RADIUS * 2 + GameConfig.MERGE_DISTANCE;

    return distance <= threshold;
  }

  /**
   * Merge two bubbles
   */
  merge(a: Bubble, b: Bubble): Bubble | null {
    if (!this.shouldMerge(a, b)) return null;

    // Calculate new position (midpoint)
    const newPosition: Vector2 = {
      x: (a.position.x + b.position.x) / 2,
      y: (a.position.y + b.position.y) / 2
    };

    // Calculate new size (bigger)
    const sizeOrder = ['small', 'medium', 'large', 'xlarge'];
    const aIndex = sizeOrder.indexOf(a.size);
    const bIndex = sizeOrder.indexOf(b.size);
    const newSizeIndex = Math.min(aIndex + 1, sizeOrder.length - 1);
    const newSize = sizeOrder[newSizeIndex] as Bubble['size'];

    // Create new merged bubble
    const merged = new Bubble(newPosition, a.color, newSize);
    merged.setState('merging');

    // Apply combined velocity
    merged.velocity = {
      x: (a.velocity.x + b.velocity.x) / 2,
      y: (a.velocity.y + b.velocity.y) / 2
    };

    // Add to state
    const state = this.game.getState();
    const aIndexInState = state.bubbles.indexOf(a);
    const bIndexInState = state.bubbles.indexOf(b);

    // Remove old bubbles
    if (aIndexInState > -1) state.bubbles.splice(aIndexInState, 1);
    if (bIndexInState > -1) state.bubbles.splice(bIndexInState, 1);

    // Add merged bubble
    state.bubbles.push(merged);

    // Update score
    state.addScore(GameConfig.POINTS_PER_BUBBLE * 2);

    return merged;
  }

  /**
   * Check for merge opportunities
   */
  checkMerges(): MergeResult {
    const state = this.game.getState();
    const bubbles = state.bubbles;
    let merged = false;
    this.chainReactions = 0;

    for (let i = 0; i < bubbles.length; i++) {
      for (let j = i + 1; j < bubbles.length; j++) {
        if (this.shouldMerge(bubbles[i], bubbles[j])) {
          const result = this.merge(bubbles[i], bubbles[j]);
          if (result) {
            merged = true;
            this.chainReactions++;
            this.checkChainReaction(result);
            return 'merged';
          }
        }
      }
    }

    return merged ? 'merged' : 'none';
  }

  /**
   * Check for chain reactions after merge
   */
  private checkChainReaction(bubble: Bubble): void {
    const state = this.game.getState();
    if (this.chainReactions >= GameConfig.MAX_CHAIN_REACTIONS) return;

    for (const other of state.bubbles) {
      if (other.id !== bubble.id && this.shouldMerge(bubble, other)) {
        this.chainReactions++;
        const result = this.merge(bubble, other);
        if (result) {
          state.addScore(GameConfig.POINTS_PER_BUBBLE * 3 * GameConfig.CHAIN_BONUS_MULTIPLIER);
          this.checkChainReaction(result);
        }
      }
    }
  }

  /**
   * Add bubble to merge queue
   */
  queueMerge(bubble: Bubble): void {
    this.mergeQueue.push(bubble);
  }

  /**
   * Process merge queue
   */
  private processMergeQueue(): void {
    while (this.mergeQueue.length > 0) {
      const bubble = this.mergeQueue.shift();
      if (bubble) {
        this.checkMerges();
      }
    }
  }

  /**
   * Check if bubble is part of a valid group (for clearing)
   */
  getConnectedBubbles(startBubble: Bubble): Bubble[] {
    const state = this.game.getState();
    const connected: Bubble[] = [startBubble];
    const visited = new Set<string>([startBubble.id]);
    const queue: Bubble[] = [startBubble];

    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const other of state.bubbles) {
        if (!visited.has(other.id) && current.color === other.color) {
          const dx = other.position.x - current.position.x;
          const dy = other.position.y - current.position.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          if (distance <= GameConfig.BUBBLE_RADIUS * 2 + GameConfig.MERGE_DISTANCE) {
            connected.push(other);
            visited.add(other.id);
            queue.push(other);
          }
        }
      }
    }

    return connected;
  }

  /**
   * Clear group of connected same-color bubbles
   */
  clearConnectedGroup(startBubble: Bubble): number {
    const connected = this.getConnectedBubbles(startBubble);
    
    if (connected.length >= GameConfig.MIN_MERGE_CHAIN) {
      const state = this.game.getState();
      for (const bubble of connected) {
        const index = state.bubbles.indexOf(bubble);
        if (index > -1) {
          state.bubbles.splice(index, 1);
        }
      }
      state.addScore(connected.length * GameConfig.POINTS_PER_BUBBLE);
      return connected.length;
    }

    return 0;
  }

  /**
   * Get chain reaction count
   */
  getChainReactionCount(): number {
    return this.chainReactions;
  }
}
