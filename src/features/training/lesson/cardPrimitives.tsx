import type { ReactNode } from "react";
import type { CourseExercise } from "../../../lib/courseCatalog";

export interface VoiceSettings {
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
}

export interface CardProps<T extends CourseExercise> {
	exercise: T;
	settings: VoiceSettings;
	/** Gọi đúng một lần khi người dùng bấm tiếp tục (đúng/sai tính cho điểm bài). */
	onDone: (correct: boolean) => void;
}

export function ContinueButton({
	onClick,
	children,
}: {
	onClick: () => void;
	children: ReactNode;
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			className="mt-4 w-full rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
		>
			{children}
		</button>
	);
}

export function CardShell({ children }: { children: ReactNode }) {
	return (
		<div className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">{children}</div>
	);
}
