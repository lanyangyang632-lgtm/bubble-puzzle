/**
 * ImageLibrary — Stage 5: discovers and loads puzzle images.
 *
 *  - Vite's static `art/` folder cannot be enumerated at runtime, so we use
 *    `import.meta.glob(..., { eager: true, query: '?url' })` to bake the file
 *    URLs at build time. Adding new files to `art/PuzzleImages/` requires no
 *    code changes.
 *  - Each discovered image is mapped to a "group letter" (A, B, C, ...). All
 *    fragments inside a group share the same source image and 2x2-slotted
 *    quarters (slot 1=top-left, 2=top-right, 3=bottom-left, 4=bottom-right).
 *  - If zero images are found (e.g. fresh checkout, only .gitkeep in the dir),
 *    the library generates synthetic 1024x1024 placeholder canvases so the
 *    game still runs. No errors are surfaced.
 *
 * Stage 5 contract:
 *  - Slot labels stay numeric (1..4) so Stage 3/4 fragment-id matching keeps
 *    working unchanged.
 *  - Fragment ids remain `<LETTER><SLOT>` strings (e.g. "A1"). Library owns
 *    the mapping `LETTER -> image id` and `SLOT -> source rect`.
 */
export type SlotIndex = 1 | 2 | 3 | 4;

export interface PuzzleImageEntry {
  /** Stable id within the library, e.g. "image_0". */
  readonly id: string;
  /** Group letter used by Stage 3/4 matching: 'A', 'B', ... */
  readonly groupLetter: string;
  /** Original URL or "synthetic://<n>" for placeholder canvases. */
  readonly source: string;
  /** Loaded <img> element, or a placeholder HTMLImageElement if not loaded yet. */
  imageElement: HTMLImageElement;
  /** True once the HTMLImageElement has emitted `load`. */
  isLoaded: boolean;
}

// Vite glob: matches every PNG/JPG/JPEG/WEBP under art/PuzzleImages/.
// `eager: true` + `query: '?url'` resolves to a `{ [path]: url }` map at
// build time, so no runtime directory listing is needed.
//
// Although `art/` is set as Vite's publicDir (vite.config.ts), the runtime
// warnings confirm that `/art/PuzzleImages/...` resolves correctly here even
// though Vite prefers `/PuzzleImages/...`. Using `/art/PuzzleImages/...` keeps
// the glob matching the on-disk layout, and `toLabel()` strips the `/art/`
// prefix when displaying in the debug overlay.
// `import.meta.glob` is provided by Vite's client types.
const RAW_URLS: Record<string, string> = (import.meta as unknown as {
  glob: (pattern: string, opts: { eager: boolean; query: string; import: string }) => Record<string, string>;
}).glob(
  '/art/PuzzleImages/**/*.{png,jpg,jpeg,webp}',
  { eager: true, query: '?url', import: 'default' },
);

const ACCEPTED_EXT = /\.(png|jpe?g|webp)$/i;

/**
 * Extract the relative path so we get a stable, human-readable file name for
 * the debug overlay (e.g. "ceshisucai/image3.jpg").
 */
function toLabel(url: string): string {
  // url looks like "/PuzzleImages/ceshisucai/image3.jpg"
  const m = url.match(/\/PuzzleImages\/(.+)$/i);
  return m ? m[1] : url;
}

/**
 * Build a synthetic 1024x1024 placeholder HTMLImageElement. Each group gets a
 * different hue so the bubbles are still visually distinguishable, and a faint
 * quarter-grid is drawn so 2x2 splicing is obvious.
 */
function buildPlaceholderImage(groupLetter: string): HTMLImageElement {
  const SIZE = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    // Should not happen in any browser env that supports canvas, but fall
    // back to a 1x1 transparent image so we never throw.
    const img = new Image();
    img.src =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    return img;
  }

  // Base hue derived from letter index (A=0, B=1, ...) so consecutive
  // groups look different.
  const hue = ((groupLetter.charCodeAt(0) - 'A'.charCodeAt(0)) * 47) % 360;
  ctx.fillStyle = `hsl(${hue}, 55%, 60%)`;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Quarter dividers
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(SIZE / 2, 0);
  ctx.lineTo(SIZE / 2, SIZE);
  ctx.moveTo(0, SIZE / 2);
  ctx.lineTo(SIZE, SIZE / 2);
  ctx.stroke();

  // Big slot numbers
  const slotFont = 'bold 200px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = slotFont;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const half = SIZE / 2;
  ctx.fillText(`${groupLetter}1`, half / 2, half / 2);
  ctx.fillText(`${groupLetter}2`, half * 1.5, half / 2);
  ctx.fillText(`${groupLetter}3`, half / 2, half * 1.5);
  ctx.fillText(`${groupLetter}4`, half * 1.5, half * 1.5);

  // Encode to data URL and load into an <img>
  const dataUrl = canvas.toDataURL('image/png');
  const img = new Image();
  img.src = dataUrl;
  // The image is synchronously decodable because the data URL is local, but
  // still mark as loaded best-effort.
  img.decode?.().catch(() => { /* ignore */ });
  return img;
}

