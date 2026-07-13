import { Vector2 } from '../game/Types';
import { GameConfig } from '../game/GameConfig';
import { ImageLibrary, SlotIndex } from '../assets/ImageLibrary';

/**
 * Bubble state: falling (active physics) or sleeping (static, stable)
 */
export type BubbleState = 'falling' | 'sleeping';

/**
 * Stage 3: verdict rendered after a release-collision check.
 *  - 'correct' : released bubble shared the same image group as the hit bubble (green ring)
 *  - 'wrong'   : released bubble was from a different image group            (red  ring)
 *  - 'none'    : no verdict to show right now
 */
export type MatchVerdict = 'none' | 'correct' | 'wrong';

/**
 * Bubble entity - the core game object
 * Implements physics-based bubble falling algorithm from BubbleFallWorld
 */
export class Bubble {
  public readonly id: string;
  public position: Vector2;
  public velocity: Vector2;
  public radius: number;
  public scale: number = 1;
  public alpha: number = 1;
  public isDragging: boolean = false;
  public isLocked: boolean = false;
  public state: BubbleState = 'falling';
  public sleepTimer: number = 0;
  public supported: boolean = false;

  // Stage 6+: when a merged bubble already carries all 4 fragments of its
  // image, it sits in "completing" mode for a brief 200ms display window so
  // the player can see the assembled picture before it explodes. During this
  // window the bubble is also locked against further drag/merge and frozen in
  // place (`stop()` is called by the stage at creation time).
  public completing: boolean = false;
  public completionTimer: number = 0;
  /** How long the assembled picture is shown before the bubble explodes. */
  public static readonly COMPLETION_DURATION = 0.2; // 200ms

  // Stage 3: fragment identity + matchmaking verdict
  public fragments: string[];
  public verdict: MatchVerdict = 'none';
  private verdictTimer: number = 0;
  private static readonly VERDICT_DURATION = 0.3; // 300ms

  // Stage 4: spawn-in animation for newly merged bubbles (scale + alpha spring).
  private mergeAnimT: number = 1; // 0..1, 1 means "fully grown in"
  private static readonly MERGE_ANIM_DURATION = 0.28; // 280ms

  /** Base radius captured at construction; radius is scaled by fragment count. */
  public readonly baseRadius: number;

  /**
   * Stage 6: on-screen size (in pixels) for a single puzzle piece.
   *
   * This value is intentionally independent of the bubble's collision radius
   * — every fragment always renders at exactly this size, so a single A1
   * looks identical regardless of which bubble carries it. The 2×2 grid total
   * width is `2 * FRAGMENT_DRAW_SIZE`, which fits inside the largest bubble
   * (radius = baseRadius × 2 = 126px) with room to spare.
   */
  public static readonly FRAGMENT_DRAW_SIZE = 75;

  /**
   * Stage 6: base radius (in pixels) for a single-fragment bubble. Combined
   * bubbles grow from this baseline according to `radiusMultiplier()`.
   * Sized so:
   *   - 1 fragment  → r = 63,    FRAGMENT_DRAW_SIZE (75) fits comfortably inside
   *   - 2 fragments → r = 94.5,  a 2-piece horizontal/vertical strip (150×75) fits
   *   - 3 / 4 frags → r = 126,   a full 2×2 grid (150×150) fits with margin
   */
  public static readonly FRAGMENT_BASE_RADIUS = 63;

  /**
   * Stage 6: per-fragment-count radius multiplier (applied to baseRadius).
   *
   *   1 fragment → 1.00× (baseline)
   *   2 fragments → 1.50×
   *   3 fragments → 2.00×
   *   4 fragments → 2.00× (same as 3, so a full 2×2 grid fits a round bubble)
   *
   * The bubble's drawing radius is `baseRadius × multiplier(n)`, which keeps
   * every fragment at the same fixed on-screen size regardless of count.
   */
  public static radiusMultiplier(fragmentCount: number): number {
    switch (fragmentCount) {
      case 0: return 1.0;
      case 1: return 1.0;
      case 2: return 1.5;
      default: return 2.0; // 3 or 4 fragments
    }
  }

  // Mass-based physics
  public mass: number;
  public invMass: number;

  public zIndex: number = 0;

