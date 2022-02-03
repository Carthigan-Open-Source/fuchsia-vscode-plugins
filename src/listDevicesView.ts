// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as vscode from 'vscode';
import { FfxDef } from './ffx';

const range = (start : number, count : number) => Array.from({length: count}, (v, k) => k + start);

export class ListDevicesDataProvider implements vscode.TreeDataProvider<number> {
  private _onDidChangeTreeData: vscode.EventEmitter<number | undefined | void> =
    new vscode.EventEmitter<number | undefined | void>();
  readonly onDidChangeTreeData: vscode.Event<number | undefined | void> =
    this._onDidChangeTreeData.event;
  
  data = new Map<number, {name: string, childIdx: number, childCount: number, parent:number}>();
  ffxTools : FfxDef;
  constructor(ffxTools : FfxDef) {
    this.data.set(0, {name: '', childIdx: 1, childCount:0, parent: 0});
    this.ffxTools = ffxTools;
  }

  _getTreeItem(idx: number): vscode.TreeItem {
    const node = this.data.get(idx);
    const tooltip = new vscode.MarkdownString(`$(zap) Tooltip for "${node?.name}"`, true);
    if (!node) {
      return {
        label: <any>{ label: 'N/A', highlights: void 0 },
        tooltip,
        collapsibleState: vscode.TreeItemCollapsibleState.None
      };
    }
    return {
      label: <any>{ label: node.name, highlights: void 0 },
      tooltip,
      collapsibleState: node && node.childCount ? vscode.TreeItemCollapsibleState.Collapsed :
        vscode.TreeItemCollapsibleState.None
    };
  }
  public refresh(): void {
    this.data.clear;

    const jsonData = this.ffxTools.getTargetList();
    if (!jsonData) {
      this.data.set(0, {name: '', childIdx: 1, childCount:0, parent: 0});
      return;
    }

    this.data.set(0, {name: '', childIdx: 1, childCount:jsonData.length, parent: 0});
    // The indexing places siblings consecutively.
    for (let i=0; i < jsonData.length; i++) {
      const idx = jsonData.length + 5 * i;
      const item = jsonData[i];
      this.data.set(i + 1, {childIdx: idx + 1, childCount:5, parent: 0, name: item.nodename});
      this.data.set(idx + 1, {childIdx: 0, childCount:0, parent: i + 1,
        name: `serial: ${item?.serial}`});
      this.data.set(idx + 2, {childIdx: 0, childCount:0, parent: i + 1,
        name: `type: ${item?.target_type}`});
      this.data.set(idx + 3, {childIdx: 0, childCount:0, parent: i + 1,
        name: `state: ${item?.target_state}`});
      this.data.set(idx + 4, {childIdx: 0, childCount:0, parent: i + 1,
        name: `address: ${item?.addresses}`});
      this.data.set(idx + 5, {childIdx: 0, childCount:0, parent: i + 1,
        name: `rcs: ${item?.rcs_state}`});
    }

    this._onDidChangeTreeData.fire();
  }
  public getChildren(i: number): number[] {
    const idx = i ? i : 0;
    const node = this.data.get(idx);
    return node ? range(node.childIdx, node.childCount) : [];
  }
  public getTreeItem(i: number): vscode.TreeItem {
    const idx = i ? i : 0;
    const treeItem = this._getTreeItem(idx);
    treeItem.id = idx.toString();
    return treeItem;
  }
  public getParent(i: number): number {
    const node = this.data.get(i ? i : 0);
    return node ? node.parent : 0;
  }
}