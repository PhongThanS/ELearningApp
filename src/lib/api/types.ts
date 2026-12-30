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

/** Đề tính điểm hoặc đề luyện (làm lại không giới hạn, không tính giờ). */
export type ExamKind = 'GRADED' | 'PRACTICE';

/** Phần chung của danh sách đề và chi tiết đề. */
export interface StudentExamBase {
  kind: ExamKind;
  examId: string;
  code: string;
  name: string;
  startAt: string | null;
  endAt: string | null;
  /** 0 = không giới hạn thời gian (mọi đề luyện, và đề tính điểm không đặt giờ). */
  durationMinutes: number;
  questionCount: number;
  /** 0 ở đề luyện = làm lại không giới hạn. */
  maxAttempts: number;
  usedAttempts: number;
  remainingAttempts: number;
  inProgressAttemptId: string | null;
  officialScore: number | null;
  availability: ExamAvailability;
}

export interface StudentExamItem extends StudentExamBase {
  /** Lượt đã nộp gần nhất, kể cả trên phiên bản cũ của đề. */
  latestAttemptId: string | null;
  categoryName: string | null;
  /** null khi chưa có điểm hoặc chưa được xem điểm. */
  officialMaxScore: number | null;
  /** null = đề công khai, không gán riêng cho học sinh. */
  assignedByName: string | null;
  assignedAt: string | null;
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
  percentage: number | null;
  passed: boolean | null;
  /** Còn câu tự luận chờ chấm: chưa có điểm. */
  pendingManualGrading: boolean;
}

export interface StudentExamAttempt extends StudentAttemptSummary {
  expiredAt: string;
}

export interface StudentExamDetail extends StudentExamBase {
  description: string | null;
  instructions: string | null;
  maxScore: number;
  passPercentage: number | null;
  attempts: StudentExamAttempt[];
}

export interface StudentHistoryItem extends StudentAttemptSummary {
  examId: string;
  examCode: string;
  examName: string;
  /** Số câu đúng / tổng số câu: chỉ có khi được xem điểm. */
  correctCount: number | null;
  totalQuestion: number | null;
}

export interface MyClassroom {
  id: string;
  code: string;
  name: string;
  schoolYear: string | null;
  /** yyyy-MM-dd */
  startDate: string | null;
  endDate: string | null;
  description: string | null;
  studentCount: number;
  examCount: number;
  joinedAt: string;
}

/** Điểm tháng của mình và top 3 lớp; điểm và hạng ở trang Thông tin chỉ lấy từ đây. */
export interface StudentMonthSummary {
  monthScore: number | null;
  finalScore: number | null;
  assessmentAverage: number | null;
  homeworkAverage: number | null;
  rank: number | null;
  studentCount: number;
  top: { rank: number; fullName: string; monthScore: number }[];
}

export type AttendanceStatus = 'PRESENT' | 'LATE' | 'ONLINE' | 'EXCUSED' | 'UNEXCUSED';
export type HomeworkStatus = 'EXCELLENT' | 'DONE' | 'PARTIAL' | 'MISSING';

/** Một buổi học của lớp; các trường điểm danh là null khi giáo viên chưa ghi. */
export interface AttendanceHistoryItem {
  /** yyyy-MM-dd */
  sessionDate: string;
  topic: string | null;
  status: AttendanceStatus | null;
  homeworkStatus: HomeworkStatus | null;
  homeworkScore: number | null;
  assessmentScore: number | null;
  note: string | null;
}

/**
 * Điểm danh một tháng của chính mình. API còn trả điểm trung bình, hạng theo BTVN (khác hạng ở điểm tháng): app không
 * khai báo, không dùng. Thông tin liên hệ phụ huynh server luôn để null khi người gọi là học sinh.
 */
export interface AttendanceStudentHistory {
  items: AttendanceHistoryItem[];
}

/** Điểm gộp theo chuyên đề; phần trăm, server chỉ tính các đề được xem điểm. */
export interface StudentCategoryScore {
  /** null = đề chưa gắn chuyên đề. */
  categoryId: string | null;
  categoryName: string | null;
  parentName: string | null;
  examCount: number;
  averagePercentage: number;
  bestPercentage: number;
}

export type QuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE' | 'FILL_IN' | 'ESSAY';
export type AnswerDataType = 'TEXT' | 'NUMBER';
export type ContentFormat = 'PLAIN' | 'MARKDOWN';
export type SubmitReason = 'STUDENT' | 'TIME_EXPIRED' | 'FORCED_BY_ADMIN';

export interface PlayerOption {
  code: string;
  content: string;
}

/** Ảnh bài làm hoặc ảnh đã chữa; `url` là link ký có hạn (1–2 giờ), `order` là số trang. */
export interface AnswerImage {
  id: string;
  url: string;
  order: number;
}

/** Một câu khi xem lại: server chỉ trả khi chính sách cho phép. */
export interface ReviewQuestion {
  id: string;
  order: number;
  content: string;
  contentFormat: ContentFormat;
  type: QuestionType;
  answerDataType: AnswerDataType | null;
  maxScore: number;
  options: PlayerOption[];
  selectedOptions: string[];
  /** Câu Đúng / Sai nhiều ý: JSON `{"A": true, "B": false}`. */
  answerText: string | null;
  correctOptions: string[];
  acceptedAnswers: string[];
  correctAnswerNumber: number | null;
  isCorrect: boolean;
  score: number;
  isVoided: boolean;
  explanation: string | null;
  manualComment: string | null;
  theoryBasis: string | null;
  timeSpentSeconds: number | null;
  /** Vượt mức này là "làm lâu"; null = không nhắc. */
  slowThresholdSeconds: number | null;
  images: AnswerImage[] | null;
  gradedImages: AnswerImage[] | null;
}

/** Kết quả một lượt đã nộp, server đã áp chính sách hiển thị: điểm là null khi chưa được xem. */
export interface StudentResult {
  attemptId: string;
  examId: string;
  examName: string;
  attemptNumber: number;
  status: AttemptStatus;
  submitReason: SubmitReason | null;
  submittedAt: string | null;
  durationSeconds: number | null;
  scoreVisible: boolean;
  totalScore: number | null;
  maxScore: number | null;
  percentage: number | null;
  correctCount: number | null;
  totalQuestion: number;
  passed: boolean | null;
  reviewAvailable: boolean;
  reviewAvailableAt: string | null;
  questions: ReviewQuestion[] | null;
  pendingManualGrading: boolean;
  /** Ảnh trong nội dung câu: id → link ký. */
  media?: Record<string, string> | null;
  /** Điểm phần tự động chấm, có cả khi còn chờ chấm tay; null = chưa được xem điểm. */
  autoScore?: number | null;
  autoMaxScore?: number | null;
}
