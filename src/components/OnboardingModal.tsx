import { ArrowRight, Check, Target } from "lucide-react";
import { useState } from "react";
import { PlacementTestModal } from "../features/placement/PlacementTestModal";
import { readJson, STORAGE_KEYS, writeJson } from "../lib/storage";
import type { CefrLevel } from "../types/models";
import { BrandLogo } from "./BrandLogo";

const ONBOARDING_KEY = STORAGE_KEYS.onboarding;

/** Lưu lựa chọn onboarding (dùng lại khi người dùng đổi trình độ trong Cài đặt). */
export function saveOnboarding(choice: OnboardingChoice): void {
	writeJson(ONBOARDING_KEY, { ...choice, doneAt: new Date().toISOString() });
}

export interface OnboardingChoice {
	level: CefrLevel;
	dailyGoalMinutes: number;
}

export function hasCompletedOnboarding(): boolean {
	try {
		return Boolean(localStorage.getItem(ONBOARDING_KEY));
	} catch {
		return false;
	}
}

export function loadOnboarding(): OnboardingChoice | null {
	const parsed = readJson<Partial<OnboardingChoice> | null>(ONBOARDING_KEY, null);
	if (!parsed?.level || !parsed.dailyGoalMinutes) {
		return null;
	}
	return { level: parsed.level, dailyGoalMinutes: parsed.dailyGoalMinutes };
}

const LEVELS: Array<{ id: CefrLevel; label: string; hint: string }> = [
	{ id: "A1", label: "A1", hint: "Mới bắt đầu" },
	{ id: "A2", label: "A2", hint: "Cơ bản" },
	{ id: "B1", label: "B1", hint: "Trung cấp" },
	{ id: "B2", label: "B2", hint: "Khá tốt" },
];

const GOALS = [5, 10, 15, 20];

interface OnboardingModalProps {
	onComplete: (choice: OnboardingChoice) => void;
}

/** Bắt đầu nhanh như EWA: chọn trình độ và mục tiêu phút mỗi ngày. */
export function OnboardingModal({ onComplete }: OnboardingModalProps) {
	const [step, setStep] = useState<0 | 1>(0);
	const [level, setLevel] = useState<CefrLevel>("A1");
	const [goal, setGoal] = useState(10);
	const [placementOpen, setPlacementOpen] = useState(false);

	function finish() {
		const choice: OnboardingChoice = { level, dailyGoalMinutes: goal };
		saveOnboarding(choice);
		onComplete(choice);
	}

	return (
		<div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-4 backdrop-blur-sm sm:items-center">
			<div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
				<BrandLogo size="sm" className="mb-4" />
				<div className="mb-1 flex items-center gap-2 text-xs font-semibold text-brand-strong">
					<Target className="h-4 w-4" />
					Thiết lập lộ trình
				</div>

				{step === 0 ? (
					<div>
						<h2 className="text-xl font-bold text-slate-900">Trình độ hiện tại của bạn?</h2>
						<p className="mt-1 text-sm text-slate-500">
							Dùng để gợi ý sách và độ khó bài học phù hợp.
						</p>
						<div className="mt-4 space-y-2">
							{LEVELS.map((item) => (
								<button
									key={item.id}
									type="button"
									onClick={() => setLevel(item.id)}
									className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-sm font-semibold ring-1 transition ${
										level === item.id
											? "bg-brand-soft text-brand-strong ring-brand"
											: "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
									}`}
								>
									<span>
										{item.label} · {item.hint}
									</span>
									{level === item.id && <Check className="h-4 w-4" />}
								</button>
							))}
						</div>
						<button
							type="button"
							onClick={() => setPlacementOpen(true)}
							className="mt-3 w-full rounded-2xl bg-slate-100 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-200"
						>
							Chưa chắc? Kiểm tra đầu vào (~2 phút)
						</button>
						<button
							type="button"
							onClick={() => setStep(1)}
							className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
						>
							Tiếp tục <ArrowRight className="h-4 w-4" />
						</button>
					</div>
				) : (
					<div>
						<h2 className="text-xl font-bold text-slate-900">Mỗi ngày bạn muốn học bao lâu?</h2>
						<p className="mt-1 text-sm text-slate-500">
							Mỗi phút đọc/ôn tập nhận +10 XP và +1 coin. Bạn đổi mục tiêu bất cứ lúc nào.
						</p>
						<div className="mt-4 grid grid-cols-2 gap-2">
							{GOALS.map((minutes) => (
								<button
									key={minutes}
									type="button"
									onClick={() => setGoal(minutes)}
									className={`rounded-2xl py-4 text-center text-sm font-bold ring-1 transition ${
										goal === minutes
											? "bg-brand text-white ring-brand"
											: "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
									}`}
								>
									{minutes} phút
								</button>
							))}
						</div>
						<button
							type="button"
							onClick={finish}
							className="mt-5 w-full rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
						>
							Bắt đầu học
						</button>
						<button
							type="button"
							onClick={() => setStep(0)}
							className="mt-2 w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-700"
						>
							Quay lại
						</button>
					</div>
				)}
			</div>
			{placementOpen && (
				<PlacementTestModal
					onClose={() => setPlacementOpen(false)}
					onApply={(nextLevel) => setLevel(nextLevel)}
				/>
			)}
		</div>
	);
}
