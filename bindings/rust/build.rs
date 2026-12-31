fn main() {
    println!("cargo:rerun-if-changed=src/parser.c");
    println!("cargo:rerun-if-changed=src/tree_sitter/parser.h");
    let mut build = cc::Build::new();
    if let Some(headers) = std::env::var_os("DEP_TREE_SITTER_LANGUAGE_WASM_HEADERS") {
        build.include(headers);
    }
    build
        .std("c11")
        .include("src")
        .file("src/parser.c")
        .compile("tree-sitter-dunlin");
}
