const binaryOperators = [
  '||',
  '&&',
  choice('==', '!='),
  choice('<', '<=', '>', '>='),
  choice('+', '-'),
  '*',
];
const unary = binaryOperators.length + 1;
const member = unary + 1;

module.exports = grammar({
  name: 'dunlin',

  word: $ => $.identifier,
  extras: $ => [$.line_comment, $.block_comment, /[\t-\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/],
  supertypes: $ => [$._declaration, $._expression],

  // A brace after a name may start a record, the first branch of an if, or match arms.
  conflicts: $ => [[$._expression, $.record_expression]],

  rules: {
    source_file: $ => repeat($._declaration),
    _declaration: $ => choice(
      $.struct_declaration, $.enum_declaration, $.function_declaration, $.machine_declaration,
    ),

    struct_declaration: $ => declaration($, 'struct', seq('{', optional(items($.field)), '}')),
    enum_declaration: $ => declaration($, 'enum', seq('{', optional(items($.variant)), '}')),
    variant: $ => seq(
      field('name', $.identifier),
      optional(seq('(', optional(items($.type)), ')')),
    ),

    function_declaration: $ => declaration($, 'fn', $._function),
    view_declaration: $ => declaration($, 'view', $._function),
    _function: $ => seq(
      field('parameters', $.parameters),
      '->', field('return_type', $.type),
      repeat($.requires_clause),
      repeat($.ensures_clause),
      field('body', $.block),
    ),
    parameters: $ => seq('(', optional(items($.field)), ')'),
    field: $ => typedName($),
    type: $ => seq(field('name', $.identifier), optional(seq('<', items($.type), '>'))),
    requires_clause: $ => seq('requires', field('condition', $._expression), ';'),
    ensures_clause: $ => seq('ensures', field('condition', $._expression), ';'),

    machine_declaration: $ => declaration($, 'machine', seq(
      '{',
      field('state', $.state_declaration),
      repeat($._member),
      optional(seq($.terminal_declaration, repeat($._member))),
      '}',
    )),
    state_declaration: $ => seq('state', '{', optional(items($.state_field)), '}'),
    state_field: $ => seq(typedName($), '=', field('value', $._expression)),
    _member: $ => choice($.action_declaration, $.invariant_declaration, $.view_declaration),
    action_declaration: $ => seq(
      'action', field('name', $.identifier), field('parameters', $.parameters),
      '{', repeat(choice($.requires_clause, $.let_binding)), field('updates', $.next_block), '}',
    ),
    next_block: $ => seq('next', '{', optional(items($.field_initializer)), '}'),
    invariant_declaration: $ => seq('invariant', field('name', $.identifier), field('body', $.block)),
    terminal_declaration: $ => seq('terminal', field('body', $.block)),

    block: $ => seq('{', repeat($.let_binding), field('value', $._expression), '}'),
    let_binding: $ => seq(
      'let', field('name', $.identifier), optional(seq(':', field('type', $.type))),
      '=', field('value', $._expression), ';',
    ),
    _expression: $ => choice(
      $.integer, $.string, $.boolean, $.list_expression, $.parenthesized_expression,
      $.block, $.if_expression, $.match_expression, $._name,
      $.record_expression, $.call_expression, $.field_expression,
      $.unary_expression, $.binary_expression,
    ),

    parenthesized_expression: $ => seq('(', $._expression, ')'),
    list_expression: $ => seq('[', optional(items($._expression)), ']'),
    if_expression: $ => seq(
      'if', field('condition', $._expression),
      field('consequence', $.block),
      'else', field('alternative', choice($.block, $.if_expression)),
    ),
    match_expression: $ => seq('match', field('value', $._expression), '{', items($.match_arm), '}'),
    match_arm: $ => seq(field('pattern', $.pattern), '=>', field('value', $._expression)),
    pattern: $ => seq(
      field('tag', $._name), optional(seq('(', optional(items(field('binding', $.identifier))), ')')),
    ),

    _name: $ => choice($.identifier, $.qualified_identifier),
    qualified_identifier: $ => seq(field('scope', $.identifier), '::', field('name', $.identifier)),
    record_expression: $ => seq(
      field('type', $._name),
      '{',
      repeat(seq($.field_initializer, ',')),
      optional(choice($.field_initializer, seq('..', field('base', $._expression), optional(',')))),
      '}',
    ),
    field_initializer: $ => seq(field('name', $.identifier), ':', field('value', $._expression)),
    call_expression: $ => prec(member, seq(
      choice(
        field('function', $._name),
        seq(field('receiver', $._expression), '.', field('function', $.identifier)),
      ),
      field('arguments', $.arguments),
    )),
    arguments: $ => seq('(', optional(items($._expression)), ')'),
    field_expression: $ => prec(member, seq(field('value', $._expression), '.', field('field', $.identifier))),
    unary_expression: $ => prec(unary, seq(
      field('operator', choice('!', '-')), field('operand', $._expression),
    )),
    binary_expression: $ => choice(...binaryOperators.map((operator, index) =>
      prec.left(index + 1, seq(
        field('left', $._expression),
        field('operator', operator),
        field('right', $._expression),
      )),
    )),

    integer: () => /[0-9]+/,
    boolean: () => choice('true', 'false'),
    string: () => /"([^"\\\x00-\x1f]|\\(["\\\/bfnrt]|u[0-9a-fA-F]{4}))*"/,
    identifier: () => /[a-zA-Z_][a-zA-Z_0-9]*/,
    line_comment: () => /\/\/[^\r\n]*/,
    block_comment: () => /\/\*[^*]*\*+([^*/][^*]*\*+)*\//,
  },
});

function declaration($, keyword, body) {
  return seq(optional(field('visibility', 'pub')), keyword, field('name', $.identifier), body);
}

function items(item) {
  return seq(item, repeat(seq(',', item)), optional(','));
}

function typedName($) {
  return seq(field('name', $.identifier), ':', field('type', $.type));
}
