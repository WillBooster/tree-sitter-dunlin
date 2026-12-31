# tree-sitter-dunlin

Parse [Dunlin](https://github.com/WillBooster/dunlin) contracts and state machines into a concrete syntax tree.
Coding agents can inspect guards, edits to state and contract clauses, even when a nearby expression is incomplete.
This grammar targets the [Dunlin language guide at 90bbad5](https://github.com/WillBooster/dunlin/blob/90bbad51a604e421143d548a991b8b89291b9aa2/docs/language.md),
where each machine state field has an inline initializer such as `state { count: Nat = 0 }`.
Use Dunlin itself for type checking and execution.

The generated C parser and Wasm module target [WillBooster/tree-sitter v63.0.0](https://github.com/WillBooster/tree-sitter/releases/tag/v63.0.0)
with ABI `0x57420019`. Upstream Tree-sitter runtimes use a different ABI.
This grammar supports full-file parsing.

## Parse a file with Node.js

In a checkout, run `npm ci --ignore-scripts`, then run this example as an ES module from the repository root.
It lists the fields updated by each action, preserving source order.

```js
import { Language, Parser } from '@willbooster/web-tree-sitter';

await Parser.init();
const parser = new Parser();
parser.setLanguage(await Language.load(new URL('./tree-sitter-dunlin.wasm', import.meta.url)));
const tree = parser.parse(`machine Bin {
  state { count: Nat = 0 }
  action add(n: Nat) { requires n > 0; next { count: count + n } }
}`);

try {
  for (const node of tree.rootNode.namedChildren) {
    if (node.type !== 'machine_declaration') continue;
    for (const action of node.namedChildren) {
      if (action.type !== 'action_declaration' || action.hasError) continue;
      const updates = action.childForFieldName('updates').namedChildren;
      const names = updates.filter(n => n.type === 'field_initializer').map(n => n.childForFieldName('name').text);
      console.log(action.childForFieldName('name').text, names);
    }
  }
} finally {
  tree.delete();
  parser.delete();
}
```

To use the grammar in another Node.js project, run `npm pack` in this checkout. The archive contains
`tree-sitter-dunlin.wasm` and [node-types.json](src/node-types.json). In the consumer project, install
the archive and the compatible runtime together, using the path to the archive printed by `npm pack`:

```sh
npm install ../tree-sitter-dunlin/willbooster-tree-sitter-dunlin-0.1.0.tgz @willbooster/web-tree-sitter@63.0.0
```

In the example above, pass
`new URL(import.meta.resolve('@willbooster/tree-sitter-dunlin/tree-sitter-dunlin.wasm'))` to `Language.load`.

## Parse a file with Rust

With this checkout next to a Cargo project, add these dependencies to the project:

```toml
[dependencies]
tree-sitter = { package = "willbooster-tree-sitter", version = "=63.0.0" }
tree-sitter-dunlin = { package = "willbooster-tree-sitter-dunlin", path = "../tree-sitter-dunlin" }
```

```rust
let mut parser = tree_sitter::Parser::new();
parser.set_language(&tree_sitter_dunlin::LANGUAGE.into()).unwrap();
let tree = parser.parse("pub fn twice(n: Nat) -> Nat { n * 2 }").unwrap();
assert!(!tree.root_node().has_error());
```

## Tree structure

- `function_declaration` and `view_declaration` expose `parameters`, `return_type` and `body`. The ordered
  `requires_clause` and `ensures_clause` children each have a `condition`.
- A `machine_declaration` has a `state` field followed by its members. Each `action_declaration` preserves
  interleaved `let_binding` and `requires_clause` children. Its `updates` field points to a `next_block`.
- A `record_expression` has a `type`, field initializers and an optional `base` for `..value`.
  Calls have a `function`, `arguments` and an optional `receiver`.
- `line_comment` and `block_comment` are named extras. A syntax error may produce an `ERROR` node or a missing token.
  Inspect `hasError` on the subtree before relying on its fields.

## Development

Use Node.js 26, npm, Rust 1.101, a C compiler, Bash, curl, tar and shasum on Linux or macOS (x64 or arm64).
The CLI wrapper downloads the matching release archive, verifies its SHA-256 and caches the executable in `.tmp`.
The CLI downloads WASI SDK and Binaryen for the first Wasm build.

```sh
npm ci --ignore-scripts
npm run verify
```

Edit [grammar.js](grammar.js) and add examples to [test/corpus](test/corpus). Run `npm run build` to regenerate
`src/` and the Wasm module, then commit both. Verification rebuilds the parser, checks the syntax trees and
error cases, runs Node.js and Rust examples, and fuzzes the corpus. To parse other files, run
`script/tree-sitter parse --grammar-path . --stat --quiet path/to/file.dunlin`.

## License

The grammar and bindings are licensed under [Apache-2.0](LICENSE).
The generated Tree-sitter headers include code distributed under the [MIT license](LICENSE.tree-sitter).
