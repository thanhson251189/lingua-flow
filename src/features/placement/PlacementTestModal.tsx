import { Check, ClipboardCheck, RotateCcw, X } from "lucide-react";
import { useRef, useState } from "react";
import { useBackHandler } from "../../lib/backStack";
import {
	answerPlacementQuestion,
	createPlacementSession,
	evaluatePlacement,
	PLACEMENT_MAX_QUESTIONS,
	PLACEMENT_SKILLS,
	type PlacementLevel,
	type PlacementQuestion,
	type PlacementResult,
	type PlacementSession,
	type PlacementSkill,
	pickNextPlacementQuestion,
} from "../../lib/placement";
import { savePlacementRecord } from "../../lib/placementRecord";

interface PlacementTestModalProps {
	onClose: () => void;
	onApply: (level: PlacementLevel) => void;
}

const SKILL_LABELS: Record<PlacementSkill, string> = {
	vocabulary: "Từ vựng",
	grammar: "Ngữ pháp",
	reading: "Đọc hiểu",
};

const LEVEL_HINTS: Record<PlacementLevel, string> = {
	A1: "Mới bắt đầu — làm quen câu ngắn và từ cơ bản.",
	A2: "Cơ bản — giao tiếp hằng ngày, câu đơn giản.",
	B1: "Trung cấp — kể chuyện, nêu ý kiến, đọc đoạn vừa.",
	B2: "Khá tốt — lập luận, đọc hiểu ý ẩn và cấu trúc phức tạp.",
};

