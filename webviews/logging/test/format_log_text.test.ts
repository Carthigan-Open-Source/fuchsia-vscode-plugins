// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { describe, it } from 'mocha';
import { LogData, LogPayload } from '../log_data';
import { formatLogText } from '../log_text_format';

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
      }));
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
      }));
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
      }));
      text.should.equal(
        '[000012.35][123][456][core/foo][bar,baz][INFO] %s is #%d args=[Fuchsia, 1]');
    });
  });
});
