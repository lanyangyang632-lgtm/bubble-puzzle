import { Game } from '../game/Game';
import { Bubble } from '../core/Bubble';
import { GameConfig } from '../game/GameConfig';
import { CollisionResult, Vector2 } from '../game/Types';

/**
 * CollisionSystem - handles collision detection between bubbles
 * Implements various collision detection algorithms
 */
export class CollisionSystem {
  protected game: Game;

  constructor(game: Game) {
    this.game = game;
  }

  /**
   * Initialize collision system
   */
  init(): void {
    // Initialize collision data structures if needed
  }

  /**
   * Update collision system
   */
  update(deltaTime: number): void {
    const state = this.game.getState();
    const bubbles = state.bubbles;
    const canvas = this.game.getCanvas();

    // Check bubble-to-bubble collisions
    for (let i = 0; i < bubbles.length; i++) {
      for (let j = i + 1; j < bubbles.length; j++) {
        this.checkBubbleCollision(bubbles[i], bubbles[j]);
      }
    }

    // Check boundary collisions
    for (const bubble of bubbles) {
      this.checkBoundaryCollision(bubble, canvas.width, canvas.height);
    }
  }

  /**
   * Check collision between two bubbles
   */
  checkBubbleCollision(a: Bubble, b: Bubble): CollisionResult {
    const dx = b.position.x - a.position.x;
    const dy = b.position.y - a.position.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const minDistance = a.radius + b.radius;

    if (distance < minDistance) {
      // Calculate collision normal
      const nx = dx / distance;
      const ny = dy / distance;

      // Calculate relative velocity
      const dvx = b.velocity.x - a.velocity.x;
      const dvy = b.velocity.y - a.velocity.y;
      const dvn = dvx * nx + dvy * ny;

      // Only resolve if objects are approaching
      if (dvn < 0) {
        // Apply impulse
        const impulse = dvn * GameConfig.BOUNCE_FACTOR;
        a.velocity.x += impulse * nx;
        a.velocity.y += impulse * ny;
        b.velocity.x -= impulse * nx;
        b.velocity.y -= impulse * ny;
      }

      // Separate overlapping bubbles
      const overlap = minDistance - distance;
      const separationX = (overlap / 2) * nx;
      const separationY = (overlap / 2) * ny;
      a.position.x -= separationX;
      a.position.y -= separationY;
      b.position.x += separationX;
      b.position.y += separationY;

      return {
        collided: true,
        point: {
          x: a.position.x + dx / 2,
          y: a.position.y + dy / 2
        },
        normal: { x: nx, y: ny },
        bubble: b
      };
    }

    return { collided: false };
  }

  /**
   * Check collision with canvas boundaries
   */
  checkBoundaryCollision(bubble: Bubble, width: number, height: number): void {
    // Left wall
    if (bubble.position.x - bubble.radius < 0) {
      bubble.position.x = bubble.radius;
      bubble.velocity.x = -bubble.velocity.x * GameConfig.BOUNCE_FACTOR;
    }

    // Right wall
    if (bubble.position.x + bubble.radius > width) {
      bubble.position.x = width - bubble.radius;
      bubble.velocity.x = -bubble.velocity.x * GameConfig.BOUNCE_FACTOR;
    }

    // Top wall
    if (bubble.position.y - bubble.radius < 0) {
      bubble.position.y = bubble.radius;
      bubble.velocity.y = -bubble.velocity.y * GameConfig.BOUNCE_FACTOR;
    }

    // Bottom wall
    if (bubble.position.y + bubble.radius > height) {
      bubble.position.y = height - bubble.radius;
      bubble.velocity.y = -bubble.velocity.y * GameConfig.BOUNCE_FACTOR;
    }
  }

  /**
   * Check if point is inside bubble
   */
  isPointInBubble(point: Vector2, bubble: Bubble): boolean {
    const dx = point.x - bubble.position.x;
    const dy = point.y - bubble.position.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    return distance <= bubble.radius;
  }

  /**
   * Find bubbles within radius of point
   */
  findBubblesInRadius(point: Vector2, radius: number): Bubble[] {
    const state = this.game.getState();
    const result: Bubble[] = [];

    for (const bubble of state.bubbles) {
      const dx = point.x - bubble.position.x;
      const dy = point.y - bubble.position.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      if (distance <= radius + bubble.radius) {
        result.push(bubble);
      }
    }

    return result;
  }

  /**
   * Get collision info between two bubbles
   */
  getCollisionInfo(a: Bubble, b: Bubble): { distance: number; overlap: number } {
    const dx = b.position.x - a.position.x;
    const dy = b.position.y - a.position.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const minDistance = a.radius + b.radius;

    return {
      distance,
      overlap: minDistance - distance
    };
  }
}
