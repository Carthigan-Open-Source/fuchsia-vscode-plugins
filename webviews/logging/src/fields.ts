// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
import * as constant from './constants';

export type LogField = 'timestamp' | 'pid' | 'tid' | 'moniker' | 'tags' | 'severity' | 'message';

export type HeaderWidthChangeHandler =
  (header: LogField, width: string) => void;

export type LogFieldData = {
  displayName: string,
  width: string
};

export type LogColumnFormatter =
  (fieldName: string, text: string) => HTMLElement | string;

export type LogViewOptions = {
  columnFormatter: LogColumnFormatter,
  showControls: boolean
};

export type LogHeadersData = Record<LogField, LogFieldData>;

/**
 * Creates a deep copy of the LOGS_HEADERS constant
 * @return deep copy of LOGS_HEADERS
 */
export function copyHeaderConst(): LogHeadersData {
  let copy: LogHeadersData;
  let field: LogField;

  copy = { ...constant.LOGS_HEADERS };
  for (field in constant.LOGS_HEADERS) {
    copy[field] = { ...constant.LOGS_HEADERS[field] };
  }
  return copy;
}
