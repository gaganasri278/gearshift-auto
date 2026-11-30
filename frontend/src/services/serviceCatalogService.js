import api from './api.js';

// Sensible in-memory TTL: 5 minutes (300,000 ms)
const DEFAULT_TTL_MS = 5 * 60 * 1000;

// Internal cache store
// Key format: 'categories' or 'services:all' or 'services:cat:<id>'
// Value format: { data: ..., timestamp: number }
const catalogCache = new Map();

// In-flight request deduplication map to prevent simultaneous duplicate requests
const inFlightRequests = new Map();

/**
 * Fetch or retrieve cached value with TTL and in-flight deduplication.
 * Failed requests are never cached and in-flight locks are cleanly removed.
 */
async function fetchWithCache(cacheKey, fetcher, ttl = DEFAULT_TTL_MS) {
  const cached = catalogCache.get(cacheKey);
  const now = Date.now();

  if (cached && (now - cached.timestamp < ttl)) {
    return cached.data;
  }

  // Deduplicate simultaneous requests
  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey);
  }

  const promise = (async () => {
    try {
      const data = await fetcher();
      catalogCache.set(cacheKey, { data, timestamp: Date.now() });
      return data;
    } catch (err) {
      // Ensure failed requests are never stored in cache
      catalogCache.delete(cacheKey);
      throw err;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, promise);
  return promise;
}

export const serviceCatalogService = {
  /**
   * Retrieves active service categories with in-memory caching.
   * @param {Object} options - Optional config { forceRefresh: boolean, ttl: number }
   */
  listCategories: async (options = {}) => {
    const { forceRefresh = false, ttl = DEFAULT_TTL_MS } = options;
    const cacheKey = 'categories';

    if (forceRefresh) {
      catalogCache.delete(cacheKey);
    }

    return fetchWithCache(
      cacheKey,
      async () => {
        const resp = await api.get('/services/categories');
        return resp.data;
      },
      ttl
    );
  },

  /**
   * Retrieves active services with optional category filtering and in-memory caching.
   * @param {number|null} categoryId - Optional category filter
   * @param {Object} options - Optional config { forceRefresh: boolean, ttl: number }
   */
  listServices: async (categoryId = null, options = {}) => {
    const { forceRefresh = false, ttl = DEFAULT_TTL_MS } = options;
    const cacheKey = categoryId ? `services:cat:${categoryId}` : 'services:all';

    if (forceRefresh) {
      catalogCache.delete(cacheKey);
    }

    return fetchWithCache(
      cacheKey,
      async () => {
        const url = categoryId ? `/services?category_id=${categoryId}` : '/services';
        const resp = await api.get(url);
        return resp.data;
      },
      ttl
    );
  },

  /**
   * Clears the entire catalog cache or specific category keys.
   * Called when admin modifies service or category catalogs.
   */
  clearCache: (keyPrefix = null) => {
    if (!keyPrefix) {
      catalogCache.clear();
      inFlightRequests.clear();
      return;
    }
    for (const key of catalogCache.keys()) {
      if (key.startsWith(keyPrefix)) {
        catalogCache.delete(key);
      }
    }
  },

  /**
   * Internal inspection helper for testing and metrics.
   */
  _getCacheStats: () => ({
    size: catalogCache.size,
    keys: Array.from(catalogCache.keys()),
    inFlightSize: inFlightRequests.size
  })
};
