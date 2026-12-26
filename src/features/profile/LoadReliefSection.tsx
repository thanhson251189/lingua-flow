import { useMemo, useState } from "react";
import { InfoTip } from "../../components/InfoTip";
import {
	applyBacklogSpread,
	BACKLOG_SPREAD_DAY_OPTIONS,
	buildBacklogSpreadPlan,
	captureSpreadUndoEntries,
	DAILY_REVIEW_LIMIT_OPTIONS,
	formatForecastDayLabel,
	MIN_SPREAD_INTERVAL_DAYS,
	restoreBacklogSpread,
	type SpreadUndoEntry,
} from "../../lib/fsrsPlan";
import type { SavedWord } from "../../types/models";

interface LoadReliefSectionProps {
	savedWords: readonly SavedWord[];
	reviewedToday: number;
	dueToday: number;
	dailyReviewLimit: number;
	onChangeDailyReviewLimit?: (limit: number) => void;
	onRescheduleWords?: (nextWords: SavedWord[], changedWords: SavedWord[]) => void;
}

/** Cấu hình "Ngày nhẹ" và công cụ giãn tải thẻ quá hạn có xác nhận 2 bước & hoàn tác theo đúng tập thẻ đã dời. */
export function LoadReliefSection({
	savedWords,
	reviewedToday,
	dueToday,
	dailyReviewLimit,
	onChangeDailyReviewLimit,
	onRescheduleWords,
}: LoadReliefSectionProps) {
	const [spreadDays, setSpreadDays] = useState<number>(5);
	const [confirmingSpread, setConfirmingSpread] = useState(false);
	const [undoEntries, setUndoEntries] = useState<SpreadUndoEntry[] | null>(null);
	const [spreadNotice, setSpreadNotice] = useState<string | null>(null);

	const effectiveDailyCap =
		dailyReviewLimit > 0 ? Math.max(0, dailyReviewLimit - reviewedToday) : undefined;
	const showSpreadTool =
		Boolean(onRescheduleWords) &&
		(dueToday > 10 || (effectiveDailyCap !== undefined && dueToday > effectiveDailyCap));

	const spreadPlan = useMemo(
		() =>
			showSpreadTool
				? buildBacklogSpreadPlan(savedWords, {
						spreadDays,
						dailyCap: effectiveDailyCap,
					})
				: null,
		[savedWords, spreadDays, effectiveDailyCap, showSpreadTool],
	);

	function handleConfirmSpread() {
		if (!onRescheduleWords || !spreadPlan || spreadPlan.movedCount === 0) return;
		const entries = captureSpreadUndoEntries(savedWords, spreadPlan.updates);
		const { nextWords, changedWords } = applyBacklogSpread(savedWords, spreadPlan.updates);
		setUndoEntries(entries);
		setConfirmingSpread(false);
		setSpreadNotice(
			`Đã dời ${changedWords.length} thẻ ổn định sang ${spreadDays} ngày tới. Hôm nay còn ${spreadPlan.todayCount} thẻ.`,
		);
		onRescheduleWords(nextWords, changedWords);
	}

	function handleUndoSpread() {
		if (!onRescheduleWords || !undoEntries || undoEntries.length === 0) return;
		const { nextWords, changedWords } = restoreBacklogSpread(savedWords, undoEntries);
		setUndoEntries(null);
		setConfirmingSpread(false);
		setSpreadNotice("Đã hoàn tác giãn tải — các thẻ trở về lịch ôn ban đầu.");
		if (changedWords.length > 0) {
			onRescheduleWords(nextWords, changedWords);
		}
	}

	if (!onChangeDailyReviewLimit && !showSpreadTool && !spreadNotice) {
		return null;
	}

	return (
		<div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
			{onChangeDailyReviewLimit && (
				<div>
					<div className="flex items-center gap-1.5">
						<p className="text-xs font-semibold text-slate-800">Giới hạn ôn/ngày (Ngày nhẹ)</p>
						<InfoTip
							label="Ngày nhẹ"
							text="Giới hạn số từ FSRS nhắc ôn mỗi ngày để không bị ngợp khi bận. Bạn vẫn có thể bấm Ôn thêm bất cứ lúc nào."
						/>
					</div>
					<fieldset
						aria-label="Giới hạn số từ ôn mỗi ngày"
						className="m-0 mt-2 flex min-w-0 flex-wrap gap-1.5 border-0 p-0"
					>
						{DAILY_REVIEW_LIMIT_OPTIONS.map((limit) => {
							const selected = dailyReviewLimit === limit;
							return (
								<button
									key={limit}
									type="button"
									aria-pressed={selected}
									onClick={() => {
										setConfirmingSpread(false);
										onChangeDailyReviewLimit(limit);
									}}
									className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
										selected
											? "bg-brand text-white"
											: "bg-slate-100 text-slate-600 hover:bg-slate-200"
									}`}
								>
									{limit === 0 ? "Không giới hạn" : `${limit} từ`}
								</button>
							);
						})}
					</fieldset>
				</div>
			)}

			{spreadNotice && (
				<div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800 ring-1 ring-emerald-200">
					<span>{spreadNotice}</span>
					{undoEntries && undoEntries.length > 0 && (
						<button
							type="button"
							onClick={handleUndoSpread}
							className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-300 hover:bg-emerald-100"
						>
							Hoàn tác
						</button>
					)}
				</div>
			)}

			{showSpreadTool && spreadPlan && spreadPlan.movedCount > 0 && (
				<div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/70">
					<div className="flex items-center gap-1.5">
						<p className="text-xs font-semibold text-slate-900">Giãn tải thẻ quá hạn</p>
						<InfoTip
							label="Giãn tải thẻ quá hạn"
							text={`Giữ nguyên thẻ mới học (< ${MIN_SPREAD_INTERVAL_DAYS} ngày) và các thẻ dễ quên nhất cho hôm nay. Phần thẻ ổn định hơn được dời sang ngày ít tải tiếp theo mà không mất độ ổn định (stability) FSRS.`}
						/>
					</div>
					<fieldset
						aria-label="Số ngày giãn tải"
						className="m-0 mt-2 flex min-w-0 flex-wrap gap-1.5 border-0 p-0"
					>
						{BACKLOG_SPREAD_DAY_OPTIONS.map((days) => {
							const selected = spreadDays === days;
							return (
								<button
									key={days}
									type="button"
									aria-pressed={selected}
									onClick={() => {
										setConfirmingSpread(false);
										setSpreadDays(days);
									}}
									className={`rounded-xl px-3 py-1 text-xs font-semibold transition ${
										selected
											? "bg-violet-600 text-white"
											: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
									}`}
								>
									{days} ngày
								</button>
							);
						})}
					</fieldset>
					<p className="mt-2 text-[11px] leading-relaxed text-slate-600">
						Giữ <span className="font-semibold text-slate-900">{spreadPlan.todayCount}</span> thẻ
						cho hôm nay, dời{" "}
						<span className="font-semibold text-slate-900">{spreadPlan.movedCount}</span> thẻ ổn
						định sang {spreadDays} ngày tới.
					</p>
					{spreadPlan.protectedCount > 0 && (
						<p className="mt-1 text-[11px] text-slate-500">
							Bảo vệ {spreadPlan.protectedCount} thẻ mới học (&lt; {MIN_SPREAD_INTERVAL_DAYS} ngày)
							để tránh đứt mạch trí nhớ.
						</p>
					)}
					<ul
						aria-label="Xem trước tải ôn sau khi giãn"
						className="mt-2 flex flex-wrap gap-1 text-[10px] text-slate-600"
					>
						{spreadPlan.previewBuckets.slice(0, spreadDays + 1).map((bucket, idx) => (
							<li
								key={bucket.dayKey}
								className={`rounded-md px-1.5 py-0.5 font-medium ${
									idx === 0
										? "bg-violet-100 text-violet-800"
										: "bg-white text-slate-600 ring-1 ring-slate-200"
								}`}
							>
								{formatForecastDayLabel(bucket.dayKey, idx, "Nay")}: {bucket.count}
							</li>
						))}
					</ul>

					{confirmingSpread ? (
						<div className="mt-2.5 flex gap-2">
							<button
								type="button"
								onClick={handleConfirmSpread}
								className="flex-1 rounded-xl bg-violet-600 py-2 text-xs font-semibold text-white transition hover:bg-violet-700"
							>
								Xác nhận dời {spreadPlan.movedCount} thẻ
							</button>
							<button
								type="button"
								onClick={() => setConfirmingSpread(false)}
								className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
							>
								Hủy
							</button>
						</div>
					) : (
						<button
							type="button"
							onClick={() => setConfirmingSpread(true)}
							className="mt-2.5 w-full rounded-xl bg-violet-600 py-2 text-xs font-semibold text-white transition hover:bg-violet-700"
						>
							Áp dụng giãn tải
						</button>
					)}
				</div>
			)}
		</div>
	);
}
