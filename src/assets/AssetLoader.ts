/**
 * AssetLoader - manages loading of game assets
 * Images, audio, and other resources
 */
export class AssetLoader {
  private images: Map<string, HTMLImageElement>;
  private audio: Map<string, HTMLAudioElement>;
  private loadedCount: number;
  private totalCount: number;

  constructor() {
    this.images = new Map();
    this.audio = new Map();
    this.loadedCount = 0;
    this.totalCount = 0;
  }

  /**
   * Load a single image
   */
  async loadImage(id: string, url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.images.set(id, img);
        this.loadedCount++;
        resolve(img);
      };
      img.onerror = () => {
        reject(new Error(`Failed to load image: ${url}`));
      };
      img.src = url;
      this.totalCount++;
    });
  }

  /**
   * Load multiple images
   */
  async loadImages(assets: { id: string; url: string }[]): Promise<void> {
    const promises = assets.map(asset => this.loadImage(asset.id, asset.url));
    await Promise.all(promises);
  }

  /**
   * Load audio
   */
  async loadAudio(id: string, url: string): Promise<HTMLAudioElement> {
    return new Promise((resolve, reject) => {
      const audio = new Audio();
      audio.oncanplaythrough = () => {
        this.audio.set(id, audio);
        this.loadedCount++;
        resolve(audio);
      };
      audio.onerror = () => {
        reject(new Error(`Failed to load audio: ${url}`));
      };
      audio.src = url;
      this.totalCount++;
    });
  }

  /**
   * Get loaded image
   */
  getImage(id: string): HTMLImageElement | undefined {
    return this.images.get(id);
  }

  /**
   * Get loaded audio
   */
  getAudio(id: string): HTMLAudioElement | undefined {
    return this.audio.get(id);
  }

  /**
   * Check if image is loaded
   */
  isImageLoaded(id: string): boolean {
    return this.images.has(id);
  }

  /**
   * Check if audio is loaded
   */
  isAudioLoaded(id: string): boolean {
    return this.audio.has(id);
  }

  /**
   * Get loading progress (0-1)
   */
  getProgress(): number {
    if (this.totalCount === 0) return 1;
    return this.loadedCount / this.totalCount;
  }

  /**
   * Check if all assets are loaded
   */
  isComplete(): boolean {
    return this.loadedCount >= this.totalCount;
  }

  /**
   * Clear all loaded assets
   */
  clear(): void {
    this.images.clear();
    this.audio.clear();
    this.loadedCount = 0;
    this.totalCount = 0;
  }

  /**
   * Play sound effect
   */
  playSound(id: string, volume: number = 1): void {
    const audio = this.audio.get(id);
    if (audio) {
      audio.volume = Math.max(0, Math.min(1, volume));
      audio.currentTime = 0;
      audio.play().catch(() => {
        // Ignore autoplay restrictions
      });
    }
  }

  /**
   * Stop sound effect
   */
  stopSound(id: string): void {
    const audio = this.audio.get(id);
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
  }
}
