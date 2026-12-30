export type SpecKind = 'module' | 'data-structure' | 'algorithm';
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

export interface FieldItem {
  name: string;
  typeExpr: string;
  description: string;
  links: LinkRef[];
  line: number;
}

export interface GroundingDataStructureRef {
  label: string;
  link: string;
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

export interface ReferenceLink {
  label: string;
  url: string;
  line: number;
}

export interface ReferenceCodeSnippet {
  language: string;
  code: string;
  raw: string;
  line: number;
}

export interface ReferenceImplementationSpec {
  raw: string;
  links: ReferenceLink[];
  snippets: ReferenceCodeSnippet[];
}

export interface ModuleLimits {
  maxSubmodules?: number;
  maxDataStructures?: number;
  maxAlgorithms?: number;
}

export interface DataStructureLimits {
  maxLines?: number;
}

export interface AlgorithmLimits {
  maxLines?: number;
}

export interface ParsedModuleSpec {
  kind: 'module';
  isArchRoot: boolean;
  external: boolean;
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
  invariants: InvariantItem[];
  submodules: GroundingSubmoduleRef[];
  dataStructures: GroundingDataStructureRef[];
  algorithms: GroundingAlgorithmRef[];
  testSuites: TestSuiteSpec[];
  referenceImplementation: ReferenceImplementationSpec;
  notes: string;
  sections: string[];
}

export interface ParsedDataStructureSpec {
  kind: 'data-structure';
  external: boolean;
  id: string;
  module: string;
  target: string;
  language?: string;
  limits: DataStructureLimits;
  filePath: string;
  relPath: string;
  contentHash: string;
  fieldsHash: string;
  rawContent: string;
  description: string;
  nonGoals: string[];
  fields: FieldItem[];
  invariants: InvariantItem[];
  refLinks: LinkRef[];
  testSuites: TestSuiteSpec[];
  referenceImplementation: ReferenceImplementationSpec;
  notes: string;
  sections: string[];
}

export interface SignatureSpec {
  input: string;
  output: string;
  effects: string;
  raw: string;
  links: LinkRef[];
}

export interface AlgorithmExample {
  input: string;
  output: string;
  line: number;
}

export interface ParsedAlgorithmSpec {
  kind: 'algorithm';
  external: boolean;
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
  description: string;
  nonGoals: string[];
  examples: AlgorithmExample[];
  examplesRaw: string;
  invariants: InvariantItem[];
  stepsRaw: string;
  callLinks: LinkRef[];
  testSuites: TestSuiteSpec[];
  referenceImplementation: ReferenceImplementationSpec;
  notes: string;
  sections: string[];
}

export type ParsedSpec = ParsedModuleSpec | ParsedDataStructureSpec | ParsedAlgorithmSpec;

export interface ParseResult {
  spec?: ParsedSpec;
  diagnostics: Diagnostic[];
}

// --- VccGraph Intermediate Representation ---

export interface ModuleNode {
  nodeType: 'module';
  isArchRoot: boolean;
  external: boolean;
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
  localInvariants: InvariantItem[];
  inheritedInvariantIds: string[];
  childModuleIds: string[];
  dataStructureIds: string[];
  algorithmIds: string[];
  testSuiteIds: string[];
  referenceImplementation: ReferenceImplementationSpec;
  notes: string;
  contentHash: string;
  health: NodeHealth;
  rawContent: string;
}

export interface DataStructureNode {
  nodeType: 'data-structure';
  external: boolean;
  id: string;
  name: string;
  moduleId: string;
  visibility: Visibility | 'unregistered';
  filePath: string;
  relPath: string;
  target: string;
  declaredLanguage?: string;
  language: string;
  limits: DataStructureLimits;
  description: string;
  nonGoals: string[];
  fields: FieldItem[];
  localInvariants: InvariantItem[];
  inheritedInvariantIds: string[];
  usedDataStructureIds: string[];
  testSuiteIds: string[];
  referenceImplementation: ReferenceImplementationSpec;
  notes: string;
  contentHash: string;
  fieldsHash: string;
  health: NodeHealth;
  rawContent: string;
}

export interface AlgorithmNode {
  nodeType: 'algorithm';
  external: boolean;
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
  description: string;
  nonGoals: string[];
  examples: AlgorithmExample[];
  examplesRaw: string;
  stepsRaw: string;
  localInvariants: InvariantItem[];
  inheritedInvariantIds: string[];
  calleeIds: string[];
  usedDataStructureIds: string[];
  testSuiteIds: string[];
  referenceImplementation: ReferenceImplementationSpec;
  notes: string;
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
  | 'USES'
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
  dataStructures: Record<string, DataStructureNode>;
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
  external: boolean;
  target: string;
  language: string;
  responsibility: string;
  nonGoals: string[];
  exportedDataStructures: Array<{ id: string; name: string; target: string }>;
  internalDataStructureCount: number;
  exportedAlgorithms: Array<{ id: string; target: string }>;
  internalAlgorithmCount: number;
  invariantCount: number;
  health: NodeHealth;
  children: OverviewNode[];
}

export interface SearchHit {
  kind: 'module' | 'data-structure' | 'algorithm' | 'invariant' | 'testcase';
  id: string;
  ownerId?: string;
  visibility?: Visibility | 'unregistered';
  file: string;
  summary: string;
}

export interface DataStructureSliceView {
  id: string;
  name: string;
  moduleId: string;
  external: boolean;
  visibility: Visibility | 'unregistered';
  target: string;
  language: string;
  file: string;
  description: string;
  fields: Array<{ name: string; typeExpr: string; description: string }>;
  invariants: Array<{ id: string; statement: string }>;
  referenceImplementation: ReferenceImplementationSpec;
  notes: string;
}

export interface SubgraphSlice {
  kind: 'algorithm' | 'data-structure';
  algorithm?: {
    id: string;
    moduleId: string;
    external: boolean;
    visibility: Visibility | 'unregistered';
    target: string;
    language: string;
    file: string;
    limits: AlgorithmLimits;
    description: string;
    nonGoals: string[];
    signature: SignatureSpec;
    examples: AlgorithmExample[];
    steps: string;
    referenceImplementation: ReferenceImplementationSpec;
    notes: string;
    testSuites: Array<{
      name: string;
      target: string;
      cases: Array<{ id: string; title: string; description: string }>;
    }>;
  };
  dataStructure?: {
    id: string;
    name: string;
    moduleId: string;
    external: boolean;
    visibility: Visibility | 'unregistered';
    target: string;
    language: string;
    file: string;
    limits: DataStructureLimits;
    description: string;
    nonGoals: string[];
    fields: Array<{ name: string; typeExpr: string; description: string }>;
    referenceImplementation: ReferenceImplementationSpec;
    notes: string;
    testSuites: Array<{
      name: string;
      target: string;
      cases: Array<{ id: string; title: string; description: string }>;
    }>;
  };
  owningModule: {
    id: string;
    external: boolean;
    responsibility: string;
    nonGoals: string[];
    referenceImplementation: ReferenceImplementationSpec;
    notes: string;
    dataStructures: DataStructureSliceView[];
    depends: string[];
  } | null;
  inheritedInvariants: Array<{
    id: string;
    ownerId: string;
    statement: string;
  }>;
  usedDataStructures: DataStructureSliceView[];
  callees: Array<{
    id: string;
    moduleId: string;
    external: boolean;
    visibility: Visibility | 'unregistered';
    target: string;
    signature: SignatureSpec;
    exportedDataStructures: DataStructureSliceView[];
  }>;
  writeFence: string[];
  incremental?: IncrementalSliceContext;
}

export interface ImpactReport {
  sourceId: string;
  sourceKind: SpecKind;
  affectedModules: string[];
  affectedDataStructures: string[];
  affectedAlgorithms: string[];
  affectedTestCases: string[];
}

export interface CompilationPlanLevel {
  level: number;
  items: Array<{
    kind: 'data-structure' | 'algorithm';
    id: string;
    moduleId: string;
    target: string;
    testFiles: string[];
    dependsOn: string[];
  }>;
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

// --- Incremental Build Lockfile & Status (.vcc/lock.json) ---

export type NodeBuildState =
  | 'CLEAN'
  | 'NOTES_ONLY'
  | 'NEW'
  | 'SPEC_CHANGED'
  | 'UPSTREAM_CHANGED'
  | 'CODE_REFINED'
  | 'DRIFTED';

export interface LockedNodeSnapshot {
  visibility: Visibility | 'unregistered';
  language: string;
  target: string;
  description: string;
  nonGoals: string[];
  signature?: {
    input: string;
    output: string;
    effects: string;
  };
  fields?: Array<{
    name: string;
    typeExpr: string;
    description: string;
  }>;
  steps?: string;
  invariantIds: string[];
  examples?: Array<{ input: string; output: string }>;
  testSuites: Array<{
    name: string;
    target: string;
    cases: Array<{ id: string; title: string; description: string }>;
  }>;
}

export interface LockedNodeEntry {
  kind: 'data-structure' | 'algorithm';
  moduleId: string;
  specFile: string;
  specHash: string;
  coreSpecHash: string;
  contractHash: string;
  testsHash: string;
  upstreamContractHashes: Record<string, string>;
  targetFile: string;
  targetHash: string;
  testFiles: Record<string, string>;
}

export interface VccLockFile {
  lockVersion: '1';
  nodes: Record<string, LockedNodeEntry>;
}

export interface VccSnapshotCache {
  cacheVersion: '1';
  invariants: Record<string, string>;
  nodes: Record<string, LockedNodeSnapshot>;
}

export interface NodeStatusEntry {
  id: string;
  kind: 'data-structure' | 'algorithm';
  moduleId: string;
  specFile: string;
  targetFile: string;
  state: NodeBuildState;
  dirty: boolean;
  contractChanged: boolean;
  testsChanged: boolean;
  reasons: string[];
  changedUpstreams: string[];
}

export interface RemovedLockedNodeDetail {
  id: string;
  specFile: string;
  targetFile: string;
  testFiles: string[];
  claimedByNodeId?: string;
}

export interface WorkspaceStatusReport {
  lockExists: boolean;
  lockFile: string;
  clean: boolean;
  counts: Record<NodeBuildState, number>;
  nodes: NodeStatusEntry[];
  removedLockedNodes: string[];
  removedLockedDetails: RemovedLockedNodeDetail[];
  diagnostics: Diagnostic[];
}

export interface IncrementalSpecDelta {
  hasPreviousSnapshot: boolean;
  contractChanged: boolean;
  descriptionChanged: boolean;
  stepsChanged: boolean;
  invariantsChanged: boolean;
  examplesChanged: boolean;
  testsChanged: boolean;
  signatureChanges: string[];
  fieldsAdded: string[];
  fieldsRemoved: string[];
  fieldsModified: string[];
  invariantsAdded: string[];
  invariantsRemoved: string[];
  testCasesAdded: string[];
  testCasesRemoved: string[];
  testCasesModified: string[];
  stepsDiff: string[];
}

export interface IncrementalUpstreamDelta {
  id: string;
  kind: 'data-structure' | 'algorithm';
  summary: string[];
}

export interface IncrementalTestPolicy {
  testsReadOnly: boolean;
  twoStageRequired: boolean;
  editableTestFiles: string[];
  readOnlyTestFiles: string[];
  rationale: string;
}

export interface IncrementalSliceContext {
  mode: 'create' | 'patch';
  state: NodeBuildState;
  reasons: string[];
  specDelta: IncrementalSpecDelta;
  upstreamDeltas: IncrementalUpstreamDelta[];
  existingTarget: {
    path: string;
    exists: boolean;
    content?: string;
  };
  existingTests: Array<{
    path: string;
    exists: boolean;
    readOnly: boolean;
    content?: string;
  }>;
  testPolicy: IncrementalTestPolicy;
}

export interface LockWriteReport {
  ok: boolean;
  lockFile: string;
  lockedNodeIds: string[];
  prunedNodeIds: string[];
  diagnostics: Diagnostic[];
}

// --- Language Tooling Reports (diff, refs, rename, fmt) ---

export interface ModuleDiffChange {
  id: string;
  file: string;
  changes: string[];
  dependsAdded: string[];
  dependsRemoved: string[];
}

export interface DataStructureDiffChange {
  id: string;
  name: string;
  file: string;
  visibility: Visibility | 'unregistered';
  breaking: boolean;
  changes: string[];
  fieldsAdded: string[];
  fieldsRemoved: string[];
  fieldsModified: string[];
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
  dataStructures: {
    added: Array<{ id: string; name: string; file: string; visibility: Visibility | 'unregistered' }>;
    removed: Array<{ id: string; name: string; file: string; visibility: Visibility | 'unregistered' }>;
    renamed: Array<{ fromId: string; toId: string; fromFile: string; toFile: string }>;
    modified: DataStructureDiffChange[];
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
  kind: 'module' | 'data-structure' | 'algorithm' | 'invariant';
  id: string;
  ownerId?: string;
  visibility?: Visibility | 'unregistered';
  file: string;
  line: number;
  summary: string;
}

export interface SymbolReference {
  kind: 'CONTAINS' | 'DEPENDS' | 'GROUNDS' | 'CALLS' | 'USES' | 'INHERITS' | 'TYPE_REF';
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
