import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Language, Parser } from '@willbooster/web-tree-sitter';

await Parser.init();
const dunlin = await Language.load(new URL('../tree-sitter-dunlin.wasm', import.meta.url));

test('extract a guard and simultaneous updates from a public machine', t => {
  const root = parse(t, `pub machine Store {
    state { n: Nat = 1, old: Nat = 0 }
    action take(amount: Nat) {
      requires n>=amount;
      next { old: n, n: n - amount }
    }
  }`);
  assert.equal(root.hasError, false);
  const [machine] = root.namedChildren;
  assert.equal(machine.childForFieldName('visibility').text, 'pub');
  const action = machine.namedChildren.find(node => node.type === 'action_declaration');
  assert.equal(action.childForFieldName('name').text, 'take');
  const guard = action.namedChildren.find(node => node.type === 'requires_clause');
  const condition = guard.childForFieldName('condition');
  assert.equal(condition.childForFieldName('operator').text, '>=');
  const updates = action.childForFieldName('updates').namedChildren;
  assert.deepEqual(updates.map(node => node.childForFieldName('value').text), ['n', 'n - amount']);
});

test('retain a complete declaration after a missing semicolon', t => {
  const root = parse(t, 'fn bad() -> Nat { let x = 1 x } fn ok() -> Nat { 2 }');
  const [bad, ok] = root.namedChildren;
  assert.equal(bad.hasError, true);
  assert.equal(ok.hasError, false);
  assert.equal(ok.childForFieldName('name').text, 'ok');
});

test('line comments end at CR, LF, CRLF and EOF', t => {
  const root = parse(t, '// one\r// two\n// three\r\nfn text() -> String { "🪶" }// four');
  assert.equal(root.hasError, false);
  assert.deepEqual(root.namedChildren.map(node => node.text), [
    '// one', '// two', '// three', 'fn text() -> String { "🪶" }', '// four',
  ]);
});

function parse(t, source) {
  const parser = new Parser();
  parser.setLanguage(dunlin);
  const tree = parser.parse(source);
  t.after(() => {
    tree.delete();
    parser.delete();
  });
  return tree.rootNode;
}
