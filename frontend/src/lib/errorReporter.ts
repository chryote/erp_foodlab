import { ApiRequestError } from '@/api/client';
import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import { getAuthToken, getAuthUser } from '@/lib/authStorage';

export type ClientErrorKind =
  | 'react_error_boundary'
  | 'window_error'
  | 'unhandled_rejection'
  | 'api_gateway_error'
  | 'manual';

export interface ClientErrorContext {
  kind?: ClientErrorKind;
  componentStack?: string | null;
  file?: string | null;
  line?: number | null;
  column?: number | null;
  httpStatus?: number | null;
  endpoint?: string | null;
}

interface ParsedLocation {
  file?: string;
  line?: number;
  column?: number;
}

const CLIENT_COOLDOWN_MS = 30_000;
const recentFingerprints = new Map<string, number>();
let handlersInstalled = false;

function resolveApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    return '/api';
  }
  return 'http://localhost:8000/api';
}

function isIgnoredMessage(message: string): boolean {
  const normalized = message.trim();
  if (!normalized) {
    return true;
  }

  return (
    /ResizeObserver loop/i.test(normalized) ||
    /AbortError/i.test(normalized) ||
    /The user aborted a request/i.test(normalized)
  );
}

function shouldSkipError(err: unknown): boolean {
  if (err instanceof ApiRequestError) {
    // Backend already reports 500s; 4xx are expected validation/auth/permission outcomes.
    return err.status < 502 || err.status > 504;
  }

  if (err instanceof Error && err.name === 'AbortError') {
    return true;
  }

  return false;
}

function normalizeStackFrames(stack?: string): string[] {
  if (!stack) {
    return [];
  }

  return stack
    .split('\n')
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.includes('/api/v1/error-reports'))
    .map((line) =>
      line
        .replace(/https?:\/\/[^/\s)]+\//g, '')
        .replace(/\?[^\s:)]+/g, '')
        .slice(0, 280)
    )
    .slice(0, 8);
}

function parseFirstFrameLocation(frames: string[]): ParsedLocation {
  for (const frame of frames) {
    const match = frame.match(/(?:\(|@|\s|^)([^\s():]+\.(?:[jt]sx?|mjs|cjs)):(\d+):(\d+)\)?$/);
    if (match) {
      return {
        file: match[1],
        line: Number(match[2]),
        column: Number(match[3]),
      };
    }
  }
  return {};
}

function normalizeComponentStack(componentStack?: string | null): string[] {
  if (!componentStack) {
    return [];
  }

  return componentStack
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.slice(0, 180))
    .slice(0, 8);
}

function isDuplicateRecently(key: string): boolean {
  const now = Date.now();
  const last = recentFingerprints.get(key);
  if (last !== undefined && now - last < CLIENT_COOLDOWN_MS) {
    return true;
  }
  recentFingerprints.set(key, now);

  if (recentFingerprints.size > 50) {
    for (const [k, ts] of recentFingerprints.entries()) {
      if (now - ts >= CLIENT_COOLDOWN_MS) {
        recentFingerprints.delete(k);
      }
    }
  }

  return false;
}

export function resetClientErrorReporterForTests(): void {
  recentFingerprints.clear();
  handlersInstalled = false;
}

export function reportClientError(
  err: unknown,
  context: ClientErrorContext = {}
): void {
  try {
    if (shouldSkipError(err)) {
      return;
    }

    const errorObj = err instanceof Error ? err : null;
    const name = errorObj?.name || (err instanceof ApiRequestError ? 'ApiRequestError' : 'Error');
    const message = errorObj?.message || (typeof err === 'string' ? err : 'Unknown client error');

    if (isIgnoredMessage(message)) {
      return;
    }

    const kind: ClientErrorKind = context.kind ?? 'manual';
    const stackFrames = normalizeStackFrames(errorObj?.stack);
    const parsedLoc = parseFirstFrameLocation(stackFrames);
    const file = context.file ?? parsedLoc.file;
    const line = context.line ?? parsedLoc.line;
    const column = context.column ?? parsedLoc.column;

    const route =
      typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : '/';

    const dedupKey = `${kind}|${name}|${file ?? message.slice(0, 80)}|${line ?? 0}|${route}`;
    if (isDuplicateRecently(dedupKey)) {
      return;
    }

    const token = getAuthToken();
    const user = getAuthUser();
    const companyId = getActiveCompanyId();

    const payload = {
      kind,
      name: name.slice(0, 120),
      message: message.slice(0, 2000),
      route: route.slice(0, 500),
      ...(file ? { file: file.slice(0, 500) } : {}),
      ...(typeof line === 'number' && Number.isFinite(line) ? { line } : {}),
      ...(typeof column === 'number' && Number.isFinite(column) ? { column } : {}),
      ...(stackFrames.length > 0 ? { stack_frames: stackFrames } : {}),
      ...(context.componentStack
        ? { component_stack: normalizeComponentStack(context.componentStack) }
        : {}),
      ...(typeof window !== 'undefined'
        ? { viewport: `${window.innerWidth}x${window.innerHeight}` }
        : {}),
      ...(companyId !== null ? { company_id: companyId } : {}),
      ...(user?.id ? { user_id: user.id } : {}),
      ...(context.httpStatus ? { http_status: context.httpStatus } : {}),
      ...(context.endpoint ? { endpoint: context.endpoint.slice(0, 300) } : {}),
    };

    if (typeof fetch !== 'function') {
      return;
    }

    void fetch(`${resolveApiBaseUrl()}/v1/error-reports`, {
      method: 'POST',
      keepalive: true,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(companyId !== null ? { 'X-Active-Company-Id': String(companyId) } : {}),
      },
      body: JSON.stringify(payload),
    }).catch(() => {
      // Never cascade transport failures from error reporting.
    });
  } catch {
    // Swallow all reporter-internal failures.
  }
}

export function installGlobalErrorHandlers(): void {
  if (handlersInstalled || typeof window === 'undefined') {
    return;
  }

  if (import.meta.env.MODE === 'test') {
    return;
  }

  handlersInstalled = true;

  window.addEventListener('error', (event: ErrorEvent) => {
    const err = event.error ?? new Error(event.message || 'Uncaught window error');
    reportClientError(err, {
      kind: 'window_error',
      file: event.filename || undefined,
      line: event.lineno || undefined,
      column: event.colno || undefined,
    });
  });

  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    reportClientError(event.reason, {
      kind: 'unhandled_rejection',
    });
  });
}
