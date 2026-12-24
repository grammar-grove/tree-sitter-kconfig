#include "tree_sitter/parser.h"

#include <wctype.h>

enum TokenType {
    HELP_TEXT,
};

static inline void advance(TSLexer *lexer) { lexer->advance(lexer, false); }

static inline void skip(TSLexer *lexer) { lexer->advance(lexer, true); }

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
