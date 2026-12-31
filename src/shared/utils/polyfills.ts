/**
 * Idempotent ES2025+ runtime polyfills required by `pdfjs-dist` v6+
 * (`Promise.withResolvers`, `Map.prototype.getOrInsert`, `Map.prototype.getOrInsertComputed`)
 * so PDF previews & Studio rendering never crash in older Chrome/Edge/Safari browsers.
 */

export function applyPdfRuntimePolyfills(): void {
  const PromiseCtor = Promise as unknown as Record<string, unknown>;
  if (typeof PromiseCtor.withResolvers !== 'function') {
    PromiseCtor.withResolvers = function withResolvers<T>() {
      let resolve!: (value: T | PromiseLike<T>) => void;
      let reject!: (reason?: unknown) => void;
      const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    };
  }

  const MapProto = Map.prototype as Map<unknown, unknown> & {
    getOrInsert?: (key: unknown, defaultValue: unknown) => unknown;
    getOrInsertComputed?: (key: unknown, callbackfn: (key: unknown) => unknown) => unknown;
  };

  if (typeof MapProto.getOrInsert !== 'function') {
    MapProto.getOrInsert = function getOrInsert(
      this: Map<unknown, unknown>,
      key: unknown,
      defaultValue: unknown,
    ) {
      if (this.has(key)) return this.get(key);
      this.set(key, defaultValue);
      return defaultValue;
    };
  }

  if (typeof MapProto.getOrInsertComputed !== 'function') {
    MapProto.getOrInsertComputed = function getOrInsertComputed(
      this: Map<unknown, unknown>,
      key: unknown,
      callbackfn: (key: unknown) => unknown,
    ) {
      if (this.has(key)) return this.get(key);
      const value = callbackfn(key);
      this.set(key, value);
      return value;
    };
  }
}

let cachedWorkerShimUrl: string | null = null;

/**
 * Returns `rawWorkerUrl` directly on browsers with native ES2025 Map/Promise support,
 * or wraps it in a tiny module Blob worker that installs the polyfills first.
 */
export function resolvePdfWorkerUrl(rawWorkerUrl: string): string {
  const needsPolyfill =
    typeof (Promise as unknown as { withResolvers?: unknown }).withResolvers !== 'function' ||
    typeof (Map.prototype as { getOrInsertComputed?: unknown }).getOrInsertComputed !== 'function' ||
    typeof (Map.prototype as { getOrInsert?: unknown }).getOrInsert !== 'function';

  if (!needsPolyfill || cachedWorkerShimUrl) {
    return cachedWorkerShimUrl ?? rawWorkerUrl;
  }

  try {
    if (
      typeof window === 'undefined' ||
      typeof Blob === 'undefined' ||
      typeof URL?.createObjectURL !== 'function'
    ) {
      return rawWorkerUrl;
    }
    const absoluteUrl = new URL(rawWorkerUrl, window.location.href).href;
    const shimSource = [
      'if (typeof Promise.withResolvers !== "function") {',
      '  Promise.withResolvers = function () {',
      '    let resolve, reject;',
      '    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });',
      '    return { promise, resolve, reject };',
      '  };',
      '}',
      'if (typeof Map.prototype.getOrInsert !== "function") {',
      '  Map.prototype.getOrInsert = function (k, v) { if (this.has(k)) return this.get(k); this.set(k, v); return v; };',
      '}',
      'if (typeof Map.prototype.getOrInsertComputed !== "function") {',
      '  Map.prototype.getOrInsertComputed = function (k, fn) { if (this.has(k)) return this.get(k); const v = fn(k); this.set(k, v); return v; };',
      '}',
      `await import(${JSON.stringify(absoluteUrl)});`,
    ].join('\n');

    cachedWorkerShimUrl = URL.createObjectURL(
      new Blob([shimSource], { type: 'application/javascript' }),
    );
    return cachedWorkerShimUrl;
  } catch {
    return rawWorkerUrl;
  }
}

applyPdfRuntimePolyfills();
