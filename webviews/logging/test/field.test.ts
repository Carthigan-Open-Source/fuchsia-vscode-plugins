// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as assert from 'assert';
import * as constant from '../src/constants';
import { copyHeaderConst } from '../src/fields';
import { describe, it } from 'mocha';

describe('copyHeaderConst', () => {
  it('makes a deep copy of the constant', () => {
    let test = copyHeaderConst();
    assert.deepStrictEqual(test, constant.LOGS_HEADERS);
  });

  it('will not change values in original reference', () => {
    let test = copyHeaderConst();
    test['message'].displayName = 'Not-Message';
    assert.deepStrictEqual(constant.LOGS_HEADERS['message'].displayName, 'Message');
    assert.deepStrictEqual(test['message'].displayName, 'Not-Message');
    assert.notDeepStrictEqual(test, constant.LOGS_HEADERS);
  });
});
