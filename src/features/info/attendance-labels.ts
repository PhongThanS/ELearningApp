import type { IconName } from '@/components/icon';
import type { Tone } from '@/components/status-badge';
import type { AttendanceHistoryItem, AttendanceStatus } from '@/lib/api/types';

// Chép từ web: features/attendance/attendanceLogic.ts (repo ELearning). Chữ của nhãn nằm ở vi.json.

export const attendanceBadges: Record<AttendanceStatus, { icon: IconName; tone: Tone }> = {
  PRESENT: { icon: 'check', tone: 'success' },
  LATE: { icon: 'upcoming', tone: 'warning' },
  ONLINE: { icon: 'online', tone: 'purple' },
  EXCUSED: { icon: 'excused', tone: 'primary' },
  UNEXCUSED: { icon: 'cancel', tone: 'danger' },
};

/**
 * Khóa dịch của dòng "BTVN: …". Chưa chấm nhưng đã có điểm thì bỏ dòng này, tránh vừa có điểm vừa ghi "Chưa chấm".
 */
export function homeworkKey(session: Pick<AttendanceHistoryItem, 'homeworkStatus' | 'homeworkScore'>) {
  if (session.homeworkStatus) return `homeworkStatus.${session.homeworkStatus}` as const;
  return session.homeworkScore == null ? ('homeworkStatus.NONE' as const) : null;
}
