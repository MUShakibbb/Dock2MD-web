export interface RuntimeVersions {
  dock2md?: string | null;
  rdkit?: string | null;
  plip?: string | null;
  openbabel?: string | null;
  yaml?: string | null;
  numpy?: string | null;
}

export interface HealthResponse {
  status: string;
  max_upload_mb: number;
  max_batch_upload_mb?: number;
  max_live_poses?: number;
  max_batch_build_files?: number;
  max_batch_build_complexes?: number;
  versions: RuntimeVersions;
}

export interface SamplePreset {
  id: string;
  title: string;
  badge?: string;
  expected_outcome?: 'success' | 'refused';
  mode?: 'docking' | 'complexes' | 'interactions_csv';
  kind?: string;
  description?: string;
  pose_kind?: string;
  engine?: string;
  pose?: string;
  yaml_template?: string;
  profile_csv_text?: string;
  yaml?: string;
}

export interface SamplesCatalog {
  reconstruct: SamplePreset[];
  build: SamplePreset[];
  existing_docking: SamplePreset[];
  validate_config: SamplePreset[];
}

export interface BaseOutcome {
  ok: boolean;
  returncode: number;
  outcome: string;
  outcome_detail?: string;
  error?: string | null;
  expected?: string | null;
  found?: string | null;
  suggestion?: string | null;
  elapsed_sec: number;
  cli_command?: string;
  stdout?: string;
  stderr?: string;
}

export interface ChiralCenter {
  atom_idx: number;
  label: string;
}

export interface LigandStats {
  total_atoms?: number;
  heavy_atoms?: number;
  explicit_hydrogens?: number;
  net_formal_charge?: number;
  formula?: string;
  canonical_smiles?: string;
  chiral_centers?: ChiralCenter[];
}

export interface ReconstructResponse extends BaseOutcome {
  output_filename?: string | null;
  reconstructed_sdf?: string | null;
  output_sha256?: string | null;
  input_pose_sha256?: string | null;
  input_reference_sha256?: string | null;
  ligand_stats?: LigandStats;
}

export interface BuildResponse extends BaseOutcome {
  output_filename?: string | null;
  complex_pdb?: string | null;
  output_sha256?: string | null;
  atom_counts?: {
    protein_atoms: number;
    ligand_atoms: number;
  };
}

export interface BatchBuiltComplex {
  filename: string;
  stem: string;
  protein_atoms: number;
  ligand_atoms: number;
  sha256: string;
}

export interface BatchFailedItem {
  file: string;
  pose?: number | null;
  reason: string;
  kind?: string;
}

export interface BatchBuildResponse extends BaseOutcome {
  job_id?: string;
  has_zip?: boolean;
  total_inputs?: number;
  expected_complexes?: number;
  docking_file_count?: number;
  ligand_file_count?: number;
  built_count: number;
  failed_count: number;
  skipped_count?: number;
  built_complexes: BatchBuiltComplex[];
  failed_items: (BatchFailedItem | string)[];
  skipped_items?: (BatchFailedItem | string)[];
  preview_filename?: string;
  preview_pdb?: string;
  has_manifest?: boolean;
}

export interface InteractionRow {
  identifier: string;
  pose: string;
  docking_engine?: string;
  score_name?: string;
  score_value?: string;
  protein_chain: string;
  protein_resname: string;
  protein_resnum: string;
  ligand_chain?: string;
  ligand_resname?: string;
  ligand_resnum?: string;
  interaction_type: string;
  distance: string;
  angle?: string;
  chemistry_basis?: string;
  details?: string;
}

export interface CoordinateRow {
  identifier: string;
  pose: string;
  protein_chain: string;
  protein_resname: string;
  protein_resnum: string;
  interaction_type: string;
  ligand_feature?: string;
  ligand_x: string;
  ligand_y: string;
  ligand_z: string;
  protein_x: string;
  protein_y: string;
  protein_z: string;
  water_x?: string;
  water_y?: string;
  water_z?: string;
}

export interface RankingRow {
  final_rank: string;
  compound_id: string;
  representative_pose: string;
  interaction_eligibility_pass: string;
  interaction_eligibility_failure_reason?: string;
  docking_engine?: string;
  docking_score?: string;
  ranking_strategy?: string;
  [key: string]: string | undefined;
}

export interface ExistingDockingResponse extends BaseOutcome {
  mode: 'docking' | 'complexes' | 'interactions_csv';
  job_id?: string;
  has_zip?: boolean;
  sanitized_yaml?: string;
  interactions: InteractionRow[];
  interactions_total?: number;
  summary: Record<string, string>[];
  summary_total?: number;
  coordinates: CoordinateRow[];
  coordinates_total?: number;
  ranking: RankingRow[];
  ranking_total?: number;
  complex_keys?: string[];
  complexes: Record<string, string>;
  run_manifest?: Record<string, unknown> | null;
  provenance_md?: string | null;
  citation_txt?: string | null;
}

export interface JobCreateResponse {
  job_id: string;
  status: 'queued' | 'running' | 'done' | 'error';
  max_live_poses: number;
}

export interface BatchJobCreateResponse {
  job_id: string;
  status: 'queued' | 'running' | 'done' | 'error';
  max_batch_build_files: number;
  max_batch_build_complexes: number;
}

export interface JobStatusResponse<T = ExistingDockingResponse> {
  job_id: string;
  status: 'queued' | 'running' | 'done' | 'error';
  poses_completed: number;
  total_files: number;
  last_log: string;
  elapsed_sec: number;
  error?: string | null;
  result?: T;
}

export interface ValidateConfigResponse extends BaseOutcome {}