  private static idCounter = 0;

  // Stage 5: shared image library injected by GameStage1 on startup.
  private static imageLibrary: ImageLibrary | null = null;
  static setImageLibrary(lib: ImageLibrary): void {
    Bubble.imageLibrary = lib;
  }
  static getImageLibrary(): ImageLibrary | null {
    return Bubble.imageLibrary;
  }

  // Visual properties for glass effect
  private hue: number;

  /**
   * Stage 6: read-only access to the bubble's glass hue (used by
   * `ParticleSystem.explode()` so completion bursts match the bubble's
   * visual color).
   */
  get glassHue(): number {
    return this.hue;
  }

  /**
   * @param fragments Array of fragment ids (e.g. ['A1'] for single, ['A1','A3'] for combined).
   *                  If the array is empty / undefined, the bubble has no identity and can't merge.
   */
  constructor(
    position: Vector2,
    radius?: number,
    fragments?: string[] | string | null,
  ) {
    this.id = `bubble_${++Bubble.idCounter}`;
    this.position = { ...position };
    this.velocity = { x: 0, y: 0 };
    // Stage 6: spawn radius is now deterministic — every bubble starts at the
    // single-fragment baseline (FRAGMENT_BASE_RADIUS = 63). The actual collision
    // / drawing radius is recomputed by applyRadiusForFragments() based on the
    // fragment count, so 1-fragment spawns are 63px and merged bubbles scale up
    // from that baseline via radiusMultiplier().
    this.baseRadius = radius ?? Bubble.FRAGMENT_BASE_RADIUS;
    // Initialise radius so the strict property-init checker is happy; the
    // fragment-aware value is recomputed below.
    this.radius = this.baseRadius;
    this.fragments = this.normalizeFragments(fragments);

    this.applyRadiusForFragments();
    this.mass = this.radius * this.radius;
    this.invMass = 1 / this.mass;

    // Random hue for glass bubble color
    this.hue = 180 + Math.random() * 60;
  }

  /** Accept string | string[] | null/undefined and return a deduped string[]. */
  private normalizeFragments(input: string[] | string | null | undefined): string[] {
    if (input === null || input === undefined) return [];
    if (typeof input === 'string') return input ? [input] : [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const f of input) {
      if (!f || seen.has(f)) continue;
      seen.add(f);
      out.push(f);
    }
    return out;
  }

  /**
   * Stage 6: scale the visual + collision radius according to how many fragments
   * the bubble currently holds. Uses `radiusMultiplier()` so the radius grows
   * 1× / 1.5× / 2× for 1 / 2 / 3-4 fragments.
   */
  private applyRadiusForFragments(): void {
    const n = Math.max(1, this.fragments.length);
    this.radius = this.baseRadius * Bubble.radiusMultiplier(n);
    this.mass = this.radius * this.radius;
    this.invMass = 1 / this.mass;
  }

  /**
   * Apply gravity and update position
   */
  update(dt: number): void {
    if (this.isDragging || this.state === 'sleeping') return;

    // Apply gravity with terminal velocity
    this.velocity.y = Math.min(
      this.velocity.y + GameConfig.GRAVITY * dt,
      GameConfig.MAX_FALL_SPEED
    );

    // Apply damping (air resistance)
    const damping = Math.pow(GameConfig.LINEAR_DAMPING, dt * 60);
    this.velocity.x *= damping;
    this.velocity.y *= damping;

    // Update position
    this.position.x += this.velocity.x * dt;
    this.position.y += this.velocity.y * dt;
  }

  /**
   * Update sleep state based on speed and support
   */
  updateSleeping(dt: number): void {
    if (this.isDragging || this.state === 'sleeping') return;

    const speedSquared = this.velocity.x * this.velocity.x + this.velocity.y * this.velocity.y;
    const sleepSpeedSquared = GameConfig.SLEEP_SPEED * GameConfig.SLEEP_SPEED;

    if (this.supported && speedSquared <= sleepSpeedSquared) {
      this.sleepTimer += dt;
      if (this.sleepTimer >= GameConfig.SLEEP_DELAY_SEC) {
        this.state = 'sleeping';
        this.velocity.x = 0;
        this.velocity.y = 0;
      }
    } else {
      this.sleepTimer = 0;
    }
  }

