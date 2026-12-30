// GND (Grounded Natural Description Language, .gnd) Formal PEG Grammar (v0.1)
// Compiled by VCC to a zero-runtime-dependency ESM parser via Peggy.

{{
  function trimQuotes(s) {
    if (
      (s.startsWith('"') && s.endsWith('"')) ||
      (s.startsWith("'") && s.endsWith("'"))
    ) {
      return s.slice(1, -1);
    }
    return s;
  }

  function stripBackticks(s) {
    const t = s.trim();
    if (t.startsWith('`') && t.endsWith('`') && t.length >= 2) {
      return t.slice(1, -1).trim();
    }
    return t;
  }
}}

Document
  = frontmatter:FrontmatterBlock?
    preamble:PreambleLine*
    sections:Section*
    {
      return {
        type: 'Document',
        frontmatter: frontmatter ?? { type: 'MissingFrontmatter', line: 1 },
        preamble,
        sections,
      };
    }

// ============================================================================
// Frontmatter (YAML subset)
// ============================================================================

FrontmatterBlock
  = FrontmatterFence entries:FrontmatterEntry* FrontmatterFence
    {
      return { type: 'Frontmatter', closed: true, entries, line: location().start.line };
    }
  / FrontmatterFence entries:FrontmatterEntry* EOF
    {
      return { type: 'Frontmatter', closed: false, entries, line: location().start.line };
    }

FrontmatterFence
  = "---" _ EOL
  / "---" _ EOF

FrontmatterEntry
  = !FrontmatterFence BlankLine { return null; }
  / !FrontmatterFence _ "#" [^\n]* EOL? { return null; }
  / !FrontmatterFence indent:Indent "- " val:FmScalar _ FmComment? EOL?
    {
      return { type: 'NestedListItem', indent: indent.length, value: val, line: location().start.line };
    }
  / !FrontmatterFence indent:Indent key:FmKey _ ":" _ val:FmValue? _ FmComment? EOL?
    {
      return {
        type: 'KeyValue',
        indent: indent.length,
        key,
        value: val ?? undefined,
        line: location().start.line,
      };
    }
  / !FrontmatterFence raw:NonEmptyLine
    {
      return { type: 'InvalidFrontmatterLine', raw: raw.trim(), line: location().start.line };
    }

Indent = $[ \t]*

FmKey = $[A-Za-z0-9_-]+

FmComment = "#" [^\n]*

FmValue
  = FmInlineArray
  / FmInlineObject
  / FmScalar

FmInlineArray
  = "[" _ items:FmInlineArrayItems? _ "]"
    { return items ?? []; }

FmInlineArrayItems
  = head:FmInlineScalar tail:(_ "," _ FmInlineScalar)*
    { return [head, ...tail.map((t) => t[3])]; }

FmInlineObject
  = "{" _ pairs:FmInlineObjectPairs? _ "}"
    {
      const obj = {};
      for (const [k, v] of pairs ?? []) obj[k] = v;
      return obj;
    }

FmInlineObjectPairs
  = head:FmInlinePair tail:(_ "," _ FmInlinePair)*
    { return [head, ...tail.map((t) => t[3])]; }

FmInlinePair
  = key:FmKey _ ":" _ val:FmInlineScalar
    { return [key, val]; }

FmInlineScalar
  = QuotedString
  / BooleanLiteral
  / NumberLiteral
  / s:$[^,\]\}\n#]+ { return s.trim(); }

FmScalar
  = QuotedString
  / BooleanLiteral
  / NumberLiteral
  / s:FmBareScalar { return s; }

FmBareScalar
  = chars:$(!(" #" / "\t#") [^\n])+ { return chars.trim(); }

