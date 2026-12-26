import { Loader2 } from "lucide-react";
import { useState } from "react";
import { InfoTip } from "../../components/InfoTip";

const EWA_FILE = "https://storage.appewa.com/api/v1/files/";
const ART = {
	hagrid: `${EWA_FILE}fc3bf958-5397-470b-9fca-85e7687d2ab7`,
	princess: `${EWA_FILE}08640426-affb-4715-9d7b-7d6b2ac2a659`,
	clown: `${EWA_FILE}2f785825-9cf6-4b59-b2ee-d1f301df0e5d`,
	refresh: `${EWA_FILE}6fd8e9b4-8c05-40ab-b51c-1c074cbdb244`,
	camera: `${EWA_FILE}64ab9b75-d869-44fb-bc51-0656308f37dd`,
	wave: `${EWA_FILE}b6050fe5-7839-43eb-a964-edc914c03055`,
};

export type HubGameId =
	| "challenge"
	| "memento"
	| "imposter"
	| "sorter"
	| "bubbles"
	| "rhythm"
	| "duel"
	| "wordcraft"
	| "word-race"
	| "snake"
	| "spin"
	| "corn"
	| "pairfect"
	| "chats"
	| "quiz"
	| "flashcard";

type GameCategory = "all" | "recommended" | "fast" | "vocab";

interface HubCard {
	id: HubGameId;
	title: string;
	subtitle: string;
	category: Exclude<GameCategory, "all">;
	description: string;
	gradient: string;
	art: string;
	/** Tiêu đề lớn ở giữa thẻ, kiểu chữ riêng như EWA. */
	titleClass?: string;
	progress?: string;
	actionLabel?: string;
	disabledReason?: string;
	/** Giải thích ngắn hiển thị khi bấm nút ⓘ cạnh tên game. */
	info?: string;
}

const CATEGORY_TABS: Array<{ id: GameCategory; label: string }> = [
	{ id: "all", label: "Tất cả" },
	{ id: "recommended", label: "Nên thử trước" },
	{ id: "fast", label: "Phản xạ nhanh" },
	{ id: "vocab", label: "Hội thoại & Ôn từ" },
];

interface GamesHubProps {
	/** Số màn Memento đã có kỷ lục. */
	mementoSolved: number;
	/** Tổng số màn Memento trong catalog hiện tại. */
	mementoTotal: number;
	challengeClaimed: boolean;
	dueWords: number;
	notice: string | null;
	starting: boolean;
	onPlay: (id: HubGameId) => void;
}

