/**
 * Global game configuration
 * Contains all tunable parameters for the game
 */
export class GameConfig {
  // Canvas settings - phone portrait orientation
  static CANVAS_WIDTH = 750;
  static CANVAS_HEIGHT = 1334;
  static BACKGROUND_COLOR = '#1a1a2e';

  // Layout regions (based on reference images)
  static TOP_BAR_HEIGHT = 120;
  static BOTTOM_BAR_HEIGHT = 150;
  static GLASS_ZONE_TOP = 120;
  static GLASS_ZONE_HEIGHT = 200;
  static GLASS_ZONE_PADDING = 0; // Left/right padding
  static BUBBLE_ZONE_TOP = 320;
  static BUBBLE_ZONE_HEIGHT = 864;

  // Bubble settings
  static BUBBLE_RADIUS = 50;
  static BUBBLE_MIN_RADIUS = 35;
  static BUBBLE_MAX_RADIUS = 55;
  static BUBBLE_COUNT = 20;
  static BUBBLE_SPAWN_AREA_PADDING = 20;

  // Floating animation
  static FLOAT_AMPLITUDE = 8;
  static FLOAT_SPEED_MIN = 0.5;
  static FLOAT_SPEED_MAX = 1.5;
  static FLOAT_OFFSET_MAX = Math.PI * 2;

  // Drag settings
  static DRAG_SCALE = 1.1;
  static DRAG_LAYER_OFFSET = 1000;

  // Physics settings (based on BubbleFallWorld algorithm)
  static FIXED_DELTA_SEC = 1 / 60; // Fixed timestep for consistent physics
  static SOLVER_ITERATIONS = 10; // Multiple iterations to prevent penetration
  static GRAVITY = 2200; // px/s² - strong gravity for fast falling
  static MAX_FALL_SPEED = 1900; // Limit terminal velocity
  static RESTITUTION = 0.03; // Very low bounce - almost no bounce
  static FRICTION = 0.16; // Friction for bubble-bubble collision
  static FLOOR_FRICTION = 0.82; // Higher friction on floor
  static LINEAR_DAMPING = 0.85; // Air resistance at 60Hz (tuned per spec §12 — bubbles settle in <1s)
  static COLLISION_SLOP = 0.05; // Small tolerance for collision detection
  static SLEEP_SPEED = 8; // Speed threshold for sleeping (matches controller settleSpeed)
  static SLEEP_DELAY_SEC = 0.28; // Time needed to fall asleep

  // Support detection parameters (revised algorithm)
  // Used to decide whether a sleeping bubble still has a valid support chain
  // down to the floor; otherwise it must be re-awakened and fall again.
  static SUPPORT_CONTACT_TOLERANCE = 2.5; // Pixel slack for bubble-bubble contact
  static SINGLE_SUPPORT_NORMAL_Y = 0.88;  // A single supporter must sit almost directly below
  static PAIRED_SUPPORT_NORMAL_Y = 0.28;  // Looser angle allowed when two side supporters share the load
  static PAIRED_SUPPORT_SIDE_RATIO = 0.08; // Each side supporter must clear this fraction of the bubble radius

  // Gameplay settings
  static MERGE_DISTANCE = 5;
  static MIN_MERGE_CHAIN = 3;
  static POINTS_PER_BUBBLE = 10;
  static CHAIN_BONUS_MULTIPLIER = 1.5;
  static INITIAL_MOVES = 70;

  // Animation settings
  static ANIMATION_FRAME_RATE = 60;
  static TRANSITION_DURATION = 300;

  // UI settings
  static UI_FONT_FAMILY = 'Arial, sans-serif';
  static UI_FONT_SIZE = 16;
  static UI_COLOR = '#ffffff';

  // Bubble fill / spawn-control parameters (bubble-queue + safe-entry model)
  // See: doc/气泡画面挤满与顶部隐藏气泡处理方案.md §18
  static BUBBLE_FILL = {
    // Stable-board detection
    settleSpeed: 8,           // px/s — bubbles faster than this are "not stable"
    settleFrames: 10,          // consecutive frames of stability needed

    // Top-band full-board detection
    topBandHeightRatio: 0.8,   // top-band height = zone.height × this
    fullCoverageRatio: 0.82,   // coverage ratio at which the board is "full"

    // Safe-entry scan
    entryGap: 4,              // px gap required between new bubble and existing ones
    entryCheckStepRatio: 0.35,// scan step = baseRadius × this

    // Spawn rhythm
    minSpawnIntervalMs: 200,   // ms between consecutive spawns (throttle)

    // Stuck-bubble protection
    enterTimeoutMs: 800,       // ms before a spawning bubble is considered stuck
    blockedHiddenRatio: 0.5,   // fraction of bubble hidden when we give up

    // Spawn position
    spawnYOffset: 6,          // px above bubbleZone.y where new bubbles appear
  };

  /**
   * Get scaled value based on canvas size
   */
  static scale(value: number): number {
    const scaleFactor = this.CANVAS_WIDTH / 800;
    return value * scaleFactor;
  }
}
