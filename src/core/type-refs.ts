export const BUILTIN_ABSTRACT_TYPES = new Set([
  'Bool',
  'Boolean',
  'Int',
  'Integer',
  'Float',
  'Number',
  'String',
  'Bytes',
  'Void',
  'Unit',
  'Any',
  'Unknown',
  'Never',
  'Null',
  'Json',
  'List',
  'Map',
  'Set',
  'Optional',
  'Tuple',
  'Record',
  'Union',
  'Result',
  'Stream',
  'Async',
  'CancelSignal',
  'CancelController',
  'Timestamp',
  'Duration',
  'Uuid',
  'Url',
  'Path',
  'Error',
  'Function',
  'Callback',
  'Handler',
  'Predicate',
  'Event',
  'Ok',
  'Err',
  'Promise',
  'NaN',
  'Infinity',
  'True',
  'False',
  'None',
]);

export function stripFencedCode(text: string): string {
  return text.replace(/```[\s\S]*?```/g, '');
}

function extractPascalIdentifiers(segment: string): string[] {
  const withoutLinks = segment.replace(/\[([^\[\]]+)\]\([^)]+\)/g, '$1');
  const withoutStrings = withoutLinks
    .replace(/'[^']*'/g, ' ')
    .replace(/"[^"]*"/g, ' ');
  const matches = withoutStrings.match(/\b[A-Z][a-z][A-Za-z0-9]*\b/g) ?? [];
  return [...new Set(matches)];
}

export function extractReferencedTypeNames(text: string, mode: 'data' | 'signature'): string[] {
  const cleaned = stripFencedCode(text);
  const backtickSpans: string[] = [];
  const spanRe = /`([^`\n]+)`/g;
  let m: RegExpExecArray | null;
  while ((m = spanRe.exec(cleaned)) !== null) {
    if (m[1]) backtickSpans.push(m[1]);
  }

  if (mode === 'data' || backtickSpans.length > 0) {
    const refs = new Set<string>();
    for (const span of backtickSpans) {
      for (const id of extractPascalIdentifiers(span)) refs.add(id);
    }
    return [...refs];
  }

  return extractPascalIdentifiers(cleaned);
}