/** Bài kiểm tra đầu vào ngắn, offline: 15 câu, 2 đúng lên cấp / 2 sai xuống cấp. */
export function PlacementTestModal({ onClose, onApply }: PlacementTestModalProps) {
	const [phase, setPhase] = useState<"intro" | "quiz" | "result">("intro");
	const [session, setSession] = useState<PlacementSession | null>(null);
	const [question, setQuestion] = useState<PlacementQuestion | null>(null);
	const [result, setResult] = useState<PlacementResult | null>(null);
	const answerLockRef = useRef(false);

	useBackHandler(true, onClose);

	function start() {
		answerLockRef.current = false;
		const nextSession = createPlacementSession();
		setSession(nextSession);
		setResult(null);
		setQuestion(pickNextPlacementQuestion(nextSession));
		setPhase("quiz");
	}

	function answer(selected: string | null) {
		if (!session || !question || answerLockRef.current) return;
		answerLockRef.current = true;
		const nextSession = answerPlacementQuestion(session, question, selected);
		setSession(nextSession);
		if (nextSession.done) {
			const nextResult = evaluatePlacement(nextSession.answers);
			savePlacementRecord(nextResult);
			setResult(nextResult);
			setQuestion(null);
			setPhase("result");
			return;
		}
		setQuestion(pickNextPlacementQuestion(nextSession));
		// Cho React kịp vẽ câu mới rồi mới mở khoá; tránh double-click ghi 2 câu.
		window.setTimeout(() => {
			answerLockRef.current = false;
		}, 0);
	}

	const answered = session?.answers.length ?? 0;

	return (
		<div
			role="dialog"
			aria-modal="true"
			aria-label="Kiểm tra đầu vào"
			className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm sm:items-center"
		>
			<div className="my-6 w-full max-w-lg rounded-3xl bg-white p-5 shadow-2xl sm:my-0">
				<div className="mb-3 flex items-center justify-between gap-3">
					<div className="flex items-center gap-2 text-sm font-bold text-slate-900">
						<ClipboardCheck className="h-5 w-5 text-brand" /> Kiểm tra đầu vào
					</div>
					<button
						type="button"
						onClick={onClose}
						aria-label="Đóng bài kiểm tra"
						className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
					>
						<X className="h-4 w-4" />
					</button>
				</div>

				{phase === "intro" && (
					<div>
						<p className="text-sm leading-relaxed text-slate-600">
							Trả lời {PLACEMENT_MAX_QUESTIONS} câu trắc nghiệm ngắn để ước lượng trình độ A1–B2.
							Không chấm đúng/sai ngay, không gọi AI, không tính XP và không ảnh hưởng sổ từ.
						</p>
						<ul className="mt-3 space-y-1.5 text-xs text-slate-500">
							<li>• 3 kỹ năng: Từ vựng, Ngữ pháp, Đọc hiểu.</li>
							<li>• 2 câu đúng liên tiếp sẽ lên cấp; 2 câu sai liên tiếp sẽ xuống cấp.</li>
							<li>• “Không biết” được tính như câu sai để chọn đúng độ khó.</li>
							<li>• Kết quả chỉ là ước lượng ban đầu — bạn vẫn tự đổi được trình độ.</li>
						</ul>
						<div className="mt-4 flex gap-2">
							<button
								type="button"
								onClick={start}
								className="flex-1 rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
							>
								Bắt đầu (~2 phút)
							</button>
							<button
								type="button"
								onClick={onClose}
								className="rounded-2xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-200"
							>
								Để sau
							</button>
						</div>
					</div>
				)}

				{phase === "quiz" && session && question && (
					<div>
						<div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
							<span>
								Câu {Math.min(answered + 1, PLACEMENT_MAX_QUESTIONS)}/{PLACEMENT_MAX_QUESTIONS}
							</span>
							<span>{SKILL_LABELS[question.skill]}</span>
						</div>
						<div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
							<div
								className="h-full rounded-full bg-brand transition-all"
								style={{ width: `${Math.round((answered / PLACEMENT_MAX_QUESTIONS) * 100)}%` }}
							/>
						</div>
						<p className="mt-4 whitespace-pre-line text-base leading-relaxed font-semibold text-slate-900">
							{question.question}
						</p>
						<div className="mt-4 space-y-2">
							{question.options.map((option) => (
								<button
									key={option}
									type="button"
									onClick={() => answer(option)}
									className="w-full rounded-2xl bg-white px-4 py-3 text-left text-sm font-medium text-slate-800 ring-1 ring-slate-200 transition hover:border-brand hover:bg-brand-soft hover:ring-brand"
								>
									{option}
								</button>
							))}
						</div>
						<button
							type="button"
							onClick={() => answer(null)}
							className="mt-3 w-full rounded-2xl py-2 text-xs font-semibold text-slate-500 hover:bg-slate-50 hover:text-slate-700"
						>
							Không biết — bỏ qua câu này
						</button>
					</div>
				)}

				{phase === "result" && result && (
					<div>
						<div className="rounded-2xl bg-brand-soft p-4 ring-1 ring-brand/20">
							<p className="text-xs font-semibold text-brand-strong">Trình độ ước lượng</p>
							<p className="mt-1 text-3xl font-bold text-slate-900">{result.level}</p>
							<p className="mt-1 text-xs text-slate-600">{LEVEL_HINTS[result.level]}</p>
							<p className="mt-2 text-[11px] text-slate-500">
								Đúng {result.correct}/{result.answered} câu · {Math.round(result.score * 100)}%
							</p>
						</div>
						<div className="mt-3 space-y-2">
							{PLACEMENT_SKILLS.map((skill) => (
								<div key={skill}>
									<div className="flex items-center justify-between text-[11px] text-slate-600">
										<span>{SKILL_LABELS[skill]}</span>
										<span className="font-semibold">
											{Math.round(result.skillProfile[skill] * 100)}%
										</span>
									</div>
									<div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
										<div
											className="h-full rounded-full bg-emerald-500"
											style={{ width: `${Math.round(result.skillProfile[skill] * 100)}%` }}
										/>
									</div>
								</div>
							))}
						</div>
						{!result.hasEnoughData ? (
							<p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
								Bạn chưa trả lời đủ câu để xếp cấp; kết quả đang tạm để A1. Có thể làm lại hoặc tự
								chọn.
							</p>
						) : (
							<p className="mt-3 text-[11px] leading-relaxed text-slate-500">
								Đây là ước lượng từ một bài ngắn, không phải chứng chỉ. Bạn có thể giữ tự chọn nếu
								thấy phù hợp hơn.
							</p>
						)}
						<div className="mt-4 flex flex-col gap-2 sm:flex-row">
							<button
								type="button"
								onClick={() => {
									onApply(result.level);
									onClose();
								}}
								className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
							>
								<Check className="h-4 w-4" /> Dùng trình độ {result.level}
							</button>
							<button
								type="button"
								onClick={start}
								className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-200"
							>
								<RotateCcw className="h-4 w-4" /> Làm lại
							</button>
						</div>
					</div>
				)}
			</div>
		</div>
	);
}
