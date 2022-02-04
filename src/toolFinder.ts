// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as vscode from 'vscode';

const CONFIG_ROOT_NAME = "fuchsia";

namespace _ {
  export function getSdkPath(): string | undefined {
    var path = require('path');
    const sdkPath = vscode.workspace.getConfiguration(CONFIG_ROOT_NAME).get('sdkPath') as string;

    if(path.isAbsolute(sdkPath)) {
      return sdkPath;
    } else {
      const workspacePath = vscode.workspace.workspaceFolders?.map(folder => folder.uri.path)[0];
      if (workspacePath === undefined) {
        return undefined;
      }
      return path.join(workspacePath, sdkPath) as string;
    }
  }
}

export function getToolPath(toolName: string): string | undefined {
  const sdkPath = _.getSdkPath();
  if (sdkPath === undefined) {
    return undefined;
  }
  var path = require('path');
  // TODO(fxbug.dev/92711): Support arm64 host tools.
  return path.join(sdkPath, 'tools', 'x64', toolName) as string;
}