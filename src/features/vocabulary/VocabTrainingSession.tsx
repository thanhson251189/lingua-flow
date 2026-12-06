import { Keyboard, Lightbulb, Sparkles, Volume2 } from "lucide-react";
import { useMemo, useState } from "react";
import { normalizeWord } from "../../lib/text";
import { speakText } from "../../lib/tts";
import type { SavedWord } from "../../types/models";

interface VocabTrainingSessionProps {
	words: SavedWord[];
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	onFinish: (correct: number, total: number) => void;
	onExit: () => void;
}

type Kind = "meaning" | "word" | "listen" | "spell";

const TOTAL = 10;

interface Question {
	kind: Kind;
	word: string;
	translation: string;
	options: string[];
}

function shuffle<T>(items: T[]): T[] {
	const copy = [...items];
	for (let index = copy.length - 1; index > 0; index -= 1) {
		const swap = Math.floor(Math.random() * (index + 1));
		const value = copy[index];
		const other = copy[swap];
		if (value !== undefined && other !== undefined) {
			copy[index] = other;
			copy[swap] = value;
		}
	}
	return copy;
}

/**
 * Luyện từ vựng kiểu EWA trên chính sổ từ của người học: bốn kiểu câu xoay vòng
 * (chọn nghĩa, chọn từ, nghe rồi chọn, gõ lại từ), tổng 10 câu.
 */
