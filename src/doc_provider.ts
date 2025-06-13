// Copyright 2025 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as vscode from 'vscode';
import * as path from 'path';

const BUILD_FILE_MATCHER = /(\.\.\/.*):(\d+):(\d+)/g;

/**
 * Provide DocumentLinks for Fuchsia syntax errors that occur in builds that
 * follow the pattern of ../../[path]/[file].[extension]:[line]:[column]
 */
export class FuchsiaDocumentLinkProvider implements vscode.DocumentLinkProvider {
  provideDocumentLinks(
    document: vscode.TextDocument,
    token: vscode.CancellationToken
  ): vscode.ProviderResult<vscode.DocumentLink[]> {

    const links: vscode.DocumentLink[] = [];
    const workspaceFolder = vscode.workspace.workspaceFolders;

    if (!workspaceFolder || workspaceFolder[0].name !== 'fuchsia') {
      return [];
    }

    const workspacePath = workspaceFolder[0].uri.fsPath;
    const text = document.getText();

    // 0=full match, 1=filepath, 2=line, 3=column
    let matches = text.matchAll(BUILD_FILE_MATCHER);

    for (const match of matches) {
      const linkText = match[0];
      const filePath = match[1];
      const line = parseInt(match[2]);
      const column = parseInt(match[3]);

      // Remove `../..` since fx build references out directory
      const fullPath = path.resolve(workspacePath, filePath.substring(4));
      const fileUri = vscode.Uri.file(fullPath);

      // The range in the document to underline link
      const start = document.positionAt(match.index!);
      const end = document.positionAt(match.index! + linkText.length);
      const linkRange = new vscode.Range(start, end);

      // Link format is file:///path/to/file.ts#Lline,column
      const link = new vscode.DocumentLink(
        linkRange,
        fileUri.with({ fragment: `L${line},${column}` })
      );
      link.tooltip = `Go to line ${line}, column ${column} in ${path.basename(filePath)}`;
      links.push(link);
    }
    return links;
  }
}
