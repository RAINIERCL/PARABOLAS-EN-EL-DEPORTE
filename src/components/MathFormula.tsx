import katex from 'katex';
import 'katex/dist/katex.min.css';
import { useMemo } from 'react';
import { fmt2, round2 } from '../math/quadraticMath';

interface MathFormulaProps {
  latex: string;
  displayMode?: boolean;
  className?: string;
}

export function MathFormula({ latex, displayMode = false, className = '' }: MathFormulaProps) {
  const html = useMemo(() => {
    return katex.renderToString(latex, {
      throwOnError: false,
      displayMode,
      trust: false,
      strict: false,
    });
  }, [latex, displayMode]);

  return (
    <span
      className={`inline-block align-middle ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function toLatexGeneral(a: number, b: number, c: number): string {
  const aR = round2(a);
  const aStr = aR === -1 ? '-x^2' : aR === 1 ? 'x^2' : `${fmt2(aR)}x^2`;
  const bR = round2(b);
  const cR = round2(c);
  const bAbs = Math.abs(bR);
  const cAbs = Math.abs(cR);
  const bSign = bR >= 0 ? '+' : '-';
  const bPart = bAbs === 0 ? '' : bAbs === 1 ? ` ${bSign} x` : ` ${bSign} ${fmt2(bAbs)}x`;
  const cPart = cAbs === 0 ? '' : ` ${cR >= 0 ? '+' : '-'} ${fmt2(cAbs)}`;
  return `y = ${aStr}${bPart}${cPart}`;
}

export function toLatexCanonical(a: number, h: number, k: number): string {
  const aR = round2(a);
  const aStr = aR === -1 ? '-' : aR === 1 ? '' : fmt2(aR);
  const hR = round2(h);
  const kR = round2(k);
  const hInside =
    hR === 0
      ? 'x^2'
      : hR > 0
        ? `(x - ${fmt2(hR)})^2`
        : `(x + ${fmt2(Math.abs(hR))})^2`;
  const kPart = kR === 0 ? '' : kR > 0 ? ` + ${fmt2(kR)}` : ` - ${fmt2(Math.abs(kR))}`;
  return `y = ${aStr}${hInside}${kPart}`;
}
