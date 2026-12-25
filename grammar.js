/**
 * @file Kconfig grammar for tree-sitter
 * @author Amaan Qureshi <amaanq12@gmail.com>
 * @license MIT
 * @see {@link https://www.kernel.org/doc/html/next/kbuild/kconfig-language.html|Kconfig Language Specification}
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

// Comparisons bind tighter than `!`: `!A = B` is `!(A = B)`. ~keep
const PREC = {
  OR: 1,
  AND: 2,
  UNARY: 3,
  EQUAL: 4,
};

module.exports = grammar({
  name: "kconfig",

  conflicts: ($) => [
    [$.expression, $.name],
    [$._entry, $.name, $._computed_name],
    [$._entry, $._computed_name],
    [$._entry, $.name],
  ],

  extras: ($) => [/\s/, /\\\r?\n/, $.comment],

  externals: ($) => [$._help_text, $._lone_character, $._lone_quote, $._error_sentinel],

  supertypes: ($) => [$.expression],

  word: ($) => $.symbol,

  rules: {
    configuration: ($) => repeat($._entry),

    _entry: ($) =>
      choice(
        $.mainmenu,
        $.config,
        $.configdefault,
        $.menuconfig,
        $.choice,
        $.comment_entry,
        $.menu,
        $.if,
        $.source,
        $.variable,
        // A call made for its effect, such as `$(info ...)` or `$(error-if ...)`. ~keep
        prec.dynamic(-1, $.macro_variable),
      ),

    mainmenu: ($) => seq("mainmenu", field("name", $.string)),

    config: ($) => seq("config", field("name", $.name), repeat($._config_option)),

    configdefault: ($) => seq("configdefault", field("name", $.name), repeat($.default_value)),

    menuconfig: ($) => seq("menuconfig", field("name", $.name), repeat($._config_option)),

    choice: ($) =>
      seq("choice", optional(field("name", $.name)), repeat($._config_option), repeat($._entry), "endchoice"),

    comment_entry: ($) => seq("comment", field("name", $.string), repeat($._config_option)),

    menu: ($) => seq("menu", field("name", $.string), repeat($._config_option), repeat($._entry), "endmenu"),

    if: ($) => seq("if", field("condition", $.expression), repeat($._entry), "endif"),

    source: ($) =>
      seq(choice("source", "rsource", "osource", "orsource"), choice($.string, alias($._unquoted_path, $.string))),

    // Older Kconfig, as U-Boot uses it, takes a path without quotes. ~keep
    _unquoted_path: ($) => alias($._path, $.string_content),
    _path: (_) => /[^\s"'#$\\]+/,

    variable: ($) =>
      seq(
        field("left", choice($.symbol, alias($._computed_name, $.name))),
        choice("=", ":=", "+=", "?="),
        choice(
          seq(choice(repeat(choice(",", field("right", $.expression))), $.text), /\r?\n/),
          // A lone quote or bracket is the whole value, not the start of a string or group. ~keep
          seq(alias($._lone_character, $.text), /\r?\n/),
        ),
      ),

    // A variable name built from expansions, such as `$(prefix)-y`. ~keep
    _computed_name: ($) => seq($.macro_variable, repeat(choice($.macro_variable, $.symbol))),

    _config_option: ($) =>
      choice(
        $.type_definition,
        $.input_prompt,
        $.default_value,
        $.type_definition_default,
        $.dependencies,
        $.reverse_dependencies,
        $.weak_reverse_dependencies,
        $.limiting_menu_display,
        $.numerical_ranges,
        $.help_text,
        $.optional,
        $.modules,
        $.transitional,
        $.option,
      ),

    type_definition: ($) =>
      seq(
        choice("bool", "tristate", "int", "hex", "string"),
        optional(choice($.string, $.input_prompt)),
        optional($.conditional_clause),
        /\n/,
      ),

    input_prompt: ($) => seq("prompt", $.string, optional($.conditional_clause), /\n/),

    // An unquoted value may be a file name, such as `kernel.itb`. ~keep
    default_value: ($) =>
      seq("default", choice($.expression, alias($._dotted_word, $.symbol)), optional($.conditional_clause), /\n/),

    _dotted_word: (_) => /[a-zA-Z0-9_-]*[.\/][a-zA-Z0-9_.\/-]*/,

    type_definition_default: ($) =>
      seq(
        choice("def_bool", "def_tristate", "def_int", "def_hex", "def_string"),
        $.expression,
        optional($.conditional_clause),
        /\n/,
      ),

    dependencies: ($) => seq("depends on", $.expression, optional($.conditional_clause), /\n/),

    reverse_dependencies: ($) => seq("select", $.name, optional($.conditional_clause), /\n/),

    weak_reverse_dependencies: ($) => seq("imply", $.symbol, optional($.conditional_clause), /\n/),

    limiting_menu_display: ($) => seq("visible if", $.expression),

    numerical_ranges: ($) =>
      seq(
        "range",
        choice($.symbol, $.macro_variable, $.string),
        choice($.symbol, $.macro_variable, $.string),
        optional($.conditional_clause),
        /\n/,
      ),

    // Older trees, U-Boot among them, still write `---help---`. ~keep
    help_text: ($) => seq(choice("help", "---help---"), alias($._help_text, $.text)),

    optional: (_) => "optional",

    modules: (_) => "modules",

    transitional: (_) => "transitional",

    // Removed from Linux but still read by older trees: `option modules`, `option env="ARCH"`. ~keep
    option: ($) => seq("option", field("name", $.symbol), optional(seq("=", field("value", $.string))), /\n/),

    conditional_clause: ($) => seq("if", $.expression),

    expression: ($) =>
      choice(
        $.symbol,
        $.name,
        $.string,
        $.macro_variable,
        $.unary_expression,
        $.binary_expression,
        $.parenthesized_expression,
      ),

    unary_expression: ($) => prec.left(PREC.UNARY, seq("!", $.expression)),

    binary_expression: ($) => {
      const table = [
        ["||", PREC.OR],
        ["&&", PREC.AND],
        [choice("=", "!=", "<", ">", "<=", ">="), PREC.EQUAL],
      ];

      // @ts-ignore
      return choice(
        ...table.map(([operator, precedence]) =>
          prec.left(
            precedence,
            seq(
              field("left", $.expression),
              // @ts-ignore
              field("operator", operator),
              field("right", $.expression),
            ),
          ),
        ),
      );
    },

    parenthesized_expression: ($) => seq("(", $.expression, ")"),

    macro_variable: ($) =>
      seq(
        "$(",
        repeat(
          choice(
            $.macro_variable,
            $.macro_content,
            alias($.string, $.text),
            // The preprocessor takes quotes literally, so one may have no partner. ~keep
            alias($._lone_quote, $.macro_content),
          ),
        ),
        ")",
      ),
    macro_content: (_) => /([^\$'"\)]|(\([^\)]*\))|(\\\$)|\$[^(])+/,

    string: ($) =>
      choice(
        seq(
          '"',
          repeat(
            choice(
              // Immediate and preferred, so that "#" inside quotes does not start a comment. ~keep
              alias(token.immediate(prec(1, /([^"\\\n$]|\$[^($"\\\n])+/)), $.string_content),
              // A `$` that starts no expansion; no precedence, so that `$(` still wins. ~keep
              alias(token.immediate("$"), $.string_content),
              /\\(.|\n)/,
              $.macro_variable,
            ),
          ),
          '"',
        ),
        seq(
          "'",
          repeat(
            choice(
              alias(token.immediate(prec(1, /([^'\\\n$]|\$[^($'\\\n])+/)), $.string_content),
              // A `$` that starts no expansion; no precedence, so that `$(` still wins. ~keep
              alias(token.immediate("$"), $.string_content),
              /\\(.|\n)/,
              $.macro_variable,
            ),
          ),
          "'",
        ),
      ),

    symbol: (_) => /-?[a-zA-Z0-9_-]+/,

    // The rest of the line, with the lines a trailing backslash continues it onto. ~keep
    text: (_) => /([^\s\\]|\\[^\r\n])([^\\\n]|\\.|\\\r?\n)*/,

    name: ($) => prec.right(prec.dynamic(-1, repeat1(choice($.symbol, $.macro_variable, $.string)))),

    // A trailing backslash continues a comment, as in Kconfiglib. ~keep
    comment: (_) => token(seq("#", /([^\\\n]|\\.|\\\r?\n)*/)),
  },
});
