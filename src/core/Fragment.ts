import { Vector2, FragmentData } from '../game/Types';

/**
 * Fragment - represents a piece of a puzzle image
 * Can be rotated and animated
 */
export class Fragment {
  public readonly id: string;
  public position: Vector2;
  public rotation: number;
  public scale: number;
  public alpha: number;
  public imageId: string;
  public isVisible: boolean;

  private static idCounter = 0;

  constructor(data: FragmentData) {
    this.id = data.id;
    this.position = { ...data.position };
    this.rotation = data.rotation;
    this.scale = data.scale;
    this.alpha = 1;
    this.imageId = data.imageId;
    this.isVisible = true;
  }

  /**
   * Update fragment state
   */
  update(deltaTime: number): void {
    // Fragment-specific update logic (e.g., floating animation)
  }

  /**
   * Render the fragment
   */
  render(ctx: CanvasRenderingContext2D): void {
    if (!this.isVisible) return;
    
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.translate(this.position.x, this.position.y);
    ctx.rotate((this.rotation * Math.PI) / 180);
    ctx.scale(this.scale, this.scale);

    // Placeholder rendering - actual image rendering will be implemented later
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.fillRect(-20, -20, 40, 40);

    ctx.restore();
  }

  /**
   * Set visibility
   */
  setVisible(visible: boolean): void {
    this.isVisible = visible;
  }

  /**
   * Check if point is inside fragment bounds
   */
  containsPoint(point: Vector2): boolean {
    const dx = point.x - this.position.x;
    const dy = point.y - this.position.y;
    // Simplified bounds check
    return Math.abs(dx) <= 30 * this.scale && Math.abs(dy) <= 30 * this.scale;
  }

  /**
   * Create FragmentData for serialization
   */
  toData(): FragmentData {
    return {
      id: this.id,
      position: { ...this.position },
      rotation: this.rotation,
      scale: this.scale,
      imageId: this.imageId
    };
  }
}
