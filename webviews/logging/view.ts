// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { LogControl } from './components/log_control';
import { FfxLogData } from './log_data';
import { State } from './state';
import { LogList } from './components/log_list';

export class LoggingView {
  private logList: LogList;
  private logControl: LogControl;

  constructor(private state: State, private root: HTMLElement) {
    this.logControl = new LogControl(state);
    this.logList = new LogList(state);
    this.root.appendChild(this.logControl.element);
    this.root.appendChild(this.logList.element);
  }

  /**
   * Appends a log to the current list of logs
   */
  public addLog(log: FfxLogData) {
    this.logList.addLog(log);
  }

  /**
   * Resets the state and contents of the webview to contain nothing.
   * The persistent state is maintained as that represents user selections.
   */
  public reset() {
    this.state.reset();
    this.logList.reset();
    this.logControl.reset();
  }
}
