/// <reference types="node" />
/**
 * The header counter's numeral, measured on its pill.
 *
 * The accessibility suite renders the counter and proves what it says, but a class the screen
 * picks inside its own render never compiles under Jest, so no rendered check sees its colour. The
 * design system's matrix measures token pairs, not the pair this screen chooses. So this reads the
 * classes from the source and measures them against the palette: reverting the numeral to
 * darkGreen (1.53:1 on lightGreen) turns it red.
 */
import { readFileSync } from 'node:fs';
import { calculateContrastRatio, CONTRAST_THRESHOLDS } from '@pokedex/a11y-testing';
import { colours } from '@pokedex/ui';

const source = readFileSync(require.resolve('../src/PartyScreen.tsx'), 'utf8');
const NUMERAL = '{members.length}/{MAX_PARTY}';

function lightPair() {
  const at = source.indexOf(NUMERAL);
  if (at < 0) {
    throw new Error('could not find the counter numeral: the pattern no longer matches the screen');
  }
  const before = source.slice(0, at);
  const text = /className="[^"]*?(?<![:\w-])text-(\w+)\b[^"]*"[^<]*$/.exec(before);
  const pill = before.slice(0, text ? text.index : 0).lastIndexOf('rounded-full');
  const fills = [...before.slice(pill).matchAll(/(?<![:\w/-])bg-(\w+)\b/g)].map(m => m[1]);
  if (!text || pill < 0 || fills.length === 0) {
    throw new Error("could not read the counter's classes: the pattern no longer matches the screen");
  }
  return { text: text[1], fills };
}

const hex = (token: string) => {
  const value = (colours as Record<string, string>)[token];
  if (!value) {
    throw new Error(`${token} is not a palette colour`);
  }
  return value;
};

test('the counter numeral clears AA for normal text on every fill its pill takes', () => {
  const { text, fills } = lightPair();
  for (const fill of fills) {
    expect(calculateContrastRatio(hex(text), hex(fill))).toBeGreaterThanOrEqual(
      CONTRAST_THRESHOLDS.normalText,
    );
  }
});
