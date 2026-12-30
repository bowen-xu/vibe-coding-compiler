export type SpecKind = 'module' | 'algorithm';
export type Visibility = 'export' | 'internal';
export type DiagnosticSeverity = 'error' | 'warning';
export type NodeHealth = 'healthy' | 'warning' | 'error';

export interface SourceLocation {
  file: string;
  line: number;
}

export interface Diagnostic {
  code: string;
  severity: DiagnosticSeverity;
  message: string;
  nodeId?: string;
  file?: string;
  line?: number;
  hint?: string;
}

export interface DataItem {
  name: string;
  visibility: Visibility;
  description: string;
  line: number;
}

export interface InvariantItem {
  id: string;
  statement: string;
  line: number;
}

export interface GroundingSubmoduleRef {
  label: string;
  link: string;
  description: string;
  line: number;
}

export interface GroundingAlgorithmRef {
  label: string;
  link: string;
  visibility: Visibility;
  description: string;
  line: number;
}

export interface TestCaseSpec {
  id: string;
  title: string;
  description: string;
  line: number;
}

export interface TestSuiteSpec {
  name: string;
  target?: string;
  cases: TestCaseSpec[];
  line: number;
}

export interface LinkRef {
  label: string;
  link: string;
  line: number;
}

export interface ModuleLimits {
  maxSubmodules?: number;
  maxAlgorithms?: number;
}

export interface AlgorithmLimits {
  maxLines?: number;
}

export interface ParsedModuleSpec {
  kind: 'module';
  isArchRoot: boolean;
  id: string;
  target: string;
  language?: string;
  depends: string[];
  limits: ModuleLimits;
  filePath: string;
  relPath: string;
  contentHash: string;
  rawContent: string;
  responsibility: string;
  nonGoals: string[];
  data: DataItem[];
  invariants: InvariantItem[];
  submodules: GroundingSubmoduleRef[];
  algorithms: GroundingAlgorithmRef[];
  testSuites: TestSuiteSpec[];
  sections: string[];
}

export interface SignatureSpec {
  input: string;
  output: string;
  effects: string;
  raw: string;
}

export interface ParsedAlgorithmSpec {
  kind: 'algorithm';
  id: string;
  module: string;
  target: string;
  language?: string;
  recursive: boolean;
  limits: AlgorithmLimits;
  filePath: string;
  relPath: string;
  contentHash: string;
  signatureHash: string;
  rawContent: string;
  signature: SignatureSpec;
  invariants: InvariantItem[];
  stepsRaw: string;
  callLinks: LinkRef[];
  testSuites: TestSuiteSpec[];
  sections: string[];
}

export type ParsedSpec = ParsedModuleSpec | ParsedAlgorithmSpec;

export interface ParseResult {
  spec?: ParsedSpec;
  diagnostics: Diagnostic[];
}

// --- VccGraph Intermediate Representation ---

export interface ModuleNode {
  nodeType: 'module';
  isArchRoot: boolean;
  id: string;
  parentModuleId: string | null;
  filePath: string;
  relPath: string;
  target: string;
  declaredLanguage?: string;
  language: string;
  depends: string[];
  limits: ModuleLimits;
  responsibility: string;
  nonGoals: string[];
  data: DataItem[];
  localInvariants: InvariantItem[];
  inheritedInvariantIds: string[];
  childModuleIds: string[];
  algorithmIds: string[];
  testSuiteIds: string[];
  contentHash: string;
  health: NodeHealth;
  rawContent: string;
}

export interface AlgorithmNode {
  nodeType: 'algorithm';
  id: string;
  moduleId: string;
  visibility: Visibility | 'unregistered';
  filePath: string;
  relPath: string;
  target: string;
  declaredLanguage?: string;
  language: string;
  recursive: boolean;
  limits: AlgorithmLimits;
  signature: SignatureSpec;
  stepsRaw: string;
  localInvariants: InvariantItem[];
  inheritedInvariantIds: string[];
  calleeIds: string[];
  testSuiteIds: string[];
  contentHash: string;
  signatureHash: string;
  health: NodeHealth;
  rawContent: string;
}

export interface InvariantNode {
  nodeType: 'invariant';
  id: string;
  ownerId: string;
  ownerKind: SpecKind;
  statement: string;
  file: string;
  line: number;
}

export interface TestCaseNode {
  nodeType: 'testcase';
  id: string;
  suiteId: string;
  ownerId: string;
  title: string;
  description: string;
  file: string;
  line: number;
  status: 'unknown' | 'passed' | 'failed' | 'missing' | 'skipped';
}

export interface TestSuiteNode {
  nodeType: 'testsuite';
  id: string;
  name: string;
  ownerId: string;
  ownerKind: SpecKind;
  declaredTarget?: string;
  target: string;
  caseIds: string[];
  file: string;
  line: number;
}

export type GraphEdgeType =
  | 'CONTAINS'
  | 'GROUNDS'
  | 'DEPENDS'
  | 'CALLS'
  | 'VERIFIES'
  | 'VIOLATION';

export interface GraphEdge {
  id: string;
  type: GraphEdgeType;
  from: string;
  to: string;
  visibility?: Visibility;
  label?: string;
  file?: string;
  line?: number;
}

export interface VccGraph {
  version: '0.1';
  rootDir: string;
  generatedAt: string;
  archRootId: string | null;
  defaultLanguage: string | null;
  rootModuleIds: string[];
  modules: Record<string, ModuleNode>;
  algorithms: Record<string, AlgorithmNode>;
  invariants: Record<string, InvariantNode>;
  testSuites: Record<string, TestSuiteNode>;
  testCases: Record<string, TestCaseNode>;
  edges: GraphEdge[];
  diagnostics: Diagnostic[];
}

