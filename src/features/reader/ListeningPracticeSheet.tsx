import { AudioLines, EyeOff, Mic, Repeat1, X } from "lucide-react";
import { useState } from "react";
import { BottomSheet } from "../../components/BottomSheet";
import { InfoTip } from "../../components/InfoTip";
import {
	LISTENING_COUNT_OPTIONS,
	type ListeningPracticeConfig,
	type ListeningPracticeMode,
	REPEAT_GAP_OPTIONS,
} from "./listeningMode";

interface ListeningPracticeSheetProps {
	initialConfig: ListeningPracticeConfig;
	/** Đang có phiên luyện: bấm bắt đầu sẽ áp dụng cấu hình mới từ câu hiện tại. */
	hasSession?: boolean;
	/** Ví dụ: “Bắt đầu từ câu 12/94”. */
	startHint?: string;
	onStart: (config: ListeningPracticeConfig) => void;
	onClose: () => void;
}

const MODES: Array<{
	value: ListeningPracticeMode;
	label: string;
	description: string;
}> = [
	{
		value: "shadowing",
		label: "Shadowing",
		description:
			"Nghe mẫu → dừng để bạn nhại → nghe lại câu đó. Lặp nhiều vòng rồi mới sang câu kế.",
	},
	{
		value: "repeat",
		label: "Lặp câu",
		description: "Phát lại đúng một câu nhiều lần rồi tự sang câu kế.",
	},
];

