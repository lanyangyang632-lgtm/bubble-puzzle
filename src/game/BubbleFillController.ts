/**
 * BubbleFillController — manages the "data-queue + safe-entry" spawn model.
 *
 * Instead of spawning bubbles on a timer, all bubbles are pre-loaded into a
 * waiting queue as raw fragment-id data (no physics bodies, no rendering).
 * Each frame the controller checks:
 *   1. Is the board physically stable?
 *   2. Is the player dragging?
 *   3. Has enough time passed since the last spawn?
 *   4. Does a safe entry slot exist at the top of the play area?
 *
 * Only when all four conditions are met does it pop one entry from the queue
 * and call `onSpawn` so GameStage1 can create the actual physics body.
 *
 * If a newly spawned bubble gets stuck (hidden for > enterTimeoutMs without
 * entering the visible zone), it is destroyed and its data is pushed back
 * to the front of the queue so it will be retried later.
 */

import { Bubble } from '../core/Bubble';
import { LayoutRegion } from './Types';

// ─── interfaces ───────────────────────────────────────────────────────────────

export interface FillContext {
  /** All bubbles currently in the simulation (active + spawning). */
  bubbles: Bubble[];
  /** The rectangular play area. */
  bubbleZone: LayoutRegion;
  /**
   * Called when the controller decides a bubble should enter.
   * Returns the spawned Bubble instance, or null if the caller refused.
   */
  onSpawn: (fragment: string, x: number, y: number) => Bubble | null;
  /**
   * Called when a stuck bubble must be destroyed and returned to the queue.
   */
  onDestroy: (bubble: Bubble) => void;
  /** Y coordinate at which new bubbles appear (above the visible zone). */
  getSpawnY: () => number;
  /** Current time in milliseconds (performance.now()). */
  nowMs: () => number;
}

export interface FillDebugInfo {
  waitingCount: number;
  activeCount: number;
  boardStable: boolean;
  topCoverageRatio: number;
  hasSafeEntry: boolean;
  lastSpawnTimeMs: number;
}

interface SpawnedEntry {
  bubble: Bubble;
  fragment: string;
  spawnTimeMs: number;
}

// ─── implementation ──────────────────────────────────────────────────────────

export class BubbleFillController {
  // ── public state (read by GameStage1) ─────────────────────────────────────

  /** True while the fill loop is actively trying to spawn bubbles. */
  public isRefilling = false;

  // ── private state ─────────────────────────────────────────────────────────

  /** Queue of fragment ids that have not yet entered the world. */
  private waitingFragments: string[] = [];

  /** Currently spawning bubble (only one at a time). */
  private spawnedEntry: SpawnedEntry | null = null;

  /** Frames the board has been continuously stable. */
  private stableFrameCount = 0;

  /** Timestamp (ms) of the most recent spawn; 0 if none yet. */
  private lastSpawnTimeMs = 0;

  /** Timestamp (ms) of the last debug log. */
  private _lastDebugLogMs = 0;

  /** Milliseconds between consecutive spawns. */
  private readonly minSpawnIntervalMs: number;

  /** Entry-slot / coverage parameters (from GameConfig.BUBBLE_FILL). */
  private readonly cfg: {
    settleSpeed: number;
    settleFrames: number;
    topBandHeightRatio: number;
    fullCoverageRatio: number;
    entryGap: number;
    entryCheckStepRatio: number;
    enterTimeoutMs: number;
    blockedHiddenRatio: number;
    spawnYOffset: number;
  };

  // ─── constructor ───────────────────────────────────────────────────────────

  constructor(cfg: typeof import('./GameConfig').GameConfig['BUBBLE_FILL']) {
    this.cfg = cfg;
    this.minSpawnIntervalMs = cfg.minSpawnIntervalMs ?? 200;
  }

  // ─── public API ────────────────────────────────────────────────────────────

  /**
   * Load all fragment ids for the level into the waiting queue at once.
   * Called once during `init()` before the first `update()` tick.
   */
  enqueueAll(fragments: string[]): void {
    this.waitingFragments = [...fragments];
  }

  /**
   * Number of bubbles currently waiting to enter.
   */
  get waitingCount(): number {
    return this.waitingFragments.length;
  }