// --- Agent Query & Audit Results ---

export interface OverviewNode {
  id: string;
  isArchRoot: boolean;
  target: string;
  language: string;
  responsibility: string;
  nonGoals: string[];
  exportedAlgorithms: Array<{ id: string; target: string }>;
  internalAlgorithmCount: number;
  invariantCount: number;
  health: NodeHealth;
  children: OverviewNode[];
}

export interface SearchHit {
  kind: 'module' | 'algorithm' | 'invariant' | 'testcase';
  id: string;
  ownerId?: string;
  visibility?: Visibility | 'unregistered';
  file: string;
  summary: string;
}

export interface SubgraphSlice {
  algorithm: {
    id: string;
    moduleId: string;
    visibility: Visibility | 'unregistered';
    target: string;
    language: string;
    file: string;
    limits: AlgorithmLimits;
    signature: SignatureSpec;
    steps: string;
    testSuites: Array<{
      name: string;
      target: string;
      cases: Array<{ id: string; title: string; description: string }>;
    }>;
  };
  owningModule: {
    id: string;
    responsibility: string;
    nonGoals: string[];
    data: DataItem[];
    depends: string[];
  } | null;
  inheritedInvariants: Array<{
    id: string;
    ownerId: string;
    statement: string;
  }>;
  callees: Array<{
    id: string;
    moduleId: string;
    visibility: Visibility | 'unregistered';
    target: string;
    signature: SignatureSpec;
    exportedData: DataItem[];
  }>;
  writeFence: string[];
}

export interface ImpactReport {
  sourceId: string;
  sourceKind: SpecKind;
  affectedModules: string[];
  affectedAlgorithms: string[];
  affectedTestCases: string[];
}

export interface CompilationPlanLevel {
  level: number;
  algorithms: Array<{
    id: string;
    moduleId: string;
    target: string;
    testFiles: string[];
    dependsOn: string[];
  }>;
}

export interface CompilationPlan {
  hasCycle: boolean;
  cycleNodes: string[];
  levels: CompilationPlanLevel[];
}

export interface CodeAuditEntry {
  algorithmId: string;
  targetFile: string;
  exists: boolean;
  lineCount: number;
  maxLines?: number;
  splitRequired: boolean;
  actualImports: string[];
  illegalImports: string[];
  testSuites: Array<{
    name: string;
    targetFile: string;
    exists: boolean;
    expectedCaseIds: string[];
    foundCaseIds: string[];
    missingCaseIds: string[];
    skippedCaseIds: string[];
    emptyAssertionCaseIds: string[];
    failedCaseIds: string[];
  }>;
}

export interface CodeAuditReport {
  ok: boolean;
  entries: CodeAuditEntry[];
  diagnostics: Diagnostic[];
}

// --- Language Tooling Reports (diff, refs, rename, fmt) ---

export interface ModuleDiffChange {
  id: string;
  file: string;
  changes: string[];
  dependsAdded: string[];
  dependsRemoved: string[];
  dataAdded: string[];
  dataRemoved: string[];
}

export interface AlgorithmDiffChange {
  id: string;
  file: string;
  visibility: Visibility | 'unregistered';
  breaking: boolean;
  changes: string[];
  calleesAdded: string[];
  calleesRemoved: string[];
  testCasesAdded: string[];
  testCasesRemoved: string[];
}

export interface GraphDiffReport {
  baseLabel: string;
  hasChanges: boolean;
  hasBreakingChanges: boolean;
  modules: {
    added: Array<{ id: string; file: string }>;
    removed: Array<{ id: string; file: string }>;
    renamed: Array<{ fromId: string; toId: string; fromFile: string; toFile: string }>;
    modified: ModuleDiffChange[];
  };
  algorithms: {
    added: Array<{ id: string; file: string; visibility: Visibility | 'unregistered' }>;
    removed: Array<{ id: string; file: string; visibility: Visibility | 'unregistered' }>;
    renamed: Array<{ fromId: string; toId: string; fromFile: string; toFile: string }>;
    modified: AlgorithmDiffChange[];
  };
  invariants: {
    added: Array<{ id: string; ownerId: string; statement: string }>;
    removed: Array<{ id: string; ownerId: string; statement: string }>;
    modified: Array<{ id: string; ownerId: string; before: string; after: string }>;
  };
}

export interface SymbolDefinition {
  kind: 'module' | 'algorithm' | 'invariant' | 'type';
  id: string;
  ownerId?: string;
  visibility?: Visibility | 'unregistered';
  file: string;
  line: number;
  summary: string;
}

export interface SymbolReference {
  kind: 'CONTAINS' | 'DEPENDS' | 'GROUNDS' | 'CALLS' | 'INHERITS' | 'TYPE_REF';
  fromId: string;
  file: string;
  line?: number;
  detail: string;
}

export interface SymbolReferencesReport {
  symbol: string;
  definitions: SymbolDefinition[];
  references: SymbolReference[];
}

export interface RenameFileAction {
  kind: 'rename_file' | 'rename_dir' | 'edit_file';
  from: string;
  to?: string;
  description: string;
}

export interface RenameReport {
  ok: boolean;
  dryRun: boolean;
  nodeKind: SpecKind;
  oldId: string;
  newId: string;
  actions: RenameFileAction[];
  diagnostics: Diagnostic[];
}

export interface FormatReport {
  ok: boolean;
  checkOnly: boolean;
  checkedFiles: number;
  changedFiles: string[];
}
