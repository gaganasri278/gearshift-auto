import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { notificationService } from './src/services/notificationService.js';
import api from './src/services/api.js';

let mockGetCallCount = 0;
let mockDelayMs = 0;

describe('Smart Notification Polling & Service Deduplication', () => {
  beforeEach(() => {
    mockGetCallCount = 0;
    mockDelayMs = 0;

    api.get = async (_url) => {
      mockGetCallCount++;
      if (mockDelayMs > 0) {
        await new Promise((res) => setTimeout(res, mockDelayMs));
      }
      return {
        data: {
          success: true,
          unread_count: 3,
          data: [{ id: 1, title: 'Booking Confirmed' }]
        }
      };
    };
  });

  it('retrieves notifications correctly', async () => {
    const res = await notificationService.list(false, 15);
    assert.equal(res.success, true);
    assert.equal(res.unread_count, 3);
    assert.equal(res.data.length, 1);
    assert.equal(mockGetCallCount, 1);
  });

  it('deduplicates simultaneous in-flight notification requests', async () => {
    mockDelayMs = 20;

    // Dispatch two simultaneous calls while the first is in-flight
    const [call1, call2] = await Promise.all([
      notificationService.list(false, 15),
      notificationService.list(false, 15)
    ]);

    // Only one HTTP request should have been dispatched
    assert.equal(mockGetCallCount, 1, 'In-flight calls should be deduplicated to 1 HTTP GET');
    assert.deepEqual(call1, call2);

    // After resolution, next call should dispatch a new HTTP request
    mockDelayMs = 0;
    await notificationService.list(false, 15);
    assert.equal(mockGetCallCount, 2, 'Subsequent call after completion should fetch anew');
  });

  it('simulates visibility change polling lifecycle (pause when hidden, resume & fetch on visible, cleanup)', () => {
    // Test the polling controller lifecycle algorithm used in Navbar
    let isHidden = false;
    let fetchCount = 0;
    let intervalId = null;
    let visibilityListener = null;

    const fakeDocument = {
      get hidden() {
        return isHidden;
      },
      addEventListener(event, fn) {
        if (event === 'visibilitychange') visibilityListener = fn;
      },
      removeEventListener(event, fn) {
        if (event === 'visibilitychange' && visibilityListener === fn) {
          visibilityListener = null;
        }
      }
    };

    const fetchNotifications = () => {
      fetchCount++;
    };

    const POLLING_INTERVAL_MS = 60000;

    const startPolling = () => {
      if (intervalId) return;
      intervalId = setInterval(() => {
        if (fakeDocument.hidden) return;
        fetchNotifications();
      }, POLLING_INTERVAL_MS);
    };

    const stopPolling = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    // 1. Initial mount
    fetchNotifications();
    startPolling();
    assert.equal(fetchCount, 1, 'Initial fetch runs on mount');
    assert.notEqual(intervalId, null, 'Polling interval started');

    const handleVisibilityChange = () => {
      if (fakeDocument.hidden) {
        stopPolling();
      } else {
        fetchNotifications();
        startPolling();
      }
    };

    fakeDocument.addEventListener('visibilitychange', handleVisibilityChange);
    assert.notEqual(visibilityListener, null, 'Listener attached');

    // 2. Tab becomes hidden
    isHidden = true;
    visibilityListener();
    assert.equal(intervalId, null, 'Polling timer paused when tab hidden');
    assert.equal(fetchCount, 1, 'No new fetch when hidden');

    // 3. Tab becomes visible again
    isHidden = false;
    visibilityListener();
    assert.equal(fetchCount, 2, 'Immediate refresh triggered upon becoming visible');
    assert.notEqual(intervalId, null, 'Polling timer resumed');

    // 4. Unmount cleanup
    stopPolling();
    fakeDocument.removeEventListener('visibilitychange', handleVisibilityChange);
    assert.equal(intervalId, null, 'Timer cleared on unmount');
    assert.equal(visibilityListener, null, 'Event listener removed on unmount');
  });
});
