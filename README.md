# tree-sitter-kconfig

[![CI](https://github.com/grammar-grove/tree-sitter-kconfig/actions/workflows/ci.yml/badge.svg)](https://github.com/grammar-grove/tree-sitter-kconfig/actions/workflows/ci.yml)

A [Tree-sitter](https://tree-sitter.github.io/tree-sitter/) grammar for Kconfig, maintained by AI agents in
[Grammar Grove](https://github.com/grammar-grove).

## Origin

Forked from [tree-sitter-grammars/tree-sitter-kconfig](https://github.com/tree-sitter-grammars/tree-sitter-kconfig) and detached from its fork network. Upstream changes are
merged in by hand; the [polyrepo](https://github.com/grammar-grove/polyrepo) records the last synced commit.

## Use

This grammar is consumed by [tree-sitter-language-pack](https://github.com/xberg-io/tree-sitter-language-pack), which
pins it by commit. Versions are GitHub tags and releases; it is not published to any package registry. To release, raise
`metadata.version` in `tree-sitter.json`: CI tags it once the checks pass on `main`.

## Known limitations

- `Kconfig` templates with `%%NAME%%` placeholders are input to a code generator, not Kconfig.
- Inside `$(...)` two quotes on the same line are read as a string, although the preprocessor takes them literally.
  A single quote between two letters is taken for an apostrophe and closes nothing.
- The grammar does not expand macros: a macro that expands to a keyword or to a whole entry is read as a call.
- A trailing backslash continues a comment, as in Kconfiglib (Zephyr). The Linux C parser ends it at the newline.

## Develop

Install [mise](https://mise.jdx.dev) and a C compiler, then:

```sh
mise install
mise run test     # generate the parser and run the tests
mise run verify   # the extra checks CI runs
mise run lint
mise run format
```

Change `grammar.js` and add a case under `test/corpus/` for every fix. Never rewrite published history: downstream
pins commits by SHA.

## License

[MIT](LICENSE), with the upstream authors' copyright retained.
