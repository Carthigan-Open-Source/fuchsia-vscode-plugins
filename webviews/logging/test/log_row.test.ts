// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as constant from '../src/constants';
import { describe, it } from 'mocha';
import { ffxEventForTest, malformedLogForTest, symbolizedDataForTest } from './util';
import { FfxLogData, LogPayload } from '../src/log_data';
import { LogRow } from '../components/log_row';
import { messageForEvent } from '../src/format_log_text';

/**
 * Creates a fake log data to be used in tests.
 *
 * @param payload payload to use for the fake log data.
 * @returns a log data to use for testing.
 */
function logDataForTest(payload: LogPayload): FfxLogData {
  return {
    data: {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      TargetLog: {
        moniker: 'core/foo',
        metadata: {
          errors: [],
          // eslint-disable-next-line @typescript-eslint/naming-convention
          component_url: 'fuchsia-pkg://fuchsia.com/foo#metafoo.cm',
          timestamp: 12345678900,
          severity: 'Info',
          tags: ['bar', 'baz'],
          pid: 123,
          tid: 456,
          file: 'foo/main.rs',
          line: 25,
        },
        payload,
      },
    },
    timestamp: 12345,
    version: 1
  };
};

describe('LogRow', () => {
  describe('#constructor', () => {
    it('formats target logs', () => {
      const logRow = new LogRow(logDataForTest({
        root: {
          message: {
            value: 'hello vscode',
          },
          keys: null,
          printf: null,
        }
      }), false).element;
      const testFields = ['000012.35', '123', '456', 'core/foo', 'bar,baz', 'Info', 'hello vscode'];
      let field: keyof typeof testFields;
      for (field in testFields) {
        const logField = logRow.children[field] as HTMLElement;
        logField.innerHTML.should.equal(testFields[field]);
      }
    });

    it('formats structured logs', () => {
      const logRow = new LogRow(logDataForTest({
        root: {
          message: {
            value: 'hello vscode',
          },
          keys: {
            os: 'fuchsia',
            number: 1,
          },
          printf: null,
        }
      }), false).element;
      const testFields =
        ['000012.35', '123', '456', 'core/foo', 'bar,baz',
          'Info', 'hello vscodeos=fuchsia number=1'];
      let field: keyof typeof testFields;
      for (field in testFields) {
        const logField = logRow.children[field] as HTMLElement;
        logField.innerHTML.should.equal(testFields[field]);
      }
    });

    it('formats printf logs', () => {
      const logRow = new LogRow(logDataForTest({
        root: {
          message: null,
          keys: null,
          printf: {
            format: '%s is #%d',
            args: ['Fuchsia', 1]
          },
        }
      }), false).element;
      const testFields =
        ['000012.35', '123', '456', 'core/foo', 'bar,baz', 'Info', '%s is #%d args=[Fuchsia, 1]'];
      let field: keyof typeof testFields;
      for (field in testFields) {
        const logField = logRow.children[field] as HTMLElement;
        logField.innerHTML.should.equal(testFields[field]);
      }
    });

    it('formats symbolized log', () => {
      const logRow = new LogRow(symbolizedDataForTest({
        root: {
          message: {
            value: 'this is ignored',
          },
          keys: null,
          printf: null,
        }
      }), false).element;
      const testFields =
        ['000000.12', '123', '456', 'core/foo', 'my_tag', 'Info', 'symbolized'];
      let field: keyof typeof testFields;
      for (field in testFields) {
        const logField = logRow.children[field] as HTMLElement;
        logField.innerHTML.should.equal(testFields[field]);
      }
    });
  });

  it('formats logging started events', () => {
    let logRow = new LogRow(ffxEventForTest('LoggingStarted'), false).element;
    let moniker = constant.FFX_MONIKER.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let msg = messageForEvent('LoggingStarted', false);
    logRow.innerHTML.should.equal(
      '<td id="timestamp"></td>' +
      '<td id="pid"></td>' +
      '<td id="tid"></td>' +
      `<td id="moniker">${moniker}</td>` +
      '<td id="tags"></td>' +
      '<td id="severity"></td>' +
      `<td id="message">${msg}</td>`);
    logRow = new LogRow(ffxEventForTest('LoggingStarted'), true).element;
    msg = messageForEvent('LoggingStarted', true);
    logRow.innerHTML.should.equal(
      '<td id="timestamp"></td>' +
      '<td id="pid"></td>' +
      '<td id="tid"></td>' +
      `<td id="moniker">${moniker}</td>` +
      '<td id="tags"></td>' +
      '<td id="severity"></td>' +
      `<td id="message">${msg}</td>`);
  });

  it('formats target disconnected events', () => {
    const logRow = new LogRow(ffxEventForTest('TargetDisconnected'), false).element;
    let moniker = constant.FFX_MONIKER.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let msg = messageForEvent('TargetDisconnected', true);
    logRow.innerHTML.should.equal(
      '<td id="timestamp"></td>' +
      '<td id="pid"></td>' +
      '<td id="tid"></td>' +
      `<td id="moniker">${moniker}</td>` +
      '<td id="tags"></td>' +
      '<td id="severity"></td>' +
      `<td id="message">${msg}</td>`);
  });

  it('formats malformed log', () => {
    const logRow = new LogRow(malformedLogForTest('hello world'), false).element;
    let msg = 'Malformed target log: hello world';
    logRow.innerHTML.should.equal(
      '<td id="timestamp"></td>' +
      '<td id="pid"></td>' +
      '<td id="tid"></td>' +
      '<td id="moniker"></td>' +
      '<td id="tags"></td>' +
      '<td id="severity"></td>' +
      `<td id="message">${msg}</td>`);
  });

});

