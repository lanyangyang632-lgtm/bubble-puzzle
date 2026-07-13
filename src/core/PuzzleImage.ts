import { Vector2 } from '../game/Types';

/**
 * PuzzleImage - manages the target image that fragments belong to
 * Handles loading and rendering of puzzle images
 */
export class PuzzleImage {
  public readonly id: string;
  public name: string;
  public width: number;
  public height: number;
  public imageElement: HTMLImageElement | null;
  public isLoaded: boolean;
  public position: Vector2;

  private static idCounter = 0;

  constructor(name: string, width: number = 200, height: number = 200) {
    this.id = `puzzle_image_${++PuzzleImage.idCounter}`;
    this.name = name;
    this.width = width;
    this.height = height;
    this.imageElement = null;
    this.isLoaded = false;
    this.position = { x: 0, y: 0 };
  }

  /**
   * Load image from URL
   */
  async load(url: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.imageElement = img;
        this.width = img.width;
        this.height = img.height;
        this.isLoaded = true;
        resolve();
      };
      img.onerror = () => {
        reject(new Error(`Failed to load image: ${url}`));
      };
      img.src = url;
    });
  }

  /**
   * Render the puzzle image
   */
  render(ctx: CanvasRenderingContext2D): void {
    if (!this.isLoaded || !this.imageElement) return;

    ctx.save();
    ctx.globalAlpha = 0.5; // Dimmed when showing as target
    ctx.drawImage(
      this.imageElement,
      this.position.x,
      this.position.y,
      this.width,
      this.height
    );
    ctx.restore();
  }

  /**
   * Set image position
   */
  setPosition(pos: Vector2): void {
    this.position = { ...pos };
  }

  /**
   * Get image center
   */
  getCenter(): Vector2 {
    return {
      x: this.position.x + this.width / 2,
      y: this.position.y + this.height / 2
    };
  }
}
