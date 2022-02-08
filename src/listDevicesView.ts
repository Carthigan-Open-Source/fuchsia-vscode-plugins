// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as vscode from 'vscode';
import { Ffx, FuchsiaDevice } from './ffx';

/**
 * This is a class to hold the device tree property key.
 * For top level items, the device is set to the device name,
 * and the property is empty.
 * For properties, the device is set and the property field is
 * set to the name of the property.
 */
export class DeviceTreeItem {
  public device: FuchsiaDevice;
  public property: string;

  constructor(device: FuchsiaDevice, property: string) {
    this.device = device;
    this.property = property;
  }

  getId(): string {
    return `${this.device.nodeName}@${this.property}`;
  }
}

/**
 * Device list data provider to show a list of target devices with the properties
 * of the device as children.
 */
export class ListDevicesDataProvider implements vscode.TreeDataProvider<DeviceTreeItem> {
  private treeDataChanged: vscode.EventEmitter<DeviceTreeItem | undefined | void> =
    new vscode.EventEmitter<DeviceTreeItem | undefined | void>();
  readonly onDidChangeTreeData: vscode.Event<DeviceTreeItem | undefined | void> =
    this.treeDataChanged.event;

  private data: { [key: string]: FuchsiaDevice };
  private ffxTools: Ffx;

  constructor(ffxTools: Ffx) {
    this.data = {};
    this.ffxTools = ffxTools;

  }

  /**
   * Refreshes the device list.
   */
  public async refresh() {
    try {
      this.data = await this.ffxTools.getTargetList();
      if (!Object.keys(this.data).length) {
        vscode.window.showInformationMessage("No target devices found");
      }
    } catch (errorMessage: any) {
      vscode.window.showErrorMessage(errorMessage);
    }
    this.treeDataChanged.fire();
  }

  /**
   * Gets the child items of the given key. If the key is undefined,
   * the roots of the tree are returned.
   * @param key item key.
   * @returns 
   */
  public getChildren(key?: DeviceTreeItem): DeviceTreeItem[] {
    let items = new Array<DeviceTreeItem>();
    if (!key) {
      for (let key in this.data) {
        items.push(new DeviceTreeItem(this.data[key], ""));
      }
    } else {
      if (key.property === "") {
        // Note: the property names must match the properties on
        // FuchsiaDevice. This is required to ease the testing.
        items.push(new DeviceTreeItem(key.device, "rcsState"));
        items.push(new DeviceTreeItem(key.device, "serial"));
        items.push(new DeviceTreeItem(key.device, "targetType"));
        items.push(new DeviceTreeItem(key.device, "targetState"));
        items.push(new DeviceTreeItem(key.device, "addresses"));
      }
    }
    return items;
  }

  /**
   * Gets the TreeItem for the given key.
   * @param key 
   * @returns 
   */
  public getTreeItem(key: DeviceTreeItem): vscode.TreeItem {

    const device = key.device || undefined;

    // This should never happen, but just in case...
    if (!device) {
      return {
        label: 'N/A',
        collapsibleState: vscode.TreeItemCollapsibleState.None
      };
    }

    // This is a subItem of a device. By setting the contextValue, the menus available
    // for a property item can be controlled.
    if (key.property) {
      return {
        label: `${key.property}: ${key.device[key.property as keyof FuchsiaDevice]}`,
        tooltip: `${key.device[key.property as keyof FuchsiaDevice]}`,
        collapsibleState: vscode.TreeItemCollapsibleState.None,
        id: key.getId(),
        contextValue: "deviceProperty"
      };
    }

    // This is a device. The contextValue is set differently if the device is the default
    // device to allow controlling what menu items are available for this device.
    return {
      label: key.device.isDefault() ? `${key.device.nodeName} (default)` : key.device.nodeName,
      tooltip: new vscode.MarkdownString(`$(zap)${key.device.nodeName}`, true),
      collapsibleState: vscode.TreeItemCollapsibleState.Collapsed,
      id: key.getId(),
      contextValue: key.device.isDefault() ? "defaultDevice" : "device"
    };
  }

  public getParent(item: DeviceTreeItem): vscode.ProviderResult<DeviceTreeItem> {
    return item.property === "" ? null : new DeviceTreeItem(item.device, "");
  }
}