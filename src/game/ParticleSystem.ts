import { Vector2 } from '../game/Types';

/**
 * Stage 6: a single lightweight particle used by `ParticleSystem` to render
 * the explosion effect when a puzzle completes (all 4 fragments of one image
 * land inside the same bubble).
 *
 * Each particle owns its own position / velocity / life / color / size, and
 * integrates per frame via the parent system's `update()`. No allocations
 * happen during update — particles are reused by the pool when possible.
 */
class Particle {
  public pos: Vector2 = { x: 0, y: 0 };
  public vel: Vector2 = { x: 0, y: 0 };
  public life: number = 0;       // 0..1, >0 = alive
  public maxLife: number = 1;   // seconds, used to recompute alpha
  public size: number = 3;
  public color: string = 'white';
  public gravity: number = 600; // px/s² applied each frame
}

/**
 * Stage 6: simple particle system for the puzzle-complete explosion.
 *
 * Usage:
 *   const ps = new ParticleSystem();
 *   // per frame:
 *   ps.update(dtSec);
 *   ps.render(ctx);
 *   // on completion:
 *   ps.explode({ x: bubbleX, y: bubbleY }, groupHue);
 *
 * No external assets, no shaders, no canvas filters — every effect is just
 * `fillRect`/`arc` with computed alpha. Cheap enough to spawn ~32 particles
 * per completion without any frame-rate impact.
 */
export class ParticleSystem {
  private particles: Particle[] = [];
  private readonly pool: Particle[] = [];
  private static readonly DEFAULT_COUNT = 32;
  private static readonly DEFAULT_LIFE_SEC = 0.85;

  /**
   * Spawn `count` particles radiating outward from `pos`. Each particle's hue
   * is `hue ± jitter` and its lightness / saturation are randomised so the
   * burst looks organic rather than uniform.
   */
  explode(pos: Vector2, hue: number, count: number = ParticleSystem.DEFAULT_COUNT): void {
    for (let i = 0; i < count; i++) {
      const p = this.acquire();
      const baseAngle = (i / count) * Math.PI * 2;
      const jitter = (Math.random() - 0.5) * 0.55; // ~±16°
      const angle = baseAngle + jitter;
      const speed = 90 + Math.random() * 220;

      p.pos.x = pos.x + Math.cos(angle) * 2;
      p.pos.y = pos.y + Math.sin(angle) * 2;
      p.vel.x = Math.cos(angle) * speed;
      p.vel.y = Math.sin(angle) * speed - 40; // slight upward kick
      p.life = 1;
      p.maxLife = ParticleSystem.DEFAULT_LIFE_SEC * (0.7 + Math.random() * 0.6);
      p.size = 2 + Math.random() * 4;
      const hueJitter = (Math.random() - 0.5) * 40;
      const sat = 70 + Math.floor(Math.random() * 20);
      const lit = 55 + Math.floor(Math.random() * 15);
      p.color = `hsl(${Math.round(hue + hueJitter)}, ${sat}%, ${lit}%)`;
      p.gravity = 520 + Math.random() * 220;

      this.particles.push(p);
    }
  }

  /**
   * Integrate one frame. Caller passes the same `dtSec` used elsewhere so the
   * explosion stays in sync with physics / animations.
   */
  update(dtSec: number): void {
    if (this.particles.length === 0) return;

    const survivors: Particle[] = [];
    for (const p of this.particles) {
      // Position integrate.
      p.pos.x += p.vel.x * dtSec;
      p.pos.y += p.vel.y * dtSec;
      // Air drag (gentle exponential damping).
      const drag = Math.pow(0.93, dtSec * 60);
      p.vel.x *= drag;
      p.vel.y *= drag;
      // Gravity.
      p.vel.y += p.gravity * dtSec;
      // Age.
      p.life -= dtSec / p.maxLife;
      if (p.life > 0) survivors.push(p);
      else this.pool.push(p); // recycle for next burst
    }
    this.particles = survivors;
  }

  /** Render every live particle. Caller should not transform the canvas. */
  render(ctx: CanvasRenderingContext2D): void {
    if (this.particles.length === 0) return;
    ctx.save();
    for (const p of this.particles) {
      // Alpha eases out faster than size so the burst "fades".
      const alpha = Math.max(0, Math.min(1, p.life));
      ctx.globalAlpha = alpha * 0.95;
      ctx.fillStyle = p.color;
      const r = Math.max(0.5, p.size * alpha);
      ctx.beginPath();
      ctx.arc(p.pos.x, p.pos.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /** True when no particles are alive (used to skip rendering cheaply). */
  get isEmpty(): boolean {
    return this.particles.length === 0;
  }

  /** Hard reset (rarely needed — kept for symmetry with future effects). */
  clear(): void {
    this.pool.push(...this.particles);
    this.particles.length = 0;
  }

  /** Pull a particle from the pool, or allocate a fresh one if the pool is dry. */
  private acquire(): Particle {
    const p = this.pool.pop();
    if (p) return p;
    return new Particle();
  }
}