// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { WebviewApi } from 'vscode-webview';
import { FfxEventData, FfxLogData, LogData } from '../src/log_data';
import { PersistedState } from '../src/state';
import { JSDOM } from 'jsdom';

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

export function initDom(): void {
  let jsdom = new JSDOM('<html><body></body></html>');
  global.document = jsdom.window.document;
  Object.defineProperty(jsdom.window.Element.prototype, 'scrollTo', {
    value: (x: number, y: number) => { },
    writable: true
  });
}

export function sampleLogData(moniker: string): LogData {
  return {
    moniker,
    metadata: {
      errors: [],
      // eslint-disable-next-line @typescript-eslint/naming-convention
      component_url: '',
      timestamp: 123,
      severity: 'Info',
      tags: [],
      pid: undefined,
      tid: undefined,
      file: undefined,
      line: undefined,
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
  };
}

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
