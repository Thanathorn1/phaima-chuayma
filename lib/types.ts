/** Row types for supabase/migrations/20261115000000_init.sql. Keep in sync with the migration. */

export type HazardType = 'flood' | 'earthquake' | 'wildfire' | 'landslide' | 'storm' | 'other';
export type CaseStatus = 'pending' | 'accepted' | 'in_progress' | 'done';
export type TeamStatus = 'available' | 'busy' | 'offline';
export type UnitRole = 'lead' | 'support';
export type MemberRole = 'leader' | 'member';
export type CredibilityLabel = 'high' | 'medium' | 'needs_review';
export type ReporterType = 'self' | 'on_behalf';
export type SourceChannel = 'line' | 'web' | 'sms' | 'voice' | 'ble';
/** 1 safe, 2 injured / needs help, 3 trapped under debris */
export type BeaconStatusCode = 1 | 2 | 3;

export const HAZARDS: HazardType[] = ['flood', 'earthquake', 'wildfire', 'landslide', 'storm', 'other'];
export const CASE_STATUSES: CaseStatus[] = ['pending', 'accepted', 'in_progress', 'done'];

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
}

export interface Member {
  id: string;
  team_id: string;
  name: string;
  phone: string | null;
  role: MemberRole;
  auth_user_id: string | null;
  created_at: string;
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
}
