// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { CURRENT_VERSION, State } from '../src/state';
import { FakeWebviewAPi } from './util';
import chaiDom from 'chai-dom'; // not esm
import chai from 'chai'; // not esm
import { LogControl, PARSING_ERROR_MSG_ID } from '../components/log_control';
import { SEARCH_PLACEHOLDER } from '../src/constants';
import * as constant from '../src/constants';
import { Filter, FilterExpression } from '../src/filter';

before(function () {
  chai.should();
  chai.use(chaiDom);
});

describe('LogControl', () => {
  let root: HTMLElement;
  let vscode: FakeWebviewAPi;
  let state: State;

  beforeEach(() => {
    root = document.createElement('div');
    document.body.appendChild(root);
    vscode = new FakeWebviewAPi();
    state = new State(vscode);
  });

  afterEach(() => {
    root.remove();
  });

  describe('#constructor', () => {
    it('crates an empty log control', () => {
      const logControl = new LogControl(state);
      const el = logControl.element;
      const searchBox = el.querySelector('#search') as HTMLInputElement;
      searchBox.value.should.be.empty;
      searchBox.placeholder.should.equal(SEARCH_PLACEHOLDER);
    });

    it('uses the state when creating a new log control', () => {
      const filterText = 'moniker:core/foo severity:info';
      vscode.setState({
        version: CURRENT_VERSION,
        filter: filterText,
        fields: constant.LOGS_HEADERS,
        wrappingLogs: true,
      });
      state.reset();
      const logControl = new LogControl(state);
      const el = logControl.element;
      const searchBox = el.querySelector('#search') as HTMLInputElement;
      searchBox.value.should.equal(filterText);
      searchBox.placeholder.should.equal(SEARCH_PLACEHOLDER);
    });
  });

  describe('on search box enter', () => {
    it('updates the state', () => {
      const logControl = new LogControl(state);
      const el = logControl.element;
      const searchBox = el.querySelector('#search') as HTMLInputElement;
      const errorText = el.querySelector(`#${PARSING_ERROR_MSG_ID}`) as HTMLParagraphElement;
      const filterText = 'moniker:core/bar severity:info';
      searchBox.value = filterText;
      searchBox.dispatchEvent(new KeyboardEvent('keypress', { 'key': 'Enter' }));
      state.currentFilter.should.deep.equal(new FilterExpression([
        [
          new Filter({
            category: 'moniker',
            operator: 'contains',
            subCategory: undefined,
            values: ['core/bar'],
            not: false
          }),
        ],
        [

          new Filter({
            category: 'severity',
            operator: 'contains',
            subCategory: undefined,
            values: ['info'],
            not: false,
          })
        ],
      ]));
      state.currentFilterText.should.deep.equal(filterText);
      errorText.hidden.should.be.true;
    });

    it('displays parsing errors', () => {
      const logControl = new LogControl(state);
      const el = logControl.element;
      const searchBox = el.querySelector('#search') as HTMLInputElement;
      const errorText = el.querySelector(`#${PARSING_ERROR_MSG_ID}`) as HTMLParagraphElement;
      const filterText = 'moniker:';
      searchBox.value = filterText;
      errorText.hidden.should.be.true;
      searchBox.dispatchEvent(new KeyboardEvent('keypress', { 'key': 'Enter' }));
      errorText.hidden.should.be.false;
      errorText.innerText.startsWith('SyntaxError').should.be.true;
    });
  });
});
