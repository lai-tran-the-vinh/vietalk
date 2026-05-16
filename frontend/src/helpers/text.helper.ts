import { createElement } from 'react';

export const removeAccents = (str: string): string => {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
};

/**
 * Highlight-safe component: matches keyword ignoring Vietnamese diacritics.
 * Renders matched spans with `text-primary font-bold` styling.
 */
export const HighlightText = ({
  text,
  highlight,
}: {
  text: string;
  highlight: string;
}): React.ReactElement => {
  if (!highlight.trim()) return createElement('span', null, text);

  const normalizedText = removeAccents(text).toLowerCase();
  const normalizedHighlight = removeAccents(highlight).toLowerCase();

  const parts: React.ReactNode[] = [];
  let currentPos = 0;

  while (currentPos < text.length) {
    const remainingNormalized = normalizedText.substring(currentPos);
    const subIndex = remainingNormalized.indexOf(normalizedHighlight);

    if (subIndex === -1) {
      parts.push(text.substring(currentPos));
      break;
    }

    const matchStart = currentPos + subIndex;

    // Calculate actual length in original string (accounting for multi-char diacritics)
    let matchEnd = matchStart;
    let currentNormalizedMatch = '';
    while (matchEnd < text.length && currentNormalizedMatch.length < normalizedHighlight.length) {
      currentNormalizedMatch += removeAccents(text[matchEnd]).toLowerCase();
      matchEnd++;
    }

    if (matchStart > currentPos) {
      parts.push(text.substring(currentPos, matchStart));
    }
    parts.push(
      createElement(
        'span',
        { key: matchStart, className: 'text-primary font-bold' },
        text.substring(matchStart, matchEnd),
      ),
    );

    currentPos = matchEnd;
  }

  return createElement('span', null, ...parts);
};
