// Hợp đồng API của học viên (repo ELearning, docs/05-api.md). Khai báo tường minh, chỉ những trường app dùng.

export interface ApiErrorItem {
  field: string | null;
  code: string;
  message: string;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  message: string | null;
  errors: ApiErrorItem[];
  traceId: string | null;
}

export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface AuthUser {
  id: string;
  userName: string;
  email: string;
  fullName: string;
  roles: string[];
  permissions: string[];
  mustChangePassword: boolean;
}

export interface AuthResponse {
  accessToken: string;
  expiresAt: string;
  user: AuthUser;
}

export type ExamAvailability = 'NOT_STARTED' | 'AVAILABLE' | 'IN_PROGRESS' | 'NO_ATTEMPTS_LEFT' | 'ENDED' | 'CLOSED';
export type AttemptStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'AUTO_SUBMITTED' | 'CANCELLED';

export interface StudentExamItem {
  examId: string;
  code: string;
  name: string;
  startAt: string | null;
  endAt: string | null;
  durationMinutes: number;
  questionCount: number;
  maxAttempts: number;
  usedAttempts: number;
  remainingAttempts: number;
  officialScore: number | null;
  availability: ExamAvailability;
}

export interface StudentAttemptSummary {
  attemptId: string;
  attemptNumber: number;
  status: AttemptStatus;
  startedAt: string;
  submittedAt: string | null;
  scoreVisible: boolean;
  totalScore: number | null;
  maxScore: number | null;
}

export interface StudentExamDetail extends StudentExamItem {
  description: string | null;
  instructions: string | null;
  maxScore: number;
  passPercentage: number | null;
  attempts: StudentAttemptSummary[];
}

export interface StudentHistoryItem extends StudentAttemptSummary {
  examId: string;
  examCode: string;
  examName: string;
}

export interface MyClassroom {
  id: string;
  code: string;
  name: string;
  schoolYear: string | null;
}
