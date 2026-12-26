import type { CefrLevel } from "../types/models";
import { readJson, readRaw, STORAGE_KEYS, writeJson } from "./storage";

export interface OnboardingChoice {
	level: CefrLevel;
	dailyGoalMinutes: number;
}

/** Lưu lựa chọn onboarding (dùng lại khi người dùng đổi trình độ trong Cài đặt). */
export function saveOnboarding(choice: OnboardingChoice): void {
	writeJson(STORAGE_KEYS.onboarding, { ...choice, doneAt: new Date().toISOString() });
}

export function hasCompletedOnboarding(): boolean {
	return Boolean(readRaw(STORAGE_KEYS.onboarding));
}

export function loadOnboarding(): OnboardingChoice | null {
	const parsed = readJson<Partial<OnboardingChoice> | null>(STORAGE_KEYS.onboarding, null);
	if (!parsed?.level || !parsed.dailyGoalMinutes) {
		return null;
	}
	return { level: parsed.level, dailyGoalMinutes: parsed.dailyGoalMinutes };
}
