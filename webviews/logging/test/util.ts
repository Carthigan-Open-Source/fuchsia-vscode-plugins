// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { WebviewApi } from 'vscode-webview';
import { FfxEventData, FfxLogData, LogPayload } from '../src/log_data';
import { JSDOM } from 'jsdom';
import { PersistedState } from '../src/state';

export class FakeWebviewAPi implements WebviewApi<PersistedState> {
  private state: PersistedState | undefined;

  postMessage(message: unknown): void {
    throw new Error('Method not implemented.');
  }

  setState<T extends PersistedState | undefined>(newState: T): T {
    this.state = newState;
    return newState;
  }

  getState(): PersistedState | undefined {
    return this.state;
  }
}

/**
 * Initializes the DOM using JSDom for tests that need to interact with the dom.
 */
export function initDom(): void {
  let jsdom = new JSDOM('<html><body></body></html>');
  global.document = jsdom.window.document;
  Object.defineProperty(jsdom.window.Element.prototype, 'scrollTo', {
    value: (x: number, y: number) => { },
    writable: true
  });
}

/**
 * Returns a fake log data for the given component for use in tests.
 *
 * @param moniker the moniker for the log data.
 * @returns the log data struct.
 */
export function logDataForTest(moniker: string): FfxLogData {
  return {
    data: {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      TargetLog: {
        moniker,
        metadata: {
          errors: [],
          // eslint-disable-next-line @typescript-eslint/naming-convention
          component_url: 'fuchsia-pkg://fuchsia.com/foo#metafoo.cm',
          timestamp: 123456789,
          severity: 'Info',
          tags: ['my_tag'],
          pid: 123,
          tid: 456,
          file: 'foo/main.rs',
          line: 25,
        },
        payload: {
          root: {
            message: {
              value: 'msg'
            },
            keys: undefined,
            printf: undefined
          },
        },
      },
    },
    timestamp: 12345,
    version: 1
  };
}

/**
 * Allows to create a fake ffx event log for use in tests.
 *
 * @param event the ffx event that the log data will be about.
 * @returns a fake log data
 */
export function ffxEventForTest(event: FfxEventData): FfxLogData {
  return {
    data: {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      FfxEvent: event,
    },
    timestamp: 1647556300901202397,
    version: 1
  };
}

/**
 * Allows to create a fake malformed log that ffx could return for use in tests.
 * @param log the fake malformed log.
 * @returns the log data for the malformed log.
 */
export function malformedLogForTest(log: string): FfxLogData {
  return {
    data: {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      MalformedTargetLog: log,
    },
    timestamp: 1647556300901202397,
    version: 1
  };
}

/**
 * Returns a fake symbolized log data for the given component for use in tests.
 *
 * @param moniker the moniker for the log data.
 * @returns the log data struct.
 */
export function symbolizedDataForTest(payload: LogPayload): FfxLogData {
  return {
    data: {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      SymbolizedTargetLog: [
        {
          moniker: 'core/foo',
          metadata: {
            errors: [],
            // eslint-disable-next-line @typescript-eslint/naming-convention
            component_url: 'fuchsia-pkg://fuchsia.com/foo#metafoo.cm',
            timestamp: 123456789,
            severity: 'Info',
            tags: ['my_tag'],
            pid: 123,
            tid: 456,
            file: 'foo/main.rs',
            line: 25,
          },
          payload,
        }, 'symbolized'],
    },
    timestamp: 1647556300901202397,
    version: 1,
  };
}
