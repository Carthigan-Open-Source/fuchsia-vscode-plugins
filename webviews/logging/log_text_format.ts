// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { LogData, LogPayload } from "./log_data";
import * as constant from './constants';


export function formatLogText(logData: LogData) : string {
  const metadata = logData.metadata;
  const ts = formatMonotonic(metadata.timestamp);
  const severity = metadata.severity.toUpperCase();
  const pid = metadata.pid ?? '';
  const tid = metadata.tid ?? '';
  const tags = (metadata.tags ?? []).join(',');
  const moniker = logData.moniker;
  const msg = formatLogPayload(logData['payload']!);
  return `[${ts}][${pid}][${tid}][${moniker}][${tags}][${severity}] ${msg}`;
}

function formatMonotonic(ts: number) : string {
  const seconds = ts / constant.NANOS_IN_SECOND;
  return seconds.toFixed(2).padStart(9, '0');
}

function formatLogPayload(logPayload: LogPayload) {
  let result = '';
  const root = logPayload.root;
  if (root.message) {
    result += root.message.value;
  }
  if (root.keys) {
    result += Object.entries(root.keys).map(([k, v]) => `${k}=${v}`).join(' ');
  }
  if (root.printf) {
    const args = root.printf.args.join(', ');
    result += `${root.printf.format} args=[${args}]`;
  }
  return result;
}