export class ImageLibrary {
  /** Alphabet used to label groups, in order. */
  private static readonly GROUP_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  private entries: PuzzleImageEntry[] = [];
  private groupLetterToEntry: Map<string, PuzzleImageEntry> = new Map();
  private loadPromises: Promise<void>[] = [];
  /** Set once `loadAll()` has resolved. */
  isReady: boolean = false;

  /**
   * Scan the static asset URLs and start loading each `<img>`. Safe to call
   * once at game startup; awaits `ready()` before the first bubble render.
   */
  loadAll(): Promise<void> {
    if (this.isReady) return Promise.resolve();

    const urls = Object.entries(RAW_URLS)
      .filter(([path]) => ACCEPTED_EXT.test(path))
      .map(([, url]) => url)
      // Deterministic ordering: stable sort by URL so group letters stay
      // assigned to the same file across reloads.
      .sort((a, b) => a.localeCompare(b));

    if (urls.length === 0) {
      // Synthesize at least 4 placeholders so the deck always has 4 groups.
      const needed = 4;
      for (let i = 0; i < needed; i += 1) {
        const letter = ImageLibrary.GROUP_ALPHABET[i];
        const img = buildPlaceholderImage(letter);
        const entry: PuzzleImageEntry = {
          id: `image_${i}`,
          groupLetter: letter,
          source: `synthetic://${i}`,
          imageElement: img,
          isLoaded: true,
        };
        this.entries.push(entry);
        this.groupLetterToEntry.set(letter, entry);
      }
      this.isReady = true;
      return Promise.resolve();
    }

    urls.forEach((url, idx) => {
      const letter = ImageLibrary.GROUP_ALPHABET[idx] ?? `X${idx}`;
      const entry: PuzzleImageEntry = {
        id: `image_${idx}`,
        groupLetter: letter,
        source: url,
        imageElement: new Image(),
        isLoaded: false,
      };
      this.entries.push(entry);
      this.groupLetterToEntry.set(letter, entry);

      const p = new Promise<void>((resolve) => {
        entry.imageElement.onload = () => {
          entry.isLoaded = true;
          resolve();
        };
        entry.imageElement.onerror = () => {
          // Bad image: swap to placeholder so the bubble still draws.
          entry.imageElement = buildPlaceholderImage(letter);
          entry.isLoaded = true;
          resolve();
        };
      });
      entry.imageElement.src = url;
      this.loadPromises.push(p);
    });

    return this.ready();
  }

  /** Resolves when every discovered image has finished loading (or errored). */
  ready(): Promise<void> {
    if (this.isReady) return Promise.resolve();
    return Promise.all(this.loadPromises).then(() => {
      this.isReady = true;
    });
  }

  /** Number of distinct groups (= distinct images). */
  get groupCount(): number {
    return this.entries.length;
  }

  /** Group letters in declaration order, e.g. ['A','B','C','D']. */
  getGroupLetters(): string[] {
    return this.entries.map((e) => e.groupLetter);
  }

  /** Look up the image entry backing a given group letter. */
  getEntryByGroupLetter(letter: string): PuzzleImageEntry | undefined {
    return this.groupLetterToEntry.get(letter);
  }

  /**
   * Slot rect in source pixels for a given 1..4 slot.
   * Returns null when the underlying image hasn't reported dimensions yet.
   */
  getSlotRect(letter: string, slot: SlotIndex): { sx: number; sy: number; sw: number; sh: number } | null {
    const entry = this.groupLetterToEntry.get(letter);
    if (!entry || !entry.isLoaded) return null;
    const w = entry.imageElement.naturalWidth || 1024;
    const h = entry.imageElement.naturalHeight || 1024;
    const halfW = w / 2;
    const halfH = h / 2;
    switch (slot) {
      case 1: return { sx: 0,        sy: 0,        sw: halfW, sh: halfH };
      case 2: return { sx: halfW,    sy: 0,        sw: halfW, sh: halfH };
      case 3: return { sx: 0,        sy: halfH,    sw: halfW, sh: halfH };
      case 4: return { sx: halfW,    sy: halfH,    sw: halfW, sh: halfH };
    }
  }

  /** Convenience: human label for the overlay, e.g. "ceshisucai/image3.jpg". */
  getSourceLabel(letter: string): string {
    const entry = this.groupLetterToEntry.get(letter);
    if (!entry) return 'unknown';
    if (entry.source.startsWith('synthetic://')) return `placeholder (${entry.groupLetter})`;
    return toLabel(entry.source);
  }
}