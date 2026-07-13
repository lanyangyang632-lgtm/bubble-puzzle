import { GameConfig } from './GameConfig';
import { GameState } from './GameState';
import { Bubble } from '../core/Bubble';
import { Vector2, LayoutRegion } from './Types';
import { ImageLibrary } from '../assets/ImageLibrary';
import { ParticleSystem } from './ParticleSystem';
import { BubbleFillController } from './BubbleFillController';

/**
 * Game Stage 1 - Basic interface and bubble physics
 * Implements BubbleFallWorld algorithm for stable bubble stacking
 */
export class GameStage1 {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private state: GameState;
  private lastTime: number = 0;
  private isRunning: boolean = false;
  private animationFrameId: number | null = null;

  // Physics timing
  private accumulatorSec: number = 0;

  // Layout regions
  private topBarRegion: LayoutRegion;
  private glassZoneRegion: LayoutRegion;
  private bubbleZoneRegion: LayoutRegion;
  private bottomBarRegion: LayoutRegion;

  // Bubbles
  private bubbles: Bubble[] = [];

  // Drag state
  private draggedBubble: Bubble | null = null;
  private dragOffset: Vector2 = { x: 0, y: 0 };

  // Spawn timing is now driven by BubbleFillController — bubbles are pulled
  // from a data queue when the board is stable and the top has a safe entry.

  /**
   * Stage 5: upper bound on how many bubbles this run will spawn. Recomputed
   * in init() as `imageLibrary.groupCount * 4` so all 15 images × 4 pieces
   * (= 60 bubbles) get represented. Fallback when the library fails to
   * surface any groups is 16 (4 groups × 4 pieces).
   */
  private maxBubbles: number = 16;

  // Stage 5: image library owns the mapping from group letter → source image.
  // It's awaited on init() so deck construction and first render can rely on it.
  private imageLibrary: ImageLibrary = new ImageLibrary();

  // Stage 6: count of puzzles the player has fully assembled. Drives the
  // numerator of the top-bar score "completions / groupCount". Incremented
  // whenever a merged bubble ends up carrying all 4 fragments of a single
  // image (the bubble then explodes and is removed from play).
  private completions: number = 0;

  // Stage 6: lightweight particle system powering the puzzle-complete
  // explosion. Updated + rendered every frame from the main loop.
  private particleSystem: ParticleSystem = new ParticleSystem();

  private fillController: BubbleFillController;
  // Stage 7: remaining move budget. Starts at GameConfig.INITIAL_MOVES and is
  // decremented by exactly 1 every time the player releases a dragged bubble
  // on top of another (correct OR wrong — by design). When it hits 0 the game
  // transitions to phase 'gameOver' and freezes the simulation.
  private movesLeft: number = GameConfig.INITIAL_MOVES;

  // Stage 3: fragment id queue. Each spawn pops one id from the head; if empty
  // it gets refilled with the same A1..D4 distribution so labels keep cycling.
  // Note: by the bubble-fill refactor, the controller owns the active queue
  // (waitingFragments). This field is kept only so buildFragmentDeck() and
  // init() can hand off the initial set.
  private fragmentQueue: string[] = [];

