import Redis from 'ioredis';
import { ENV } from './env';

class SlotLockManager {
  private redisClient: Redis | null = null;
  private memoryStore: Map<string, { lockedBy: string; expiresAt: number }> = new Map();
  private isConnected = false;

  constructor() {
    try {
      this.redisClient = new Redis(ENV.REDIS_URL, {
        maxRetriesPerRequest: 1,
        retryStrategy: () => null, // don't infinitely retry on failure
        lazyConnect: true,
      });

      this.redisClient.on('error', () => {
        this.isConnected = false;
      });

      this.redisClient
        .connect()
        .then(() => {
          this.isConnected = true;
          console.log('[Redis] Connected successfully for real-time slot locking.');
        })
        .catch(() => {
          this.isConnected = false;
          console.log('[Redis] Not connected. Falling back to in-memory slot lock store.');
        });
    } catch {
      this.isConnected = false;
      console.log('[Redis] Initialization skipped, using robust in-memory lock store.');
    }
  }

  /**
   * Acquire a temporary slot lock (default 10 minutes)
   */
  async acquireLock(key: string, fanId: string, ttlSeconds = 600): Promise<boolean> {
    if (this.isConnected && this.redisClient) {
      try {
        const result = await this.redisClient.set(key, fanId, 'EX', ttlSeconds, 'NX');
        return result === 'OK';
      } catch (err) {
        console.warn('[Redis] acquireLock error, falling back to memory store', err);
      }
    }

    // In-memory fallback
    const now = Date.now();
    const existing = this.memoryStore.get(key);
    if (existing && existing.expiresAt > now) {
      if (existing.lockedBy === fanId) {
        // Same user re-locking
        this.memoryStore.set(key, { lockedBy: fanId, expiresAt: now + ttlSeconds * 1000 });
        return true;
      }
      return false; // Locked by someone else
    }

    this.memoryStore.set(key, { lockedBy: fanId, expiresAt: now + ttlSeconds * 1000 });
    return true;
  }

  /**
   * Release slot lock
   */
  async releaseLock(key: string, fanId?: string): Promise<boolean> {
    if (this.isConnected && this.redisClient) {
      try {
        if (fanId) {
          const currentHolder = await this.redisClient.get(key);
          if (currentHolder === fanId) {
            await this.redisClient.del(key);
            return true;
          }
          return false;
        } else {
          await this.redisClient.del(key);
          return true;
        }
      } catch (err) {
        console.warn('[Redis] releaseLock error', err);
      }
    }

    const existing = this.memoryStore.get(key);
    if (!existing) return true;
    if (fanId && existing.lockedBy !== fanId) return false;

    this.memoryStore.delete(key);
    return true;
  }

  /**
   * Check if a slot is locked
   */
  async isLocked(key: string): Promise<boolean> {
    if (this.isConnected && this.redisClient) {
      try {
        const val = await this.redisClient.get(key);
        return Boolean(val);
      } catch {
        // fallback
      }
    }

    const existing = this.memoryStore.get(key);
    if (!existing) return false;
    if (existing.expiresAt <= Date.now()) {
      this.memoryStore.delete(key);
      return false;
    }
    return true;
  }
}

export const lockManager = new SlotLockManager();
