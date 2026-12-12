/** Row types for supabase/migrations/*.sql. Keep in sync with the migrations. */

export type HazardType = 'flood' | 'earthquake' | 'wildfire' | 'landslide' | 'storm' | 'other';
/** command-center R3: pending → dispatched → accepted → on_scene → (transporting) → done · any open → problem.
 *  in_progress = old backup path (request_backup), kept. */
export type CaseStatus =
  | 'pending' | 'dispatched' | 'accepted' | 'in_progress' | 'on_scene' | 'transporting' | 'problem' | 'done';
export type TeamStatus = 'available' | 'busy' | 'offline';
export type UnitRole = 'lead' | 'support';
/** dispatcher = กอ.ปภ. command centre (.kiro/specs/command-center R1, migration 20261119050000) */
export type MemberRole = 'leader' | 'member' | 'dispatcher';
export type TeamKind = 'command' | 'rescue' | 'medical' | 'usar' | 'fire' | 'boat' | 'other';
export const TEAM_KINDS: TeamKind[] = ['command', 'rescue', 'medical', 'usar', 'fire', 'boat', 'other'];
export const OUTCOMES = ['rescued', 'hospital', 'supplies', 'evacuated', 'handed_over', 'not_found', 'false_report', 'other'] as const;
export type Outcome = (typeof OUTCOMES)[number];
export type DispatchStatus =
  | 'requested' | 'offered' | 'accepted' | 'en_route' | 'on_scene' | 'transporting' | 'problem' | 'completed' | 'declined'
  | 'cancelled';
export const DISPATCH_STATUSES: DispatchStatus[] =
  ['requested', 'offered', 'accepted', 'en_route', 'on_scene', 'transporting', 'problem', 'completed', 'declined', 'cancelled'];
export const OPEN_JOB: DispatchStatus[] = ['accepted', 'en_route', 'on_scene', 'transporting', 'problem'];

/** one unit on one case (migration 20261119040000) */
export interface Dispatch {
  id: string;
  case_id: string;
  team_id: string;
  status: DispatchStatus;
  self_pick: boolean;
  /** offered + 3 minutes (R3.1) */
  respond_by: string | null;
  decline_code: 'no_equipment' | 'no_people' | 'busy' | 'other' | null;
  transporting_at: string | null;
  last_lat: number | null;
  last_lng: number | null;
  last_accuracy_m: number | null;
  last_seen_at: string | null;
  destination_id: string | null;
  requested_by: string | null;
  dispatched_by: string | null;
  accepted_by: string | null;
  people: number | null;
  equipment: { item: string; qty: number }[];
  note: string | null;
  status_note: string | null;
  decline_reason: string | null;
  outcome: Outcome | null;
  destination: string | null;
  people_helped: number | null;
  created_at: string;
  accepted_at: string | null;
  en_route_at: string | null;
  on_scene_at: string | null;
  completed_at: string | null;
  updated_at: string;
}
export type CredibilityLabel = 'high' | 'medium' | 'needs_review';
export type ReporterType = 'self' | 'on_behalf';
export type SourceChannel = 'line' | 'web' | 'sms' | 'voice' | 'ble';
/** 1 safe, 2 injured / needs help, 3 trapped under debris */
export type BeaconStatusCode = 1 | 2 | 3;

export const HAZARDS: HazardType[] = ['flood', 'earthquake', 'wildfire', 'landslide', 'storm', 'other'];
export const CASE_STATUSES: CaseStatus[] =
  ['pending', 'dispatched', 'accepted', 'in_progress', 'on_scene', 'transporting', 'problem', 'done'];

export interface Team {
  id: string;
  name: string;
  zone: string | null;
  capabilities: string[];
  status: TeamStatus;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  created_at: string;
  kind: TeamKind;
  command_center_id: string | null;
  org_name: string | null;
  people_total: number | null;
  /** photo of the base in the private case-media bucket (Film 21 Nov); the API signs a short link */
  base_photo_path?: string | null;
  base_photo_at?: string | null;
}

export interface Member {
  id: string;
  team_id: string;
  name: string;
  phone: string | null;
  role: MemberRole;
  auth_user_id: string | null;
  created_at: string;
  /** e.g. CM-A-03 (leader-tools R2, migration 20261119000000) */
  code: string | null;
  /** false = deactivated by the leader: no API access, history kept */
  active: boolean;
  /**
   * Populated by AuthGuard via the member's team (not a column on members itself).
   * Null for members whose team has no command centre yet.
   */
  command_center_id?: string | null;
}

