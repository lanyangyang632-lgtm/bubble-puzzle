import { Game } from '../game/Game';
import { GameConfig } from '../game/GameConfig';

/**
 * LayoutSystem - manages the grid layout for bubbles
 * Handles positioning bubbles in a structured grid pattern
 */
export class LayoutSystem {
  protected game: Game;
  private gridColumns: number;
  private gridRows: number;
  private cellWidth: number;
  private cellHeight: number;
  private offsetX: number;
  private offsetY: number;

  constructor(game: Game) {
    this.game = game;
    this.gridColumns = GameConfig.GRID_COLUMNS;
    this.gridRows = GameConfig.GRID_ROWS;
    this.cellWidth = 0;
    this.cellHeight = 0;
    this.offsetX = 0;
    this.offsetY = 0;
  }

  /**
   * Initialize layout system
   */
  init(): void {
    const canvas = this.game.getCanvas();
    this.cellWidth = canvas.width / this.gridColumns;
    this.cellHeight = canvas.height / this.gridRows;
    this.offsetX = this.cellWidth / 2;
    this.offsetY = this.cellHeight / 2;
  }

  /**
   * Convert grid coordinates to world position
   */
  gridToWorld(col: number, row: number): { x: number; y: number } {
    return {
      x: this.offsetX + col * this.cellWidth,
      y: this.offsetY + row * this.cellHeight
    };
  }

  /**
   * Convert world position to grid coordinates
   */
  worldToGrid(x: number, y: number): { col: number; row: number } {
    return {
      col: Math.floor(x / this.cellWidth),
      row: Math.floor(y / this.cellHeight)
    };
  }

  /**
   * Snap position to nearest grid cell
   */
  snapToGrid(x: number, y: number): { x: number; y: number } {
    const grid = this.worldToGrid(x, y);
    return this.gridToWorld(grid.col, grid.row);
  }

  /**
   * Check if grid position is valid
   */
  isValidGridPosition(col: number, row: number): boolean {
    return col >= 0 && col < this.gridColumns && row >= 0 && row < this.gridRows;
  }

  /**
   * Get grid dimensions
   */
  getGridDimensions(): { columns: number; rows: number } {
    return { columns: this.gridColumns, rows: this.gridRows };
  }

  /**
   * Get cell dimensions
   */
  getCellDimensions(): { width: number; height: number } {
    return { width: this.cellWidth, height: this.cellHeight };
  }

  /**
   * Render grid visualization (debug)
   */
  render(ctx: CanvasRenderingContext2D): void {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;

    // Draw vertical lines
    for (let col = 0; col <= this.gridColumns; col++) {
      const x = col * this.cellWidth;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.game.getCanvas().height);
      ctx.stroke();
    }

    // Draw horizontal lines
    for (let row = 0; row <= this.gridRows; row++) {
      const y = row * this.cellHeight;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.game.getCanvas().width, y);
      ctx.stroke();
    }
  }
}
