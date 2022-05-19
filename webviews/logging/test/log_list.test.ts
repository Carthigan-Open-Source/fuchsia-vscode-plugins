// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// See:  https://www.npmjs.com/package/jsdom-global#es2015
import 'jsdom-global/register';

import { describe, it, before, beforeEach } from 'mocha';
import { State } from '../src/state';
import { FakeWebviewAPi, ffxEventForTest, logDataForTest, malformedLogForTest } from './util';
import { JSDOM } from 'jsdom';
import * as chaiDom from 'chai-dom';
import * as chai from 'chai';
import { LogList } from '../components/log_list';
import { Filter, FilterExpression } from '../src/filter';

before(function () {
  chai.should();
  chai.use(chaiDom);
});

describe('LogList', () => {
  let root: HTMLElement;
  let state: State;

  beforeEach(() => {
    global.document = new JSDOM('<html><body></body></html>').window.document;
    Object.defineProperty(global.window, 'scrollTo', {
      value: (x: number, y: number) => { },
      writable: true
    });
    root = document.createElement('div');
    document.body.appendChild(root);
    state = new State(new FakeWebviewAPi());
  });

  describe('#constructor', () => {
    it('crates a new empty view', () => {
      const logsList = new LogList(state);
      logsList.element.children.length.should.equal(0);
    });
  });

  describe('#addLog', () => {
    it('appends a log', () => {
      const view = new LogList(state);
      view.addLog(logDataForTest('core/foo'));

      const logsList = view.element;
      logsList.children.length.should.equal(1);

      const logLine = logsList.children[0] as HTMLParagraphElement;
      logLine.should.have.class('log-entry');
      logLine.should.have.attr('data-moniker', 'core/foo');
      logLine.should.have.rendered.text('[000000.12][123][456][core/foo][my_tag][INFO] msg');
      logLine.hidden.should.be.false;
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
      logsList.children.length.should.equal(1);
      const logLine = logsList.children[0] as HTMLParagraphElement;
      logLine.hidden.should.be.true;
    });

    it('handles ffx events', () => {
      const view = new LogList(state);
      view.addLog(ffxEventForTest('TargetDisconnected'));

      const logsList = view.element;
      logsList.children.length.should.equal(1);

      const logLine = logsList.children[0] as HTMLParagraphElement;
      logLine.should.have.class('log-entry');
      logLine.should.have.attr('data-moniker', '<ffx>');
      logLine.should.have.rendered.text(
        '[2022-03-17 22:31:40.901][<ffx>] Logger lost connection to target. Retrying...');
      logLine.hidden.should.be.false;
    });

    it('handles malformed logs', () => {
      const view = new LogList(state);
      view.addLog(malformedLogForTest('oh no something went wrong'));

      const logsList = view.element;
      logsList.children.length.should.equal(1);

      const logLine = logsList.children[0] as HTMLParagraphElement;
      logLine.should.have.class('log-entry');
      logLine.should.have.rendered.text('Malformed target log: oh no something went wrong');
      logLine.hidden.should.be.false;
    });
  });

  describe('#reset', () => {
    it('resets the log list', () => {
      const view = new LogList(state);
      view.addLog(logDataForTest('core/foo'));

      let logsList = view.element;
      logsList.children.length.should.equal(1);
      view.reset();
      logsList.children.length.should.equal(0);
    });
  });
});