  /**
   * Wake up from sleeping state
   */
  wake(vx: number = 0, vy: number = 0): void {
    this.state = 'falling';
    this.sleepTimer = 0;
    this.velocity.x = vx;
    this.velocity.y = vy;
  }

  /**
   * Apply impulse force
   */
  applyImpulse(impulse: Vector2): void {
    if (this.state === 'sleeping') return;
    this.velocity.x += impulse.x / this.mass;
    this.velocity.y += impulse.y / this.mass;
  }

  /**
   * Set velocity directly
   */
  setVelocity(velocity: Vector2): void {
    this.velocity.x = velocity.x;
    this.velocity.y = velocity.y;
  }

  /**
   * Stop all movement
   */
  stop(): void {
    this.velocity.x = 0;
    this.velocity.y = 0;
    this.supported = true;
  }

  /**
   * Start dragging
   */
  startDrag(): void {
    // Locked bubbles (e.g. mid-completion, about to explode) must not be
    // re-grabbed even if the player happens to click on them.
    if (this.isLocked) return;
    this.isDragging = true;
    this.scale = GameConfig.DRAG_SCALE;
    this.velocity.x = 0;
    this.velocity.y = 0;
  }

  /**
   * End dragging
   */
  endDrag(): void {
    this.isDragging = false;
    this.scale = 1;
    this.state = 'falling';
  }

  /**
   * Stage 3: trigger a correct/wrong verdict that draws a colored ring for 300ms.
   * Subsequent calls (e.g. rapid successive collisions) reset the timer so the
   * most recent verdict is always shown in full.
   */
  triggerVerdict(verdict: MatchVerdict): void {
    if (verdict === 'none') return;
    this.verdict = verdict;
    this.verdictTimer = Bubble.VERDICT_DURATION;
  }

  /** Stage 3: tick the verdict fade-out timer. */
  updateVerdict(dt: number): void {
    if (this.verdict === 'none') return;
    this.verdictTimer -= dt;
    if (this.verdictTimer <= 0) {
      this.verdict = 'none';
      this.verdictTimer = 0;
    }
  }

  /**
   * Stage 6+: enter the brief "assembled picture" window. Called by the game
   * stage right after a 4-fragment merge. The bubble itself is also frozen
   * (`stop()`) and locked against drags/mergers by the caller; this method
   * just arms the timer.
   */
  markCompleting(): void {
    this.completing = true;
    this.completionTimer = 0;
    this.isLocked = true;
  }

  /** Stage 6+: advance the completion timer. Returns true once expired. */
  updateCompletion(dt: number): boolean {
    if (!this.completing) return false;
    this.completionTimer += dt;
    if (this.completionTimer >= Bubble.COMPLETION_DURATION) {
      return true;
    }
    return false;
  }

  /**
   * Backwards-compat: legacy code (and tests) still treat `fragmentId` as a
   * single string. Combined bubbles serialize as e.g. "A1+A3".
   */
  get fragmentId(): string | null {
    return this.fragments.length === 0 ? null : this.fragments.join('+');
  }

  /** Stage 4: group letter for correctness check (e.g. 'A1' → 'A'). */
  get groupLetter(): string | null {
    return this.fragments.length === 0 ? null : this.fragments[0][0] ?? null;
  }

  /**
   * Stage 4: can this bubble legally merge with `other`?
   *
   * Rules (per spec):
   *   - both bubbles must belong to the same image group (same leading letter)
   *   - their fragment lists must NOT overlap (no duplicate pieces)
   *   - neither side may be mid-drag (caller should already filter, but defensive)
   */
  canMergeWith(other: Bubble): boolean {
    if (!this.fragments.length || !other.fragments.length) return false;
    if (other.isDragging) return false; // target cannot be the in-flight drag itself
    // Defensive: a bubble mid-completion is already promised to the explosion,
    // so even if the drag logic misroutes, refuse further merges.
    if (this.isLocked || other.isLocked) return false;
    if (this.groupLetter !== other.groupLetter) return false;

    const mine = new Set(this.fragments);
    for (const f of other.fragments) {
      if (mine.has(f)) return false;
    }
    return true;
  }

