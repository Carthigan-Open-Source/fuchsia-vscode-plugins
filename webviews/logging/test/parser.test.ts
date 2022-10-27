// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import chai from 'chai'; // not esm
import { AndExpression, Category, Filter, NotExpression, Operator, OrExpression, parseFilter } from '../src/filter';

before(() => {
  chai.should();
});

describe('Parser', function () {
  describe('single item', () => {
    it('supports common metadata fields', () => {
      const toTest = {
        'any': 'foo',
        'manifest': 'foo.cm',
        'moniker': 'core/foo',
        'message': 'hello',
        'package-name': 'my-package',
        'tag': 'bar',
      };
      const ops = {
        'equal': '=',
        'contains': ':'
      };
      for (const [category, value] of Object.entries(toTest)) {
        for (const [op, opSym] of Object.entries(ops)) {
          let filters = parseFilter(`${category}${opSym}${value}`);
          filters.should.deep.equal({
            ok: true,
            value: new Filter({
              category: category as Category,
              subCategory: undefined,
              operator: op as Operator,
              values: [value],
            }),
          });


          filters = parseFilter(`${category}${opSym}/${value.replace('/', '\\/')}/`);
          filters.should.deep.equal({
            ok: true,
            value: new Filter({
              category: category as Category,
              subCategory: undefined,
              operator: op as Operator,
              values: [new RegExp(value)],
            }),
          });
        }
      }
    });

    it('support pid and tid', () => {
      const ops = {
        'equal': '=',
        'contains': ':'
      };

      const toTest = {
        'pid': 1234,
        'tid': 5678,
      };
      for (const [category, value] of Object.entries(toTest)) {
        for (const [op, opSym] of Object.entries(ops)) {
          const filters = parseFilter(`${category}${opSym}${value}`);
          filters.should.deep.equal({
            ok: true,
            value: new Filter({
              category: category as Category,
              subCategory: undefined,
              operator: op as Operator,
              values: [value],
            })
          });
        }
      }
    });

    it('supports custom keys', () => {
      const ops = {
        'equal': ['=', true],
        'contains': [':', 'foo'],
        'greaterEq': ['>=', 3],
        'lessEq': ['<=', 5],
        'greater': ['>', 3],
        'less': ['<', 5],
      };
      for (const [op, [opSym, value]] of Object.entries(ops)) {
        const filters = parseFilter(`some_key${opSym}${value}`);
        filters.should.deep.equal({
          ok: true,
          value: new Filter({
            category: 'custom',
            subCategory: 'some_key',
            operator: op as Operator,
            values: [value] as (string[] | number[] | boolean[]),
          })
        });
      }
    });

    it('supports severity levels and only valid severities', () => {
      const severities = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'];
      const ops = {
        'equal': '=',
        'contains': ':',
        'greaterEq': '>=',
        'lessEq': '<=',
        'greater': '>',
        'less': '<',
      };
      for (const severity of severities) {
        for (const [op, opSym] of Object.entries(ops)) {
          const filters = parseFilter(`severity${opSym}${severity}`);
          filters.should.deep.equal({
            ok: true,
            value: new Filter({
              category: 'severity',
              subCategory: undefined,
              operator: op as Operator,
              values: [severity],
            })
          });
        }
      }
      // An invalid severity is treated as a custom key.
      parseFilter('severity:foo').should.deep.equal({
        ok: true,
        value: new Filter({
          category: 'custom',
          subCategory: 'severity',
          operator: 'contains',
          values: ['foo'],
        })
      });
    });

    it('supports warning as an alias of warn', () => {
      parseFilter('severity:warning').should.deep.equal({
        ok: true,
        value: new Filter({
          category: 'severity',
          subCategory: undefined,
          operator: 'contains',
          values: ['warn'],
        })
      });
    });

    it('supports negations', () => {
      const ops = ['!', 'not '];
      for (const op of ops) {
        const filters = parseFilter(`${op}severity:info`);
        filters.should.deep.equal({
          ok: true,
          value: new NotExpression(new Filter({
            category: 'severity',
            subCategory: undefined,
            operator: 'contains',
            values: ['info'],
          }))
        });
      }
    });

    it('supports spaces and reserved chars inside quotes', () => {
      const filters = parseFilter('message:"this is:some message"');
      filters.should.deep.equal({
        ok: true,
        value:
          new Filter({
            category: 'message',
            subCategory: undefined,
            operator: 'contains',
            values: ['this is:some message'],
          })
      });
    });

    it('support multiple possible values', () => {
      parseFilter('tag=foo|"bar baz"|quux').should.deep.equal({
        ok: true,
        value: new Filter({
          category: 'tag',
          subCategory: undefined,
          operator: 'equal',
          values: ['foo', 'bar baz', 'quux'],
        })
      });

      parseFilter('foo=3|4').should.deep.equal({
        ok: true,
        value: new Filter({
          category: 'custom',
          subCategory: 'foo',
          operator: 'equal',
          values: [3, 4],
        })
      });

      parseFilter('severity=info|debug').should.deep.equal({
        ok: true,
        value: new Filter({
          category: 'severity',
          subCategory: undefined,
          operator: 'equal',
          values: ['info', 'debug'],
        })
      });
    });

    it('is case insensitive for reserved keywords', () => {
      parseFilter('SeveriTy:info').should.deep.equal({
        ok: true,
        value: new Filter({
          category: 'severity',
          subCategory: undefined,
          operator: 'contains',
          values: ['info'],
        })
      });
    });

    it('is case senstive for custom keys', () => {
      parseFilter('SOME_key=true').should.deep.equal({
        ok: true,
        value: new Filter({
          category: 'custom',
          subCategory: 'SOME_key',
          operator: 'equal',
          values: [true],
        })
      });
    });
  });

  it('accepts ORed items', () => {
    parseFilter('moniker:foo OR !severity<info').should.deep.equal(
      {
        ok: true,
        value:
          new OrExpression([
            new Filter({
              category: 'moniker',
              subCategory: undefined,
              operator: 'contains',
              values: ['foo'],
            }),
            new NotExpression(new Filter({
              category: 'severity',
              subCategory: undefined,
              operator: 'less',
              values: ['info'],
            })),
          ])
      });

    parseFilter('(moniker:foo | !tag:bar Or severity=info)').should.deep.equal(
      {
        ok: true,
        value:
          new OrExpression([
            new Filter({
              category: 'moniker',
              subCategory: undefined,
              operator: 'contains',
              values: ['foo'],
            }),
            new NotExpression(new Filter({
              category: 'tag',
              subCategory: undefined,
              operator: 'contains',
              values: ['bar'],
            })),
            new Filter({
              category: 'severity',
              subCategory: undefined,
              operator: 'equal',
              values: ['info'],
            })
          ])
      });
  });

  it('accepts multiple ANDed expressions', () => {
    parseFilter('(moniker:foo or !tag:bar|"baz quux") severity:info & tag:foo and message=bar')
      .should.deep.equal({
        ok: true,
        value: new AndExpression(
          [
            new OrExpression([
              new Filter({
                category: 'moniker',
                subCategory: undefined,
                operator: 'contains',
                values: ['foo'],
              }),
              new NotExpression(new Filter({
                category: 'tag',
                subCategory: undefined,
                operator: 'contains',
                values: ['bar', 'baz quux'],
              })),
            ]),
            new Filter({
              category: 'severity',
              subCategory: undefined,
              operator: 'contains',
              values: ['info'],
            }),
            new Filter({
              category: 'tag',
              subCategory: undefined,
              operator: 'contains',
              values: ['foo'],
            }),
            new Filter({
              category: 'message',
              subCategory: undefined,
              operator: 'equal',
              values: ['bar'],
            }),
          ]
        )
      });
  });

  describe('raw strings parser', () => {
    it('can be used as "any" filters', () => {
      parseFilter('foo').should.deep.equal({
        ok: true,
        value: new Filter({
          category: 'any',
          subCategory: undefined,
          operator: 'contains',
          values: ['foo'],
        })
      });
    });

    it('handles escaped chars', () => {
      parseFilter('foo"').ok.should.be.false;
      parseFilter('foo\\"').should.deep.equal({
        ok: true,
        value: new Filter({
          category: 'any',
          subCategory: undefined,
          operator: 'contains',
          values: ['foo"'],
        })
      });

      parseFilter('"foo""').ok.should.be.false;
      parseFilter('"foo\\""').should.deep.equal({
        ok: true,
        value: new Filter({
          category: 'any',
          subCategory: undefined,
          operator: 'contains',
          values: ['foo"'],
        })
      });
    });

    it('accepts multiple raw strings form a conjunction', () => {
      parseFilter('foo bar').should.deep.equal({
        ok: true,
        value: new AndExpression([
          new Filter({
            category: 'any',
            subCategory: undefined,
            operator: 'contains',
            values: ['foo'],
          }),
          new Filter({
            category: 'any',
            subCategory: undefined,
            operator: 'contains',
            values: ['bar'],
          })
        ])
      });
    });

    it('accepts multiple strings inside quotes is a single string', () => {
      parseFilter('"foo bar"').should.deep.equal({
        ok: true,
        value: new Filter({
          category: 'any',
          subCategory: undefined,
          operator: 'contains',
          values: ['foo bar'],
        })
      });
    });

    it('parses not before the string', () => {
      parseFilter('NOT foo').should.deep.equal({
        ok: true,
        value: new NotExpression(
          new Filter({
            category: 'any',
            subCategory: undefined,
            operator: 'contains',
            values: ['foo'],
          })
        )
      });
      parseFilter('!"foo bar"').should.deep.equal({
        ok: true,
        value: new NotExpression(
          new Filter({
            category: 'any',
            subCategory: undefined,
            operator: 'contains',
            values: ['foo bar'],
          })
        )
      });
    });

    it('can be mixed with other filters', () => {
      parseFilter('moniker:core/bar cool').should.deep.equal({
        ok: true,
        value: new AndExpression([
          new Filter({
            category: 'moniker',
            subCategory: undefined,
            operator: 'contains',
            values: ['core/bar'],
          }),
          new Filter({
            category: 'any',
            subCategory: undefined,
            operator: 'contains',
            values: ['cool'],
          })
        ]),
      });
    });
  });

  describe('raw regexes parser', () => {
    it('accepts raw regexes as input', () => {
      parseFilter('/foo\\/bar/').should.deep.equal({
        ok: true,
        value: new Filter({
          category: 'any',
          subCategory: undefined,
          operator: 'contains',
          values: [new RegExp('foo/bar')],
        })
      });
    });
  });

  describe('parse logical expressions', () => {
    it('supports nesting arbitrary expressions', () => {
      parseFilter('(moniker:foo or moniker:bar) severity:info (tag:foo or !(foo=bar and !k<2))')
        .should.deep.equal({
          ok: true,
          value: new AndExpression([
            new OrExpression([
              new Filter({
                category: 'moniker',
                subCategory: undefined,
                operator: 'contains',
                values: ['foo']
              }),
              new Filter({
                category: 'moniker',
                subCategory: undefined,
                operator: 'contains',
                values: ['bar']
              })
            ]),
            new Filter({
              category: 'severity',
              subCategory: undefined,
              operator: 'contains',
              values: ['info']
            }),
            new OrExpression([
              new Filter({
                category: 'tag',
                subCategory: undefined,
                operator: 'contains',
                values: ['foo']
              }),
              new NotExpression(new AndExpression([
                new Filter({
                  category: 'custom',
                  subCategory: 'foo',
                  operator: 'equal',
                  values: ['bar']
                }),
                new NotExpression(new Filter({
                  category: 'custom',
                  subCategory: 'k',
                  operator: 'less',
                  values: [2]
                }))
              ])),
            ])
          ])
        });

      parseFilter('!(((moniker:foo or severity:info) & tag:bar) or package-name:baz) message:crash')
        .should.deep.equal({
          ok: true,
          value: new AndExpression([
            new NotExpression(
              new OrExpression([
                new AndExpression([
                  new OrExpression([
                    new Filter({
                      category: 'moniker',
                      subCategory: undefined,
                      operator: 'contains',
                      values: ['foo']
                    }),
                    new Filter({
                      category: 'severity',
                      subCategory: undefined,
                      operator: 'contains',
                      values: ['info']
                    }),
                  ]),
                  new Filter({
                    category: 'tag',
                    subCategory: undefined,
                    operator: 'contains',
                    values: ['bar']
                  })
                ]),
                new Filter({
                  category: 'package-name',
                  subCategory: undefined,
                  operator: 'contains',
                  values: ['baz']
                }),
              ]),
            ),
            new Filter({
              category: 'message',
              subCategory: undefined,
              operator: 'contains',
              values: ['crash']
            })
          ]),
        });
    });

    it('makes conjunction take precedence over disjunction', () => {
      parseFilter('severity:info and moniker:bar or moniker:baz').should.deep.equal({
        ok: true,
        value: new OrExpression([
          new AndExpression([
            new Filter({
              category: 'severity',
              subCategory: undefined,
              operator: 'contains',
              values: ['info']
            }),
            new Filter({
              category: 'moniker',
              subCategory: undefined,
              operator: 'contains',
              values: ['bar']
            })
          ]),
          new Filter({
            category: 'moniker',
            subCategory: undefined,
            operator: 'contains',
            values: ['baz']
          })
        ]),
      });
    });

    it('makes not take precedence over and', () => {
      parseFilter('not severity:info and moniker:bar or not moniker:baz').should.deep.equal({
        ok: true,
        value: new OrExpression([
          new AndExpression([
            new NotExpression(new Filter({
              category: 'severity',
              subCategory: undefined,
              operator: 'contains',
              values: ['info']
            })),
            new Filter({
              category: 'moniker',
              subCategory: undefined,
              operator: 'contains',
              values: ['bar']
            })
          ]),
          new NotExpression(new Filter({
            category: 'moniker',
            subCategory: undefined,
            operator: 'contains',
            values: ['baz']
          }))
        ]),
      });
    });
  });
});
