/**
 * Thách đấu hằng ngày kiểu EWA: mỗi ngày một lượt 10 câu, đạt 7 câu trở lên nhận thưởng,
 * phần thưởng chỉ cộng một lần mỗi ngày (thua vẫn được làm lại nhưng không thêm thưởng).
 */

import { formatDayKey, normalizeDayKey } from "./dayKey";
import { readJson, STORAGE_KEYS, writeJson } from "./storage";

const KEY = STORAGE_KEYS.challenge;
const MAX_CHALLENGE_HISTORY_DAYS = 90;

/** Điểm cao nhất từng ngày, khóa là YYYY-MM-DD. */
type ChallengeHistory = Record<string, number>;

export function dayKey(date: Date = new Date()): string {
	return formatDayKey(date);
}

function loadChallengeHistory(): ChallengeHistory {
	const parsed = readJson<unknown>(KEY, null);
	if (!parsed || typeof parsed !== "object") return {};
	const history: ChallengeHistory = {};
	for (const [day, score] of Object.entries(parsed as Record<string, unknown>)) {
		const normalized = normalizeDayKey(day);
		if (normalized && typeof score === "number" && Number.isFinite(score) && score >= 0) {
			history[normalized] = Math.max(history[normalized] ?? 0, score);
		}
	}
	return history;
}

export function saveChallengeScore(score: number, date: Date = new Date()): ChallengeHistory {
	const history = loadChallengeHistory();
	const day = dayKey(date);
	history[day] = Math.max(history[day] ?? 0, Math.round(score));
	// Giữ tối đa 90 ngày gần nhất để không phình bộ nhớ localStorage theo thời gian.
	const sortedDays = Object.keys(history).sort();
	if (sortedDays.length > MAX_CHALLENGE_HISTORY_DAYS) {
		for (const oldDay of sortedDays.slice(0, sortedDays.length - MAX_CHALLENGE_HISTORY_DAYS)) {
			delete history[oldDay];
		}
	}
	writeJson(KEY, history);
	return history;
}

interface ChallengeReward {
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