  // Stage 5: debug overlay state. Tracks which bubble to highlight in the
  // top-left panel. Priority order: dragged > hovered > last-released.
  private debugFocusBubbleId: string | null = null;
  private debugLastReleasedBubbleId: string | null = null;
  private debugOverlayEnabled: boolean = true;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Failed to get 2D context');
    }
    this.ctx = context;
    this.state = new GameState();

    this.fillController = new BubbleFillController(GameConfig.BUBBLE_FILL);

    // Initialize layout regions
    const w = GameConfig.CANVAS_WIDTH;
    const h = GameConfig.CANVAS_HEIGHT;

    this.topBarRegion = { x: 0, y: 0, width: w, height: GameConfig.TOP_BAR_HEIGHT };
    // Glass zone is now centered and half the width
    const glassWidth = w - GameConfig.GLASS_ZONE_PADDING * 2;
    const glassX = GameConfig.GLASS_ZONE_PADDING;
    this.glassZoneRegion = {
      x: glassX,
      y: GameConfig.GLASS_ZONE_TOP,
      width: glassWidth,
      height: GameConfig.GLASS_ZONE_HEIGHT
    };
    this.bubbleZoneRegion = {
      x: 0,
      y: GameConfig.BUBBLE_ZONE_TOP,
      width: w,
      height: GameConfig.BUBBLE_ZONE_HEIGHT
    };
    this.bottomBarRegion = {
      x: 0,
      y: h - GameConfig.BOTTOM_BAR_HEIGHT,
      width: w,
      height: GameConfig.BOTTOM_BAR_HEIGHT
    };

    // Stage 5: restore the debug overlay toggle from localStorage so testers
    // don't have to re-toggle it every reload.
    try {
      const stored = localStorage.getItem('debugOverlay');
      if (stored !== null) this.debugOverlayEnabled = stored === '1';
    } catch {
      // Ignore (private mode, disabled storage, etc.)
    }

    // The fragment deck is built in init() after the image library finishes
    // loading, so it can pull its group letters from real images.
  }

  /**
   * Stage 3: produce a shuffled list of fragment ids sized for the current run.
   * Stage 5: every group letter from the image library is represented by exactly
   * 4 pieces (1..4). If the library discovered fewer images than the deck cap
   * would imply, we top up by re-sampling from the same pool so spawns stay
   * balanced. If the library is somehow empty, fall back to A/B/C/D placeholders
   * — imageLibrary.buildPlaceholderImage guarantees those exist.
   */
  private buildFragmentDeck(): string[] {
    const groups = this.imageLibrary.getGroupLetters();
    const effectiveGroups = groups.length > 0 ? groups : ['A', 'B', 'C', 'D'];
    const baseIds: string[] = [];
    for (const letter of effectiveGroups) {
      for (let piece = 1; piece <= 4; piece += 1) {
        baseIds.push(`${letter}${piece}`);
      }
    }

    const deck: string[] = [...baseIds];
    while (deck.length < this.maxBubbles) {
      deck.push(baseIds[Math.floor(Math.random() * baseIds.length)]);
    }

    // Fisher–Yates shuffle so spawns are not group-clustered.
    for (let i = deck.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  /** Stage 3: pop the next fragment id off the front of the deck. */
  // Note: removed by the bubble-fill refactor — fragment ids now live in the
  // BubbleFillController's waiting queue and are popped automatically.

  /**
   * Initialize the game
   */
  async init(): Promise<void> {
    this.setupCanvas();
    this.setupEventListeners();

    // Stage 5: load every puzzle image up-front so the first bubble render is
    // correct. We expose the library to Bubble via a static setter; bubbles
    // read it during render() to look up their source image.
    await this.imageLibrary.loadAll();
    Bubble.setImageLibrary(this.imageLibrary);

    // Stage 5: scale the deck (and spawn cap) to match the loaded library so
    // every image contributes its full 4-piece set. e.g. 15 images × 4 = 60.
    this.maxBubbles = Math.max(16, this.imageLibrary.groupCount * 4);

    this.fragmentQueue = this.buildFragmentDeck();

    // Bubble-fill model: load every fragment id into the controller's
    // waiting queue instead of spawning immediately. The controller will
    // pull them out one at a time only when (a) the board is stable, and
    // (b) a safe entry slot exists at the top.
    this.fillController.enqueueAll(this.fragmentQueue.slice());
    this.fillController.isRefilling = true;

    console.log('Game Stage 5 initialized', {
      imageCount: this.imageLibrary.groupCount,
      groups: this.imageLibrary.getGroupLetters(),
      maxBubbles: this.maxBubbles,
      deckSize: this.fragmentQueue.length,
    });
  }

  /**
   * Start the game loop
   */
  start(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastTime = performance.now();
    this.loop();
    console.log('Game started');
  }

  /**
   * Stop the game loop
   */
  stop(): void {
    this.isRunning = false;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  /**
   * Main game loop
   */
  private loop = (): void => {
    if (!this.isRunning) return;

    const currentTime = performance.now();
    const frameDeltaSec = (currentTime - this.lastTime) / 1000;
    this.lastTime = currentTime;

    this.update(frameDeltaSec);
    this.render(frameDeltaSec);

    this.animationFrameId = requestAnimationFrame(this.loop);
  };

  /**
   * Update game logic with fixed timestep physics
   */
  private update(frameDeltaSec: number): void {
    if (this.state.isPaused) return;

    // Stage 3: tick the verdict (correct/wrong) timers for all bubbles
    // Stage 4: tick the spawn-in animation for newly merged bubbles
    // Stage 6: tick the 200ms completion timer for assembled puzzles and
    //          trigger their explosion once it expires.
    const toExplode: { bubble: Bubble; group: string | null }[] = [];
    for (const bubble of this.bubbles) {
      bubble.updateVerdict(frameDeltaSec);
      bubble.updateMergeAnim(frameDeltaSec);

      if (bubble.completing && bubble.updateCompletion(frameDeltaSec)) {
        toExplode.push({ bubble, group: bubble.groupLetter });
      }
    }
    for (const { bubble, group } of toExplode) {
      this.handlePuzzleCompleted(bubble, group);
    }

    // Stage 6: integrate the explosion particle system (no-op when empty).
    this.particleSystem.update(frameDeltaSec);

    // No collision check while dragging (per spec: only on release)

    // Bubble-fill model: let the controller check stability + safe-entry and
    // pull the next fragment from the queue when conditions allow. The
    // controller itself decides when to spawn (only 1 in flight at a time,
    // and only when the board is stable).
    this.fillController.update(frameDeltaSec, {
      bubbles: this.bubbles,
      bubbleZone: this.bubbleZoneRegion,
      onSpawn: (fragment, x, y) => this.spawnBubbleAt(fragment, x, y),
      onDestroy: (bubble) => this.destroySpawnedBubble(bubble),
      getSpawnY: () => this.topBarRegion.height + 20,
      nowMs: () => performance.now(),
    });

    // Clamp frame delta to avoid spiral of death
    const safeDelta = Math.min(Math.max(frameDeltaSec, 0), 0.05);
    this.accumulatorSec += safeDelta;

    // Fixed timestep physics simulation
    while (this.accumulatorSec >= GameConfig.FIXED_DELTA_SEC) {
      this.physicsStep(GameConfig.FIXED_DELTA_SEC);
      this.accumulatorSec -= GameConfig.FIXED_DELTA_SEC;
    }
  }

  /**
   * Stage 4: handle the moment the player releases a dragged bubble.
   *
   *   1. Find the nearest collided bubble (Stage 3 rule preserved).
   *   2. If the two share a letter AND no duplicate fragments → MERGE
   *        → green ring briefly on both sources, then both fade out
   *        → a new larger bubble appears at the midpoint of the two centres
   *        → the new bubble joins the simulation and can be dragged again
   *   3. If letters differ OR fragments overlap → red ring + no merge
   *        (Stage 3 behaviour preserved).
   *
   * Returns true when a collision occurred (regardless of correct/wrong),
   * so the caller can debit one move from the player's budget. Empty
   * releases (no other bubble under the drop point) return false and cost
   * nothing.
   */
  private checkReleaseCollision(): boolean {
    if (!this.draggedBubble) return false;

    const dragged = this.draggedBubble;
    let nearest: Bubble | null = null;
    let nearestDist = Infinity;

    for (const other of this.bubbles) {
      if (other === dragged) continue;

      if (dragged.collidesWith(other)) {
        const dx = other.position.x - dragged.position.x;
        const dy = other.position.y - dragged.position.y;
        const dist = Math.hypot(dx, dy);

        if (dist < nearestDist) {
          nearestDist = dist;
          nearest = other;
        }
      }
    }

    if (!nearest) return false;

    // Stage 4: merge path. canMergeWith checks both the leading-letter rule
    // AND the no-duplicate-fragment rule, so any wrong case falls through
    // to the red-ring "wrong" verdict.
    if (dragged.canMergeWith(nearest)) {
      this.mergeBubbles(dragged, nearest);
    } else {
      // Stage 3 fallback: wrong verdict only.
      dragged.triggerVerdict('wrong');
      nearest.triggerVerdict('wrong');
    }
    return true;
  }

  /**
   * Stage 4: spawn a new merged bubble between `a` and `b`, then remove both
   * sources. Re-validates the support chain afterwards so the pile settles
   * correctly around the new (larger) bubble.
   *
   * Stage 6+: if the merged bubble carries all 4 fragments of its image, the
   * puzzle is "solved" — but instead of exploding instantly the bubble is
   * parked in the scene for 200ms (so the assembled picture is visible), then
   * `update()` triggers the explosion + removal once `updateCompletion(dt)`
   * returns true.
   */
  private mergeBubbles(a: Bubble, b: Bubble): void {
    // 1. Brief green feedback so the player sees the hit was accepted.
    a.triggerVerdict('correct');
    b.triggerVerdict('correct');

    // 2. Pick the spawn point: midpoint biased slightly toward the released
    //    bubble so the new combo "feels" placed where the player dropped it.
    const spawnX = (a.position.x + b.position.x) * 0.5;
    const spawnY = (a.position.y + b.position.y) * 0.5;

    // 3. Build the new combined bubble.
    const merged = a.mergeWith(b, spawnX, spawnY);
    merged.zIndex = this.bubbles.length;

    // 4. Splice the sources out (find by id to be index-safe).
    const removeId = new Set([a.id, b.id]);
    this.bubbles = this.bubbles.filter((b) => !removeId.has(b.id));

    // 5. Stage 6: add the new bubble first (always — including for
    //    completed puzzles) so the player can see the assembled picture.
    this.bubbles.push(merged);
    this.revalidateSupports();

    // 6. Stage 6: when the merged bubble is a full puzzle, freeze it in
    //    place and arm the 200ms completion timer. `update()` will then
    //    trigger the explosion + counter bump once it expires.
    if (this.isPuzzleCompleted(merged)) {
      merged.stop();
      merged.markCompleting();
    }
  }

  /**
   * Stage 6: a merged bubble "completes" its puzzle when it carries every
   * slot (1..4) of its image — i.e. 4 unique fragment ids whose group letters
   * all match. Partial sets do not count.
   */
  private isPuzzleCompleted(bubble: Bubble): boolean {
    if (bubble.fragments.length !== 4) return false;
    const slots = new Set<number>();
    for (const fid of bubble.fragments) {
      const s = Number(fid[1]);
      if (s >= 1 && s <= 4) slots.add(s);
    }
    return slots.size === 4;
  }

  /**
   * Stage 6: reaction to a puzzle completion (called from `update()` once the
   * 200ms completion timer expires).
   *
   *   - trigger the explosion particle burst at the bubble's position
   *   - increment the global completion counter
   *   - drop the bubble from `this.bubbles`
   *   - re-validate the support chain afterwards so the pile settles without it
   */
  private handlePuzzleCompleted(bubble: Bubble, groupLetter: string | null): void {
    // Particle hue derived from the bubble's glass hue for visual coherence.
    // Fall back to a warm yellow if the bubble has no hue yet.
    const hue = bubble.glassHue ?? 50;
    this.particleSystem.explode({ x: bubble.position.x, y: bubble.position.y }, hue, 36);
    this.completions += 1;

    // Splice the completed bubble out of the simulation.
    this.bubbles = this.bubbles.filter((b) => b.id !== bubble.id);
    this.revalidateSupports();

    if (groupLetter) {
      console.log(`Puzzle ${groupLetter} completed! total = ${this.completions}`);
    }
  }

  /**
   * Single physics step
   */
  private physicsStep(dt: number): void {
    // Reset supported flag for all bubbles
    for (const bubble of this.bubbles) {
      bubble.resetSupported();
    }

    // Apply gravity and integrate position
    for (const bubble of this.bubbles) {
      if (bubble.isDragging || bubble.state === 'sleeping') continue;
      // Stage 6+: a completing bubble (assembled picture being shown)
      // is frozen — no gravity, no velocity change — until its timer
      // expires and it explodes.
      if (bubble.completing) continue;

      // Apply gravity with terminal velocity
      bubble.velocity.y = Math.min(
        bubble.velocity.y + GameConfig.GRAVITY * dt,
        GameConfig.MAX_FALL_SPEED
      );

      // Update position
      bubble.position.x += bubble.velocity.x * dt;
      bubble.position.y += bubble.velocity.y * dt;
    }

    // Solve constraints multiple times for stability
    const iterations = GameConfig.SOLVER_ITERATIONS;
    for (let i = 0; i < iterations; i++) {
      this.solveBoundaries();
      this.solveBubblePairs();
    }

    // After collisions have settled, rebuild the support chain from the floor up.
    // Sleeping bubbles that no longer connect to the floor must wake and fall again.
    this.revalidateSupports();

    // Apply damping
    const damping = Math.pow(GameConfig.LINEAR_DAMPING, dt * 60);
    for (const bubble of this.bubbles) {
      if (bubble.isDragging || bubble.state === 'sleeping') continue;
      // Stage 6+: skip the friction / sleep-state update for completing
      // bubbles so they keep being treated as frozen until they explode.
      if (bubble.completing) continue;

      bubble.velocity.x *= damping;
      bubble.velocity.y *= damping;

      // Update sleep state
      bubble.updateSleeping(dt);
    }
  }

  /**
   * Revalidate the support chain for every sleeping bubble.
   *
   * Walks upward from bubbles touching the floor, propagating stability to any
   * bubble that has a supporter directly underneath it, or two supporters on the
   * lower-left and lower-right sides. Sleeping bubbles that lose their chain to
   * the floor are switched back to `falling` so gravity can take over again.
   *
   * Must run AFTER collision position correction, otherwise it would read stale
   * coordinates and incorrectly mark bubbles as unsupported (or supported).
   */
  private revalidateSupports(): void {
    if (this.bubbles.length === 0) return;

    const tolerance = GameConfig.SUPPORT_CONTACT_TOLERANCE;
    const floorY = this.bubbleZoneRegion.y + this.bubbleZoneRegion.height -
      GameConfig.BUBBLE_SPAWN_AREA_PADDING;

    const stable = new Set<number>();

    // Phase 1: bubbles that sit on the floor are unconditionally stable.
    for (let i = 0; i < this.bubbles.length; i++) {
      const b = this.bubbles[i];
      if (b.isDragging) continue;
      // Stage 6+: completing bubbles are frozen in mid-air during their
      // 200ms display window so they don't fall or wobble on top of the pile.
      if (b.completing) {
        stable.add(i);
        b.supported = true;
        continue;
      }
      if (b.position.y + b.radius >= floorY - tolerance) {
        stable.add(i);
      }
    }

    // Phase 2: propagate stability upward through valid supporters.
    let changed = true;
    while (changed) {
      changed = false;

      for (let i = 0; i < this.bubbles.length; i++) {
        if (stable.has(i)) continue;
        const b = this.bubbles[i];
        if (b.isDragging) continue;
        // Stage 6+: completing bubbles are already marked stable in phase 1
        // and never need a supporter-driven update.
        if (b.completing) continue;

        if (this.hasStableSupporter(i, stable, tolerance)) {
          stable.add(i);
          changed = true;
        }
      }
    }

    // Phase 3: sleeping bubbles whose chain broke must resume falling.
    for (let i = 0; i < this.bubbles.length; i++) {
      const b = this.bubbles[i];
      const isStable = stable.has(i);
      b.supported = isStable;

      if (b.isDragging) {
        // Dragged bubbles are never considered part of anyone's support chain.
        b.supported = false;
        continue;
      }

      if (b.state === 'sleeping' && !isStable) {
        b.wake(0, 0);
      }
    }
  }

  /**
   * Decide whether bubble `i` has at least one valid supporter among the
   * bubbles already in `stable`. Two supporter geometries are accepted:
   *
   *   1. A single supporter almost directly below (normalY high).
   *   2. Two supporters, one to the lower-left and one to the lower-right,
   *      sharing the load (normalY moderate, but each side clears the radius
   *      side threshold).
   *
   * Pure side contacts (horizontal bump) are intentionally rejected so that
   * bubbles resting only against a neighbor's flank continue to roll/fall.
   */
  private hasStableSupporter(
    index: number,
    stable: Set<number>,
    tolerance: number,
  ): boolean {
    const self = this.bubbles[index];
    const sideThreshold = self.radius * GameConfig.PAIRED_SUPPORT_SIDE_RATIO;
    let hasLeftSupport = false;
    let hasRightSupport = false;

    for (let j = 0; j < this.bubbles.length; j++) {
      if (j === index) continue;
      if (!stable.has(j)) continue;
      const other = this.bubbles[j];

      // Only bubbles physically below can be supporters.
      if (other.position.y >= self.position.y) continue;

      const dx = other.position.x - self.position.x;
      const dy = other.position.y - self.position.y;
      const distance = Math.hypot(dx, dy);
      const contactDistance = self.radius + other.radius + tolerance;
      if (distance > contactDistance || distance < 1e-6) continue;

      const normalY = -dy / distance; // positive when supporter is below

      // Single near-vertical supporter is enough on its own.
      if (normalY >= GameConfig.SINGLE_SUPPORT_NORMAL_Y) return true;

      // Otherwise only count it as a paired supporter if it's sufficiently
      // below (not a pure side contact) and clearly to one side.
      if (normalY >= GameConfig.PAIRED_SUPPORT_NORMAL_Y) {
        if (dx < -sideThreshold) hasLeftSupport = true;
        else if (dx > sideThreshold) hasRightSupport = true;
      }
    }

    return hasLeftSupport && hasRightSupport;
  }

  /**
   * Solve boundary constraints (walls and floor)
   */
  private solveBoundaries(): void {
    const { CANVAS_WIDTH, BUBBLE_SPAWN_AREA_PADDING, RESTITUTION, FLOOR_FRICTION } = GameConfig;
    const floorY = this.bubbleZoneRegion.y + this.bubbleZoneRegion.height - BUBBLE_SPAWN_AREA_PADDING;

    for (const bubble of this.bubbles) {
      if (bubble.isDragging || bubble.state === 'sleeping') continue;

      // Left wall
      if (bubble.position.x - bubble.radius < BUBBLE_SPAWN_AREA_PADDING) {
        bubble.position.x = BUBBLE_SPAWN_AREA_PADDING + bubble.radius;
        if (bubble.velocity.x < 0) {
          bubble.velocity.x = -bubble.velocity.x * RESTITUTION;
        }
      }

      // Right wall
      if (bubble.position.x + bubble.radius > CANVAS_WIDTH - BUBBLE_SPAWN_AREA_PADDING) {
        bubble.position.x = CANVAS_WIDTH - BUBBLE_SPAWN_AREA_PADDING - bubble.radius;
        if (bubble.velocity.x > 0) {
          bubble.velocity.x = -bubble.velocity.x * RESTITUTION;
        }
      }

      // Floor
      if (bubble.position.y + bubble.radius > floorY) {
        bubble.position.y = floorY - bubble.radius;
        bubble.supported = true;

        if (bubble.velocity.y > 0) {
          bubble.velocity.y = -bubble.velocity.y * RESTITUTION;
        }
        bubble.velocity.x *= FLOOR_FRICTION;
      }
    }
  }

  /**
   * Solve bubble-bubble collisions with impulse-based physics
   */
  private solveBubblePairs(): void {
    for (let i = 0; i < this.bubbles.length; i++) {
      for (let j = i + 1; j < this.bubbles.length; j++) {
        this.solvePair(this.bubbles[i], this.bubbles[j]);
      }
    }
  }

  /**
   * Solve collision between two bubbles
   */
  private solvePair(a: Bubble, b: Bubble): void {
    // Skip if both are sleeping (static collision)
    if (a.state === 'sleeping' && b.state === 'sleeping') return;
    if (a.isDragging || b.isDragging) return;
    // Stage 6+: skip pair collisions involving a completing bubble so the
    // 200ms "assembled picture" view is not jostled by neighbours.
    if (a.completing || b.completing) return;

    let dx = b.position.x - a.position.x;
    let dy = b.position.y - a.position.y;
    const minDistance = a.radius + b.radius;
    let distanceSquared = dx * dx + dy * dy;

    // No collision
    if (distanceSquared >= minDistance * minDistance) return;

    // Handle perfectly overlapping case
    if (distanceSquared < 1e-8) {
      dx = a.id < b.id ? 1 : -1;
      dy = 0;
      distanceSquared = 1;
    }

    const distance = Math.sqrt(distanceSquared);
    const normalX = dx / distance;
    const normalY = dy / distance;
    const penetration = minDistance - distance;

    // Track support (A above B means normalY > 0)
    if (normalY > 0.45) a.supported = true;
    if (normalY < -0.45) b.supported = true;

    // Mass-based collision response
    // Sleeping bubbles have 0 invMass (static)
    const invMassA = a.state === 'falling' ? a.invMass : 0;
    const invMassB = b.state === 'falling' ? b.invMass : 0;
    const invMassSum = invMassA + invMassB;

    if (invMassSum <= 0) return;

    // Position correction
    const slop = GameConfig.COLLISION_SLOP;
    const correction = Math.max(penetration - slop, 0);

    a.position.x -= normalX * correction * (invMassA / invMassSum);
    a.position.y -= normalY * correction * (invMassA / invMassSum);
    b.position.x += normalX * correction * (invMassB / invMassSum);
    b.position.y += normalY * correction * (invMassB / invMassSum);

    // Velocity impulse
    const relVelX = b.velocity.x - a.velocity.x;
    const relVelY = b.velocity.y - a.velocity.y;
    const velAlongNormal = relVelX * normalX + relVelY * normalY;

    // Already separating - don't apply impulse
    if (velAlongNormal >= 0) return;

    // Normal impulse with restitution
    const normalImpulse = (-(1 + GameConfig.RESTITUTION) * velAlongNormal) / invMassSum;

    a.velocity.x -= normalImpulse * normalX * invMassA;
    a.velocity.y -= normalImpulse * normalY * invMassA;
    b.velocity.x += normalImpulse * normalX * invMassB;
    b.velocity.y += normalImpulse * normalY * invMassB;

    // Tangential friction
    const tangentVelX = relVelX - velAlongNormal * normalX;
    const tangentVelY = relVelY - velAlongNormal * normalY;
    const tangentLength = Math.sqrt(tangentVelX * tangentVelX + tangentVelY * tangentVelY);

    if (tangentLength < 1e-6) return;

    const tangentX = tangentVelX / tangentLength;
    const tangentY = tangentVelY / tangentLength;

    const rawFrictionImpulse = -(relVelX * tangentX + relVelY * tangentY) / invMassSum;
    const maxFrictionImpulse = Math.abs(normalImpulse) * GameConfig.FRICTION;
    const frictionImpulse = Math.max(-maxFrictionImpulse, Math.min(maxFrictionImpulse, rawFrictionImpulse));

    a.velocity.x -= tangentX * frictionImpulse * invMassA;
    a.velocity.y -= tangentY * frictionImpulse * invMassA;
    b.velocity.x += tangentX * frictionImpulse * invMassB;
    b.velocity.y += tangentY * frictionImpulse * invMassB;
  }

  /**
   * Bubble-fill: spawn a single bubble at (x, y) using the supplied fragment.
   * Called by the BubbleFillController only when the board is stable and a
   * safe entry slot has been found.
   */
  private spawnBubbleAt(fragment: string, x: number, y: number): Bubble {
    const bubble = new Bubble({ x, y }, Bubble.FRAGMENT_BASE_RADIUS, fragment);
    bubble.zIndex = this.bubbles.length;
    this.bubbles.push(bubble);
    return bubble;
  }

  /**
   * Bubble-fill: destroy a bubble that failed to enter the visible zone and
   * remove it from the simulation. Called by the controller when its
   * enterTimeoutMs timer expires.
   */
  private destroySpawnedBubble(bubble: Bubble): void {
    this.bubbles = this.bubbles.filter((b) => b.id !== bubble.id);
    this.revalidateSupports();
  }

  /**
   * Render the game
   */
  private render(_frameDeltaSec?: number): void {
    this.ctx.fillStyle = '#2d1b4e';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    this.renderBackground();
    this.renderGlassZone();
    this.renderBubbles();

    // Stage 6: explosion particles render above bubbles so the burst is visible
    // regardless of what's currently sitting on top of the explosion site.
    this.particleSystem.render(this.ctx);

    this.renderTopBar();
    this.renderBottomBar();
    this.renderDebugOverlay();
  }

  /**
   * Render background gradient
   */
  private renderBackground(): void {
    const gradient = this.ctx.createLinearGradient(0, 0, 0, this.canvas.height);
    gradient.addColorStop(0, '#1a0a2e');
    gradient.addColorStop(0.5, '#2d1b4e');
    gradient.addColorStop(1, '#1a0a2e');
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
    for (let i = 0; i < 50; i++) {
      const x = (i * 73) % this.canvas.width;
      const y = (i * 97) % this.canvas.height;
      this.ctx.beginPath();
      this.ctx.arc(x, y, 2, 0, Math.PI * 2);
      this.ctx.fill();
    }
  }

  /**
   * Render glass zone
   */
  private renderGlassZone(): void {
    const zone = this.glassZoneRegion;

    const glassGradient = this.ctx.createLinearGradient(
      zone.x, zone.y,
      zone.x, zone.y + zone.height
    );
    glassGradient.addColorStop(0, 'rgba(100, 150, 200, 0.15)');
    glassGradient.addColorStop(0.5, 'rgba(100, 150, 200, 0.08)');
    glassGradient.addColorStop(1, 'rgba(100, 150, 200, 0.15)');

    this.ctx.fillStyle = glassGradient;
    this.ctx.fillRect(zone.x, zone.y, zone.width, zone.height);

    // Top border
    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    this.ctx.moveTo(zone.x, zone.y);
    this.ctx.lineTo(zone.x + zone.width, zone.y);
    this.ctx.stroke();

    // Bottom border
    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    this.ctx.beginPath();
    this.ctx.moveTo(zone.x, zone.y + zone.height);
    this.ctx.lineTo(zone.x + zone.width, zone.y + zone.height);
    this.ctx.stroke();

    // Left border
    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    this.ctx.beginPath();
    this.ctx.moveTo(zone.x, zone.y);
    this.ctx.lineTo(zone.x, zone.y + zone.height);
    this.ctx.stroke();

    // Right border
    this.ctx.beginPath();
    this.ctx.moveTo(zone.x + zone.width, zone.y);
    this.ctx.lineTo(zone.x + zone.width, zone.y + zone.height);
    this.ctx.stroke();

    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    this.ctx.fillRect(zone.x, zone.y, zone.width, zone.height * 0.3);
  }

  /**
   * Render all bubbles
   */
  private renderBubbles(): void {
    const sortedBubbles = [...this.bubbles].sort((a, b) => {
      if (a.isDragging) return 1;
      if (b.isDragging) return -1;
      return a.zIndex - b.zIndex;
    });

    for (const bubble of sortedBubbles) {
      bubble.render(this.ctx);
    }
  }

  /**
   * Render top bar
   */
  private renderTopBar(): void {
    const bar = this.topBarRegion;
    const padding = 30;

    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    this.ctx.roundRect(padding, padding + 10, 100, 70, 15);
    this.ctx.fill();
    this.ctx.stroke();

    this.ctx.fillStyle = '#ffffff';
    this.ctx.font = 'bold 28px Arial';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    // Stage 6: numerator tracks completed puzzles, denominator is the
    // total image count from the library (15 by default).
    this.ctx.fillText(
      `${this.completions}/${this.imageLibrary.groupCount}`,
      padding + 50,
      padding + 45,
    );

    const centerX = bar.width / 2;
    this.ctx.fillStyle = 'rgba(255, 200, 150, 0.3)';
    this.ctx.beginPath();
    this.ctx.arc(centerX, padding + 45, 35, 0, Math.PI * 2);
    this.ctx.fill();

    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    this.ctx.font = '14px Arial';
    this.ctx.textAlign = 'center';
    this.ctx.fillText('角色', centerX, padding + 45);

    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    this.ctx.beginPath();
    this.ctx.roundRect(bar.width - padding - 100, padding + 10, 100, 70, 15);
    this.ctx.fill();
    this.ctx.stroke();

    this.ctx.fillStyle = '#ffffff';
    this.ctx.font = 'bold 28px Arial';
    this.ctx.textAlign = 'center';
    this.ctx.fillText(`${this.movesLeft}`, bar.width - padding - 50, padding + 45);

    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    this.ctx.font = '14px Arial';
    this.ctx.fillText('步数', bar.width - padding - 50, padding + 65);
  }

  /**
   * Render bottom bar
   */
  private renderBottomBar(): void {
    const bar = this.bottomBarRegion;
    const buttonY = bar.y + 30;
    const buttonSize = 80;
    const spacing = (bar.width - buttonSize * 3) / 4;
    const buttonLabels = ['提示', '刷新', '设置'];

    for (let i = 0; i < 3; i++) {
      const x = spacing + i * (buttonSize + spacing) + buttonSize / 2;
      const y = buttonY + buttonSize / 2;

      this.ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
      this.ctx.beginPath();
      this.ctx.arc(x, y, buttonSize / 2, 0, Math.PI * 2);
      this.ctx.fill();

      this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      this.ctx.lineWidth = 2;
      this.ctx.stroke();

      this.ctx.fillStyle = '#ffffff';
      this.ctx.font = '16px Arial';
      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'middle';
      this.ctx.fillText(buttonLabels[i], x, y);
    }
  }

  /**
   * Stage 5: top-left debug overlay showing the image backing the focused
   * bubble, plus a toggle button (persisted to localStorage). Hidden when the
   * user collapses it via the toggle.
   */
  private renderDebugOverlay(): void {
    const ctx = this.ctx;
    const pad = 12;
    const lineHeight = 18;
    const headerHeight = 26;
    const width = 230;

    // Draw the toggle button regardless of overlay state, so the user can
    // re-enable it without reloading.
    this.renderDebugToggle();

    if (!this.debugOverlayEnabled) return;

    // Find the focused bubble (drag > hover > last-released).
    const focused = this.bubbles.find((b) => b.id === this.debugFocusBubbleId) ?? null;

    const lines: string[] = [];
    if (!focused) {
      lines.push('Image: —');
      lines.push(`Loaded: ${this.imageLibrary.groupCount} group(s)`);
    } else {
      const letter = focused.groupLetter;
      const slotNames = focused.fragments.map((f) => f.replace(/^[A-Z]+/, '')).join('+');
      lines.push(`Image: ${letter ? `Image ${letter}` : '—'}`);
      lines.push(`Slots: ${slotNames || '—'}`);
      lines.push(`Source: ${letter ? this.imageLibrary.getSourceLabel(letter) : '—'}`);
      lines.push(`Fragments: ${focused.fragments.length}/4`);
    }

    const boxHeight = headerHeight + lines.length * lineHeight + pad;
    const x = 10;
    const y = 10;

    // Panel background.
    ctx.save();
    ctx.fillStyle = 'rgba(15, 15, 30, 0.78)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1;
    this.roundRect(ctx, x, y, width, boxHeight, 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Header.
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText('DEBUG', x + pad, y + 6);
    ctx.restore();

    // Body lines.
    ctx.save();
    ctx.fillStyle = 'rgba(220, 230, 255, 0.92)';
    ctx.font = '13px Arial, sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    lines.forEach((line, i) => {
      ctx.fillText(line, x + pad, y + headerHeight + i * lineHeight);
    });
    ctx.restore();
  }

  /** Stage 5: small "DBG" toggle in the top-right corner of the panel area. */
  private renderDebugToggle(): void {
    const ctx = this.ctx;
    const size = 28;
    const x = 250;
    const y = 10;
    ctx.save();
    ctx.fillStyle = this.debugOverlayEnabled
      ? 'rgba(80, 200, 120, 0.85)'
      : 'rgba(120, 120, 120, 0.65)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 1;
    this.roundRect(ctx, x, y, size, size, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DBG', x + size / 2, y + size / 2);
    ctx.restore();

    // Hit-test: if the next click lands on this rect, flip the toggle.
    this.debugToggleRect = { x, y, width: size, height: size };
  }

  private debugToggleRect: { x: number; y: number; width: number; height: number } | null = null;

  /** Stage 5: returns true when (x,y) is inside the debug toggle button. */
  private hitDebugToggle(x: number, y: number): boolean {
    const r = this.debugToggleRect;
    if (!r) return false;
    return x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
  }

  /** Stage 5: flip the overlay state and persist. */
  private toggleDebugOverlay(): void {
    this.debugOverlayEnabled = !this.debugOverlayEnabled;
    try {
      localStorage.setItem('debugOverlay', this.debugOverlayEnabled ? '1' : '0');
    } catch {
      // Ignore storage failures.
    }
  }

  /** Stage 5: helper to draw a rounded rectangle. */
  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number, y: number, w: number, h: number, r: number,
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /**
   * Setup canvas
   */
  private setupCanvas(): void {
    this.canvas.width = GameConfig.CANVAS_WIDTH;
    this.canvas.height = GameConfig.CANVAS_HEIGHT;
  }

  /**
   * Setup event listeners
   */
  private setupEventListeners(): void {
    this.canvas.addEventListener('mousedown', this.handleMouseDown);
    this.canvas.addEventListener('mousemove', this.handleMouseMove);
    this.canvas.addEventListener('mouseup', this.handleMouseUp);
    this.canvas.addEventListener('mouseleave', this.handleMouseUp);

    this.canvas.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    this.canvas.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    this.canvas.addEventListener('touchend', this.handleTouchEnd);
  }

  private handleMouseDown = (e: MouseEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (this.canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (this.canvas.height / rect.height);

    // Stage 5: debug toggle button takes priority over drag.
    if (this.hitDebugToggle(x, y)) {
      this.toggleDebugOverlay();
      return;
    }

    this.startDrag(x, y);
  };

  private handleMouseMove = (e: MouseEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (this.canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (this.canvas.height / rect.height);
    this.updateDrag(x, y);
  };

  private handleMouseUp = (): void => {
    this.endDrag();
  };

  private handleTouchStart = (e: TouchEvent): void => {
    e.preventDefault();
    const touch = e.touches[0];
    const rect = this.canvas.getBoundingClientRect();
    const x = (touch.clientX - rect.left) * (this.canvas.width / rect.width);
    const y = (touch.clientY - rect.top) * (this.canvas.height / rect.height);

    if (this.hitDebugToggle(x, y)) {
      this.toggleDebugOverlay();
      return;
    }

    this.startDrag(x, y);
  };

  private handleTouchMove = (e: TouchEvent): void => {
    e.preventDefault();
    const touch = e.touches[0];
    const rect = this.canvas.getBoundingClientRect();
    const x = (touch.clientX - rect.left) * (this.canvas.width / rect.width);
    const y = (touch.clientY - rect.top) * (this.canvas.height / rect.height);
    this.updateDrag(x, y);
  };

  private handleTouchEnd = (): void => {
    this.endDrag();
  };

  /**
   * Start dragging
   */
  private startDrag(x: number, y: number): void {
    const sortedBubbles = [...this.bubbles].sort((a, b) => b.zIndex - a.zIndex);

    for (const bubble of sortedBubbles) {
      if (!bubble.containsPoint({ x, y })) continue;

      const isInGlassZone = y >= this.glassZoneRegion.y &&
        y < this.glassZoneRegion.y + this.glassZoneRegion.height;

      if (isInGlassZone) {
        console.log('Cannot drag bubble in glass zone');
        return;
      }

      this.draggedBubble = bubble;
      this.dragOffset = {
        x: bubble.position.x - x,
        y: bubble.position.y - y
      };
      bubble.startDrag();

      // Bubble-fill: pause spawning while the player is dragging. The
      // controller will resume on endDrag() once the board re-settles.
      this.fillController.isRefilling = false;

      // Stage 5: keep the debug overlay locked on the dragged bubble.
      this.debugFocusBubbleId = bubble.id;

      // Dragged bubble can't support anything above it anymore. Revalidate
      // immediately so any sleeping bubble sitting on top of it wakes up
      // and starts falling right away instead of hovering in mid-air.
      this.revalidateSupports();
      break;
    }
  }

  /**
   * Update drag
   */
private updateDrag(x: number, y: number): void {
    if (this.draggedBubble) {
      const padding = GameConfig.BUBBLE_SPAWN_AREA_PADDING;
      let newX = x + this.dragOffset.x;
      let newY = y + this.dragOffset.y;

      newX = Math.max(padding + this.draggedBubble.radius,
        Math.min(this.canvas.width - padding - this.draggedBubble.radius, newX));
      newY = Math.max(this.topBarRegion.height + this.draggedBubble.radius,
        Math.min(this.canvas.height - padding - this.draggedBubble.radius, newY));

      this.draggedBubble.position.x = newX;
      this.draggedBubble.position.y = newY;

      // Continuously re-check the support chain while the player drags, so any
      // newly-unsupported bubble above starts falling without a frame of latency.
      this.revalidateSupports();
      return;
    }

    // Stage 5: not dragging — update hover focus so the debug overlay tracks
    // whatever bubble is under the cursor.
    const hover = this.findBubbleAt(x, y);
    this.debugFocusBubbleId = hover ? hover.id : this.debugLastReleasedBubbleId;
  }

  /** Stage 5: returns the topmost bubble under (x,y), or null. */
  private findBubbleAt(x: number, y: number): Bubble | null {
    let best: Bubble | null = null;
    for (const bubble of this.bubbles) {
      if (!bubble.containsPoint({ x, y })) continue;
      if (!best || bubble.zIndex > best.zIndex) best = bubble;
    }
    return best;
  }

  /**
   * End dragging - wake up the bubble
   */
  private endDrag(): void {
    if (this.draggedBubble) {
      // Stage 3: detect collision at the moment of release BEFORE clearing the
      // dragged-bubble reference, so the matched pair can be highlighted together.
      const collided = this.checkReleaseCollision();

      // Stage 7: a release that lands on another bubble (correct or wrong)
      // consumes exactly one move. Empty releases cost nothing.
      if (collided) {
        this.movesLeft = Math.max(0, this.movesLeft - 1);
        if (this.movesLeft === 0) {
          this.state.phase = 'gameOver';
          this.state.isPaused = true;
        }
      }

      // Stage 5: remember the most recently released bubble so the debug
      // overlay has something to display after the cursor leaves the canvas.
      this.debugLastReleasedBubbleId = this.draggedBubble.id;
      this.debugFocusBubbleId = this.debugLastReleasedBubbleId;

      this.draggedBubble.endDrag();
      this.draggedBubble = null;

      // After releasing, the bubble is back in play as a potential supporter.
      // Re-run the support scan so the rest of the pile settles correctly.
      this.revalidateSupports();

      // Bubble-fill: the drag may have shifted the pile. Re-enable spawning
      // and let the controller decide when it's safe to pull the next
      // fragment from the queue (it will wait for the board to restabilize).
      this.fillController.isRefilling = true;
    }
  }

  // Getters
  getState(): GameState {
    return this.state;
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  getContext(): CanvasRenderingContext2D {
    return this.ctx;
  }

  getBubbleZoneRegion(): LayoutRegion {
    return this.bubbleZoneRegion;
  }

  getBubbles(): Bubble[] {
    return this.bubbles;
  }
}
