import { type ChangeEvent, useEffect, useRef, useState } from "react";

interface ReaderProgressSliderProps {
	/** Phần trăm vị trí đang đọc (0–100). */
	value: number;
	ariaLabel: string;
	getValueText?: (percent: number) => string;
	onSeek: (percent: number) => void;
}

/**
 * Thanh tiến độ đọc kéo được: kéo/chạm để chọn vị trí, thả tay mới nhảy.
 * Dùng input range thật để có sẵn bàn phím, screen reader và thao tác cảm ứng;
 * phần track/knob chỉ là lớp vẽ bên dưới.
 */
export function ReaderProgressSlider({
	value,
	ariaLabel,
	getValueText,
	onSeek,
}: ReaderProgressSliderProps) {
	const [draft, setDraft] = useState<number | null>(null);
	const draftRef = useRef<number | null>(null);
	const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const safeValue = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
	const displayValue = draft ?? safeValue;

	function clearFallback() {
		if (fallbackTimerRef.current !== null) {
			clearTimeout(fallbackTimerRef.current);
			fallbackTimerRef.current = null;
		}
	}

	function commit(next: number | null) {
		clearFallback();
		draftRef.current = null;
		setDraft(null);
		if (next !== null) {
			onSeek(Math.min(100, Math.max(0, next)));
		}
	}

	function scheduleFallback(next: number) {
		clearFallback();
		// Phòng trường hợp trình duyệt không bắn pointerup/keyup (đổi cửa sổ giữa lúc kéo).
		fallbackTimerRef.current = setTimeout(() => commit(draftRef.current ?? next), 700);
	}

	function handleChange(event: ChangeEvent<HTMLInputElement>) {
		const next = Number(event.currentTarget.value);
		draftRef.current = next;
		setDraft(next);
		scheduleFallback(next);
	}

	function commitFromInput(event: { currentTarget: HTMLInputElement }) {
		const next = Number(event.currentTarget.value);
		commit(Number.isFinite(next) ? next : null);
	}

	useEffect(() => {
		return () => {
			if (fallbackTimerRef.current !== null) {
				clearTimeout(fallbackTimerRef.current);
			}
		};
	}, []);

	return (
		<div className="relative flex min-w-0 flex-1 items-center">
			<input
				type="range"
				min={0}
				max={100}
				step={1}
				value={Math.round(displayValue)}
				aria-label={ariaLabel}
				aria-valuetext={getValueText ? getValueText(displayValue) : `${Math.round(displayValue)}%`}
				onChange={handleChange}
				onPointerDown={() => {
					clearFallback();
				}}
				onPointerUp={commitFromInput}
				onPointerCancel={() => {
					commit(null);
				}}
				onKeyUp={commitFromInput}
				onBlur={() => {
					if (draftRef.current !== null) {
						commit(draftRef.current);
					}
				}}
				className="reader-progress-slider absolute inset-x-0 top-1/2 z-20 h-8 w-full -translate-y-1/2 cursor-pointer"
			/>
			<div className="pointer-events-none relative w-full" aria-hidden="true">
				<div className="reader-progress-track h-1.5 w-full rounded-full">
					<div
						className="reader-progress-fill h-full rounded-full"
						style={{
							width: `${Math.min(100, Math.max(0, displayValue))}%`,
							transition: draft === null ? undefined : "none",
						}}
					/>
				</div>
				<span
					className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand shadow-sm"
					style={{ left: `${Math.min(100, Math.max(0, displayValue))}%` }}
				/>
			</div>
			{draft !== null && (
				<span className="pointer-events-none absolute top-6 left-1/2 z-30 -translate-x-1/2 rounded-full bg-slate-900/90 px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white shadow">
					{getValueText ? getValueText(draft) : `${Math.round(draft)}%`}
				</span>
			)}
		</div>
	);
}
