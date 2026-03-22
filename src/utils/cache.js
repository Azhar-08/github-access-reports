/**
 * Simple in-memory TTL cache.
 * For production at large scale, swap this out for Redis.
 */
class Cache {
  constructor(ttlSeconds) {
    this.ttlMs = ttlSeconds * 1000;
    this.store = new Map();
  }

  set(key, value) {
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  invalidate(key) {
    this.store.delete(key);
  }

  clear() {
    this.store.clear();
  }

  /** Returns seconds until a key expires, or null if not cached */
  ttlRemaining(key) {
    const entry = this.store.get(key);
    if (!entry) return null;
    const remaining = Math.ceil((entry.expiresAt - Date.now()) / 1000);
    return remaining > 0 ? remaining : null;
  }
}

module.exports = Cache;