export function VocabTrainingSession({
	words,
	voiceLang,
	voiceUri,
	speechRate,
	onFinish,
	onExit,
}: VocabTrainingSessionProps) {
	const [index, setIndex] = useState(0);
	const [correct, setCorrect] = useState(0);
	const [selected, setSelected] = useState<string | null>(null);
	const [typed, setTyped] = useState("");
	const [done, setDone] = useState(false);

	// Chốt danh sách câu hỏi lúc mở phiên để điểm không nhảy khi sổ từ đổi giữa chừng.
	const questions = useMemo<Question[]>(() => {
		const pool = words.filter((word) => word.word && word.translation);
		if (pool.length < 4) return [];
		const picked = shuffle(pool).slice(0, TOTAL);
		const kinds: Kind[] = ["meaning", "word", "listen", "spell"];
		return picked.map((word, position) => {
			const kind = kinds[position % kinds.length] ?? "meaning";
			const others = shuffle(pool.filter((item) => item.normalizedWord !== word.normalizedWord));
			const distractors = others
				.slice(0, 3)
				.map((item) => (kind === "word" ? item.word : item.translation));
			const answer = kind === "word" ? word.word : word.translation;
			return {
				kind,
				word: word.word,
				translation: word.translation,
				options: shuffle([answer, ...distractors]),
			};
		});
	}, [words]);

	const question = questions[index];

	if (questions.length === 0) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center text-sm text-slate-600 ring-1 ring-slate-200/80">
				Cần ít nhất 4 từ trong sổ từ để luyện tập. Hãy đọc sách và lưu thêm từ, hoặc thêm nhanh một
				bộ từ theo chủ đề.
				<button
					type="button"
					onClick={onExit}
					className="mt-4 block w-full rounded-xl bg-slate-100 py-2.5 text-xs font-semibold text-slate-700"
				>
					Quay lại
				</button>
			</div>
		);
	}

	if (done || !question) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<Sparkles className="mx-auto h-9 w-9 text-brand" />
				<p className="mt-2 text-base font-bold text-slate-900">Xong phiên luyện từ!</p>
				<p className="mt-1 text-sm text-slate-600">
					Đúng {correct}/{questions.length} câu
				</p>
				<button
					type="button"
					onClick={() => onFinish(correct, questions.length)}
					className="mt-4 w-full rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
				>
					Nhận thưởng
				</button>
			</div>
		);
	}

	function advance(isCorrect: boolean) {
		if (isCorrect) setCorrect((value) => value + 1);
		window.setTimeout(
			() => {
				setSelected(null);
				setTyped("");
				if (index + 1 >= questions.length) {
					setDone(true);
					return;
				}
				setIndex((value) => value + 1);
			},
			isCorrect ? 650 : 1200,
		);
	}

	// Giữ tham chiếu tường minh để các callback bên dưới không phải làm việc với kiểu union.
	const current: Question = question;

	function choose(option: string) {
		if (selected !== null) return;
		setSelected(option);
		const answer = current.kind === "word" ? current.word : current.translation;
		advance(option === answer);
	}

	function submitTyped() {
		if (selected !== null) return;
		const expected = normalizeWord(current.word);
		const given = normalizeWord(typed);
		setSelected(typed);
		advance(given.length > 0 && given === expected);
	}

	const answerText = current.kind === "word" ? current.word : current.translation;
	const isSpell = current.kind === "spell";
	const isListen = current.kind === "listen";

	return (
		<div>
			<div className="mb-3 flex items-center justify-between text-xs font-semibold text-slate-500">
				<span>
					Câu {index + 1}/{questions.length} · đúng {correct}
				</span>
				<button
					type="button"
					onClick={onExit}
					className="rounded-lg px-2 py-1 font-medium hover:bg-slate-100"
				>
					Thoát
				</button>
			</div>

			<div className="rounded-3xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
				{isSpell ? (
					<>
						<p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
							Viết từ tiếng Anh
						</p>
						<p className="mt-1 text-lg font-bold text-slate-900">{question.translation}</p>
						<input
							value={typed}
							onChange={(event) => setTyped(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === "Enter") submitTyped();
							}}
							placeholder="Gõ từ rồi Enter"
							className="mt-3 w-full rounded-2xl border border-slate-200 px-4 py-3 text-center text-base font-semibold tracking-wide outline-none focus:border-brand"
						/>
						<button
							type="button"
							onClick={submitTyped}
							className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-brand py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
						>
							<Keyboard className="h-4 w-4" /> Kiểm tra
						</button>
						{selected !== null && (
							<p
								className={`mt-2 text-center text-sm font-semibold ${
									normalizeWord(selected) === normalizeWord(question.word)
										? "text-emerald-600"
										: "text-rose-600"
								}`}
							>
								{normalizeWord(selected) === normalizeWord(question.word)
									? "Chính xác!"
									: `Đáp án: ${question.word}`}
							</p>
						)}
					</>
				) : (
					<>
						<p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
							{isListen
								? "Nghe và chọn nghĩa"
								: question.kind === "word"
									? "Từ nào có nghĩa"
									: "Nghĩa của từ"}
						</p>
						{isListen ? (
							<button
								type="button"
								onClick={() =>
									void speakText({
										text: question.word,
										lang: voiceLang,
										rate: speechRate,
										voiceUri,
									}).catch((error: unknown) => console.warn("Không đọc được từ:", error))
								}
								className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-4 py-2 text-sm font-semibold text-brand-strong"
							>
								<Volume2 className="h-4 w-4" /> Nghe từ
							</button>
						) : (
							<p className="mt-1 text-2xl font-bold text-slate-900">{question.word}</p>
						)}
						{question.kind === "word" && (
							<p className="mt-1 text-lg font-bold text-slate-900">{question.translation}</p>
						)}

						<div className="mt-3 grid gap-2">
							{question.options.map((option) => {
								const chosen = option === selected;
								const isCorrect = option === answerText;
								let style = "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50";
								if (selected !== null && isCorrect) {
									style = "bg-emerald-50 text-emerald-700 ring-emerald-300";
								} else if (selected !== null && chosen) {
									style = "bg-rose-50 text-rose-700 ring-rose-300";
								}
								return (
									<button
										key={option}
										type="button"
										disabled={selected !== null}
										onClick={() => choose(option)}
										className={`rounded-2xl px-4 py-3 text-left text-sm font-medium ring-1 transition ${style}`}
									>
										{option}
									</button>
								);
							})}
						</div>
					</>
				)}
			</div>

			<p className="mt-3 flex items-center justify-center gap-1 text-[11px] text-slate-500">
				<Lightbulb className="h-3.5 w-3.5" /> Trả lời đúng ngay lần đầu mới được tính điểm
			</p>
		</div>
	);
}
