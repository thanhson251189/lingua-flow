import {
	BookMarked,
	CheckCircle2,
	Circle,
	Clock,
	Download,
	Dumbbell,
	Search,
	Sparkles,
	Trash2,
	Volume2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { InfoTip } from "../../components/InfoTip";
import { WordDetailSheet } from "../../components/WordDetailSheet";
import { useBackHandler } from "../../lib/backStack";
import { isMasteredWord, type SrsGrade } from "../../lib/fsrs";
import {
	computeTodayReviewBudget,
	isDifficultWord,
	type TodayReviewBudget,
} from "../../lib/fsrsPlan";
import { foldSearchText } from "../../lib/text";
import { speakWithSettings } from "../../lib/tts";
import type { ReviewMode, SavedWord } from "../../types/models";
import { AddWordsView } from "./AddWordsView";
import { MiningDialog } from "./MiningDialog";
import { VocabTrainingSession } from "./VocabTrainingSession";

interface VocabularyViewProps {
	words: SavedWord[];
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	onToggleMastered: (normalizedWord: string) => void;
	onDeleteWord: (normalizedWord: string) => void;
	/** Thêm nhiều từ một lần (bộ từ theo chủ đề). */
	onAddWords: (words: SavedWord[]) => void;
	/** Cập nhật lịch ôn tập SRS theo lô sau phiên luyện từ. */
	onReviewBatch?: (results: Array<{ word: SavedWord; grade: SrsGrade; mode?: ReviewMode }>) => void;
	/** Cộng phút học/XP cho phiên luyện từ. */
	onReward: (minutes: number) => void;
	xpMultiplier?: number;
	dailyReviewLimit?: number;
	reviewBudget?: TodayReviewBudget;
	onOpenLoadRelief?: () => void;
}

type WordFilter = "all" | "learning" | "mastered" | "difficult";

export function VocabularyView({
	words,
	voiceLang,
	voiceUri,
	speechRate,
	onToggleMastered,
	onDeleteWord,
	onAddWords,
	onReviewBatch,
	onReward,
	xpMultiplier = 1,
	dailyReviewLimit = 0,
	reviewBudget: providedReviewBudget,
	onOpenLoadRelief,
}: VocabularyViewProps) {
	const [query, setQuery] = useState("");
	const [filter, setFilter] = useState<WordFilter>("all");
	const [detail, setDetail] = useState<SavedWord | null>(null);
	const [mode, setMode] = useState<"list" | "train" | "add">("list");
	const [trainExtra, setTrainExtra] = useState(false);
	const [notice, setNotice] = useState<string | null>(null);
	const [confirmDeleteWord, setConfirmDeleteWord] = useState<string | null>(null);
	const [showMining, setShowMining] = useState(false);

	const startTraining = () => {
		setTrainExtra(reachedLightLimit);
		setMode("train");
	};
	const exitTraining = () => {
		setTrainExtra(false);
		setMode("list");
	};

	useBackHandler(detail !== null, () => setDetail(null));
	useBackHandler(mode !== "list", exitTraining);
	useBackHandler(showMining, () => setShowMining(false));

	const reviewBudget = useMemo(
		() => providedReviewBudget ?? computeTodayReviewBudget(words, [], dailyReviewLimit),
		[providedReviewBudget, words, dailyReviewLimit],
	);
	const reachedLightLimit = dailyReviewLimit > 0 && reviewBudget.remainingBudget === 0;
	const defaultSessionCap =
		!trainExtra && reviewBudget.remainingBudget !== null && reviewBudget.remainingBudget > 0
			? Math.min(10, reviewBudget.remainingBudget)
			: undefined;

	if (mode === "train") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<button
					type="button"
					onClick={exitTraining}
					className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
				>
					← Sổ từ
				</button>
				<VocabTrainingSession
					words={words}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					maxSessionSize={defaultSessionCap}
					onReviewBatch={onReviewBatch}
					onAddPack={() => setMode("add")}
					onFinish={(correct, total) => {
						if (correct <= 0) {
							setNotice(`Luyện từ: đúng 0/${total} · Hãy thử lại để nhận XP nhé!`);
							exitTraining();
							return;
						}
						const minutes = Math.max(1, Math.round((correct / Math.max(1, total)) * 3));
						onReward(minutes);
						const xp = minutes * 10 * xpMultiplier;
						setNotice(
							`Luyện từ: đúng ${correct}/${total} · +${xp} XP${xpMultiplier > 1 ? " (XP ×2)" : ""}`,
						);
						exitTraining();
					}}
					onExit={exitTraining}
				/>
			</div>
		);
	}

	if (mode === "add") {
		return (
			<AddWordsView
				savedWords={words}
				onAddWords={(added) => {
					onAddWords(added);
					setNotice(`Đã thêm ${added.length} từ vào sổ từ.`);
					setMode("list");
				}}
				onBack={() => setMode("list")}
			/>
		);
	}

	const filtered = words.filter((item) => {
		const isMastered = isMasteredWord(item);
		if (filter === "learning" && isMastered) {
			return false;
		}
		if (filter === "mastered" && !isMastered) {
			return false;
		}
		if (filter === "difficult" && !isDifficultWord(item)) {
			return false;
		}
		if (!query.trim()) {
			return true;
		}
		const needle = foldSearchText(query.trim());
		return (
			foldSearchText(item.word).includes(needle) ||
			foldSearchText(item.translation).includes(needle)
		);
	});

	const dueTodayTotal = reviewBudget.totalDue;
	const loadReliefLink =
		onOpenLoadRelief && dueTodayTotal >= 20 ? (
			<span className="ml-1 inline-flex items-center gap-1">
				<button
					type="button"
					onClick={onOpenLoadRelief}
					className="font-semibold text-violet-700 underline underline-offset-2"
				>
					Giãn tải
				</button>
				<InfoTip
					label="Giãn tải"
					text="Dời bớt các thẻ đã ổn định sang những ngày ít tải tiếp theo mà không mất độ ổn định (stability) FSRS. Thẻ mới học (< 3 ngày) luôn được giữ lại hôm nay."
				/>
			</span>
		) : null;

	return (
		<div className="mx-auto max-w-2xl px-4 pt-6 pb-28">
			<header className="mb-5">
				<h1 className="text-2xl font-bold tracking-tight text-slate-900">Sổ từ vựng</h1>
				<p className="mt-1 text-sm text-slate-500">
					{words.length} từ đã lưu từ quá trình đọc sách song ngữ.
				</p>
				<div className="mt-3 flex flex-wrap gap-2">
					<button
						type="button"
						onClick={startTraining}
						className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong"
					>
						<Dumbbell className="h-4 w-4" /> {reachedLightLimit ? "Ôn thêm" : "Luyện từ"}
					</button>
					<button
						type="button"
						onClick={() => setMode("add")}
						className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
					>
						<Sparkles className="h-4 w-4 text-brand" /> Thêm bộ từ
					</button>
					<span className="inline-flex items-center gap-1">
						<button
							type="button"
							onClick={() => setShowMining(true)}
							disabled={words.length === 0}
							className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-50"
						>
							<Download className="h-4 w-4" /> Xuất Anki
						</button>
						<InfoTip
							label="Xuất Anki"
							text="Xuất sổ từ ra file TSV 6 cột để nhập thẳng vào ứng dụng thẻ ghi nhớ Anki. App tự đánh dấu các từ đã xuất để tránh tạo thẻ trùng."
						/>
					</span>
				</div>
			</header>

			{dueTodayTotal > 0 && (
				<div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-brand-soft px-4 py-3 ring-1 ring-brand/20">
					<div className="flex min-w-0 items-center gap-2.5">
						<Clock className="h-5 w-5 shrink-0 text-brand-strong" />
						<div className="min-w-0">
							{reachedLightLimit ? (
								<>
									<p className="flex items-center gap-1 text-xs font-bold text-slate-900">
										Đã xong mục tiêu nhẹ hôm nay ({reviewBudget.reviewedToday}/{dailyReviewLimit}{" "}
										từ)
										<InfoTip
											label="Ngày nhẹ"
											text="Giới hạn số từ FSRS nhắc ôn mỗi ngày để không bị ngợp khi bận. Bạn vẫn có thể bấm Ôn thêm bất cứ lúc nào."
										/>
									</p>
									<p className="text-[11px] text-slate-600">
										Còn {dueTodayTotal} từ đến hạn — nghỉ ngơi hoặc bấm Ôn thêm nếu muốn.
										{loadReliefLink}
									</p>
								</>
							) : dailyReviewLimit > 0 && reviewBudget.cappedByLimit ? (
								<>
									<p className="flex items-center gap-1 text-xs font-bold text-slate-900">
										Hôm nay: {reviewBudget.effectiveDueToday}/{dueTodayTotal} từ (Ngày nhẹ · giới
										hạn {dailyReviewLimit}/ngày)
										<InfoTip
											label="Ngày nhẹ"
											text="Giới hạn số từ FSRS nhắc ôn mỗi ngày để không bị ngợp khi bận. Bạn vẫn có thể chỉnh mức trong Hồ sơ → Thống kê."
										/>
									</p>
									<p className="text-[11px] text-slate-600">
										Đã ôn {reviewBudget.reviewedToday} từ hôm nay.{loadReliefLink}
									</p>
								</>
							) : (
								<>
									<p className="text-xs font-bold text-slate-900">
										Cần ôn hôm nay: {dueTodayTotal} từ đến hạn
									</p>
									<p className="text-[11px] text-slate-600">
										Ôn đúng lúc theo lịch SRS giúp nhớ lâu gấp nhiều lần.{loadReliefLink}
									</p>
								</>
							)}
						</div>
					</div>
					<button
						type="button"
						onClick={startTraining}
						className="shrink-0 rounded-xl bg-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-strong"
					>
						{reachedLightLimit ? "Ôn thêm" : "Ôn ngay"}
					</button>
				</div>
			)}

			{notice && (
				<p className="mb-3 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
					{notice}
				</p>
			)}

			<div className="mb-4 flex flex-col gap-3 sm:flex-row">
				<div className="relative flex-1">
					<Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
					<input
						type="search"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Tìm từ tiếng Anh hoặc nghĩa tiếng Việt..."
						className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pr-3.5 pl-10 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
					/>
				</div>

				<div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-white p-1 ring-1 ring-slate-200">
					{(
						[
							["all", "Tất cả"],
							["learning", "Đang học"],
							["mastered", "Đã thuộc"],
							["difficult", "Từ khó"],
						] as Array<[WordFilter, string]>
					).map(([key, label]) => (
						<button
							key={key}
							type="button"
							onClick={() => setFilter(key)}
							className={`flex-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition sm:flex-none ${
								filter === key ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
							}`}
						>
							{label}
						</button>
					))}
					<InfoTip
						label="Từ khó"
						text="Từ khó (leech) là các từ bạn đã chấm Quên từ 4 lần trở lên. App gom riêng để bạn ôn kỹ hơn hoặc thêm câu ví dụ dễ nhớ thay vì tự động bỏ qua."
						className="pr-1"
					/>
				</div>
			</div>

			{filtered.length === 0 ? (
				<div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
					<BookMarked className="mx-auto mb-3 h-9 w-9 text-slate-300" />
					<p className="text-sm font-medium text-slate-700">
						{words.length === 0 ? "Bạn chưa lưu từ nào" : "Không tìm thấy từ khớp với bộ lọc"}
					</p>
					<p className="mt-1 text-xs text-slate-500">
						Mở một truyện trong Thư viện và chạm vào từ bất kỳ để tra nghĩa & lưu lại.
					</p>
				</div>
			) : (
				<ul className="space-y-3">
					{filtered.map((item) => {
						const mastered = isMasteredWord(item);
						return (
							<li
								key={item.normalizedWord}
								className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80"
							>
								<div className="flex items-start justify-between gap-2">
									<div className="min-w-0 flex-1">
										<div className="flex flex-wrap items-center gap-2">
											<button
												type="button"
												onClick={() => setDetail(item)}
												className="text-base font-bold text-slate-900 transition hover:text-brand-strong"
											>
												{item.word}
											</button>
											{item.ipa && <span className="text-xs text-slate-500">{item.ipa}</span>}
											{item.partOfSpeech && (
												<span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
													{item.partOfSpeech}
												</span>
											)}
											{isDifficultWord(item) && (
												<span
													title="Bị quên từ 4 lần trở lên — không tự treo lịch ôn"
													className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 ring-1 ring-rose-200"
												>
													Từ khó · {item.srs?.lapses ?? 0} lần quên
												</span>
											)}
										</div>
										<p className="mt-1 text-sm font-medium text-brand-strong">{item.translation}</p>
										{item.contextSentence && (
											<p className="mt-2 border-l-2 border-slate-200 pl-2.5 text-xs italic text-slate-500">
												“{item.contextSentence}”
											</p>
										)}
									</div>

									<div className="flex shrink-0 items-center gap-1">
										<button
											type="button"
											onClick={() =>
												void speakWithSettings(item.word, {
													voiceLang,
													speechRate,
													voiceUri,
												})
											}
											aria-label={`Phát âm ${item.word}`}
											className="rounded-full p-2 text-slate-500 hover:bg-brand-soft hover:text-brand-strong"
										>
											<Volume2 className="h-4 w-4" />
										</button>
										<button
											type="button"
											onClick={() => onToggleMastered(item.normalizedWord)}
											title={mastered ? "Chuyển về Đang học" : "Đánh dấu Đã thuộc"}
											className={`rounded-full p-2 transition ${
												mastered
													? "text-emerald-600 hover:bg-emerald-50"
													: "text-slate-500 hover:bg-slate-100 hover:text-slate-700"
											}`}
										>
											{mastered ? (
												<CheckCircle2 className="h-4 w-4" />
											) : (
												<Circle className="h-4 w-4" />
											)}
										</button>
										{confirmDeleteWord === item.normalizedWord ? (
											<div className="flex items-center gap-1">
												<button
													type="button"
													onClick={() => {
														setConfirmDeleteWord(null);
														onDeleteWord(item.normalizedWord);
													}}
													className="rounded-lg bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
												>
													Xóa
												</button>
												<button
													type="button"
													onClick={() => setConfirmDeleteWord(null)}
													className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200"
												>
													Hủy
												</button>
											</div>
										) : (
											<button
												type="button"
												onClick={() => setConfirmDeleteWord(item.normalizedWord)}
												aria-label={`Xóa từ ${item.word}`}
												className="rounded-full p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
											>
												<Trash2 className="h-4 w-4" />
											</button>
										)}
									</div>
								</div>
							</li>
						);
					})}
				</ul>
			)}

			{detail && (
				<WordDetailSheet
					word={detail}
					onSpeak={(text) => void speakWithSettings(text, { voiceLang, speechRate, voiceUri })}
					onToggleMastered={() => {
						onToggleMastered(detail.normalizedWord);
						setDetail(null);
					}}
					onDelete={() => {
						onDeleteWord(detail.normalizedWord);
						setDetail(null);
					}}
					onClose={() => setDetail(null)}
				/>
			)}

			{showMining && (
				<MiningDialog
					words={words}
					onClose={() => setShowMining(false)}
					onExported={(count) => setNotice(`Đã xuất ${count} từ ra TSV Anki.`)}
				/>
			)}
		</div>
	);
}
