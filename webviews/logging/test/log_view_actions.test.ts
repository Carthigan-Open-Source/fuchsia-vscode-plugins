// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// See:  https://www.npmjs.com/package/jsdom-global#es2015
import 'jsdom-global/register';

import { describe, it, before, beforeEach } from 'mocha';
import { State } from '../src/state';
import { FakeWebviewAPi, initDom, logDataForTest } from './util';
import chaiDom from 'chai-dom'; // not esm
import chai from 'chai'; // not esm
import { LogViewActions } from '../components/log_view_actions';
import { LogList } from '../components/log_list';

before(function () {
  chai.should();
  chai.use(chaiDom);
});

describe('LogViewActions', () => {
  let root: HTMLElement;
  let vscode: FakeWebviewAPi;
  let state: State;
  let loglist: LogList;

  beforeEach(() => {
    initDom();
    root = document.createElement('div');
    document.body.appendChild(root);
    vscode = new FakeWebviewAPi();
    state = new State(vscode);
    loglist = new LogList(state);
  });

  describe('#constructor', () => {
    it('crates log view actions buttons', () => {
      const logViewActions = new LogViewActions(loglist);
      const el = logViewActions.element;
      el.children.length.should.equal(1);
      el.children[0].id.should.equal('clear');
    });
  });

  describe('on clear button press', () => {
    it('reset the log list', () => {
      const logViewActions = new LogViewActions(loglist);
      const el = logViewActions.element;
      const clearButton = el.querySelector('#clear') as HTMLButtonElement;
      loglist.addLog(logDataForTest('core/foo'));
      const logsList = loglist.element;
      logsList.children.length.should.equal(2);
      clearButton.dispatchEvent(new MouseEvent('click'));
      logsList.children.length.should.equal(1);
    });
  });
});
