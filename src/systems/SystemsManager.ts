import { Game } from '../game/Game';

/**
 * SystemsManager - orchestrates all game systems
 * Manages initialization, update, and rendering of systems
 */
export class SystemsManager {
  private game: Game;
  private layoutSystem: import('./LayoutSystem').LayoutSystem;
  private spawnSystem: import('./SpawnSystem').SpawnSystem;
  private inputSystem: import('./InputSystem').InputSystem;
  private collisionSystem: import('./CollisionSystem').CollisionSystem;
  private mergeSystem: import('./MergeSystem').MergeSystem;
  private renderSystem: import('./RenderSystem').RenderSystem;
  private animationSystem: import('./AnimationSystem').AnimationSystem;

  constructor(game: Game) {
    this.game = game;
    this.layoutSystem = new LayoutSystem(this.game);
    this.spawnSystem = new SpawnSystem(this.game);
    this.inputSystem = new InputSystem(this.game);
    this.collisionSystem = new CollisionSystem(this.game);
    this.mergeSystem = new MergeSystem(this.game);
    this.renderSystem = new RenderSystem(this.game);
    this.animationSystem = new AnimationSystem(this.game);
  }

  /**
   * Initialize all systems
   */
  init(): void {
    this.layoutSystem.init();
    this.spawnSystem.init();
    this.inputSystem.init();
    this.collisionSystem.init();
    this.mergeSystem.init();
    this.renderSystem.init();
    this.animationSystem.init();
  }

  /**
   * Update all systems
   */
  update(deltaTime: number): void {
    this.animationSystem.update(deltaTime);
    this.inputSystem.update(deltaTime);
    this.collisionSystem.update(deltaTime);
    this.mergeSystem.update(deltaTime);
    this.spawnSystem.update(deltaTime);
  }

  /**
   * Render all systems
   */
  render(ctx: CanvasRenderingContext2D): void {
    this.layoutSystem.render(ctx);
    this.spawnSystem.render(ctx);
    this.renderSystem.render(ctx);
  }

  /**
   * Handle click events
   */
  handleClick(x: number, y: number): void {
    this.inputSystem.handleClick(x, y);
  }

  /**
   * Handle mouse down events
   */
  handleMouseDown(x: number, y: number): void {
    this.inputSystem.handleMouseDown(x, y);
  }

  /**
   * Handle mouse move events
   */
  handleMouseMove(x: number, y: number): void {
    this.inputSystem.handleMouseMove(x, y);
  }

  /**
   * Handle mouse up events
   */
  handleMouseUp(x: number, y: number): void {
    this.inputSystem.handleMouseUp(x, y);
  }

  // Getter for individual systems
  getLayoutSystem(): import('./LayoutSystem').LayoutSystem {
    return this.layoutSystem;
  }

  getSpawnSystem(): import('./SpawnSystem').SpawnSystem {
    return this.spawnSystem;
  }

  getInputSystem(): import('./InputSystem').InputSystem {
    return this.inputSystem;
  }

  getCollisionSystem(): import('./CollisionSystem').CollisionSystem {
    return this.collisionSystem;
  }

  getMergeSystem(): import('./MergeSystem').MergeSystem {
    return this.mergeSystem;
  }

  getRenderSystem(): import('./RenderSystem').RenderSystem {
    return this.renderSystem;
  }

  getAnimationSystem(): import('./AnimationSystem').AnimationSystem {
    return this.animationSystem;
  }
}