/** Kho game kiểu EWA: thẻ lớn, tiêu đề nổi, mô tả, tiến độ và nút Chơi. */
export function GamesHub({
	mementoSolved,
	mementoTotal,
	challengeClaimed,
	dueWords,
	notice,
	starting,
	onPlay,
}: GamesHubProps) {
	const [loadingId, setLoadingId] = useState<HubGameId | null>(null);
	const [category, setCategory] = useState<GameCategory>("all");

	const cards: HubCard[] = [
		{
			id: "challenge",
			title: "THÁCH ĐẤU",
			subtitle: "Nhiệm vụ mỗi ngày",
			category: "recommended",
			description: challengeClaimed
				? "Hôm nay bạn đã nhận thưởng — chơi thêm để luyện phản xạ."
				: "10 câu trộn nghĩa và nghe. Đạt 7 câu nhận 50 XP + coin.",
			gradient: "from-rose-500 via-orange-500 to-amber-500",
			art: ART.princess,
			progress: "mỗi ngày một lượt thưởng",
			actionLabel: "Vào thách đấu",
		},
		{
			id: "memento",
			title: "MEMENTO",
			subtitle: "Ghép hình & từ",
			category: "recommended",
			description: "Hãy ghi nhớ các bức tranh và ghép chúng với các từ phù hợp.",
			gradient: "from-lime-500 via-green-500 to-emerald-600",
			art: ART.hagrid,
			titleClass:
				"font-black leading-tight tracking-[0.06em] sm:tracking-[0.12em] text-2xl sm:text-4xl",
			progress: mementoTotal > 0 ? `${mementoSolved} / ${mementoTotal}` : `${mementoSolved} màn`,
		},
		{
			id: "imposter",
			title: "IMPOSTER",
			subtitle: "Tìm từ lạc chủ đề",
			category: "recommended",
			description: "4 thẻ từ, 1 kẻ mạo danh khác chủ đề — tìm ra thật nhanh!",
			gradient: "from-rose-600 via-pink-600 to-fuchsia-600",
			art: ART.clown,
			titleClass:
				"font-black leading-tight tracking-[0.06em] sm:tracking-[0.14em] text-2xl sm:text-3xl",
			info: "Dùng bộ từ theo 28 chủ đề của EWA (có ảnh và phát âm). Chọn đúng từ không cùng nhóm với 3 từ còn lại.",
		},
		{
			id: "sorter",
			title: "SORTER",
			subtitle: "Phân loại theo chủ đề",
			category: "fast",
			description: "Phân loại 10 thẻ từ vào đúng 2 giỏ chủ đề thật nhanh.",
			gradient: "from-indigo-600 via-violet-600 to-purple-700",
			art: ART.refresh,
			titleClass:
				"font-black leading-tight tracking-[0.08em] sm:tracking-[0.16em] text-2xl sm:text-3xl",
			info: "Mỗi vòng có 2 chủ đề khác nhau. Bấm chọn giỏ Trái hoặc Phải tương ứng với nghĩa của từ để giữ combo.",
		},
		{
			id: "bubbles",
			title: "BUBBLES",
			subtitle: "Bong bóng từ vựng",
			category: "fast",
			description: "Chạm đúng bong bóng tiếng Anh theo nghĩa hoặc âm thanh (60s).",
			gradient: "from-sky-500 via-cyan-500 to-teal-500",
			art: ART.camera,
			titleClass:
				"font-black leading-tight tracking-[0.08em] sm:tracking-[0.16em] text-2xl sm:text-3xl",
			info: "Chơi từ kho 35 chủ đề của EWA (hơn 5.400 thẻ). Có thể đổi cấp độ A1–C1 và lọc theo chủ đề ngay trong game.",
		},
		{
			id: "rhythm",
			title: "RHYTHM WORDS",
			subtitle: "Chọn nghĩa theo nhịp",
			category: "fast",
			description: "10 vòng phản xạ: chọn nghĩa đúng trước khi thanh nhịp hết giờ.",
			gradient: "from-fuchsia-600 via-purple-600 to-pink-600",
			art: ART.wave,
			titleClass:
				"font-black leading-tight tracking-[0.04em] sm:tracking-[0.1em] text-2xl sm:text-3xl",
			info: "Mỗi câu tự phát âm từ mới. Chuỗi trả lời đúng càng dài thì thời gian mỗi nhịp càng nhanh (từ 6s xuống 3,5s).",
		},
		{
			id: "duel",
			title: "Duelling",
			subtitle: "Đấu từ vựng với bot",
			category: "fast",
			description: "Đối đầu bot bằng cách chọn bản dịch chính xác trước đối thủ.",
			gradient: "from-fuchsia-500 via-purple-500 to-orange-400",
			art: ART.clown,
			titleClass: "font-serif italic text-4xl",
		},
		{
			id: "wordcraft",
			title: "WORDCRAFT",
			subtitle: "Ghép mảnh âm tiết",
			category: "fast",
			description: "Ghép các mảnh âm tiết thành từ có nghĩa đúng.",
			gradient: "from-violet-600 via-purple-600 to-indigo-700",
			art: ART.camera,
			titleClass:
				"font-black leading-tight tracking-[0.06em] sm:tracking-[0.16em] text-2xl sm:text-3xl",
		},
		{
			id: "word-race",
			title: "WORD RACE",
			subtitle: "Đua chọn nghĩa 60 giây",
			category: "fast",
			description: "60 giây chọn nghĩa nhanh, combo càng cao điểm càng lớn.",
			gradient: "from-orange-500 via-rose-500 to-red-600",
			art: ART.wave,
			titleClass:
				"font-black leading-tight tracking-[0.06em] sm:tracking-[0.12em] text-2xl sm:text-3xl",
		},
		{
			id: "snake",
			title: "SNAKE",
			subtitle: "Rắn ghép chữ cái",
			category: "fast",
			description: "Nhìn nghĩa và ghép chữ cái thành từ đúng trước khi hết giờ.",
			gradient: "from-emerald-500 via-teal-500 to-cyan-600",
			art: ART.refresh,
			titleClass:
				"font-black leading-tight tracking-[0.12em] sm:tracking-[0.2em] text-2xl sm:text-3xl",
		},
		{
			id: "spin",
			title: "SPIN IT",
			subtitle: "Vòng quay câu hỏi",
			category: "recommended",
			description: "Quay vòng chọn kiểu câu hỏi: nghĩa, từ hay nghe.",
			gradient: "from-pink-500 via-fuchsia-500 to-purple-600",
			art: ART.princess,
			titleClass:
				"font-black leading-tight tracking-[0.08em] sm:tracking-[0.16em] text-2xl sm:text-3xl",
		},
		{
			id: "corn",
			title: "WORD CORN",
			subtitle: "Nhặt từ theo nghĩa",
			category: "fast",
			description: "9 bắp ngô từ vựng: nhặt đúng từ theo nghĩa trong 60 giây.",
			gradient: "from-amber-400 via-yellow-500 to-orange-500",
			art: ART.clown,
			titleClass:
				"font-black leading-tight tracking-[0.06em] sm:tracking-[0.12em] text-2xl sm:text-3xl",
		},
		{
			id: "pairfect",
			title: "PAIRFECT",
			subtitle: "Nối cặp từ & nghĩa",
			category: "fast",
			description: "Ghép từ với bản dịch của từ thật nhanh trong 60 giây.",
			gradient: "from-cyan-500 via-sky-500 to-blue-600",
			art: ART.camera,
			titleClass:
				"font-black leading-tight tracking-[0.08em] sm:tracking-[0.14em] text-2xl sm:text-3xl",
		},
		{
			id: "chats",
			title: "TRÒ CHUYỆN",
			subtitle: "Hội thoại nhân vật",
			category: "vocab",
			description: "105 tình huống ngắn: nghe nhân vật nói và chọn câu trả lời.",
			gradient: "from-sky-500 via-blue-600 to-indigo-700",
			art: ART.wave,
			titleClass:
				"font-black leading-tight tracking-[0.05em] sm:tracking-[0.1em] text-2xl sm:text-3xl",
		},
		{
			id: "quiz",
			title: "TRẮC NGHIỆM",
			subtitle: "Kiểm tra nhanh 10 câu",
			category: "vocab",
			description: dueWords
				? `${dueWords} từ đến hạn ôn — kiểm tra nhanh 10 câu.`
				: "10 câu chọn nghĩa từ bộ 3000 từ phổ biến.",
			gradient: "from-indigo-500 via-blue-500 to-cyan-500",
			art: ART.refresh,
			titleClass:
				"font-black leading-tight tracking-[0.05em] sm:tracking-[0.12em] text-2xl sm:text-3xl",
		},
		{
			id: "flashcard",
			title: "THẺ TỪ",
			subtitle: "Ôn sổ từ đã lưu",
			category: "vocab",
			description:
				dueWords > 0
					? `${dueWords} từ đến hạn ôn theo lịch lặp lại ngắt quãng.`
					: "Chưa có từ nào đến hạn ôn — mở sách và chạm lưu từ trước nhé.",
			gradient: "from-teal-500 via-emerald-500 to-green-600",
			art: ART.hagrid,
			titleClass:
				"font-black leading-tight tracking-[0.1em] sm:tracking-[0.2em] text-2xl sm:text-3xl",
			actionLabel: dueWords > 0 ? "Ôn ngay" : "Cần lưu từ trước",
			disabledReason:
				dueWords === 0 ? "Hãy đọc sách và lưu ít nhất 1 từ để mở chế độ này." : undefined,
		},
	];

	const visibleCards =
		category === "all" ? cards : cards.filter((card) => card.category === category);

	function play(id: HubGameId) {
		setLoadingId(id);
		onPlay(id);
		// Trả lại trạng thái nút sau khi chuyển màn (mode mới render ngay).
		window.setTimeout(() => setLoadingId(null), 1200);
	}

	return (
		<div className="mx-auto max-w-2xl px-4 pt-4 pb-28">
			{notice && (
				<p
					role="status"
					aria-live="polite"
					className="mb-3 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200"
				>
					{notice}
				</p>
			)}

			<div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
				{CATEGORY_TABS.map((tab) => (
					<button
						key={tab.id}
						type="button"
						onClick={() => setCategory(tab.id)}
						aria-pressed={category === tab.id}
						className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
							category === tab.id
								? "bg-slate-900 text-white shadow-xs"
								: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
						}`}
					>
						{tab.label}
					</button>
				))}
			</div>

			<div className="space-y-3">
				{visibleCards.map((card) => (
					<div
						key={card.id}
						className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${card.gradient} p-5 text-white shadow-md`}
					>
						<div className="relative z-10 flex items-start justify-between gap-3">
							<div className="min-w-0 flex-1">
								<p className="text-[11px] font-semibold tracking-wide text-white/80 uppercase">
									{card.subtitle}
								</p>
								<div className="flex items-center gap-1.5">
									<p
										className={`break-words ${card.titleClass ?? "text-2xl leading-tight font-black sm:text-3xl"}`}
									>
										{card.title}
									</p>
									{card.info && <InfoTip label={card.title} text={card.info} tone="dark" />}
								</div>
								<p className="mt-1 text-xs text-white/90">{card.description}</p>
								{card.progress && (
									<div className="mt-3 max-w-[90%]">
										<div className="h-2 w-full rounded-full bg-black/20">
											<div
												className="h-full rounded-full bg-white/80"
												style={{
													width:
														card.id === "memento" && mementoTotal > 0
															? `${Math.min(100, Math.round((mementoSolved / mementoTotal) * 100))}%`
															: "6%",
												}}
											/>
										</div>
										<p className="mt-1 text-center text-[10px] font-semibold text-white/90">
											{card.progress}
										</p>
									</div>
								)}
							</div>
							<img
								src={card.art}
								alt=""
								className="pointer-events-none -mr-1 -mt-1 h-24 w-24 shrink-0 object-contain drop-shadow-lg sm:-mr-2 sm:-mt-2 sm:h-28 sm:w-28"
							/>
						</div>

						<button
							type="button"
							onClick={() => play(card.id)}
							aria-label={`Chơi ${card.title}`}
							disabled={starting || loadingId === card.id || Boolean(card.disabledReason)}
							className="relative z-10 mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-bold text-slate-800 shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
						>
							{loadingId === card.id ? (
								<Loader2 className="h-4 w-4 animate-spin" />
							) : (
								(card.actionLabel ?? "Chơi")
							)}
						</button>
					</div>
				))}
			</div>
		</div>
	);
}
