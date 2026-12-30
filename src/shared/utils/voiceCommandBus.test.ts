import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  emitPageCommand,
  subscribePageCommands,
  type FroggiePageCommand,
} from './voiceCommandBus';

describe('voiceCommandBus', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
    vi.restoreAllMocks();
  });

  it('delivers commands immediately to mounted page subscribers', () => {
    const received: Array<Extract<FroggiePageCommand, { scope: 'jobs' }>> = [];
    const unsub = subscribePageCommands('jobs', (cmd) => {
      received.push(cmd);
    });
    cleanups.push(unsub);

    const deliveredNow = emitPageCommand({
      scope: 'jobs',
      action: 'set_view',
      view: 'board',
    });

    expect(deliveredNow).toBe(true);
    expect(received).toEqual([{ scope: 'jobs', action: 'set_view', view: 'board' }]);
  });

  it('queues commands emitted before navigation mount and drains them upon subscription', async () => {
    if (typeof globalThis.window === 'undefined') {
      vi.stubGlobal('window', {
        setTimeout: (...args: Parameters<typeof setTimeout>) => globalThis.setTimeout(...args),
      });
    }

    const deliveredNow = emitPageCommand({
      scope: 'templates',
      action: 'set_kind',
      kind: 'cover-letter',
    });
    expect(deliveredNow).toBe(false);

    const received: Array<Extract<FroggiePageCommand, { scope: 'templates' }>> = [];
    const unsub = subscribePageCommands('templates', (cmd) => {
      received.push(cmd);
    });
    cleanups.push(unsub);

    await new Promise((resolve) => setTimeout(resolve, 90));

    expect(received).toEqual([
      { scope: 'templates', action: 'set_kind', kind: 'cover-letter' },
    ]);
  });
});
