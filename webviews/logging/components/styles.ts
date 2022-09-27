// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { css, unsafeCSS, CSSResultGroup } from 'lit';
// @ts-ignore
import vsCodeStyle from '../../../media/vscode.css';
// @ts-ignore
import resetStyle from '../../../media/reset.css';
// @ts-ignore
import codiconStyle from '../../../node_modules/@vscode/codicons/dist/codicon.css';

export const CODICON_CSS = css`${unsafeCSS(codiconStyle)}` as CSSResultGroup;
export const VSCODE_CSS = css`
    ${unsafeCSS(vsCodeStyle)}
    ${unsafeCSS(resetStyle)}
` as CSSResultGroup;
