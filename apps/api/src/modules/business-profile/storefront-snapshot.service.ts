import { Injectable, Logger } from '@nestjs/common';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

export interface StorefrontData {
  name: string;
  settings: Record<string, unknown>;
  categories: Array<{ id: string; name: string; parentId: string | null }>;
  products: Array<{ id: string; name: string; sku: string; category: string; unit: string;
    price: number | null; imageUrl: string; detail: string }>;
}

interface Snapshot { data: StorefrontData; updatedAt: string }
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class StorefrontSnapshotService {
  private readonly logger = new Logger(StorefrontSnapshotService.name);
  private readonly directory = process.env.STOREFRONT_CACHE_DIR || join(process.cwd(), '.cache', 'storefront');
  private readonly file = join(this.directory, 'toot.json');
  private latest: Snapshot | null = null;
  private lastWrittenAt = 0;
  private lastWrittenData = '';
  private writes: Promise<void> = Promise.resolve();

  private valid(snapshot: Snapshot | null): snapshot is Snapshot {
    if (!snapshot?.data || !Array.isArray(snapshot.data.categories) || !Array.isArray(snapshot.data.products)
      || typeof snapshot.data.name !== 'string' || !snapshot.data.settings
      || typeof snapshot.data.settings !== 'object') return false;
    const age = Date.now() - Date.parse(snapshot.updatedAt);
    return Number.isFinite(age) && age >= 0 && age <= MAX_AGE_MS;
  }

  async read(): Promise<Snapshot | null> {
    if (this.valid(this.latest)) return this.latest;
    try {
      const snapshot = JSON.parse(await readFile(this.file, 'utf8')) as Snapshot;
      if (!this.valid(snapshot)) return null;
      this.latest = snapshot;
      return snapshot;
    } catch { return null; }
  }

  async save(data: StorefrontData): Promise<string> {
    const updatedAt = new Date().toISOString();
    const snapshot = { data, updatedAt };
    this.latest = snapshot;
    const serialized = JSON.stringify(data);
    this.writes = this.writes.then(async () => {
      if (serialized === this.lastWrittenData && Date.now() - this.lastWrittenAt < 60000) return;
      const temporary = this.file + '.' + randomUUID() + '.tmp';
      try {
        await mkdir(this.directory, { recursive: true });
        await writeFile(temporary, JSON.stringify(snapshot), 'utf8');
        await rename(temporary, this.file);
        this.lastWrittenAt = Date.now();
        this.lastWrittenData = serialized;
      } catch {
        await unlink(temporary).catch(() => undefined);
        this.logger.warn('Public storefront snapshot could not be saved.');
      }
    });
    await this.writes;
    return updatedAt;
  }
}
