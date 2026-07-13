import { Game } from '../game/Game';
import { Bubble } from '../core/Bubble';

type AnimationCallback = () => void;

interface Animation {
  id: string;
  target: unknown;
  property: string;
  startValue: number;
  endValue: number;
  duration: number;
  elapsed: number;
  easing: (t: number) => number;
  onComplete?: AnimationCallback;
}

/**
 * AnimationSystem - manages all animations in the game
 * Handles tweens, transitions, and visual effects
 */
export class AnimationSystem {
  protected game: Game;
  private animations: Animation[];
  private idCounter: number;

  constructor(game: Game) {
    this.game = game;
    this.animations = [];
    this.idCounter = 0;
  }

  /**
   * Initialize animation system
   */
  init(): void {
    this.animations = [];
  }

  /**
   * Update all active animations
   */
  update(deltaTime: number): void {
    const toRemove: string[] = [];

    for (const anim of this.animations) {
      anim.elapsed += deltaTime * 1000; // Convert to ms

      if (anim.elapsed >= anim.duration) {
        // Animation complete
        this.applyValue(anim, anim.endValue);
        if (anim.onComplete) {
          anim.onComplete();
        }
        toRemove.push(anim.id);
      } else {
        // Calculate current value
        const t = anim.elapsed / anim.duration;
        const easedT = anim.easing(t);
        const currentValue = anim.startValue + (anim.endValue - anim.startValue) * easedT;
        this.applyValue(anim, currentValue);
      }
    }

    // Remove completed animations
    this.animations = this.animations.filter(a => !toRemove.includes(a.id));
  }

  /**
   * Apply value to animation target
   */
  private applyValue(anim: Animation, value: number): void {
    if (anim.target instanceof Bubble) {
      switch (anim.property) {
        case 'x':
          anim.target.position.x = value;
          break;
        case 'y':
          anim.target.position.y = value;
          break;
        case 'scale':
          anim.target.scale = value;
          break;
        case 'alpha':
          anim.target.alpha = value;
          break;
      }
    }
  }

  /**
   * Linear easing function
   */
  linearEase(t: number): number {
    return t;
  }

  /**
   * Ease in quad
   */
  easeInQuad(t: number): number {
    return t * t;
  }

  /**
   * Ease out quad
   */
  easeOutQuad(t: number): number {
    return t * (2 - t);
  }

  /**
   * Ease in out quad
   */
  easeInOutQuad(t: number): number {
    return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
  }

  /**
   * Ease out elastic
   */
  easeOutElastic(t: number): number {
    const p = 0.3;
    return Math.pow(2, -10 * t) * Math.sin((t - p / 4) * (2 * Math.PI) / p) + 1;
  }

  /**
   * Ease out bounce
   */
  easeOutBounce(t: number): number {
    if (t < 1 / 2.75) {
      return 7.5625 * t * t;
    } else if (t < 2 / 2.75) {
      t -= 1.5 / 2.75;
      return 7.5625 * t * t + 0.75;
    } else if (t < 2.5 / 2.75) {
      t -= 2.25 / 2.75;
      return 7.5625 * t * t + 0.9375;
    } else {
      t -= 2.625 / 2.75;
      return 7.5625 * t * t + 0.984375;
    }
  }

  /**
   * Animate bubble position
   */
  animateBubbleTo(bubble: Bubble, x: number, y: number, duration: number, easing?: (t: number) => number): string {
    const anim: Animation = {
      id: `anim_${++this.idCounter}`,
      target: bubble,
      property: 'x',
      startValue: bubble.position.x,
      endValue: x,
      duration,
      elapsed: 0,
      easing: easing || this.easeOutQuad,
      onComplete: () => {
        // After X animation, start Y animation
        this.animateBubbleToY(bubble, y, duration, easing);
      }
    };
    this.animations.push(anim);
    return anim.id;
  }

  /**
   * Animate bubble Y position
   */
  private animateBubbleToY(bubble: Bubble, y: number, duration: number, easing?: (t: number) => number): void {
    const anim: Animation = {
      id: `anim_${++this.idCounter}`,
      target: bubble,
      property: 'y',
      startValue: bubble.position.y,
      endValue: y,
      duration,
      elapsed: 0,
      easing: easing || this.easeOutQuad
    };
    this.animations.push(anim);
  }

  /**
   * Animate bubble scale
   */
  animateBubbleScale(bubble: Bubble, toScale: number, duration: number, onComplete?: AnimationCallback): string {
    const anim: Animation = {
      id: `anim_${++this.idCounter}`,
      target: bubble,
      property: 'scale',
      startValue: bubble.scale,
      endValue: toScale,
      duration,
      elapsed: 0,
      easing: this.easeOutElastic,
      onComplete
    };
    this.animations.push(anim);
    return anim.id;
  }

  /**
   * Animate bubble alpha (fade)
   */
  animateBubbleAlpha(bubble: Bubble, toAlpha: number, duration: number, onComplete?: AnimationCallback): string {
    const anim: Animation = {
      id: `anim_${++this.idCounter}`,
      target: bubble,
      property: 'alpha',
      startValue: bubble.alpha,
      endValue: toAlpha,
      duration,
      elapsed: 0,
      easing: this.easeOutQuad,
      onComplete
    };
    this.animations.push(anim);
    return anim.id;
  }

  /**
   * Pop animation (scale up then down)
   */
  popAnimation(bubble: Bubble, scale: number = 1.3): void {
    this.animateBubbleScale(bubble, scale, 100, () => {
      this.animateBubbleScale(bubble, 1, 100);
    });
  }

  /**
   * Shake animation
   */
  shakeAnimation(bubble: Bubble, intensity: number = 5): void {
    const originalX = bubble.position.x;
    let shakeCount = 0;
    const maxShakes = 6;

    const shake = () => {
      if (shakeCount >= maxShakes) {
        bubble.position.x = originalX;
        return;
      }
      bubble.position.x = originalX + (Math.random() - 0.5) * intensity;
      shakeCount++;
      setTimeout(shake, 30);
    };
    shake();
  }

  /**
   * Fade out and remove animation
   */
  fadeOutAndRemove(bubble: Bubble, duration: number, onComplete?: AnimationCallback): void {
    this.animateBubbleAlpha(bubble, 0, duration, () => {
      const state = this.game.getState();
      const index = state.bubbles.indexOf(bubble);
      if (index > -1) {
        state.bubbles.splice(index, 1);
      }
      if (onComplete) {
        onComplete();
      }
    });
  }

  /**
   * Cancel specific animation
   */
  cancelAnimation(id: string): void {
    this.animations = this.animations.filter(a => a.id !== id);
  }

  /**
   * Cancel all animations for target
   */
  cancelAnimationsForTarget(target: unknown): void {
    this.animations = this.animations.filter(a => a.target !== target);
  }

  /**
   * Check if animation is running
   */
  isAnimating(id: string): boolean {
    return this.animations.some(a => a.id === id);
  }

  /**
   * Get active animation count
   */
  getActiveAnimationCount(): number {
    return this.animations.length;
  }
}
