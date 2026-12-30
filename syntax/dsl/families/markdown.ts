import type { TokenKey } from "../../schema.ts";
import { cs } from "../charset.ts";
import { p } from "../pattern.ts";
import { rule, type SyntaxRule } from "../rules.ts";

export interface MdEmphOpts {
  stream?: boolean;
  prevNotWord?: boolean;
  nextNotWord?: boolean;
}

/**
 * Builds Markdown emphasis rules.
 *
 * `prevNotWord` blocks intraword emphasis, as CommonMark requires for `_`.
 * Single `*` emphasis is allowed intraword (`a*b*c`, `汉*斜体*`), but only
 * when the opening delimiter is followed by a word character: after a word,
 * `*` followed by punctuation (`foo*.txt *bar*`) is not left-flanking.
 * The unclosed streaming fallback keeps `prevNot` so `a*b` and `foo*.txt`
 * stay plain.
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
  const body =
    n === 1
      ? p.seq(
          p.notLook(p.char(cs.allWs.union(ch))),
          p.span(cs.not(ch + "\n"), { min: 1 }),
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
  if (opts.stream && opts.prevNotWord) {
    const fallback = p.seq(p.char(cs.not(cs.allWs, ch)), p.span(cs.not("\n")));
    const openAfterWord = cs.alnum.union(cs.nonAscii);
    return [
      rule(p.seq(delim, p.look(p.char(openAfterWord)), closed).emit(kind), {
        prevIn: cs.identCont,
      }),
      rule(p.seq(delim, p.choice(closed, fallback)).emit(kind), {
        prevNot: cs.identCont,
      }),
    ];
  }
  const match = opts.stream
    ? p.seq(
        delim,
        p.choice(closed, p.seq(p.char(cs.not(cs.allWs, ch)), p.span(cs.not("\n")))),
      )
    : p.seq(delim, closed);
  return [rule(match.emit(kind), opts.prevNotWord ? { prevNot: cs.identCont } : undefined)];
}
