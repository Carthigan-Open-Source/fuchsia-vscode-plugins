// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { describe, it } from 'mocha';
import { LogData, LogPayload } from '../src/log_data';
import { formatFfxEvent, formatLogText } from '../src/format_log_text';

/**
 * Creates a fake log data to be used in tests.
 *
 * @param payload payload to use for the fake log data.
 * @returns a log data to use for testing.
 */
function logDataForTest(payload: LogPayload): LogData {
  return {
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
  };
}

describe('LogData formatting', () => {
  describe('#formatLogText', () => {
    it('formats regular logs', () => {
      const text = formatLogText(logDataForTest({
        root: {
          message: {
            value: 'hello vscode',
          },
          keys: null,
          printf: null,
        }
      }), undefined);
      text.should.equal('[000012.35][123][456][core/foo][bar,baz][INFO] hello vscode');
    });

    it('formats structured logs', () => {
      const text = formatLogText(logDataForTest({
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
      }), undefined);
      text.should.equal(
        '[000012.35][123][456][core/foo][bar,baz][INFO] hello vscodeos=fuchsia number=1');
    });

    it('formats printf logs', () => {
      const text = formatLogText(logDataForTest({
        root: {
          message: null,
          keys: null,
          printf: {
            format: '%s is #%d',
            args: [ 'Fuchsia', 1 ]
          },
        }
      }), undefined);
      text.should.equal(
        '[000012.35][123][456][core/foo][bar,baz][INFO] %s is #%d args=[Fuchsia, 1]');
    });

    it('formats symbolized logs', () => {
      const text = formatLogText(logDataForTest({
        root: {
          message: {
            value: 'this is ignored',
          },
          keys: null,
          printf: null,
        }
      }), 'symbolized');
      text.should.equal('[000012.35][123][456][core/foo][bar,baz][INFO] symbolized');
    });
  });

  describe('#formatFfxEvent', () => {
    const timestamp = 1647556300901202397;

    it('formats logging started events', () => {
      let text = formatFfxEvent('LoggingStarted', timestamp, false);
      text.should.equal('[2022-03-17 22:31:40.901][<ffx>] Logger started.');

      text = formatFfxEvent('LoggingStarted', timestamp, true);
      text.should.equal(
        '[2022-03-17 22:31:40.901][<ffx>] Logger started. Logs before this may have been dropped '
        + 'if they were not cached on the target. There may be a brief delay while we catch up...');
    });

    it('formats target disconnected events', () => {
      const text = formatFfxEvent('TargetDisconnected', timestamp, false);
      text.should.equal(
        '[2022-03-17 22:31:40.901][<ffx>] Logger lost connection to target. Retrying...');
    });
  });
});
