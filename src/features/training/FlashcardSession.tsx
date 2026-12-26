import { RotateCcw, Sparkles, Volume2 } from "lucide-react";
import { useState } from "react";
import { previewSrsGrades, SRS_GRADE_LABELS, type SrsGrade } from "../../lib/fsrs";
import { speakWithSettings } from "../../lib/tts";
import type { SavedWord } from "../../types/models";

interface FlashcardSessionProps {
	words: SavedWord[];
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	fsrsWeights?: readonly number[];
	onReview: (word: SavedWord, grade: SrsGrade) => void;
	onFinish: (rememberedCount: number) => void;
	onExit: () => void;
}

const GRADE_STYLES: Record<SrsGrade, string> = {
	1: "bg-rose-50 text-rose-600 ring-rose-200 hover:bg-rose-100",
	2: "bg-amber-50 text-amber-700 ring-amber-200 hover:bg-amber-100",
	3: "bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100",
	4: "bg-sky-50 text-sky-700 ring-sky-200 hover:bg-sky-100",
};

/** Ôn thẻ từ vựng kiểu EWA: lật thẻ, tự chấm 4 mức FSRS (Quên/Khó/Được/Dễ). */
export function FlashcardSession({
	words,
	voiceLang,
	voiceUri,
	speechRate,
	fsrsWeights,
	onReview,
	onFinish,
	onExit,
}: FlashcardSessionProps) {
	// Snapshot lúc mở phiên: `words` được tính lại mỗi lần ôn (từ vừa ôn bị loại khỏi danh
	// sách đến hạn) nên nếu đọc trực tiếp prop thì index sẽ nhảy cóc và kết thúc sớm.
	const [sessionWords] = useState(() => words);
	const [index, setIndex] = useState(0);
	const [flipped, setFlipped] = useState(false);
	const [rememberedCount, setRememberedCount] = useState(0);

	const current = sessionWords[index];

	if (!current) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<Sparkles className="mx-auto mb-2 h-8 w-8 text-brand" />
				<p className="text-sm font-semibold text-slate-800">Hoàn thành phiên ôn tập!</p>
				<p className="mt-1 text-xs text-slate-500">
					Bạn nhớ {rememberedCount}/{sessionWords.length} từ.
				</p>
				<button
					type="button"
					onClick={() => onFinish(rememberedCount)}
					className="mt-4 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
				>
					Nhận thưởng &amp; đóng
				</button>
			</div>
		);
	}

	const activeWord: SavedWord = current;
	const previews = previewSrsGrades(activeWord, new Date(), { weights: fsrsWeights });

	function answer(grade: SrsGrade) {
		onReview(activeWord, grade);
		if (grade >= 3) {
			setRememberedCount((value) => value + 1);
		}
		setFlipped(false);
		setIndex((value) => value + 1);
	}

	return (
		<div>
			<div className="mb-3 flex items-center justify-between text-xs text-slate-500">
				<span>
					Thẻ {index + 1}/{sessionWords.length}
				</span>
				<button
					type="button"
					onClick={onExit}
					className="rounded-lg px-2 py-1 font-medium text-slate-500 hover:bg-slate-100"
				>
					Thoát
				</button>
			</div>

			<div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
				<div
					className="h-full rounded-full bg-brand transition-all"
					style={{ width: `${((index + 1) / sessionWords.length) * 100}%` }}
				/>
			</div>

			<button
				type="button"
				onClick={() => setFlipped((value) => !value)}
				className="relative flex min-h-[240px] w-full flex-col items-center justify-center rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200/80 transition hover:shadow-md"
			>
				<p className="text-3xl font-bold text-slate-900">{activeWord.word}</p>
				{activeWord.ipa && <p className="mt-1 text-sm text-slate-500">{activeWord.ipa}</p>}

				{flipped ? (
					<div className="mt-5 w-full border-t border-slate-100 pt-4">
						<p className="text-lg font-semibold text-brand-strong">{activeWord.translation}</p>
						{activeWord.partOfSpeech && (
							<p className="mt-1 text-xs text-slate-500">{activeWord.partOfSpeech}</p>
						)}
						{activeWord.contextSentence && (
							<p className="mt-2 text-xs italic text-slate-500">“{activeWord.contextSentence}”</p>
						)}
					</div>
				) : (
					<p className="mt-6 text-xs font-medium text-slate-500">
						Chạm để lật thẻ · <RotateCcw className="inline h-3 w-3" /> xem nghĩa
					</p>
				)}
			</button>

			<button
				type="button"
				onClick={() =>
					void speakWithSettings(activeWord.word, { voiceLang, speechRate, voiceUri }).catch(
						(error: unknown) => console.warn("Không đọc được thẻ từ:", error),
					)
				}
				className="mx-auto mt-3 flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand-strong"
			>
				<Volume2 className="h-4 w-4" /> Nghe phát âm
			</button>

			{flipped ? (
				<div>
					<p className="mt-4 text-center text-[11px] text-slate-500">
						Bạn nhớ từ này ở mức nào? Lịch ôn bên dưới do FSRS-6 tính.
					</p>
					<div className="mt-2 grid grid-cols-2 gap-2">
						{previews.map((preview) => (
							<button
								key={preview.grade}
								type="button"
								onClick={() => answer(preview.grade)}
								className={`flex flex-col items-center justify-center rounded-2xl py-2.5 text-sm font-semibold ring-1 transition ${GRADE_STYLES[preview.grade]}`}
							>
								<span>{SRS_GRADE_LABELS[preview.grade]}</span>
								<span className="mt-0.5 text-[11px] font-medium opacity-80">{preview.label}</span>
							</button>
						))}
					</div>
				</div>
			) : (
				<button
					type="button"
					onClick={() => setFlipped(true)}
					className="mt-4 w-full rounded-2xl bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-slate-800"
				>
					Lật thẻ
				</button>
			)}
		</div>
	);
}