/** Cấu hình một phiên luyện câu: chọn chế độ, số vòng/lần lặp và kiểu khoảng nhại. */
export function ListeningPracticeSheet({
	initialConfig,
	hasSession = false,
	startHint,
	onStart,
	onClose,
}: ListeningPracticeSheetProps) {
	const [config, setConfig] = useState<ListeningPracticeConfig>(() => ({ ...initialConfig }));
	const isShadowing = config.mode === "shadowing";
	const accent = isShadowing ? "violet" : "brand";
	const recordingSupported =
		typeof navigator !== "undefined" &&
		typeof MediaRecorder !== "undefined" &&
		typeof navigator.mediaDevices?.getUserMedia === "function";

	function setMode(mode: ListeningPracticeMode) {
		setConfig((current) => ({ ...current, mode }));
	}

	function setCount(value: number | "infinite") {
		setConfig((current) => ({ ...current, repeatCount: value }));
	}

	function setShadowRounds(value: number) {
		setConfig((current) => ({ ...current, shadowRounds: value }));
	}

	return (
		<BottomSheet
			label="Luyện câu"
			onClose={onClose}
			centerOnDesktop
			showHandle
			panelClassName="max-w-xl bg-white p-0 text-slate-900"
		>
			<div className="flex items-start justify-between gap-3 px-5 pt-1 pb-3">
				<div>
					<div className="flex items-center gap-1.5">
						<h2 className="text-lg font-bold text-slate-900">Luyện câu</h2>
						<InfoTip
							label="Luyện câu"
							text="Shadowing: nghe câu mẫu rồi tự dừng để bạn nhại theo (có thể ghi âm giọng mình để nghe lại). Lặp câu: phát lặp lại một câu nhiều lần để quen tai trước khi qua câu tiếp."
						/>
					</div>
					<p className="mt-0.5 text-xs text-slate-500">
						Tự nghe và nhại theo câu mẫu; bật ghi âm nếu muốn nghe lại giọng mình.
					</p>
				</div>
				<button
					type="button"
					onClick={onClose}
					aria-label="Đóng cấu hình luyện câu"
					className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
				>
					<X className="h-4 w-4" />
				</button>
			</div>

			<div className="space-y-5 px-5 pb-5">
				<fieldset
					aria-label="Chọn chế độ luyện"
					className="m-0 grid min-w-0 gap-2.5 border-0 p-0 sm:grid-cols-2"
				>
					{MODES.map((mode) => {
						const selected = config.mode === mode.value;
						const selectedClass =
							mode.value === "shadowing"
								? "border-violet-500 bg-violet-50 text-violet-900"
								: "border-brand bg-brand-soft/60 text-brand-strong";
						return (
							<button
								key={mode.value}
								type="button"
								aria-pressed={selected}
								onClick={() => setMode(mode.value)}
								className={`rounded-2xl border p-3.5 text-left transition ${
									selected
										? selectedClass
										: "border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50"
								}`}
							>
								<span className="flex items-center gap-2 text-sm font-bold">
									{mode.value === "shadowing" ? (
										<AudioLines className="h-4 w-4" />
									) : (
										<Repeat1 className="h-4 w-4" />
									)}
									{mode.label}
								</span>
								<span className="mt-1 block text-xs leading-snug text-slate-600">
									{mode.description}
								</span>
							</button>
						);
					})}
				</fieldset>

				{isShadowing ? (
					<>
						<div>
							<p className="text-sm font-semibold text-slate-800">Số vòng mỗi câu</p>
							<fieldset
								aria-label="Số vòng Shadowing mỗi câu"
								className="m-0 mt-2 flex min-w-0 flex-wrap gap-2 border-0 p-0"
							>
								{LISTENING_COUNT_OPTIONS.map((count) => {
									const selected = config.shadowRounds === count;
									return (
										<button
											key={count}
											type="button"
											aria-pressed={selected}
											onClick={() => setShadowRounds(count)}
											className={`min-w-11 rounded-xl px-3 py-2 text-sm font-semibold transition ${
												selected
													? "bg-violet-600 text-white"
													: "bg-slate-100 text-slate-600 hover:bg-slate-200"
											}`}
										>
											{count}
										</button>
									);
								})}
							</fieldset>
						</div>
						<div>
							<p className="text-sm font-semibold text-slate-800">Khoảng nhại</p>
							<fieldset
								aria-label="Kiểu khoảng nhại"
								className="m-0 mt-2 grid min-w-0 gap-2 border-0 p-0 sm:grid-cols-2"
							>
								<button
									type="button"
									aria-pressed={config.shadowGapMode === "auto"}
									onClick={() => setConfig((current) => ({ ...current, shadowGapMode: "auto" }))}
									className={`rounded-xl border px-3 py-2.5 text-left transition ${
										config.shadowGapMode === "auto"
											? "border-violet-500 bg-violet-50"
											: "border-slate-200 hover:bg-slate-50"
									}`}
								>
									<span className="block text-sm font-semibold text-slate-800">Tự động</span>
									<span className="mt-0.5 block text-[11px] text-slate-500">
										~1,3× thời lượng câu (2–20 giây), rồi tự nghe lại
									</span>
								</button>
								<button
									type="button"
									aria-pressed={config.shadowGapMode === "manual"}
									onClick={() => setConfig((current) => ({ ...current, shadowGapMode: "manual" }))}
									className={`rounded-xl border px-3 py-2.5 text-left transition ${
										config.shadowGapMode === "manual"
											? "border-violet-500 bg-violet-50"
											: "border-slate-200 hover:bg-slate-50"
									}`}
								>
									<span className="block text-sm font-semibold text-slate-800">
										Chờ tôi nói xong
									</span>
									<span className="mt-0.5 block text-[11px] text-slate-500">
										Bạn bấm “Tiếp ngay” khi nhại xong
									</span>
								</button>
							</fieldset>
						</div>
						<div className="rounded-2xl border border-slate-200 p-3.5">
							<div className="flex items-start justify-between gap-3">
								<div className="min-w-0">
									<p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
										<Mic className="h-4 w-4 text-violet-600" /> Ghi âm khi nhại
									</p>
									<p className="mt-1 text-[11px] leading-relaxed text-slate-500">
										Thu giọng bạn trong khoảng nhại để nghe lại, so với câu mẫu. Bản ghi chỉ nằm tạm
										trên máy, không lưu lâu.
									</p>
								</div>
								<button
									type="button"
									role="switch"
									aria-checked={config.recordingEnabled}
									aria-label="Ghi âm khi nhại"
									disabled={!recordingSupported}
									onClick={() =>
										setConfig((current) => ({
											...current,
											recordingEnabled: !current.recordingEnabled,
										}))
									}
									className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition disabled:opacity-40 ${
										config.recordingEnabled ? "bg-violet-600" : "bg-slate-300"
									}`}
								>
									<span
										className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
											config.recordingEnabled ? "translate-x-5" : ""
										}`}
										aria-hidden="true"
									/>
								</button>
							</div>
							{!recordingSupported && (
								<p className="mt-2 text-[11px] text-amber-700">Thiết bị này chưa hỗ trợ ghi âm.</p>
							)}
							{recordingSupported && config.recordingEnabled && (
								<p className="mt-2 text-[11px] text-violet-700">
									Sẽ hỏi quyền micro khi bấm “Bắt đầu luyện”. Nếu từ chối, bạn vẫn luyện bình
									thường.
								</p>
							)}
						</div>
					</>
				) : (
					<div className="space-y-4">
						<div>
							<p className="text-sm font-semibold text-slate-800">Số lần lặp mỗi câu</p>
							<fieldset
								aria-label="Số lần lặp mỗi câu"
								className="m-0 mt-2 flex min-w-0 flex-wrap gap-2 border-0 p-0"
							>
								{LISTENING_COUNT_OPTIONS.map((count) => {
									const selected = config.repeatCount === count;
									return (
										<button
											key={count}
											type="button"
											aria-pressed={selected}
											onClick={() => setCount(count)}
											className={`min-w-11 rounded-xl px-3 py-2 text-sm font-semibold transition ${
												selected
													? "bg-brand text-white"
													: "bg-slate-100 text-slate-600 hover:bg-slate-200"
											}`}
										>
											{count}
										</button>
									);
								})}
								<button
									type="button"
									aria-pressed={config.repeatCount === "infinite"}
									onClick={() => setCount("infinite")}
									aria-label="Lặp vô hạn"
									className={`min-w-11 rounded-xl px-3 py-2 text-sm font-semibold transition ${
										config.repeatCount === "infinite"
											? "bg-brand text-white"
											: "bg-slate-100 text-slate-600 hover:bg-slate-200"
									}`}
								>
									∞
								</button>
							</fieldset>
						</div>
						<div>
							<div className="flex items-center gap-1.5">
								<p className="text-sm font-semibold text-slate-800">
									Thời gian nghỉ giữa các lần lặp
								</p>
								<InfoTip
									label="Thời gian nghỉ giữa các lần lặp"
									text="Khoảng dừng sau mỗi lần nghe để bạn kịp nhớ nghĩa hoặc nhẩm lại trước khi câu được phát tiếp."
								/>
							</div>
							<fieldset
								aria-label="Thời gian nghỉ giữa các lần lặp"
								className="m-0 mt-2 flex min-w-0 flex-wrap gap-2 border-0 p-0"
							>
								{REPEAT_GAP_OPTIONS.map((seconds) => {
									const selected = config.repeatGapSeconds === seconds;
									return (
										<button
											key={seconds}
											type="button"
											aria-pressed={selected}
											onClick={() =>
												setConfig((current) => ({ ...current, repeatGapSeconds: seconds }))
											}
											className={`min-w-11 rounded-xl px-3 py-2 text-sm font-semibold transition ${
												selected
													? "bg-brand text-white"
													: "bg-slate-100 text-slate-600 hover:bg-slate-200"
											}`}
										>
											{seconds === 0 ? "0s (ngay)" : `${seconds}s`}
										</button>
									);
								})}
							</fieldset>
						</div>
					</div>
				)}

				<div className="rounded-2xl border border-slate-200 p-3.5">
					<div className="flex items-start justify-between gap-3">
						<div className="min-w-0">
							<div className="flex items-center gap-1.5">
								<p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
									<EyeOff className={`h-4 w-4 ${isShadowing ? "text-violet-600" : "text-brand"}`} />{" "}
									Tự ẩn chữ khi nghe
								</p>
								<InfoTip
									label="Tự ẩn chữ khi nghe"
									text="Ẩn chữ trong lúc câu mẫu đang phát để luyện tai; tự hiện lại đúng câu vừa nghe khi vào khoảng nghỉ/nhại hoặc tạm dừng để đối chiếu."
								/>
							</div>
							<p className="mt-1 text-[11px] leading-relaxed text-slate-500">
								Nghe trước, đoán nghĩa khi nghỉ rồi mới nhìn chữ đối chiếu.
							</p>
							{config.autoHideText && !isShadowing && config.repeatGapSeconds === 0 && (
								<p className="mt-1 text-[11px] font-medium text-amber-700">
									Nghỉ 0s giữ chữ mờ liên tục cho khỏi chớp chữ. Chọn nghỉ ≥ 1s nếu muốn chữ tự hiện
									giữa mỗi lần nghe.
								</p>
							)}
						</div>
						<button
							type="button"
							role="switch"
							aria-checked={config.autoHideText}
							aria-label="Tự ẩn chữ khi nghe"
							onClick={() =>
								setConfig((current) => ({
									...current,
									autoHideText: !current.autoHideText,
								}))
							}
							className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition ${
								config.autoHideText ? (isShadowing ? "bg-violet-600" : "bg-brand") : "bg-slate-300"
							}`}
						>
							<span
								className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
									config.autoHideText ? "translate-x-5" : ""
								}`}
								aria-hidden="true"
							/>
						</button>
					</div>
				</div>

				<div className="rounded-2xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
					{startHint ?? "Bắt đầu từ câu đang đọc."}
					{isShadowing
						? " Mỗi vòng: nghe hết câu → dừng để bạn nhại → tự nghe lại."
						: `${config.repeatGapSeconds > 0 ? ` Nghỉ ${config.repeatGapSeconds}s giữa mỗi lần lặp.` : ""} Hết số lần lặp, audio tự sang câu kế tiếp.`}
				</div>

				<button
					type="button"
					onClick={() => onStart(config)}
					className={`w-full rounded-2xl py-3 text-sm font-bold text-white shadow-sm transition ${
						accent === "violet"
							? "bg-violet-600 hover:bg-violet-700"
							: "bg-brand hover:bg-brand-strong"
					}`}
				>
					{hasSession ? "Áp dụng & bắt đầu lại từ câu này" : "Bắt đầu luyện"}
				</button>
			</div>
		</BottomSheet>
	);
}