  /**
   * Stage 4: build a new Bubble that represents the union of `this` and `other`.
   * The returned bubble:
   *   - sits at (x, y) — caller picks the contact midpoint
   *   - carries the merged fragment list (order: this first, then unique pieces)
   *   - has a larger radius matching the new fragment count
   *   - is in `falling` state with zero velocity so it can resume physics
   *   - plays a short spawn-in animation
   */
  mergeWith(other: Bubble, x: number, y: number): Bubble {
    const combined: string[] = [];
    const seen = new Set<string>();
    for (const f of [...this.fragments, ...other.fragments]) {
      if (seen.has(f)) continue;
      seen.add(f);
      combined.push(f);
    }

    // New id so it cannot collide with either source in any external table.
    const merged = new Bubble({ x, y }, this.baseRadius, combined);
    // Spawn-in animation: start small + invisible.
    merged.mergeAnimT = 0;
    merged.scale = 0.3;
    merged.alpha = 0;
    merged.state = 'falling';
    merged.velocity.x = 0;
    merged.velocity.y = 0;
    return merged;
  }

  /** Stage 4: advance the spawn-in animation. */
  updateMergeAnim(dt: number): void {
    if (this.mergeAnimT >= 1) return;
    this.mergeAnimT = Math.min(1, this.mergeAnimT + dt / Bubble.MERGE_ANIM_DURATION);
    // Elastic ease-out: a tiny overshoot at ~0.8 then settle.
    const t = this.mergeAnimT;
    const eased = 1 - Math.pow(1 - t, 3); // easeOutCubic
    this.scale = 0.3 + (1 - 0.3) * eased;
    this.alpha = eased;
  }

  /**
   * Reset supported flag at start of frame
   */
  resetSupported(): void {
    this.supported = false;
  }

  /**
   * Check collision with another bubble
   */
  collidesWith(other: Bubble): boolean {
    const dx = other.position.x - this.position.x;
    const dy = other.position.y - this.position.y;
    const distanceSquared = dx * dx + dy * dy;
    const minDist = this.radius + other.radius;
    return distanceSquared < minDist * minDist;
  }