  /**
   * Called every frame from GameStage1.update().
   *
   * @param dt        Frame delta in seconds (unused in the sync model; kept for
   *                  API parity with the async spec, but stability is measured
   *                  in frames via `stableFrameCount`).
   * @param ctx       Live game state and callbacks.
   * @returns         Debug snapshot for the overlay.
   */
  update(_dt: number, ctx: FillContext): FillDebugInfo {
    const { bubbles, bubbleZone, nowMs } = ctx;
    const now = nowMs();

    // ── 1. Board stability ────────────────────────────────────────────────
    const stable = this.checkBoardStable(bubbles);
    if (stable) {
      this.stableFrameCount++;
    } else {
      this.stableFrameCount = 0;
    }
    const boardStable = this.stableFrameCount >= this.cfg.settleFrames;

    // ── 2. Top-coverage ratio ───────────────────────────────────────────────
    const topCoverage = this.computeTopCoverage(bubbles, bubbleZone);

    // ── 3. Safe entry slot ─────────────────────────────────────────────────
    const entrySlot = this.findSafeEntrySlot(bubbles, bubbleZone, now);
    const hasSafeEntry = entrySlot !== null;

    // DEBUG: log every ~1s what is preventing a spawn
    if (!this._lastDebugLogMs || now - this._lastDebugLogMs > 1000) {
      this._lastDebugLogMs = now;
      const fastBubble = bubbles
        .map((b, i) => ({ idx: i, speed: Math.hypot(b.velocity.x, b.velocity.y), y: b.position.y, state: b.state, sup: b.supported }))
        .filter((b) => b.speed >= this.cfg.settleSpeed)
        .slice(0, 4);
      console.log('[FillDBG]', JSON.stringify({
        isRefilling: this.isRefilling,
        waiting: this.waitingFragments.length,
        active: bubbles.length,
        boardStableNow: stable,
        boardStableCount: this.stableFrameCount,
        boardStableFinal: boardStable,
        topCoverage: topCoverage.toFixed(3),
        hasSafeEntry,
        spawnedEntry: this.spawnedEntry ? { y: this.spawnedEntry.bubble.position.y.toFixed(0), speed: Math.hypot(this.spawnedEntry.bubble.velocity.x, this.spawnedEntry.bubble.velocity.y).toFixed(1), state: this.spawnedEntry.bubble.state, elapsed: (now - this.spawnedEntry.spawnTimeMs).toFixed(0) } : null,
        fastBubbleCount: fastBubble.length,
        fastSample: fastBubble,
        lastSpawnAge: this.lastSpawnTimeMs ? (now - this.lastSpawnTimeMs).toFixed(0) : 'never',
      }));
    }

    // ── 4. Spawn (if conditions allow) ─────────────────────────────────────
    if (
      this.isRefilling &&
      this.waitingFragments.length > 0 &&
      boardStable
    ) {
      // If a bubble is already spawning, check for timeout.
      // Per spec §14: only destroy when the bubble is BOTH hidden AND
      // (almost) stationary. A spawning bubble that is still moving
      // (bouncing on the pile, sliding sideways) must be allowed to keep
      // trying to enter — destroying it on every timeout would unshift
      // the same fragment endlessly without ever populating the pile.
      if (this.spawnedEntry) {
        const elapsed = now - this.spawnedEntry.spawnTimeMs;
        if (elapsed > this.cfg.enterTimeoutMs) {
          const b = this.spawnedEntry.bubble;
          const hiddenRatio =
            (bubbleZone.y - (b.position.y - b.radius)) /
            (b.radius * 2);
          const speed = Math.hypot(b.velocity.x, b.velocity.y);
          if (
            hiddenRatio > this.cfg.blockedHiddenRatio &&
            speed < this.cfg.settleSpeed
          ) {
            // Truly stuck — return to queue front and destroy.
            const stuck = this.spawnedEntry;
            this.waitingFragments.unshift(stuck.fragment);
            ctx.onDestroy(stuck.bubble);
            this.spawnedEntry = null;
            // Don't attempt another spawn this frame; let the board re-settle.
          } else if (hiddenRatio <= this.cfg.blockedHiddenRatio) {
            // Bubble has already crossed into the visible zone but the
            // spawnedEntry handle wasn't cleared last frame (race between
            // physics + the line-197 check). Clear it now so the next
            // spawn isn't blocked by a stale handle.
            this.spawnedEntry = null;
          }
        }
      }

      // Attempt a new spawn if none is currently in flight.
      if (
        !this.spawnedEntry &&
        this.waitingFragments.length > 0 &&
        entrySlot !== null &&
        (this.lastSpawnTimeMs === 0 || now - this.lastSpawnTimeMs >= this.minSpawnIntervalMs)
      ) {
        const fragment = this.waitingFragments.shift()!;
        const spawnY = bubbleZone.y - this.cfg.spawnYOffset;
        const bubble = ctx.onSpawn(fragment, entrySlot.x, spawnY);
        if (bubble) {
          this.spawnedEntry = { bubble, fragment, spawnTimeMs: now };
          this.lastSpawnTimeMs = now;
        }
      }
    }

    // If the spawned bubble has fully entered (its top is no longer hidden),
    // clear the slot so a new one can be considered next frame.
    if (this.spawnedEntry) {
      const b = this.spawnedEntry.bubble;
      const hiddenHeight = Math.max(0, bubbleZone.y - (b.position.y - b.radius));
      if (hiddenHeight < b.radius * this.cfg.blockedHiddenRatio) {
        this.spawnedEntry = null;
      }
    }

    return {
      waitingCount: this.waitingFragments.length,
      activeCount: bubbles.length,
      boardStable,
      topCoverageRatio: topCoverage,
      hasSafeEntry,
      lastSpawnTimeMs: this.lastSpawnTimeMs,
    };
  }

