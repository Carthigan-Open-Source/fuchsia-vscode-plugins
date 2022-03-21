// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// See:  https://www.npmjs.com/package/jsdom-global#es2015
import 'jsdom-global/register';

import { describe, it, before, beforeEach } from 'mocha';
import { State } from '../state';
import { FakeWebviewAPi, sampleLogData } from './util';
import { LoggingView } from '../view';
import * as constant from '../constants';
import { JSDOM } from 'jsdom';
import * as chaiDom from 'chai-dom';
import * as chai from 'chai';
import { FfxEventData, FfxLogData } from '../log_data';


function logDataForTest(moniker: string): FfxLogData {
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

function ffxEventForTest(event: FfxEventData): FfxLogData {
  return {
    data: {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      FfxEvent: event,
    },
    timestamp: 1647556300901202397,
    version: 1
  };
}

function malformedLogForTest(log: string): FfxLogData {
  return {
    data: {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      MalformedTargetLog: log,
    },
    timestamp: 1647556300901202397,
    version: 1
  };
}

before(function () {
  chai.should();
  chai.use(chaiDom);
});

describe('LoggingView', () => {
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
      //@ts-ignore, unused, we just test initialization
      const view = new LoggingView(state, root);
      const logControl = document.querySelector('#log-control')!;
      logControl.children.length.should.equal(2);

      const monikerLabel = logControl.children[0];
      monikerLabel.should.have.attr('for', 'moniker');
      monikerLabel.should.have.rendered.text(constant.MONIKER_FILTER_LABEL);

      const monikerSelect = logControl.children[1];
      monikerSelect.should.have.attr('name', 'moniker');
      monikerSelect.children.length.should.equal(1);

      const allOption = monikerSelect.children[0] as HTMLOptionElement;
      allOption.should.have.text(constant.SELECT_ALL_TEXT);
      allOption.should.have.value(constant.SELECT_ALL_ID);
      allOption.selected.should.be.true;

      const logsList = document.querySelector('#logs-list')!;
      logsList.children.length.should.equal(0);
    });

    it('creates a view taking into account the state', () => {
      const logData = sampleLogData('foo');
      const { monikerId, isNew: _ } = state.trackLogMoniker(logData.moniker);
      state.setSelectedMonikerId(monikerId);
      //@ts-ignore, unused, we just test initialization
      const view = new LoggingView(state, root);

      const monikerSelect = document.querySelector('#log-control')!.children[1];
      monikerSelect.should.have.attr('name', 'moniker');
      monikerSelect.children.length.should.equal(2);

      const allOption = monikerSelect.children[0] as HTMLOptionElement;
      allOption.should.have.text(constant.SELECT_ALL_TEXT);
      allOption.should.have.value(constant.SELECT_ALL_ID);
      allOption.selected.should.be.false;

      const fooOption = monikerSelect.children[1] as HTMLOptionElement;
      fooOption.should.have.text('foo');
      fooOption.should.have.value(monikerId);
      fooOption.selected.should.be.true;
    });
  });

  describe('#addLog', () => {
    it('appends a log', () => {
      const view = new LoggingView(state, root);
      view.addLog(logDataForTest('core/foo'));

      const logsList = document.querySelector('#logs-list')!;
      logsList.children.length.should.equal(1);

      const logLine = logsList.children[0] as HTMLParagraphElement;
      logLine.should.have.class('log-entry');
      logLine.should.have.class('log-info');
      logLine.should.have.attr('data-moniker-id', '0');
      logLine.should.have.rendered.text('[000000.12][123][456][core/foo][my_tag][INFO] msg');
      logLine.hidden.should.be.false;
    });

    it('hides the log if the filters require so', () => {
      const { monikerId, isNew: _ } = state.trackLogMoniker('core/bar');
      state.setSelectedMonikerId(monikerId);
      const view = new LoggingView(state, root);
      view.addLog(logDataForTest('core/foo'));

      const logsList = document.querySelector('#logs-list')!;
      logsList.children.length.should.equal(1);
      const logLine = logsList.children[0] as HTMLParagraphElement;
      logLine.hidden.should.be.true;
    });

    it('handles ffx events', () => {
      const view = new LoggingView(state, root);
      view.addLog(ffxEventForTest('TargetDisconnected'));

      const logsList = document.querySelector('#logs-list')!;
      logsList.children.length.should.equal(1);

      const logLine = logsList.children[0] as HTMLParagraphElement;
      logLine.should.have.class('log-entry');
      logLine.should.have.attr('data-moniker-id', '0');
      logLine.should.have.rendered.text(
        '[2022-03-17 22:31:40.901][<ffx>] Logger lost connection to target. Retrying...');
      logLine.hidden.should.be.false;
    });

    it('handles malformed logs', () => {
      const view = new LoggingView(state, root);
      view.addLog(malformedLogForTest('oh no something went wrong'));

      const logsList = document.querySelector('#logs-list')!;
      logsList.children.length.should.equal(1);

      const logLine = logsList.children[0] as HTMLParagraphElement;
      logLine.should.have.class('log-entry');
      logLine.should.have.class('log-malformed');
      logLine.should.have.rendered.text('Malformed target log: oh no something went wrong');
      logLine.hidden.should.be.false;
    });
  });

  describe('#moniker select change', () => {
    it('updates the visible logs when the select changes', () => {
      const view = new LoggingView(state, root);
      view.addLog(logDataForTest('core/foo'));
      view.addLog(logDataForTest('core/bar'));

      const logsList = document.querySelector('#logs-list')!;
      const logLineFoo = logsList.children[0] as HTMLParagraphElement;
      const logLineBar = logsList.children[1] as HTMLParagraphElement;
      logLineFoo.hidden.should.be.false;
      logLineBar.hidden.should.be.false;

      // Select "core/foo".
      const monikerSelect = document.querySelector('select[name="moniker"]')! as HTMLSelectElement;
      monikerSelect.value = (monikerSelect.children[1] as HTMLOptionElement).value;
      monikerSelect.dispatchEvent(new Event('change'));
      logLineFoo.hidden.should.be.false;
      logLineBar.hidden.should.be.true;
    });

    it('shows all the logs when selecting all', () => {
      const { monikerId, isNew: _ } = state.trackLogMoniker('core/baz');
      state.setSelectedMonikerId(monikerId);
      const view = new LoggingView(state, root);
      view.addLog(logDataForTest('core/foo'));
      view.addLog(logDataForTest('core/bar'));

      const logsList = document.querySelector('#logs-list')!;
      const logLineFoo = logsList.children[0] as HTMLParagraphElement;
      const logLineBar = logsList.children[1] as HTMLParagraphElement;
      logLineFoo.hidden.should.be.true;
      logLineBar.hidden.should.be.true;

      // Select "all".
      const monikerSelect = document.querySelector('select[name="moniker"]')! as HTMLSelectElement;
      monikerSelect.value = constant.SELECT_ALL_ID;
      monikerSelect.dispatchEvent(new Event('change'));
      logLineFoo.hidden.should.be.false;
      logLineBar.hidden.should.be.false;
    });
  });

  describe('#reset', () => {
    it('resets the select and the log list', () => {
      const view = new LoggingView(state, root);
      view.addLog(logDataForTest('core/foo'));

      let logsList = document.querySelector('#logs-list')!;
      logsList.children.length.should.equal(1);
      let monikerSelect = document.querySelector('select[name="moniker"]')!;
      monikerSelect.children.length.should.equal(2);

      view.reset();
      logsList = document.querySelector('#logs-list')!;
      logsList.children.length.should.equal(0);
      monikerSelect = document.querySelector('select[name="moniker"]')!;
      monikerSelect.children.length.should.equal(1);
    });
  });
});
