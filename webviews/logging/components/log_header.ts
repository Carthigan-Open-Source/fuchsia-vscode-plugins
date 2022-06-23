// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as constant from '../src/constants';

export class LogHeader {
  private tableHeader: Element;

  constructor() {
    this.tableHeader = this.initTableHeader();
    let header: keyof typeof constant.LOGS_HEADERS;
    for (header in constant.LOGS_HEADERS) {
      const headerCell = document.createElement('th');
      headerCell.id = header;
      headerCell.innerText = constant.LOGS_HEADERS[header].name;
      headerCell.style.width = constant.LOGS_HEADERS[header].width;
      this.tableHeader.appendChild(headerCell);

      const headerDiv = document.createElement('div');
      headerDiv.classList.add('column-resize');
      headerCell.appendChild(headerDiv);
      createResizableColumn(header, headerCell, headerDiv);
    }
  }

  /**
   * Returns the core element.
   */
  get element() {
    return this.tableHeader;
  }

  /**
   * Initializes the header element.
   *
   * @return the header element.
   */
  private initTableHeader(): HTMLTableRowElement {
    const tableHeader = document.createElement('tr');
    tableHeader.id = 'logs-table-header';
    return tableHeader;
  }
}

/**
 * Creates resizable element in header to determine column size.
 * @param header identify which header is active.
 * @param cell header cell of the column.
 * @param resizer element in the header cell that handles the resizing.
 */
function createResizableColumn(
  header: keyof typeof constant.LOGS_HEADERS, cell: HTMLElement, resizer: HTMLElement) {
  let w = 0;
  let x = 0;

  const mouseDoubleClickHandler = function () {
    cell.style.width = constant.LOGS_HEADERS[header].width + 'px';
  };

  const mouseDownHandler = function (e: MouseEvent) {
    x = e.clientX;
    w = cell.clientWidth;

    document.addEventListener('mousemove', mouseMoveHandler);
    document.addEventListener('mouseup', mouseUpHandler);

    resizer.classList.add('resizing');
  };

  const mouseMoveHandler = function (e: MouseEvent) {
    const dx = e.clientX - x;
    if ((w + dx) > constant.COL_MINWIDTH) {
      cell.style.width = `${w + dx}px`;
    }
  };

  const mouseUpHandler = function () {
    resizer.classList.remove('resizing');
    document.removeEventListener('mousemove', mouseMoveHandler);
    document.removeEventListener('mouseup', mouseUpHandler);
  };

  resizer.addEventListener('mousedown', mouseDownHandler);
  resizer.addEventListener('dblclick', mouseDoubleClickHandler);
}