  // ─── private helpers ───────────────────────────────────────────────────────

  /**
   * Returns true when every active bubble has low speed — meaning the pile
   * has settled enough for a new entry to be safe.
   */
  private checkBoardStable(bubbles: Bubble[]): boolean {
    const { settleSpeed } = this.cfg;
    for (const b of bubbles) {
      if (b.isDragging || b.completing) continue;
      const speed = Math.hypot(b.velocity.x, b.velocity.y);
      if (speed >= settleSpeed) return false;
    }
    return true;
  }

  /**
   * Fraction of the top band (a strip at the top of the play area) that is
   * occupied by bubble cross-sections projected onto the X axis.
   *
   * Steps:
   *   1. Collect all bubbles that intersect the top band.
   *   2. For each, clamp its horizontal span to the play area.
   *   3. Sort by start and sweep, merging overlaps.
   *   4. occupiedWidth / totalWidth = ratio.
   */
  computeTopCoverage(bubbles: Bubble[], zone: LayoutRegion): number {
    const bandHeight = zone.height * this.cfg.topBandHeightRatio;
    const bandBottom = zone.y + bandHeight;
    const zoneLeft = zone.x;
    const zoneRight = zone.x + zone.width;

    const intervals: { l: number; r: number }[] = [];
    for (const b of bubbles) {
      const bTop = b.position.y - b.radius;
      const bBot = b.position.y + b.radius;
      if (bBot <= zone.y || bTop >= bandBottom) continue; // outside band
      const l = Math.max(zoneLeft, b.position.x - b.radius);
      const r = Math.min(zoneRight, b.position.x + b.radius);
      if (r > l) intervals.push({ l, r });
    }

    if (intervals.length === 0) return 0;

    intervals.sort((a, b) => a.l - b.l);
    let occupied = 0;
    let curL = intervals[0].l;
    let curR = intervals[0].r;
    for (let i = 1; i < intervals.length; i++) {
      const { l, r } = intervals[i];
      if (l <= curR) {
        curR = Math.max(curR, r);
      } else {
        occupied += curR - curL;
        curL = l;
        curR = r;
      }
    }
    occupied += curR - curL;

    const totalWidth = zoneRight - zoneLeft;
    return totalWidth > 0 ? occupied / totalWidth : 0;
  }

  /**
   * Find the x coordinate of the safest gap in the top entry band where a
   * bubble of the given radius could enter without colliding with existing
   * active bubbles.
   *
   * Returns null when no gap large enough exists — meaning the board is full.
   */
  findSafeEntrySlot(
    bubbles: Bubble[],
    zone: LayoutRegion,
    _nowMs: number,
  ): { x: number; y: number } | null {
    if (this.waitingFragments.length === 0) return null;

    const { entryGap, entryCheckStepRatio } = this.cfg;
    // Test row: just inside the top of the play area.
    const testY = zone.y + entryGap;
    const step = Math.max(10, Bubble.FRAGMENT_BASE_RADIUS * entryCheckStepRatio);
    const minX = zone.x + Bubble.FRAGMENT_BASE_RADIUS;
    const maxX = zone.x + zone.width - Bubble.FRAGMENT_BASE_RADIUS;

    let bestSlot: { x: number; y: number } | null = null;
    let bestClearance = -Infinity;

    for (let x = minX; x <= maxX; x += step) {
      let blocked = false;
      let minClearance = Infinity;

      for (const b of bubbles) {
        if (b.isDragging || b.completing) continue;

        const dx = x - b.position.x;
        const dy = testY - b.position.y;
        const distSq = dx * dx + dy * dy;
        const requiredDist = Bubble.FRAGMENT_BASE_RADIUS + b.radius + entryGap;
        const clearance = Math.sqrt(distSq) - requiredDist;
        minClearance = Math.min(minClearance, clearance);

        if (clearance < 0) {
          blocked = true;
          break;
        }
      }

      if (!blocked && minClearance > bestClearance) {
        bestClearance = minClearance;
        bestSlot = { x, y: zone.y - this.cfg.spawnYOffset };
      }
    }

    return bestSlot;
  }
}
