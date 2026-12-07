import { Check, RotateCcw, Sparkles, Volume2, X } from "lucide-react";
import { useState } from "react";
import { speakWithSettings } from "../../lib/tts";
import type { SavedWord } from "../../types/models";

interface FlashcardSessionProps {
	words: SavedWord[];
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	onReview: (word: SavedWord, remembered: boolean) => void;
	onFinish: (rememberedCount: number) => void;
	onExit: () => void;
}

/** Ôn thẻ từ vựng kiểu EWA: lật thẻ, tự đánh giá Nhớ/Chưa nhớ. */
export function FlashcardSession({
	words,
	voiceLang,
	voiceUri,
	speechRate,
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
					Nhận thưởng & đóng
				</button>
			</div>
		);
	}

	const activeWord: SavedWord = current;

	function answer(remembered: boolean) {
		onReview(activeWord, remembered);
		if (remembered) {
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
				<div className="mt-4 grid grid-cols-2 gap-3">
					<button
						type="button"
						onClick={() => answer(false)}
						className="flex items-center justify-center gap-2 rounded-2xl bg-rose-50 py-3 text-sm font-semibold text-rose-600 ring-1 ring-rose-200 hover:bg-rose-100"
					>
						<X className="h-4 w-4" /> Chưa nhớ
					</button>
					<button
						type="button"
						onClick={() => answer(true)}
						className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-50 py-3 text-sm font-semibold text-emerald-600 ring-1 ring-emerald-200 hover:bg-emerald-100"
					>
						<Check className="h-4 w-4" /> Nhớ rồi
					</button>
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