QuotedString
  = '"' chars:$([^"\\] / "\\" .)* '"' { return chars; }
  / "'" chars:$([^'\\] / "\\" .)* "'" { return chars; }

BooleanLiteral
  = "true" !IdentifierChar { return true; }
  / "false" !IdentifierChar { return false; }

NumberLiteral
  = n:$("-"? [0-9]+ ("." [0-9]+)?) !IdentifierChar { return Number(n); }

IdentifierChar = [A-Za-z0-9_./-]

// ============================================================================
// Preamble & Sections
// ============================================================================

PreambleLine
  = !SectionHeading line:AnyLine { return line; }

SectionHeading
  = "##" [ \t]+ title:$[^\n]+ EOL?
    { return { title: title.trim(), line: location().start.line }; }

Section
  = ResponsibilitySection
  / DescriptionSection
  / FieldsSection
  / DataSection
  / InvariantsSection
  / GroundingSection
  / SignatureSection
  / ExamplesSection
  / StepsSection
  / TestSuitesSection
  / ReferenceImplementationSection
  / NotesSection
  / GenericSection

// --- Responsibility ---

ResponsibilitySection
  = "##" [ \t]+ "Responsibility"i _ EOL?
    items:ResponsibilityItem*
    {
      return {
        type: 'ResponsibilitySection',
        name: 'Responsibility',
        line: location().start.line,
        items: items.filter(Boolean),
      };
    }

ResponsibilityItem
  = !SectionHeading BlankLine { return null; }
  / !SectionHeading FencedCodeBlock
  / !SectionHeading "-" _ ("Non-Goals"i / "Non-Goal"i) _ Colon _ text:$[^\n]+ EOL?
    { return { type: 'NonGoal', text: text.trim(), line: location().start.line }; }
  / !SectionHeading line:NonEmptyLine
    { return { type: 'TextLine', text: line.trim(), line: location().start.line }; }

// --- Description (data-structure) ---

DescriptionSection
  = "##" [ \t]+ "Description"i _ EOL?
    items:ResponsibilityItem*
    {
      return {
        type: 'DescriptionSection',
        name: 'Description',
        line: location().start.line,
        items: items.filter(Boolean),
      };
    }

// --- Fields (data-structure) ---

FieldsSection
  = "##" [ \t]+ "Fields"i _ EOL?
    items:FieldItem*
    {
      return {
        type: 'FieldsSection',
        name: 'Fields',
        line: location().start.line,
        items: items.filter(Boolean),
      };
    }

FieldItem
  = !SectionHeading BlankLine { return null; }
  / !SectionHeading FencedCodeBlock { return null; }
  / !SectionHeading _ "-" _ name:InlineCodeOrIdent typePart:(_ "(" parts:FieldParenPart+ ")")? _ Colon _ descParts:StepsInlinePart* EOL?
    {
      const typeParts = typePart ? typePart[2] : [];
      const typeRaw = typeParts.map((p) => p.raw).join('').trim();
      const descRaw = descParts.map((p) => p.raw).join('').trim();
      const links = [
        ...typeParts.filter((p) => p.type === 'Link'),
        ...descParts.filter((p) => p.type === 'Link'),
      ];
      return {
        type: 'FieldEntry',
        name,
        typeExpr: stripBackticks(typeRaw),
        description: descRaw,
        links,
        line: location().start.line,
      };
    }
  / !SectionHeading _ "-" _ raw:$[^\n]+ EOL?
    {
      return {
        type: 'InvalidFieldEntry',
        raw: '- ' + raw.trim(),
        line: location().start.line,
      };
    }
  / !SectionHeading NonEmptyLine { return null; }

FieldParenPart
  = link:MarkdownLink
    { return { type: 'Link', label: link.label, link: link.link, raw: link.raw, line: location().start.line }; }
  / ch:$[^\n\)\[]+
    { return { type: 'Text', raw: ch }; }
  / "["
    { return { type: 'Text', raw: '[' }; }

// --- Data (deprecated in module; kept to emit clear migration diagnostic) ---

DataSection
  = "##" [ \t]+ "Data"i _ EOL?
    items:DataItem*
    {
      return {
        type: 'DataSection',
        name: 'Data',
        line: location().start.line,
        items: items.filter(Boolean),
      };
    }

DataItem
  = !SectionHeading BlankLine { return null; }
  / !SectionHeading "-" _ vis:VisibilityToken _ name:InlineCodeOrIdent _ Colon _ desc:$[^\n]+ EOL?
    {
      return {
        type: 'DataEntry',
        visibility: vis,
        name,
        description: desc.trim(),
        line: location().start.line,
      };
    }
  / !SectionHeading "-" _ raw:$[^\n]+ EOL?
    {
      return {
        type: 'InvalidDataEntry',
        raw: '- ' + raw.trim(),
        line: location().start.line,
      };
    }
  / !SectionHeading NonEmptyLine { return null; }

// --- Invariants ---

InvariantsSection
  = "##" [ \t]+ "Invariants"i _ EOL?
    items:InvariantItem*
    {
      return {
        type: 'InvariantsSection',
        name: 'Invariants',
        line: location().start.line,
        items: items.filter(Boolean),
      };
    }

InvariantItem
  = !SectionHeading BlankLine { return null; }
  / !SectionHeading "-" _ id:BracketedId _ stmt:$[^\n]+ EOL?
    {
      return {
        type: 'InvariantEntry',
        id,
        statement: stmt.trim(),
        line: location().start.line,
      };
    }
  / !SectionHeading "-" _ raw:$[^\n]+ EOL?
    {
      return {
        type: 'InvalidInvariantEntry',
        raw: '- ' + raw.trim(),
        line: location().start.line,
      };
    }
  / !SectionHeading NonEmptyLine { return null; }

// --- Grounding ---

GroundingSection
  = "##" [ \t]+ "Grounding"i _ EOL?
    items:GroundingItem*
    {
      return {
        type: 'GroundingSection',
        name: 'Grounding',
        line: location().start.line,
        items: items.filter(Boolean),
      };
    }

GroundingItem
  = !SectionHeading BlankLine { return null; }
  / !SectionHeading ("-" _ / "###" _)? "Submodules"i _ Colon? _ EOL?
    { return { type: 'GroundingGroup', group: 'submodules', line: location().start.line }; }
  / !SectionHeading ("-" _ / "###" _)? ("DataStructures"i / "Data Structures"i / "Data-Structures"i) _ Colon? _ EOL?
    { return { type: 'GroundingGroup', group: 'data-structures', line: location().start.line }; }
  / !SectionHeading ("-" _ / "###" _)? "Algorithms"i _ Colon? _ EOL?
    { return { type: 'GroundingGroup', group: 'algorithms', line: location().start.line }; }
  / !SectionHeading _ "-" _ vis:VisibilityToken _ link:MarkdownLink desc:(_ Colon _ $[^\n]+)? EOL?
    {
      return {
        type: 'GroundingVisibleLink',
        visibility: vis,
        label: link.label,
        link: link.link,
        description: desc ? desc[3].trim() : '',
        line: location().start.line,
      };
    }
  / !SectionHeading _ "-" _ link:MarkdownLink desc:(_ Colon _ $[^\n]+)? EOL?
    {
      return {
        type: 'GroundingPlainLink',
        label: link.label,
        link: link.link,
        description: desc ? desc[3].trim() : '',
        line: location().start.line,
      };
    }
  / !SectionHeading _ "-" _ raw:$[^\n]+ EOL?
    {
      return {
        type: 'InvalidGroundingItem',
        raw: '- ' + raw.trim(),
        line: location().start.line,
      };
    }
  / !SectionHeading NonEmptyLine { return null; }

// --- Signature ---

SignatureSection
  = "##" [ \t]+ "Signature"i _ EOL?
    items:SignatureItem*
    {
      return {
        type: 'SignatureSection',
        name: 'Signature',
        line: location().start.line,
        items: items.filter(Boolean),
      };
    }

SignatureItem
  = !SectionHeading BlankLine { return null; }
  / !SectionHeading "-" _ field:("Input"i / "Output"i / "Effects"i / "Effect"i) _ Colon _ parts:StepsInlinePart* EOL?
    {
      const key = field.toLowerCase().startsWith('effect') ? 'effects' : field.toLowerCase();
      const val = parts.map((p) => p.raw).join('').trim();
      const links = parts.filter((p) => p.type === 'Link');
      return { type: 'SignatureField', field: key, value: val, raw: `- ${field}: ${val}`, links, line: location().start.line };
    }
  / !SectionHeading line:NonEmptyLine
    { return { type: 'TextLine', raw: line.trim(), line: location().start.line }; }

// --- Examples ---

ExamplesSection
  = "##" [ \t]+ ("Examples"i / "Example"i) _ EOL?
    items:ExampleItem*
    {
      return {
        type: 'ExamplesSection',
        name: 'Examples',
        line: location().start.line,
        items: items.filter(Boolean),
      };
    }

ExampleItem
  = !SectionHeading BlankLine { return null; }
  / !SectionHeading block:FencedCodeBlock
    { return { type: 'ExampleCodeBlock', raw: block.raw, line: block.line }; }
  / !SectionHeading "-" _ field:("Example Input"i / "Input"i / "Example Output"i / "Output"i) _ Colon _ val:$[^\n]+ EOL?
    {
      const key = field.toLowerCase().includes('output') ? 'output' : 'input';
      return { type: 'ExampleField', field: key, value: val.trim(), raw: `- ${field}: ${val.trim()}`, line: location().start.line };
    }
  / !SectionHeading line:NonEmptyLine
    { return { type: 'TextLine', raw: line.trim(), line: location().start.line }; }

// --- Steps ---

StepsSection
  = "##" [ \t]+ "Steps"i _ EOL?
    items:StepsItem*
    {
      return {
        type: 'StepsSection',
        name: 'Steps',
        line: location().start.line,
        items,
      };
    }

StepsItem
  = !SectionHeading block:FencedCodeBlock
    { return { type: 'CodeBlock', raw: block.raw, line: block.line }; }
  / !SectionHeading parts:StepsInlinePart* EOL
    {
      const raw = parts.map((p) => p.raw).join('');
      const links = parts.filter((p) => p.type === 'Link');
      return { type: 'StepLine', raw, links, line: location().start.line };
    }
  / !SectionHeading parts:StepsInlinePart+ EOF
    {
      const raw = parts.map((p) => p.raw).join('');
      const links = parts.filter((p) => p.type === 'Link');
      return { type: 'StepLine', raw, links, line: location().start.line };
    }

StepsInlinePart
  = link:MarkdownLink
    { return { type: 'Link', label: link.label, link: link.link, raw: link.raw, line: location().start.line }; }
  / ch:$[^\n\[]+
    { return { type: 'Text', raw: ch }; }
  / "["
    { return { type: 'Text', raw: '[' }; }

// --- TestSuites ---

TestSuitesSection
  = "##" [ \t]+ "TestSuites"i _ EOL?
    items:TestSuitesItem*
    {
      return {
        type: 'TestSuitesSection',
        name: 'TestSuites',
        line: location().start.line,
        items: items.filter(Boolean),
      };
    }

TestSuitesItem
  = !SectionHeading BlankLine { return null; }
  / !SectionHeading "###" _ "Suite"i _ Colon _ name:SuiteName target:(_ "->" _ SuiteTarget)? _ EOL?
    {
      return {
        type: 'SuiteHeader',
        name,
        target: target ? target[3] : undefined,
        line: location().start.line,
      };
    }
  / !SectionHeading "###" raw:$[^\n]* EOL?
    {
      return {
        type: 'InvalidSuiteHeader',
        raw: '###' + raw,
        line: location().start.line,
      };
    }
  / !SectionHeading "-" _ id:BracketedId _ title:TestCaseTitle _ Colon _ desc:$[^\n]+ EOL?
    {
      return {
        type: 'TestCaseEntry',
        id,
        title: title.trim(),
        description: desc.trim(),
        line: location().start.line,
      };
    }
  / !SectionHeading "-" _ raw:$[^\n]+ EOL?
    {
      return {
        type: 'InvalidTestCaseEntry',
        raw: '- ' + raw.trim(),
        line: location().start.line,
      };
    }
  / !SectionHeading NonEmptyLine { return null; }

SuiteName
  = "`" chars:$[^`\n]+ "`" { return chars.trim(); }
  / chars:$(!("->" / "\n") .)+ { return chars.trim(); }

SuiteTarget
  = "`" chars:$[^`\n]+ "`" { return chars.trim(); }
  / chars:$[^\s\n]+ { return chars.trim(); }

TestCaseTitle
  = $(!(":" / "：" / "\n") .)+

// --- Reference Implementation (optional section on all node kinds) ---

ReferenceImplementationSection
  = "##" [ \t]+ ("Reference Implementation"i / "Reference Implementations"i / "References"i / "Reference"i) _ EOL?
    items:ReferenceItem*
    {
      return {
        type: 'ReferenceImplementationSection',
        name: 'Reference Implementation',
        line: location().start.line,
        items,
        raw: items.map((i) => i.raw).join('\n'),
      };
    }

ReferenceItem
  = !SectionHeading block:FencedCodeBlock
    { return block; }
  / !SectionHeading parts:StepsInlinePart* EOL
    {
      const raw = parts.map((p) => p.raw).join('');
      const links = parts.filter((p) => p.type === 'Link');
      return { type: 'ReferenceLine', raw, links, line: location().start.line };
    }
  / !SectionHeading parts:StepsInlinePart+ EOF
    {
      const raw = parts.map((p) => p.raw).join('');
      const links = parts.filter((p) => p.type === 'Link');
      return { type: 'ReferenceLine', raw, links, line: location().start.line };
    }

// --- Notes (optional freeform section on all node kinds) ---

NotesSection
  = "##" [ \t]+ ("Notes"i / "Note"i) _ EOL?
    items:GenericLine*
    {
      return {
        type: 'NotesSection',
        name: 'Notes',
        line: location().start.line,
        raw: items.join('\n'),
      };
    }

// --- Generic fallback section ---

GenericSection
  = h:SectionHeading items:GenericLine*
    {
      return {
        type: 'GenericSection',
        name: h.title,
        line: h.line,
        raw: items.join('\n'),
      };
    }

GenericLine
  = !SectionHeading block:FencedCodeBlock { return block.raw; }
  / !SectionHeading line:AnyLine { return line; }

// ============================================================================
// Shared Lexical Primitives
// ============================================================================

FencedCodeBlock
  = open:("```" [^\n]* EOL)
    body:(!("```" _ (EOL / EOF)) AnyLine)*
    close:("```" [^\n]* EOL?)?
    {
      const language = open[1].join('').trim();
      const code = body.map((b) => b[1]).join('\n');
      const raw = [
        open[0] + open[1].join(''),
        ...body.map((b) => b[1]),
        ...(close ? [close[0] + close[1].join('')] : []),
      ].join('\n');
      return { type: 'CodeBlock', language, code, raw, line: location().start.line };
    }

VisibilityToken
  = "`" v:("export" / "internal") "`" { return v; }
  / v:("export" / "internal") !IdentifierChar { return v; }

InlineCodeOrIdent
  = "`" chars:$[^`\n]+ "`" { return chars.trim(); }
  / chars:$[^:：\s\n]+ { return chars.trim(); }

BracketedId
  = "`[" id:$[A-Za-z0-9_-]+ "]`" { return id; }
  / "[" id:$[A-Za-z0-9_-]+ "]" { return id; }

MarkdownLink
  = "[" label:$[^\[\]\n]+ "](" link:$[^)\n]+ ")"
    { return { label: label.trim(), link: link.trim(), raw: `[${label}](${link})` }; }

Colon = ":" / "："

BlankLine = [ \t]* EOL

NonEmptyLine
  = line:$[^\n]+ EOL? { return line; }

AnyLine
  = line:$[^\n]* EOL { return line; }
  / line:$[^\n]+ EOF { return line; }

_ = [ \t]*
EOL = "\r\n" / "\n"
EOF = !.
