// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import {ChildPart, html, LitElement} from 'lit';
import {Directive, directive} from 'lit/directive.js';
import {customElement, property, state} from 'lit/decorators.js';
import {LogColumnFormatter, LogHeadersData} from '../src/fields';
import {LogRowData} from '../src/log_data';

class AttributeSetter extends Directive {
  update(part: ChildPart, [attributes]: [any]) {
    const domElement = (part.parentNode as Element);
    for (const attr in attributes) {
      const value = attributes[attr];
      domElement.setAttribute(`data-${attr}`, value);
    }
    return this.render(attributes);
  }

  render(_attributes: any) {
    return '';
  }
}
@customElement('log-view-row')
export class LogRow extends LitElement {
  @property({attribute: true, type: Object})
  public log: LogRowData | undefined = undefined;

  @state()
  private fields!: Record<string, any>;
  private dataAttributes!: Record<string, any>;

  constructor(
    log: LogRowData,
    private headerFields: LogHeadersData,
    private columnFormatter: LogColumnFormatter) {
    super();
    this.log = log;
    this.formatRow(this.log);
  }

  createRenderRoot() {
    return this;
  }

  render() {
    const attributeSetter = directive(AttributeSetter);
    return html`
      <div class="log-entry">
        ${attributeSetter(this.dataAttributes)}
        ${Object.keys(this.headerFields).map(this.htmlForFieldKey.bind(this))}
      </div>`;
  }

  private htmlForFieldKey(fieldKey: string) {
    const content = this.fields[fieldKey] ?? '';
    return html`
      <div
        id="${fieldKey}"
        title="${fieldKey === 'message' ? '' : content}"
        class="log-list-cell${fieldKey === 'message' ? ' msg-cell' : ''}"
      >
        ${this.columnFormatter(fieldKey, content)}
      </div>`;
  }

  /**
   * Formats row for Target Log and Symbolized Logs.
   */
  private formatRow(log: LogRowData) {
    let fields = {} as Record<string, any>;
    this.dataAttributes = createAttributes(log);

    let header: string;
    for (header in this.headerFields) {
      let field = header.toLowerCase();
      fields[field] = log.fields.find((field) => field.key === header)?.text || '';
    }
    this.fields = fields;
  }
}

/**
 * Creates a map with the attributes to be placed in `data-*` for each log element.
 * @param data the log data associated with the log element
 * @returns a map of attribute key name to its value.
 */
function createAttributes(data: LogRowData): Record<string, any> {
  let attrs: Record<string, any> = {};
  data.fields
    .forEach((field) => {
      field.dataFields?.forEach((dataField) => {
        attrs[dataField.key] = dataField.value;
      });

    });
  return attrs;
}
