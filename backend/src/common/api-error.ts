import { HttpException, HttpStatus } from '@nestjs/common';

/** Error codes shared with the frontend (ai-context/00_PROJECT.md). */
const STATUS_BY_CODE: Record<string, HttpStatus> = {
  UNAUTHORIZED: HttpStatus.UNAUTHORIZED,
  NOT_STAFF: HttpStatus.FORBIDDEN,
  NOT_LEADER: HttpStatus.FORBIDDEN,
  NOT_LEAD_TEAM: HttpStatus.FORBIDDEN,
  NOT_IN_CASE: HttpStatus.FORBIDDEN,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  ALREADY_TAKEN: HttpStatus.CONFLICT,
  ALREADY_JOINED: HttpStatus.CONFLICT,
  ALREADY_ASSIGNED: HttpStatus.CONFLICT,
  NO_BACKUP_REQUEST: HttpStatus.CONFLICT,
  INVALID_STATE: HttpStatus.CONFLICT,
  VALIDATION: HttpStatus.BAD_REQUEST,
  // leader-tools R1/R2
  MEMBER_INACTIVE: HttpStatus.FORBIDDEN,
  INVALID_CODE: HttpStatus.BAD_REQUEST,
  CODE_EXPIRED: HttpStatus.BAD_REQUEST,
  CODE_COLLISION: HttpStatus.CONFLICT,
  EMAIL_TAKEN: HttpStatus.CONFLICT,
  // leader-tools R3
  OWN_REQUEST: HttpStatus.FORBIDDEN,
  // R4 road events: the dashboard hides the panel on 503
  ROAD_EVENTS_UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
  NO_LOCATION: HttpStatus.CONFLICT,
  // LINE chat intake
  NOT_REPORTER: HttpStatus.FORBIDDEN,
  // command dispatch
  NOT_DISPATCHER: HttpStatus.FORBIDDEN,
  NOT_OPERATOR: HttpStatus.FORBIDDEN,
  NOT_ENOUGH_LEFT: HttpStatus.CONFLICT,
  RATE_LIMITED_PUBLIC: HttpStatus.TOO_MANY_REQUESTS,
  NOT_YOUR_TEAM: HttpStatus.FORBIDDEN,
  TEAM_OFFLINE: HttpStatus.CONFLICT,
  ALREADY_DISPATCHED: HttpStatus.CONFLICT,
  SELF_ACCEPT_OFF: HttpStatus.CONFLICT,
  HAS_ACTIVE_JOB: HttpStatus.CONFLICT,
  RATE_LIMITED: HttpStatus.TOO_MANY_REQUESTS,
  // case photos / videos (21 Nov)
  TOO_LARGE: HttpStatus.PAYLOAD_TOO_LARGE,
  BAD_FILE_TYPE: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
  MEDIA_LIMIT: HttpStatus.CONFLICT,
  NOT_UPLOADED: HttpStatus.CONFLICT,
  CASE_CLOSED: HttpStatus.CONFLICT,
  STORAGE_UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
  // admin page (API 8e, 28 Nov)
  NOT_SUPER_ADMIN: HttpStatus.FORBIDDEN,
  SELF_CHANGE: HttpStatus.FORBIDDEN,
  PHONE_TAKEN: HttpStatus.CONFLICT,
  // cameras (29 Nov)
  ENCRYPTION_NOT_CONFIGURED: HttpStatus.SERVICE_UNAVAILABLE,
  CAMERA_UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
  NO_CENTER: HttpStatus.FORBIDDEN,
  HAS_HISTORY: HttpStatus.CONFLICT,
};

/** Throws as `{ error, code }` with the matching HTTP status. */
export class ApiError extends HttpException {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super({ error: message, code }, STATUS_BY_CODE[code] ?? HttpStatus.INTERNAL_SERVER_ERROR);
  }

  /** SQL functions raise 'CODE: message'. Anything else is an internal error. */
  static fromDb(err: { message?: string } | null): ApiError {
    const match = /^([A-Z_]+): (.*)$/s.exec(err?.message ?? '');
    if (match && match[1] in STATUS_BY_CODE) return new ApiError(match[1], match[2]);
    return new ApiError('INTERNAL', 'database error');
  }
}
