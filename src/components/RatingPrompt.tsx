import { Star, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const KEY = "linguaflow.rating.v1";
const SHOW_AFTER_MINUTES = 30;

interface RatingState {
	stars: number;
	dismissedAt: string;
}

export function loadRating(): RatingState | null {
	try {
		const raw = localStorage.getItem(KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as unknown;
		if (!parsed || typeof parsed !== "object") return null;
		const record = parsed as Record<string, unknown>;
		return {
			stars: typeof record.stars === "number" ? record.stars : 0,
			dismissedAt: typeof record.dismissedAt === "string" ? record.dismissedAt : "",
		};
	} catch {
		return null;
	}
}

function saveRating(stars: number, dismissed = false): void {
	try {
		localStorage.setItem(
			KEY,
			JSON.stringify({ stars, dismissedAt: dismissed ? new Date().toISOString() : "" }),
		);
	} catch (error) {
		console.warn("Không lưu được đánh giá:", error);
	}
}

interface RatingPromptProps {
	totalMinutes: number;
}

/** Hộp thoại đánh giá nội bộ (thay cho /ratings của EWA): hiện sau 30 phút học, chỉ một lần. */
export function RatingPrompt({ totalMinutes }: RatingPromptProps) {
	const [open, setOpen] = useState(() => {
		const saved = loadRating();
		return totalMinutes >= SHOW_AFTER_MINUTES && saved === null;
	});
	const [stars, setStars] = useState(0);
	const [thanks, setThanks] = useState(false);
	const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		if (!open && totalMinutes >= SHOW_AFTER_MINUTES && loadRating() === null) {
			setOpen(true);
		}
	}, [open, totalMinutes]);

	useEffect(() => {
		return () => {
			if (closeTimerRef.current !== null) {
				clearTimeout(closeTimerRef.current);
			}
		};
	}, []);

	if (!open) return null;

	function submit(value: number) {
		setStars(value);
		saveRating(value);
		setThanks(true);
		closeTimerRef.current = setTimeout(() => {
			closeTimerRef.current = null;
			setOpen(false);
		}, 1200);
	}

	function close() {
		const saved = loadRating();
		if (saved === null) saveRating(0, true);
		setOpen(false);
	}

	return (
		<div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-4 backdrop-blur-sm sm:items-center">
			<div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl">
				<div className="flex items-start justify-between">
					<div>
						<p className="text-base font-bold text-slate-900">Bạn thấy LinguaFlow thế nào?</p>
						<p className="mt-1 text-xs text-slate-500">
							Đánh giá giúp cải thiện app. Chỉ hỏi một lần trên máy này.
						</p>
					</div>
					<button
						type="button"
						onClick={close}
						aria-label="Đóng"
						className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
					>
						<X className="h-4 w-4" />
					</button>
				</div>

				{thanks ? (
					<p className="mt-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
						Cảm ơn bạn! {stars > 0 ? `${stars} sao đã được ghi lại.` : ""}
					</p>
				) : (
					<div className="mt-4 flex justify-center gap-2">
						{[1, 2, 3, 4, 5].map((value) => (
							<button
								key={value}
								type="button"
								onClick={() => submit(value)}
								aria-label={`${value} sao`}
								className="rounded-full p-1 text-amber-400 transition hover:scale-110"
							>
								<Star className="h-8 w-8" fill="currentColor" strokeWidth={1.5} />
							</button>
						))}
					</div>
				)}
			</div>
		</div>
	);
}
