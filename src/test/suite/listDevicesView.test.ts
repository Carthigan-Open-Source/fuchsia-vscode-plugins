// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
import * as assert from 'assert';

// You can import and use all API from the 'vscode' module
// as well as import your extension to test it
import * as vscode from 'vscode';

import { ListDevicesDataProvider } from "../../listDevicesView";
import { FfxDef } from '../../ffx';

function getKeysFromModel(parentKey: string, tree: ListDevicesDataProvider,
  parentModelKey: number) : Set<string> {
  let output = new Set<string>([]);
  let childrenKey = tree.getChildren(parentModelKey);
  for (let childModelKey of childrenKey) {
    const nodeLabel = tree.getTreeItem(childModelKey).label;
    if(!nodeLabel || typeof nodeLabel === 'string') {
      continue;
    }
    let childKey = parentKey + "." + nodeLabel.label;

    output.add(childKey);
    const keys = getKeysFromModel(childKey, tree, childModelKey);
    for (const key of keys) {
      output.add(key);
    }
  }
  return output;
}

export function getKeysFromArray(parentKey: string, parentNode: any) : Set<string> {
  let output = new Set<string>([]);
  for (let child of parentNode) {
    let childKey = parentKey + "." + child.name;
    output.add(childKey);
    const keys = getKeysFromArray(childKey, child.children);
    for (const key of keys) {
      output.add(key);
    }
  }
  return output;
}

function verifyNodeParents(tree: ListDevicesDataProvider, parentKey: number) : boolean {
  let childrenKey = tree.getChildren(parentKey);
  for (let childKey of childrenKey) {
    const refParentKey = tree.getParent(childKey);
    if (parentKey !== refParentKey) {
      return false;
    }
    if(!verifyNodeParents(tree, childKey)){
      return false;
    }
  }
  return true;
}

export class FfxToolsMock implements FfxDef{
  public output(args: string[]): string {
    return '';
  }
  public spawn(args: string[]): undefined {
    return undefined;
  }
  public getTargetList() : any {
    const str = '[{"nodename":"nodeA","rcs_state":"N","serial":"<unknown>",'+
    '"target_type":"Unknown","target_state":"Product","addresses":["127.0.0.1"]},' +
    '{"nodename":"<unknown>","rcs_state":"N","serial":"<unknown>","target_type":"Unknown",'+
    '"target_state":"Product","addresses":["10.0.0.15"]}]';
    return JSON.parse(str);
  }
}

function setupModel() : ListDevicesDataProvider{
  let log = vscode.window.createOutputChannel("Fuchsia_log");
  let ffxTools = new FfxToolsMock();
  let model = new ListDevicesDataProvider(ffxTools);
  model.refresh();
  return model;
}

suite('List devices tests', () => {
  vscode.window.showInformationMessage('Start all tests.');

  // This test doesn't care about data order of the same depth level e.g. {nodeA, nodeB}.
  // Note: This test assumes that each node string-key is unique. Use a map instead of a set to
  // remove this limitation.
  test('Verify model expansion & data', async () => {
    let model = setupModel();

    let data = [
      {name:'nodeA', children:[
        {name:'serial: <unknown>', children:[]},
        {name:'type: Unknown', children:[]},
        {name:'state: Product', children:[]},
        {name:'address: 127.0.0.1', children:[]},
        {name:'rcs: N', children:[]}
      ]},
      {name:'<unknown>', children:[
        {name:'serial: <unknown>', children:[]},
        {name:'type: Unknown', children:[]},
        {name:'state: Product', children:[]},
        {name:'address: 10.0.0.15', children:[]},
        {name:'rcs: N', children:[]}
      ]}
    ];

    let keySet1 = getKeysFromArray('', data);
    let keySet2 = getKeysFromModel('', model, 0);
    let keySet3 = new Set([...keySet1, ...keySet2]);

    const keySet1Str = 'keySet1Str = {\n' + [...keySet1].join(',') + '\n}';
    const keySet2Str = 'keySet2Str = {\n' + [...keySet2].join(',') + '\n}';

    assert.strictEqual(keySet1.size, 12);
    assert.strictEqual(keySet2.size, 12, `\nlen(keySet2) != 12 \n\n ${keySet2Str}`);
    assert.strictEqual(keySet3.size, 12, `\n${keySet1Str} \n\n ${keySet2Str}`);
  });
  test('Verify model parent/children', () => {
    let model = setupModel();
    assert.strictEqual(verifyNodeParents(model, 0), true);
  });
});