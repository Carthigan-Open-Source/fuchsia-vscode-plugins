// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// See:  https://www.npmjs.com/package/jsdom-global#es2015
import 'jsdom-global/register';

import * as chai from 'chai';
import * as chaiDom from 'chai-dom';
import * as constant from '../src/constants';
import { describe, it, before, beforeEach } from 'mocha';
import { FakeWebviewAPi, ffxEventForTest, initDom, logDataForTest, malformedLogForTest }
  from './util';
import { Filter, FilterExpression } from '../src/filter';
import { LogList } from '../components/log_list';
import { State } from '../src/state';

before(function () {
  chai.should();
  chai.use(chaiDom);
});

describe('LogList', () => {
  let root: HTMLElement;
  let state: State;

  beforeEach(() => {
    initDom();
    root = document.createElement('div');
    document.body.appendChild(root);
    state = new State(new FakeWebviewAPi());
  });

  describe('#constructor', () => {
    it('crates a new empty view', () => {
      const logsList = new LogList(state);
      logsList.element.children.length.should.equal(1);
      logsList.element.children[0].id.should.equal('logs-table-header');
    });
  });

  describe('#addLog', () => {
    it('appends a log', () => {
      const view = new LogList(state);
      const logsList = view.element;

      logsList.children.length.should.equal(1);
      logsList.children[0].id.should.equal('logs-table-header');
      view.addLog(logDataForTest('core/foo'));
      logsList.children.length.should.equal(2);

      const logLine = logsList.children[1] as HTMLElement;
      logLine.should.have.class('log-entry');
      logLine.should.have.attr('data-moniker', 'core/foo');
      logLine.hidden.should.be.false;

      const testFields = ['000000.12', '123', '456', 'core/foo', 'my_tag', 'Info', 'msg'];
      let field: keyof typeof testFields;
      for (field in testFields) {
        const logField = logLine.children[field] as HTMLElement;
        logField.innerHTML.should.equal(testFields[field]);
      }
    });

    it('hides the log if the filters require so', () => {
      const view = new LogList(state);

      state.registerFilter(new FilterExpression([[new Filter({
        category: 'moniker',
        subCategory: undefined,
        operator: 'contains',
        values: ['core/bar'],
        not: false,
      })]]), 'moniker:core/bar');

      view.addLog(logDataForTest('core/foo'));

      const logsList = view.element;
      logsList.children.length.should.equal(2);
      const logLine = logsList.children[1] as HTMLElement;
      logLine.hidden.should.be.true;
    });

    it('handles ffx events', () => {
      const view = new LogList(state);
      let moniker = constant.FFX_MONIKER.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const msg = 'Logger lost connection to target. Retrying...';
      view.addLog(ffxEventForTest('TargetDisconnected'));

      const logsList = view.element;
      logsList.children.length.should.equal(2);
      logsList.children[0].id.should.equal('logs-table-header');

      const logLine = logsList.children[1] as HTMLElement;

      logLine.children.length.should.equal(7);
      logLine.should.have.class('log-entry');
      logLine.should.have.attr('data-moniker', '<ffx>');
      logLine.innerHTML.should.equal(
        '<td id="timestamp"></td>' +
        '<td id="pid"></td>' +
        '<td id="tid"></td>' +
        `<td id="moniker">${moniker}</td>` +
        '<td id="tags"></td>' +
        '<td id="severity"></td>' +
        `<td id="message">${msg}</td>`);
      logLine.hidden.should.be.false;
    });

    it('handles malformed logs', () => {
      const view = new LogList(state);
      const msg = 'Malformed target log: oh no something went wrong';
      view.addLog(malformedLogForTest('oh no something went wrong'));

      const logsList = view.element;
      logsList.children.length.should.equal(2);
      logsList.children[0].id.should.equal('logs-table-header');

      const logLine = logsList.children[1] as HTMLElement;
      logLine.children.length.should.equal(7);
      logLine.should.have.class('log-entry');
      logLine.hidden.should.be.false;
      logLine.innerHTML.should.equal(
        '<td id="timestamp"></td>' +
        '<td id="pid"></td>' +
        '<td id="tid"></td>' +
        '<td id="moniker"></td>' +
        '<td id="tags"></td>' +
        '<td id="severity"></td>' +
        `<td id="message">${msg}</td>`);
    });
  });

  describe('#reset', () => {
    it('resets the log list', () => {
      const view = new LogList(state);
      view.addLog(logDataForTest('core/foo'));

      let logsList = view.element;
      logsList.children.length.should.equal(2);
      view.reset();
      logsList.children.length.should.equal(1);
    });
  });
});
