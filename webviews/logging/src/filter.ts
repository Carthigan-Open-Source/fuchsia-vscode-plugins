// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// @ts-ignore: auto-generated. Run `npm run webpack` or `npm run test`.
import * as parser from '../parsing/filters_parser.gen.js';

// NOTE: this type must match the definitions in the PEG.js parser.
export type Category
  = 'any'
  | 'moniker'
  | 'tag'
  | 'package-name'
  | 'manifest'
  | 'message'
  | 'severity'
  | 'custom';

// NOTE: this type must match the definitions in the PEG.js parser.
export type Operator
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

export class FilterExpression {
  readonly groups: Filter[][];
  constructor(groups: Filter[][]) {
    this.groups = groups;
  }

  /**
   * Evaluates the filter groups of this expression.
   * This will be true iff there exists a filter `j` in `groups[i][j]` that evaluates to true
   * for all `i`.
   *
   * @param el the element to which the filter will be applied
   * @returns true if the set of filters accepts the given element properties
   */
  public accepts(el: Element): boolean {
    return this.groups.every((filters) => filters.some((filter) => filter.accepts(el)));
  }

  /**
   *
   * @returns true if there's no filters to be applied.
   */
  public isEmpty(): boolean {
    return this.groups.length === 0;
  }
}

export class Filter {
  // The category that this filter applies to.
  readonly category: Category;

  // The sub category that this filter applies to. This is only used for custom keys.
  readonly subCategory: string | undefined;

  // The operator invoked by this filter.
  readonly operator: Operator;

  // The values that the operator will be applied to.
  // TODO(fxbug.dev/99240): support more values.
  readonly values: boolean[] | number[] | string[];

  // Whether the result of this filter should be negated or not.
  readonly not: boolean;

  constructor(args: {
    category: Category,
    subCategory: string | undefined,
    operator: Operator,
    values: boolean[] | number[] | string[];
    not: boolean,
  }) {
    this.category = args.category;
    this.subCategory = args.subCategory;
    this.operator = args.operator;
    this.values = args.values;
    this.not = args.not;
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
          return this.values.some((value) => data?.includes(value as string) ?? false);
        }
      default:
        return true;
    }
  }

  private acceptsSeverity(query: string): boolean {
    return this.values.length === 0
        || this.values.some((value) => severityMap[value as string] <= severityMap[query]);
  }
};


// NOTE: this must match the response returned by the PEG.js parser.
interface ParsedFilter {
  category: string,
  subCategory: string | undefined,
  operator: string,
  values: boolean[] | number[] | string[],
  not: boolean,
}

export function parseFilter(text: string): FilterExpression {
  try {
    const groups = parser.parse(text) as ParsedFilter[][];
    return new FilterExpression(groups.map((group) => {
      return group.map((parsedFilter) => {
        return new Filter({
          category: parsedFilter.category.toLowerCase() as Category,
          subCategory: parsedFilter.subCategory,
          operator: parsedFilter.operator as Operator,
          values: parsedFilter.values,
          not: parsedFilter.not,
        });
      });
    }));
  } catch (e) {
    // TODO(fxbug.dev/99439): handle errors.
    // import * as pegjs from '@types/pegjs';
    // const error = e as pegjs.parser.SyntaxError;
    console.log(`Error parsing filter "${text}": ${e}`);
    return new FilterExpression([]);
  }
}
