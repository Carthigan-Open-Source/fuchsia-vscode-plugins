// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { css, CSSResultGroup, LitElement, unsafeCSS } from 'lit';
import { customElement } from 'lit/decorators.js';
// @ts-ignore
import vsCodeStyle from '../../../media/vscode.css';
// @ts-ignore
import resetStyle from '../../../media/reset.css';
// @ts-ignore
import codiconStyle from '../../../node_modules/@vscode/codicons/dist/codicon.css';

@customElement('base-element')
export class BaseElement extends LitElement {
  static styles = css`
    ${unsafeCSS(vsCodeStyle)}
    ${unsafeCSS(resetStyle)}
    ${unsafeCSS(codiconStyle)}
  ` as CSSResultGroup;
}
