#include "tree_sitter/parser.h"

#include <wctype.h>

enum TokenType {
    HELP_TEXT,
    LONE_CHARACTER,
    LONE_QUOTE,
    ERROR_SENTINEL,
};

static inline void advance(TSLexer *lexer) { lexer->advance(lexer, false); }

static inline void skip(TSLexer *lexer) { lexer->advance(lexer, true); }

/* A quote or bracket that is the whole value of a variable, as in `quote := "`. */
static bool scan_lone_character(TSLexer *lexer) {
    while (lexer->lookahead == ' ' || lexer->lookahead == '\t') {
        skip(lexer);
    }
    int32_t c = lexer->lookahead;
    if (c != '"' && c != '\'' && c != '(' && c != ')') {
        return false;
    }
    advance(lexer);
    lexer->mark_end(lexer);
    while (lexer->lookahead == ' ' || lexer->lookahead == '\t' || lexer->lookahead == '\r') {
        advance(lexer);
    }
    lexer->result_symbol = LONE_CHARACTER;
    return lexer->lookahead == '\n' || lexer->eof(lexer);
}

#define QUOTE_LIMIT 4096

/* A quote inside `$(...)` that no other quote on its line closes, as in `$(info don't)`. */
static bool scan_lone_quote(TSLexer *lexer) {
    while (iswspace(lexer->lookahead)) {
        skip(lexer);
    }
    int32_t quote = lexer->lookahead;
    if (quote != '"' && quote != '\'') {
        return false;
    }
    advance(lexer);
    lexer->mark_end(lexer);
    bool after_letter = false;
    for (unsigned read = 0; lexer->lookahead != '\n' && !lexer->eof(lexer); read++) {
        // Bounds the lookahead, so that a long line of quotes cannot make parsing quadratic. ~keep
        if (read == QUOTE_LIMIT) {
            return false;
        }
        if (lexer->lookahead == quote) {
            advance(lexer);
            // The apostrophe of a later word, as in `don't, can't`, closes nothing. ~keep
            if (quote == '\'' && after_letter && iswalpha(lexer->lookahead)) {
                continue;
            }
            return false;
        }
        after_letter = iswalpha(lexer->lookahead);
        if (lexer->lookahead == '\\') {
            advance(lexer);
            if (lexer->eof(lexer)) {
                break;
            }
        }
        advance(lexer);
    }
    lexer->result_symbol = LONE_QUOTE;
    return true;
}

/* Consumes whitespace and returns the column of the first other character, with tabs expanded to tab stops. */
static uint32_t skip_indent(TSLexer *lexer, void (*step)(TSLexer *)) {
    uint32_t col = 0;
    while (iswspace(lexer->lookahead)) {
        switch (lexer->lookahead) {
            case ' ':
                col++;
                break;
            case '\t':
                col += 8 - col % 8;
                break;
            case '\n':
                col = 0;
                break;
            default:
                break;
        }
        step(lexer);
    }
    return col;
}

void *tree_sitter_kconfig_external_scanner_create() { return NULL; }

void tree_sitter_kconfig_external_scanner_destroy(void *payload) {}

unsigned tree_sitter_kconfig_external_scanner_serialize(void *payload, char *buffer) { return 0; }

void tree_sitter_kconfig_external_scanner_deserialize(void *payload, const char *buffer, unsigned length) {}

bool tree_sitter_kconfig_external_scanner_scan(void *payload, TSLexer *lexer, const bool *valid_symbols) {
    // During error recovery every token is valid; neither token may swallow input there. ~keep
    if (valid_symbols[ERROR_SENTINEL]) {
        return false;
    }

    if (valid_symbols[LONE_CHARACTER]) {
        return scan_lone_character(lexer);
    }

    if (valid_symbols[LONE_QUOTE]) {
        return scan_lone_quote(lexer);
    }

    if (valid_symbols[HELP_TEXT]) {
        uint32_t start_col = skip_indent(lexer, skip);
        // A first line that is not indented belongs to the next entry, so the help text is empty.
        if (start_col == 0) {
            lexer->mark_end(lexer);
            lexer->result_symbol = HELP_TEXT;
            return true;
        }

    scan_line:
        while (lexer->lookahead != '\n' && !lexer->eof(lexer)) {
            advance(lexer);
        }

        if (lexer->eof(lexer)) {
            lexer->mark_end(lexer);
            lexer->result_symbol = HELP_TEXT;
            return true;
        }

        lexer->mark_end(lexer);
        uint32_t next_col = skip_indent(lexer, advance);

        if (next_col >= start_col) {
            goto scan_line;
        }

        lexer->mark_end(lexer);
        lexer->result_symbol = HELP_TEXT;
        return true;
    }

    return false;
}