  /**
   * Get distance to another bubble
   */
  distanceTo(other: Bubble): number {
    const dx = other.position.x - this.position.x;
    const dy = other.position.y - this.position.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Render the bubble with glass-like effect
   */
  render(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.translate(this.position.x, this.position.y);
    ctx.scale(this.scale, this.scale);

    const displayRadius = this.radius;

    // Outer glow
    const glowGradient = ctx.createRadialGradient(0, 0, displayRadius * 0.8, 0, 0, displayRadius * 1.3);
    glowGradient.addColorStop(0, `hsla(${this.hue}, 70%, 75%, 0.15)`);
    glowGradient.addColorStop(1, `hsla(${this.hue}, 70%, 75%, 0)`);
    ctx.beginPath();
    ctx.arc(0, 0, displayRadius * 1.3, 0, Math.PI * 2);
    ctx.fillStyle = glowGradient;
    ctx.fill();

    // Main bubble body - glass gradient
    const bodyGradient = ctx.createRadialGradient(
      -displayRadius * 0.3, -displayRadius * 0.3, 0,
      0, 0, displayRadius
    );
    bodyGradient.addColorStop(0, `hsla(${this.hue}, 60%, 90%, 0.4)`);
    bodyGradient.addColorStop(0.5, `hsla(${this.hue}, 50%, 80%, 0.25)`);
    bodyGradient.addColorStop(1, `hsla(${this.hue}, 40%, 70%, 0.35)`);

    ctx.beginPath();
    ctx.arc(0, 0, displayRadius, 0, Math.PI * 2);
    ctx.fillStyle = bodyGradient;
    ctx.fill();

    // Glass border
    ctx.strokeStyle = `hsla(${this.hue}, 50%, 85%, 0.6)`;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner highlight - top left
    const highlightGradient = ctx.createRadialGradient(
      -displayRadius * 0.4, -displayRadius * 0.4, 0,
      -displayRadius * 0.4, -displayRadius * 0.4, displayRadius * 0.5
    );
    highlightGradient.addColorStop(0, 'rgba(255, 255, 255, 0.7)');
    highlightGradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.2)');
    highlightGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.beginPath();
    ctx.arc(0, 0, displayRadius * 0.9, 0, Math.PI * 2);
    ctx.fillStyle = highlightGradient;
    ctx.fill();

    // Primary highlight spot
    ctx.beginPath();
    ctx.ellipse(
      -displayRadius * 0.35,
      -displayRadius * 0.35,
      displayRadius * 0.25,
      displayRadius * 0.15,
      -Math.PI / 4,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.fill();

    // Secondary small highlight
    ctx.beginPath();
    ctx.arc(-displayRadius * 0.15, -displayRadius * 0.55, displayRadius * 0.08, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.fill();

    // Bottom reflection (subtle)
    ctx.beginPath();
    ctx.arc(displayRadius * 0.2, displayRadius * 0.5, displayRadius * 0.15, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fill();

    // Stage 3: correct/wrong verdict ring (replaces old white highlight)
    if (this.verdict !== 'none') {
      const isCorrect = this.verdict === 'correct';
      const outerColor = isCorrect
        ? 'rgba(80, 220, 100, 0.95)'
        : 'rgba(240, 80, 80, 0.95)';
      const innerColor = isCorrect
        ? 'rgba(140, 255, 160, 0.55)'
        : 'rgba(255, 140, 140, 0.55)';

      // Bright outer ring
      ctx.beginPath();
      ctx.arc(0, 0, displayRadius + 9, 0, Math.PI * 2);
      ctx.strokeStyle = outerColor;
      ctx.lineWidth = 5;
      ctx.stroke();

      // Soft inner glow
      ctx.beginPath();
      ctx.arc(0, 0, displayRadius + 4, 0, Math.PI * 2);
      ctx.strokeStyle = innerColor;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Stage 6: render the puzzle pieces this bubble currently holds, laid out
    // on a fixed-size slot grid centered on the bubble.
    this.renderImageContents(ctx, displayRadius);

    ctx.restore();
  }

  /**
   * Stage 6: draw the slice(s) of the source image that this bubble's
   * fragments correspond to, using a fixed-size per-piece grid centered on
   * the bubble. Pieces are clipped to the bubble circle so the round
   * silhouette survives. See `computeLayoutCells()` for the layout rules.
   */
  private renderImageContents(ctx: CanvasRenderingContext2D, displayRadius: number): void {
    if (this.fragments.length === 0) return;

    const lib = Bubble.imageLibrary;
    if (!lib || !lib.isReady) return;

    const letter = this.groupLetter;
    if (!letter) return;
    const entry = lib.getEntryByGroupLetter(letter);
    if (!entry || !entry.isLoaded) return;

    // Collect which slots (1..4) are owned by THIS bubble.
    const owned = new Set<SlotIndex>();
    for (const fid of this.fragments) {
      const slotChar = fid[1];
      const slotNum = Number(slotChar);
      if (slotNum >= 1 && slotNum <= 4) owned.add(slotNum as SlotIndex);
    }
    if (owned.size === 0) return;

    const F = Bubble.FRAGMENT_DRAW_SIZE;
    const cells = this.computeLayoutCells(owned, F);

    // Clip to the bubble circle so the rectangular pieces don't poke out.
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, displayRadius * 0.95, 0, Math.PI * 2);
    ctx.clip();

    // Bounding box of the layout (used for the subtle background fill).
    let bbHalfW = F / 2;
    let bbHalfH = F / 2;
    for (const cell of cells) {
      bbHalfW = Math.max(bbHalfW, Math.abs(cell.cx) + cell.size / 2);
      bbHalfH = Math.max(bbHalfH, Math.abs(cell.cy) + cell.size / 2);
    }
    const bg = ctx.createRadialGradient(0, 0, 0, 0, 0, displayRadius);
    bg.addColorStop(0, `hsla(${this.hue}, 50%, 88%, 0.35)`);
    bg.addColorStop(1, `hsla(${this.hue}, 40%, 60%, 0.45)`);
    ctx.fillStyle = bg;
    ctx.fillRect(-bbHalfW, -bbHalfH, bbHalfW * 2, bbHalfH * 2);

    for (const cell of cells) {
      const src = lib.getSlotRect(letter, cell.slot);
      if (!src) continue;
      const dx = cell.cx - cell.size / 2;
      const dy = cell.cy - cell.size / 2;
      try {
        ctx.drawImage(
          entry.imageElement,
          src.sx, src.sy, src.sw, src.sh,
          dx, dy, cell.size, cell.size,
        );
      } catch {
        // Defensive: if the image isn't drawable yet, skip without erroring.
      }
    }

    ctx.restore();
  }

  /**
   * Stage 6: compute destination cells for a bubble's owned slots.
   *
   * Layout table (each cell is `size × size`):
   *   1 fragment           → 1 cell at origin
   *   2 fragments          → 2 cells, flush / diagonal (see switch below)
   *   3 / 4 fragments      → 2×2 grid, missing cells are simply not emitted
   */
  private computeLayoutCells(
    owned: Set<SlotIndex>,
    size: number,
  ): { slot: SlotIndex; cx: number; cy: number; size: number }[] {
    const out: { slot: SlotIndex; cx: number; cy: number; size: number }[] = [];

    if (owned.size === 1) {
      out.push({ slot: [...owned][0], cx: 0, cy: 0, size });
      return out;
    }

    if (owned.size === 2) {
      const [a, b] = [...owned].sort((x, y) => x - y);
      // Two layouts:
      //   flush cases (12, 34 horizontal; 13, 24 vertical) — adjacent in the
      //     original image, so the two pieces share an edge: half = size/2
      //     puts cell-centres one block-width apart, no gap.
      //   diagonal cases (14 main, 23 anti) — non-adjacent in the original
      //     image: keep the two corners apart by `size` so the missing pair
      //     leaves an obvious empty square at the bubble's centre, matching
      //     the spec ("本来就在原图上不贴合的不用硬贴").
      const flushHalf = size / 2;
      switch (`${a}${b}`) {
        case '12': // horizontal flush: slot 1 left, slot 2 right
          out.push({ slot: 1, cx: -flushHalf, cy: 0, size });
          out.push({ slot: 2, cx: flushHalf, cy: 0, size });
          return out;
        case '34': // horizontal flush: slot 3 left, slot 4 right
          out.push({ slot: 3, cx: -flushHalf, cy: 0, size });
          out.push({ slot: 4, cx: flushHalf, cy: 0, size });
          return out;
        case '13': // vertical flush: slot 1 top, slot 3 bottom
          out.push({ slot: 1, cx: 0, cy: -flushHalf, size });
          out.push({ slot: 3, cx: 0, cy: flushHalf, size });
          return out;
        case '24': // vertical flush: slot 2 top, slot 4 bottom
          out.push({ slot: 2, cx: 0, cy: -flushHalf, size });
          out.push({ slot: 4, cx: 0, cy: flushHalf, size });
          return out;
        case '14': // main diagonal — flush, A1 NW and A4 SE share corner at origin
          out.push({ slot: 1, cx: -flushHalf, cy: -flushHalf, size });
          out.push({ slot: 4, cx: flushHalf, cy: flushHalf, size });
          return out;
        case '23': // anti-diagonal — flush, A2 NE and A3 SW share corner at origin
          out.push({ slot: 2, cx: flushHalf, cy: -flushHalf, size });
          out.push({ slot: 3, cx: -flushHalf, cy: flushHalf, size });
          return out;
      }
    }

    // 3 or 4 fragments → 2×2 grid centred on the bubble (slot 1 at top-left,
    // slot 4 at bottom-right). Grid centre = (0,0) so the assembled layout
    // sits at the bubble's centre regardless of how many slots are owned.
    for (const slot of [1, 2, 3, 4] as SlotIndex[]) {
      if (!owned.has(slot)) continue;
      const col = (slot - 1) % 2;
      const row = Math.floor((slot - 1) / 2);
      // Cell centres: ±size/2, so two adjacent cells share an edge and the
      // overall bounding box (when all 4 are present) is centred on (0,0).
      const half = size / 2;
      out.push({ slot, cx: -half + col * size, cy: -half + row * size, size });
    }
    return out;
  }

  /**
   * Check if point is inside bubble
   */
  containsPoint(point: Vector2): boolean {
    const dx = point.x - this.position.x;
    const dy = point.y - this.position.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    return distance <= this.radius * this.scale;
  }
}
