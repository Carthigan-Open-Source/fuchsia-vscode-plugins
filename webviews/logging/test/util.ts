// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { WebviewApi } from 'vscode-webview';
import { LogData } from '../log_data';
import { PersistedState } from '../state';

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
