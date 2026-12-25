/**
 * Pro-Grade Engine Primitives:
 * 1) 2D Spatial Hash Grid — eliminates O(N^2) collision/proximity scans during hectic Boss barrages.
 * 2) Zero-Allocation Reusable Object Pool — prevents GC micro-stutters on mid-range Android WebViews.
 */

export interface SpatialItem {
  id: number;
  x: number;
  y: number;
  radius: number;
  alive: boolean;
}

export class SpatialHashGrid<T extends SpatialItem> {
  private readonly cellSize: number;
  private readonly cells = new Map<number, T[]>();
  private readonly queryStamp = new Map<number, number>();
  private currentStamp = 1;
  private readonly queryOut: T[] = [];

  constructor(cellSize = 110) {
    this.cellSize = cellSize;
  }

  private hashKey(cx: number, cy: number): number {
    // Fast integer hash supporting negative/positive vertical trench coordinates cleanly
    return ((cx + 4096) << 15) ^ (cy + 4096);
  }

  public clear(): void {
    for (const bucket of this.cells.values()) {
      bucket.length = 0;
    }
  }

  public insert(item: T): void {
    if (!item.alive) return;
    const inv = 1 / this.cellSize;
    const minX = Math.floor((item.x - item.radius) * inv);
    const maxX = Math.floor((item.x + item.radius) * inv);
    const minY = Math.floor((item.y - item.radius) * inv);
    const maxY = Math.floor((item.y + item.radius) * inv);

    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const key = this.hashKey(cx, cy);
        let bucket = this.cells.get(key);
        if (!bucket) {
          bucket = [];
          this.cells.set(key, bucket);
        }
        bucket.push(item);
      }
    }
  }

  public rebuild(items: readonly T[], minY: number, maxY: number): void {
    this.clear();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.alive) continue;
      if (it.y + it.radius < minY || it.y - it.radius > maxY) continue;
      this.insert(it);
    }
  }

  /** Returns a reused array of nearby items within AABB radius (zero heap allocations per query). */
  public queryRadius(x: number, y: number, radius: number): readonly T[] {
    this.queryOut.length = 0;
    const stamp = ++this.currentStamp;
    const inv = 1 / this.cellSize;
    const minX = Math.floor((x - radius) * inv);
    const maxX = Math.floor((x + radius) * inv);
    const minY = Math.floor((y - radius) * inv);
    const maxY = Math.floor((y + radius) * inv);

    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const bucket = this.cells.get(this.hashKey(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const it = bucket[i];
          if (!it.alive) continue;
          if (this.queryStamp.get(it.id) === stamp) continue;
          this.queryStamp.set(it.id, stamp);
          this.queryOut.push(it);
        }
      }
    }
    return this.queryOut;
  }
}

export interface Poolable {
  active: boolean;
}

/** Zero-allocation fixed-capacity object pool for projectiles, shockwaves, rings, arcs & combat text */
export class ObjectPool<T extends Poolable> {
  public readonly items: T[];
  private cursor = 0;

  constructor(capacity: number, factory: () => T) {
    this.items = Array.from({ length: capacity }, factory);
  }

  public acquire(): T {
    const len = this.items.length;
    for (let i = 0; i < len; i++) {
      const idx = (this.cursor + i) % len;
      if (!this.items[idx].active) {
        this.cursor = (idx + 1) % len;
        this.items[idx].active = true;
        return this.items[idx];
      }
    }
    // Overwrite oldest slot gracefully when saturated
    const slot = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % len;
    slot.active = true;
    return slot;
  }

  public resetAll(): void {
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
    }
    this.cursor = 0;
  }

  public activeCount(): number {
    let n = 0;
    for (let i = 0; i < this.items.length; i++) {
      if (this.items[i].active) n++;
    }
    return n;
  }
}
