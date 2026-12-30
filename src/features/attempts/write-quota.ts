/**
 * Hạn mức gửi, dùng chung cho lưu câu trả lời, sự kiện và thời gian câu. Server cho mỗi học sinh 60 lần / phút, dồn tối đa
 * 20 (RateLimiting.cs, repo ELearning). App tự giữ 15 lượt, hồi 1 lượt mỗi giây, và để dành cho việc lưu câu trả lời.
 */
const MAX_TOKENS = 15;
const REFILL_MS = 1000;
/** Sự kiện, thời gian câu chỉ gửi khi còn từ chừng này lượt. */
const SPARE_TOKENS = 5;
const COOLDOWN_MS = 60_000;

export class WriteQuota {
  private tokens = MAX_TOKENS;
  private updatedAt = Date.now();
  private cooldownUntil = 0;

  take() {
    this.refill();
    this.tokens = Math.max(0, this.tokens - 1);
  }

  /** Còn bao lâu (ms) mới tới lượt gửi kế tiếp. */
  waitMs(): number {
    this.refill();
    return this.tokens >= 1 ? 0 : (1 - this.tokens) * REFILL_MS;
  }

  /** Đủ dư để gửi việc không gấp. */
  hasSpare(): boolean {
    this.refill();
    return this.tokens >= SPARE_TOKENS && Date.now() >= this.cooldownUntil;
  }

  /** Server báo 429. */
  throttled() {
    this.cooldownUntil = Date.now() + COOLDOWN_MS;
  }

  private refill() {
    const now = Date.now();
    this.tokens = Math.min(MAX_TOKENS, this.tokens + Math.max(0, now - this.updatedAt) / REFILL_MS);
    this.updatedAt = now;
  }
}
