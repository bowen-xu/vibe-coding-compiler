export interface CstFrontmatterEntry {
  type: 'NestedListItem' | 'KeyValue' | 'InvalidFrontmatterLine';
  indent?: number;
  key?: string;
  value?: unknown;
  raw?: string;
  line: number;
}

export interface CstFrontmatter {
  type: 'Frontmatter' | 'MissingFrontmatter';
  closed?: boolean;
  entries?: Array<CstFrontmatterEntry | null>;
  line: number;
}

export interface CstSection {
  type: string;
  name: string;
  line: number;
  items?: Array<Record<string, unknown>>;
  raw?: string;
}

export interface CstDocument {
  type: 'Document';
  frontmatter: CstFrontmatter;
  preamble: string[];
  sections: CstSection[];
}

export function parse(input: string, options?: { grammarSource?: string }): CstDocument;
