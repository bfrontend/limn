import type { TokenKey } from "../../schema.ts";
import { cs } from "../charset.ts";
import { p } from "../pattern.ts";
import { rule, type SyntaxRule } from "../rules.ts";

export interface MdEmphOpts {
  /**
   * Highlight an unclosed delimiter run through end-of-line (for streaming output).
   * - `true`: allow streaming fallback anywhere.
   * - `"nonWord"`: restrict the streaming fallback to `prevNot: cs.identCont`,
   *   while closed emphasis stays allowed intraword.
   */
  readonly stream?: boolean | "nonWord";
  /** Disallow intraword emphasis after a word character (`prevNot: cs.identCont`). */
  readonly prevNotWord?: boolean;
  /** Disallow closing emphasis immediately before a word character. */
  readonly nextNotWord?: boolean;
}

/**
 * Builds Markdown emphasis rules.
 *
 * `prevNotWord` blocks intraword emphasis (as CommonMark requires for `_`).
 * `stream: "nonWord"` keeps closed emphasis allowed intraword (for single `*`,
 * e.g. `a*b*c`, `汉*斜体*`, `这是：*(注)*`) while restricting the unclosed
 * streaming fallback to `prevNot: cs.identCont` so `a*b` and `foo*.txt` stay plain.
 */
export function mdEmph(
  ch: "*" | "_" | "~",
  n: 1 | 2 | 3,
  kind: TokenKey,
  opts: MdEmphOpts = {},
): SyntaxRule[] {
  const delim = ch.repeat(n);
  const innerParts = [p.span(cs.not(ch + "\n"), { min: 1 })];
  for (let k = n - 1; k >= 1; k--) {
    innerParts.push(p.seq(ch.repeat(k), p.notLook(ch)));
  }
  const nonWsCh = cs.not(cs.allWs, ch);
  const body =
    n === 1
      ? p.seq(
          p.span(nonWsCh, { min: 1 }),
          p.repeat(p.seq(p.span(cs.ws, { min: 1 }), p.span(nonWsCh, { min: 1 }))),
          delim,
        )
      : n === 2 && opts.stream
        ? p.seq(
            p.notLook(delim),
            p.char(cs.not("\n")),
            p.repeat(p.choice(...innerParts)),
            delim,
          )
        : p.seq(
            p.notLook(p.char(cs.allWs.union(ch))),
            p.repeat(p.choice(...innerParts), 1),
            delim,
          );
  const closed = opts.nextNotWord ? p.seq(body, p.notLook(p.char(cs.identCont))) : body;
  const fallback = p.seq(p.char(nonWsCh), p.span(cs.not("\n")));
  const ruleOpts = opts.prevNotWord ? { prevNot: cs.identCont } : undefined;
  if (opts.stream === "nonWord" && !opts.prevNotWord) {
    return [
      rule(p.seq(delim, closed).emit(kind)),
      rule(p.seq(delim, fallback).emit(kind), { prevNot: cs.identCont }),
    ];
  }
  const match = opts.stream ? p.seq(delim, p.choice(closed, fallback)) : p.seq(delim, closed);
  return [rule(match.emit(kind), ruleOpts)];
}
