import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import api, { DEFAULT_TIMEOUT, AUTH_TIMEOUT } from './src/services/api.js';
import { authService } from './src/services/authService.js';

describe('Authentication Timeout and Cold Start Handling', () => {
  it('configures sensible timeout constants for Render PaaS cold starts', () => {
    assert.ok(DEFAULT_TIMEOUT >= 30000, 'DEFAULT_TIMEOUT should be at least 30s');
    assert.equal(AUTH_TIMEOUT, 60000, 'AUTH_TIMEOUT should be 60s for Render free-tier wake up');
    assert.equal(api.defaults.timeout, DEFAULT_TIMEOUT, 'Axios client default timeout should match DEFAULT_TIMEOUT');
  });

  it('response interceptor transforms ECONNABORTED timeout into helpful cold-start message', async () => {
    // Locate the response error handler registered on api
    const handlers = api.interceptors.response.handlers;
    const errorHandler = handlers[handlers.length - 1].rejected;

    const timeoutError = {
      code: 'ECONNABORTED',
      message: 'timeout of 10000ms exceeded',
      response: undefined
    };

    await assert.rejects(
      async () => errorHandler(timeoutError),
      (err) => {
        assert.ok(err.isTimeout === true, 'Error should be tagged as a timeout');
        assert.ok(
          err.message.includes('Server is taking longer than expected to respond') ||
          err.message.includes('cold start'),
          `Message should explain cold start: ${err.message}`
        );
        assert.ok(!err.message.includes('10000ms'), 'Internal milliseconds should not be leaked');
        return true;
      }
    );
  });

  it('response interceptor transforms network connection errors gracefully', async () => {
    const handlers = api.interceptors.response.handlers;
    const errorHandler = handlers[handlers.length - 1].rejected;

    const netError = {
      code: 'ERR_NETWORK',
      message: 'Network Error',
      response: undefined
    };

    await assert.rejects(
      async () => errorHandler(netError),
      (err) => {
        assert.ok(err.message.includes('Unable to connect to the server'));
        return true;
      }
    );
  });

  it('response interceptor strictly preserves genuine backend 400 validation errors', async () => {
    const handlers = api.interceptors.response.handlers;
    const errorHandler = handlers[handlers.length - 1].rejected;

    const validationError = {
      response: {
        status: 400,
        data: {
          success: false,
          error: 'Validation failed',
          details: ['Password must be at least 8 characters long', 'Valid phone number is required']
        }
      }
    };

    await assert.rejects(
      async () => errorHandler(validationError),
      (err) => {
        assert.equal(err.status, 400);
        assert.equal(err.message, 'Validation failed');
        assert.deepEqual(err.data.details, [
          'Password must be at least 8 characters long',
          'Valid phone number is required'
        ]);
        assert.strictEqual(err.isTimeout, false);
        return true;
      }
    );
  });

  it('response interceptor strictly preserves genuine backend 409 duplicate email conflict', async () => {
    const handlers = api.interceptors.response.handlers;
    const errorHandler = handlers[handlers.length - 1].rejected;

    const duplicateError = {
      response: {
        status: 409,
        data: {
          success: false,
          error: 'Email address is already registered'
        }
      }
    };

    await assert.rejects(
      async () => errorHandler(duplicateError),
      (err) => {
        assert.equal(err.status, 409);
        assert.equal(err.message, 'Email address is already registered');
        return true;
      }
    );
  });

  it('authService.register forwards 60-second AUTH_TIMEOUT in request config', async () => {
    let capturedUrl = null;
    let capturedConfig = null;

    const originalPost = api.post;
    api.post = async (url, data, config) => {
      capturedUrl = url;
      capturedConfig = config;
      return { data: { success: true, data: { token: 'mock-jwt-token' } } };
    };

    try {
      await authService.register({
        email: 'test@example.com',
        password: 'Password123',
        full_name: 'Test Customer',
        phone: '+91 98765 43210'
      });

      assert.equal(capturedUrl, '/auth/register');
      assert.ok(capturedConfig, 'Request config should be passed');
      assert.equal(capturedConfig.timeout, 60000, 'authService.register should use 60000ms timeout');
    } finally {
      api.post = originalPost;
    }
  });

  it('authService.login forwards 60-second AUTH_TIMEOUT in request config', async () => {
    let capturedUrl = null;
    let capturedConfig = null;

    const originalPost = api.post;
    api.post = async (url, data, config) => {
      capturedUrl = url;
      capturedConfig = config;
      return { data: { success: true, data: { token: 'mock-jwt-token' } } };
    };

    try {
      await authService.login('test@example.com', 'Password123');

      assert.equal(capturedUrl, '/auth/login');
      assert.ok(capturedConfig, 'Request config should be passed');
      assert.equal(capturedConfig.timeout, 60000, 'authService.login should use 60000ms timeout');
    } finally {
      api.post = originalPost;
    }
  });

  it('authService.getProfile forwards 60-second AUTH_TIMEOUT in request config', async () => {
    let capturedUrl = null;
    let capturedConfig = null;

    const originalGet = api.get;
    api.get = async (url, config) => {
      capturedUrl = url;
      capturedConfig = config;
      return { data: { success: true, data: { id: 1, email: 'test@example.com' } } };
    };

    try {
      await authService.getProfile();

      assert.equal(capturedUrl, '/auth/me');
      assert.ok(capturedConfig, 'Request config should be passed');
      assert.equal(capturedConfig.timeout, 60000, 'authService.getProfile should use 60000ms timeout');
    } finally {
      api.get = originalGet;
    }
  });
});
