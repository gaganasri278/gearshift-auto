import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Mock api module before importing serviceCatalogService
let mockGetResponses = {};
let mockGetCallCounts = {};
let mockGetFailures = {};

// We can test the caching logic directly
import { serviceCatalogService } from './src/services/serviceCatalogService.js';
import api from './src/services/api.js';

describe('serviceCatalogService in-memory cache', () => {
  beforeEach(() => {
    serviceCatalogService.clearCache();
    mockGetResponses = {};
    mockGetCallCounts = {
      '/services/categories': 0,
      '/services': 0,
      '/services?category_id=1': 0
    };
    mockGetFailures = {};

    api.get = async (url) => {
      mockGetCallCounts[url] = (mockGetCallCounts[url] || 0) + 1;
      if (mockGetFailures[url]) {
        throw new Error(mockGetFailures[url]);
      }
      return { data: mockGetResponses[url] || { success: true, data: [] } };
    };
  });

  it('reuses cached categories data on subsequent calls within TTL', async () => {
    mockGetResponses['/services/categories'] = {
      success: true,
      data: [{ id: 1, name: 'Engine' }, { id: 2, name: 'Brakes' }]
    };

    // First call: should hit the API
    const res1 = await serviceCatalogService.listCategories();
    assert.equal(mockGetCallCounts['/services/categories'], 1);
    assert.deepEqual(res1.data, [{ id: 1, name: 'Engine' }, { id: 2, name: 'Brakes' }]);

    // Second call: should serve from in-memory cache
    const res2 = await serviceCatalogService.listCategories();
    assert.equal(mockGetCallCounts['/services/categories'], 1, 'API should not be called again');
    assert.deepEqual(res2, res1);
  });

  it('reuses cached services data on subsequent calls within TTL', async () => {
    mockGetResponses['/services'] = {
      success: true,
      data: [{ id: 10, name: 'Oil Change' }]
    };

    const res1 = await serviceCatalogService.listServices();
    assert.equal(mockGetCallCounts['/services'], 1);

    const res2 = await serviceCatalogService.listServices();
    assert.equal(mockGetCallCounts['/services'], 1, 'API should not be called again');
    assert.deepEqual(res2, res1);
  });

  it('separates cache entries by categoryId', async () => {
    mockGetResponses['/services'] = { success: true, data: [{ id: 10 }] };
    mockGetResponses['/services?category_id=1'] = { success: true, data: [{ id: 20 }] };

    await serviceCatalogService.listServices();
    await serviceCatalogService.listServices(1);

    assert.equal(mockGetCallCounts['/services'], 1);
    assert.equal(mockGetCallCounts['/services?category_id=1'], 1);

    // Call both again - should both hit cache
    await serviceCatalogService.listServices();
    await serviceCatalogService.listServices(1);

    assert.equal(mockGetCallCounts['/services'], 1);
    assert.equal(mockGetCallCounts['/services?category_id=1'], 1);
  });

  it('deduplicates simultaneous in-flight requests', async () => {
    mockGetResponses['/services/categories'] = { success: true, data: [{ id: 1 }] };

    // Fire 3 simultaneous promises
    const [res1, res2, res3] = await Promise.all([
      serviceCatalogService.listCategories(),
      serviceCatalogService.listCategories(),
      serviceCatalogService.listCategories()
    ]);

    assert.equal(mockGetCallCounts['/services/categories'], 1, 'Only one HTTP request should be made');
    assert.deepEqual(res1, res2);
    assert.deepEqual(res2, res3);
  });

  it('expires cache after TTL and refetches', async () => {
    mockGetResponses['/services/categories'] = { success: true, data: [{ id: 1 }] };

    // Initial fetch with very short TTL of 20ms
    await serviceCatalogService.listCategories({ ttl: 20 });
    assert.equal(mockGetCallCounts['/services/categories'], 1);

    // Immediate second call uses cache
    await serviceCatalogService.listCategories({ ttl: 20 });
    assert.equal(mockGetCallCounts['/services/categories'], 1);

    // Wait for TTL expiration
    await new Promise((resolve) => setTimeout(resolve, 35));

    // Third call should refetch
    await serviceCatalogService.listCategories({ ttl: 20 });
    assert.equal(mockGetCallCounts['/services/categories'], 2, 'Should refetch after TTL expires');
  });

  it('does NOT cache failed requests', async () => {
    mockGetFailures['/services/categories'] = 'Network timeout';

    // First attempt fails
    await assert.rejects(
      async () => await serviceCatalogService.listCategories(),
      { message: 'Network timeout' }
    );
    assert.equal(mockGetCallCounts['/services/categories'], 1);
    assert.equal(serviceCatalogService._getCacheStats().size, 0, 'Cache should be empty after error');

    // Remove failure
    delete mockGetFailures['/services/categories'];
    mockGetResponses['/services/categories'] = { success: true, data: [{ id: 99 }] };

    // Subsequent call should retry and succeed
    const res = await serviceCatalogService.listCategories();
    assert.equal(mockGetCallCounts['/services/categories'], 2);
    assert.deepEqual(res.data, [{ id: 99 }]);
  });

  it('invalidates cache properly with clearCache() or forceRefresh', async () => {
    mockGetResponses['/services'] = { success: true, data: [{ id: 1 }] };
    mockGetResponses['/services/categories'] = { success: true, data: [{ id: 1 }] };

    await serviceCatalogService.listServices();
    await serviceCatalogService.listCategories();
    assert.equal(mockGetCallCounts['/services'], 1);
    assert.equal(mockGetCallCounts['/services/categories'], 1);

    // Clear entire cache
    serviceCatalogService.clearCache();
    assert.equal(serviceCatalogService._getCacheStats().size, 0);

    // Both should refetch
    await serviceCatalogService.listServices();
    await serviceCatalogService.listCategories();
    assert.equal(mockGetCallCounts['/services'], 2);
    assert.equal(mockGetCallCounts['/services/categories'], 2);

    // Test forceRefresh on individual method
    await serviceCatalogService.listServices(null, { forceRefresh: true });
    assert.equal(mockGetCallCounts['/services'], 3);
  });
});