export interface Case {
  id: string;
  created_at: string;
  updated_at: string;
  hazard_type: HazardType;
  status: CaseStatus;
  urgency: number; // 1-5 from classify()
  urgency_score: number | null; // 0-100 rule score, optional
  score_breakdown: Record<string, number> | null;
  score_explanation: string | null;
  summary: string | null;
  lat: number | null;
  lng: number | null;
  address: string | null;
  people_count: number | null;
  vulnerable: string[];
  reporter_type: ReporterType | null;
  reporter_contact: string | null;
  reporter_line_uid: string | null;
  credibility: CredibilityLabel;
  lead_team_id: string | null;
  needs_backup: boolean;
  backup_reason: string | null;
  raw_message: string | null;
  closed_at: string | null;
  beacon_user_id: string | null;
  beacon_status: BeaconStatusCode | null;
  beacon_battery: number | null;
  beacon_last_seen_at: string | null;
  // submission M4: merged = a leader confirmed this case is a duplicate of `merged_into` (hidden from the queue, undoable)
  merged_into: string | null;
  merged_at: string | null;
  /** This case's own people / vulnerable / urgency before merged reports were folded in; null = nothing merged. */
  own_details?: { people_count: number | null; vulnerable: string[]; urgency: number; urgency_score: number | null } | null;
  // submission Layer 2 screening: 'pending' = in the "รอตรวจสอบ" queue (still on the map, never deleted)
  screening_status: 'none' | 'pending' | 'cleared';
  screening_reasons: string[];
  // command dispatch (20261119040000): "เชียงใหม่ · ม.แม่โจ้ · สันทราย · หนองหาร · 017" + how the job ended
  code: string | null;
  outcome: Outcome | null;
  destination: string | null;
  people_helped: number | null;
  // command-center (20261119060000)
  command_center_id: string | null;
  /** victim tracking page token (R10); sent to the reporter, never shown in reports */
  track_token: string | null;
  self_picked: boolean;
  declined_at: string | null;
  declined_reason: string | null;
  destination_id: string | null;
  destination_lat: number | null;
  destination_lng: number | null;
}

export interface HazardLevel {
  label: string;
  points: number;
}

/** submission M12: one row per hazard. Adding a hazard = adding a row, no code change. */
export interface HazardProfile {
  hazard_type: HazardType;
  display_name: string;
  questions: string[];
  severity_levels: Record<string, HazardLevel>;
  threats: Record<string, HazardLevel>;
  required_capabilities: string[];
  dedup_radius_m: number;
  dedup_window_h: number;
  updated_at: string;
}

/** submission M7: an area the command centre declared (centre + radius; no PostGIS polygon yet). */
export interface HazardZone {
  id: string;
  name: string;
  hazard_type: HazardType;
  lat: number;
  lng: number;
  radius_m: number;
  declared_by: string | null;
  declared_at: string;
  ended_at: string | null;
}

/** submission M4: a suggested duplicate. case_a = older (kept), case_b = newer (merged into a). */
export interface MergeSuggestion {
  id: string;
  case_a_id: string;
  case_b_id: string;
  distance_m: number | null;
  time_diff_min: number;
  match_reasons: string[];
  /** 20261129100000: rule-based reading of the pair; a person still confirms */
  verdict: 'likely_same' | 'check' | 'likely_different' | null;
  evidence: { k: string; w: number; th: string }[];
  status: 'pending' | 'merged' | 'rejected' | 'unmerged';
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  case_a?: Partial<Case>;
  case_b?: Partial<Case>;
}

export interface BeaconReport {
  id: string;
  beacon_user_id: string;
  status_code: BeaconStatusCode;
  battery: number;
  lat: number;
  lng: number;
  observed_at: string;
  seen_at: string;
  rssi: number | null;
  relay_id: string;
  raw_payload: string;
  case_id: string | null;
  received_at: string;
}

export interface CaseUnit {
  id: string;
  case_id: string;
  team_id: string;
  role: UnitRole;
  joined_by: string | null;
  assigned_at: string;
  arrived_at: string | null;
  completed_at: string | null;
}

export interface Assignment {
  id: string;
  case_id: string;
  member_id: string;
  team_id: string;
  assigned_by: string | null;
  assigned_at: string;
}

export interface Update {
  id: string;
  case_id: string;
  member_id: string;
  team_id: string;
  note: string;
  created_at: string;
}

/** Classify output agreed in ai-context/00_PROJECT.md (Donnie). */
export interface Classification {
  hazard: 'flood' | 'earthquake' | 'fire' | 'landslide' | 'other';
  urgency: number; // 1-5
  people: number | null;
  vulnerable: string[];
  summary: string;
  /** Why this score (classify service, 19 Nov). Goes to cases.score_explanation, not the title. */
  reason?: string;
  /** How it was scored, e.g. "rules" / "keyword" / "gemini". */
  method?: string;
}
