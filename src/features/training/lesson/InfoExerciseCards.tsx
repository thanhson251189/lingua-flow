import { Bookmark, BookmarkCheck } from "lucide-react";
import type {
	ExplainExercise,
	PassageExercise,
	WordCardExercise,
} from "../../../lib/courseCatalog";
import { createSavedWord, normalizeWord } from "../../../lib/text";
import type { SavedWord } from "../../../types/models";
import { type CardProps, CardShell, ContinueButton } from "./cardPrimitives";
import { AudioButton, LessonVideo } from "./MediaBlock";
import { RichText } from "./RichText";

/** Thẻ giảng giải: video/câu mẫu + nghĩa tiếng Việt, không tính điểm. */
export function ExplainCard({ exercise, settings, onDone }: CardProps<ExplainExercise>) {
	return (
		<CardShell>
			<p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Nghe và hiểu</p>
			<div className="mt-3">
				<LessonVideo src={exercise.video} poster={exercise.thumb} />
			</div>
			<p className="mt-3 text-xl font-bold text-slate-900">
				<RichText text={exercise.text} />
			</p>
			{exercise.audio && (
				<div className="mt-2">
					<AudioButton src={exercise.audio} text={exercise.text} settings={settings} />
				</div>
			)}
			<p className="mt-2 text-sm text-slate-600">
				<RichText text={exercise.translation} />
			</p>
			{exercise.description && (
				<div className="mt-3 rounded-2xl bg-slate-50 px-4 py-3">
					<p className="text-xs text-slate-500">
						<RichText text={exercise.description} />
					</p>
					{exercise.descriptionTranslation && (
						<p className="mt-1 text-xs text-slate-600">
							<RichText text={exercise.descriptionTranslation} />
						</p>
					)}
				</div>
			)}
			<ContinueButton onClick={() => onDone(true)}>Đã hiểu, tiếp tục</ContinueButton>
		</CardShell>
	);
}

interface WordCardProps extends CardProps<WordCardExercise> {
	savedWords?: Set<string>;
	onSaveWord?: (word: SavedWord) => void;
	onRemoveWord?: (normalizedWord: string) => void;
}

/** Thẻ từ vựng: nghĩa, phiên âm, ví dụ và nút lưu 1 chạm vào sổ từ. */
export function WordCard({
	exercise,
	settings,
	savedWords,
	onSaveWord,
	onRemoveWord,
	onDone,
}: WordCardProps) {
	return (
		<CardShell>
			<p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Từ mới</p>
			<div className="mt-3 space-y-3">
				{exercise.words.map((word) => {
					const normalized = normalizeWord(word.word);
					const isSaved = normalized.length > 0 && (savedWords?.has(normalized) ?? false);
					const canToggleSave =
						normalized.length > 0 &&
						word.meanings.length > 0 &&
						Boolean(onSaveWord) &&
						Boolean(onRemoveWord);
					return (
						<div key={word.word} className="rounded-2xl bg-slate-50 px-4 py-3">
							<div className="flex items-center justify-between gap-2">
								<p className="text-lg font-bold text-slate-900">{word.word}</p>
								<div className="flex items-center gap-1.5">
									<AudioButton src={word.audio} text={word.word} settings={settings} label="" />
									{canToggleSave && (
										<button
											type="button"
											onClick={() => {
												if (isSaved) {
													onRemoveWord?.(normalized);
												} else {
													onSaveWord?.(
														createSavedWord({
															word: word.word,
															normalizedWord: normalized,
															translation: word.meanings.join(", "),
															ipa: word.ipa ? `/${word.ipa}/` : "",
															contextSentence: word.examples[0]?.text ?? "",
														}),
													);
												}
											}}
											aria-label={isSaved ? `Bỏ lưu ${word.word}` : `Lưu từ ${word.word}`}
											className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold transition ${
												isSaved
													? "bg-emerald-100 text-emerald-700"
													: "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-brand-soft hover:text-brand-strong"
											}`}
										>
											{isSaved ? (
												<>
													<BookmarkCheck className="h-3.5 w-3.5" /> Đã lưu
												</>
											) : (
												<>
													<Bookmark className="h-3.5 w-3.5" /> Lưu từ
												</>
											)}
										</button>
									)}
								</div>
							</div>
							{word.ipa && <p className="text-xs text-slate-500">/{word.ipa}/</p>}
							<p className="mt-1 text-sm text-slate-700">{word.meanings.join(", ")}</p>
							{word.examples[0] && (
								<div className="mt-1.5 text-xs text-slate-500">
									<p>“{word.examples[0].text}”</p>
									{word.examples[0].translation && <p>{word.examples[0].translation}</p>}
								</div>
							)}
						</div>
					);
				})}
			</div>
			<ContinueButton onClick={() => onDone(true)}>Đã hiểu, tiếp tục</ContinueButton>
		</CardShell>
	);
}

/** Bài đọc ngắn của EWA (kind = texts). */
export function PassageCard({ exercise, settings, onDone }: CardProps<PassageExercise>) {
	return (
		<CardShell>
			<p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Bài đọc</p>
			{exercise.images[0] && (
				<img src={exercise.images[0]} alt="" className="mt-3 w-full rounded-2xl object-cover" />
			)}
			<p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-800">
				{exercise.content}
			</p>
			<div className="mt-3">
				<AudioButton text={exercise.content} settings={settings} label="Đọc bài" />
			</div>
			<ContinueButton onClick={() => onDone(true)}>Đọc xong, tiếp tục</ContinueButton>
		</CardShell>
	);
}
