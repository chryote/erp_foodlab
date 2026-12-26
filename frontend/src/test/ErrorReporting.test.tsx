import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ApiRequestError } from '@/api/client';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import {
  reportClientError,
  resetClientErrorReporterForTests,
} from '@/lib/errorReporter';
import { setActiveCompanyId, clearActiveCompanyId } from '@/lib/activeCompanyStorage';
import { setAuthToken, setAuthUser, clearAuthToken } from '@/lib/authStorage';

describe('Frontend Error Reporting & ErrorBoundary', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetClientErrorReporterForTests();
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 202,
      json: async () => ({ accepted: true, reported: true }),
    } as Response);
    setAuthToken('test-jwt-token');
    setAuthUser({ id: 42, name: 'Tester', email: 'tester@foodlab.test' });
    setActiveCompanyId(5);
  });

  afterEach(() => {
    clearAuthToken();
    clearActiveCompanyId();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('sends structured frontend errors to /api/v1/error-reports and deduplicates repeats', () => {
    const err = new TypeError("Cannot read properties of undefined (reading 'id')");
    err.stack = [
      "TypeError: Cannot read properties of undefined (reading 'id')",
      '    at renderRow (http://localhost:5173/src/pages/Dashboard.tsx?t=123:88:14)',
    ].join('\n');

    reportClientError(err, { kind: 'window_error' });
    reportClientError(err, { kind: 'window_error' });

    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = vi.mocked(globalThis.fetch).mock.calls[0];
    expect(String(url)).toMatch(/\/v1\/error-reports$/);
    expect(init?.method).toBe('POST');

    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(body.kind).toBe('window_error');
    expect(body.name).toBe('TypeError');
    expect(body.file).toBe('src/pages/Dashboard.tsx');
    expect(body.line).toBe(88);
    expect(body.column).toBe(14);
    expect(body.user_id).toBe(42);
    expect(body.company_id).toBe(5);
  });

  it('skips expected 4xx and backend-handled 500 ApiRequestErrors and ResizeObserver noise', () => {
    reportClientError(new ApiRequestError('Validation failed', 422), {
      kind: 'unhandled_rejection',
    });
    reportClientError(new ApiRequestError('Server error', 500), {
      kind: 'unhandled_rejection',
    });
    reportClientError(new Error('ResizeObserver loop completed with undelivered notifications.'), {
      kind: 'window_error',
    });

    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('catches React render crashes in ErrorBoundary and renders fallback UI', () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const CrashingComponent: React.FC = () => {
      throw new Error('Boom during render');
    };

    render(
      <ErrorBoundary>
        <CrashingComponent />
      </ErrorBoundary>
    );

    expect(screen.getByText('Terjadi Kesalahan Aplikasi')).toBeInTheDocument();
    expect(screen.getByText('Boom during render')).toBeInTheDocument();
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);

    const [, init] = vi.mocked(globalThis.fetch).mock.calls[0];
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(body.kind).toBe('react_error_boundary');
    expect(body.message).toBe('Boom during render');
    expect(Array.isArray(body.component_stack)).toBe(true);

    consoleErrorSpy.mockRestore();
  });
});
