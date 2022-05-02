// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

type Category
  = 'any'
  | 'moniker'
  | 'tag'
  | 'packageName'
  | 'manifest'
  | 'message'
  | 'severity'
  | 'custom';

type Operator
  = 'contains'
  | 'equal'
  | 'greater'
  | 'greaterEq'
  | 'less'
  | 'lessEq';

const severityMap: Record<string, number> = {
  trace: 0,
  debug: 1,
  info: 2,
  warn: 3,
  error: 4,
  fatal: 5,
};

export class Filter {
  // The category that this filter applies to.
  readonly category: Category;

  // The sub category that this filter applies to. This is only used for custom keys.
  readonly subCategory: string | undefined;

  // The operator invoked by this filter.
  readonly operator: Operator;

  // The values that the operator will be applied to.
  // TODO(fxbug.dev/99240): support more values.
  readonly value: string;

  constructor(args: {
    category: Category,
    subCategory: string | undefined,
    operator: Operator,
    value: string,
  }) {
    this.category = args.category;
    this.subCategory = args.subCategory;
    this.operator = args.operator;
    this.value = args.value;
  }

  public accepts(el: Element): boolean {
    // TODO(fxbug.dev/93310): complete filter application.
    const data = el.getAttribute(`data-${this.category}`);
    switch (this.operator) {
      case 'contains':
        if (this.category === 'severity') {
          if (data) {
            return this.acceptsSeverity(data);
          }
          return false;
        } else {
          return data?.includes(this.value) ?? false;
        }
      default:
        return true;
    }
  }

  private acceptsSeverity(query: string): boolean {
    return severityMap[this.value] <= severityMap[query];
  }
};

export function parseFilters(text: string): Filter[] {
  // TODO(fxbug.dev/99240): implement parser, for now a placeholder parser that just recognizes
  // 'contains' operations on monikers and minimum severities.
  let filetrs = [];
  for (const s of text.split(' '))  {
    const lo = s.toLowerCase();
    if (lo.startsWith('moniker:')) {
      filetrs.push(new Filter({
        category: 'moniker',
        subCategory: undefined,
        operator: 'contains',
        value: lo.replace('moniker:', ''),
      }));
    } else if (lo.startsWith('severity:')) {
      filetrs.push(new Filter({
        category: 'severity',
        subCategory: undefined,
        operator: 'contains',
        value: lo.replace('severity:', ''),
      }));
    }
  }
  return filetrs;
}
