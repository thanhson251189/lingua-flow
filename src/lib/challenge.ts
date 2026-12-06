/**
 * Thách đấu hằng ngày kiểu EWA: mỗi ngày một lượt 10 câu, đạt 7 câu trở lên nhận thưởng,
 * phần thưởng chỉ cộng một lần mỗi ngày (thua vẫn được làm lại nhưng không thêm thưởng).
 */

const KEY = "linguaflow.challenge.v1";

/** Điểm cao nhất từng ngày, khóa là YYYY-MM-DD. */
export type ChallengeHistory = Record<string, number>;

export function dayKey(date: Date = new Date()): string {
	return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

export function loadChallengeHistory(): ChallengeHistory {
	try {
		const raw = localStorage.getItem(KEY);
		if (!raw) return {};
		const parsed = JSON.parse(raw) as unknown;
		if (!parsed || typeof parsed !== "object") return {};
		const history: ChallengeHistory = {};
		for (const [day, score] of Object.entries(parsed as Record<string, unknown>)) {
			if (typeof score === "number" && Number.isFinite(score) && score >= 0) {
				history[day] = score;
			}
		}
		return history;
	} catch (error) {
		console.warn("Không đọc được lịch sử thách đấu:", error);
		return {};
	}
}

export function saveChallengeScore(score: number, date: Date = new Date()): ChallengeHistory {
	const history = loadChallengeHistory();
	const day = dayKey(date);
	history[day] = Math.max(history[day] ?? 0, Math.round(score));
	try {
		localStorage.setItem(KEY, JSON.stringify(history));
	} catch (error) {
		console.warn("Không lưu được điểm thách đấu:", error);
	}
	return history;
}

export interface ChallengeReward {
	xp: number;
	coins: number;
}

/** Điểm đạt (>=7/10) mới có thưởng; càng cao càng nhiều. */
export function challengeReward(correct: number, total: number): ChallengeReward {
	if (total <= 0 || correct / total < 0.7) {
		return { xp: 0, coins: 0 };
	}
	return { xp: 50, coins: 15 + correct * 2 };
}

/** Đã nhận thưởng hôm nay chưa (điểm >= 70% đã lưu). */
export function claimedToday(total = 10, date: Date = new Date()): boolean {
	const history = loadChallengeHistory();
	const best = history[dayKey(date)] ?? 0;
	return total > 0 && best / total >= 0.7;
}
