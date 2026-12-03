import type { Book } from "../types/models";

export const SAMPLE_BOOKS: Book[] = [
	{
		id: "sample-coffee-at-dawn",
		title: "Coffee at Dawn",
		author: "LinguaFlow Studio",
		description:
			"Buổi sáng bình yên nơi quán cà phê góc phố và cuộc trò chuyện ngẫu nhiên bằng tiếng Anh giao tiếp.",
		level: "A1",
		sourceLang: "en",
		targetLang: "vi",
		coverAccent: "amber",
		isSample: true,
		createdAt: "2026-01-01T00:00:00.000Z",
		chapters: [
			{
				id: "ch-coffee-1",
				orderIndex: 0,
				title: "Chapter 1: The Small Corner Cafe",
				sentences: [
					{
						id: "c1-s1",
						original: "Every morning, Maya wakes up early and walks to a quiet cafe near the park.",
						translation:
							"Sáng nào Maya cũng dậy sớm, tản bộ ra quán cà phê yên tĩnh ngay gần công viên.",
					},
					{
						id: "c1-s2",
						original: "The street is still cool, and the smell of fresh bread fills the warm air.",
						translation:
							"Con phố còn vương hơi mát sớm mai, còn mùi bánh mì mới ra lò thì thơm lừng cả gian quán ấm cúng.",
					},
					{
						id: "c1-s3",
						original:
							"Good morning! Could I have a hot black coffee and one butter croissant, please?",
						translation:
							"Chào buổi sáng nhé! Cho mình một ly cà phê đen nóng với một cái bánh sừng bò bơ nha.",
					},
					{
						id: "c1-s4",
						original: "Of course, take a seat by the window and I will bring it right away.",
						translation: "Dạ vâng, chị cứ ngồi bàn cạnh cửa sổ đi ạ, em mang ra ngay đây.",
					},
					{
						id: "c1-s5",
						original:
							"Maya opens her notebook, listens to soft music, and writes three simple goals for today.",
						translation:
							"Maya mở cuốn sổ tay, thả hồn theo điệu nhạc dịu nhẹ rồi ghi nhanh ba việc nhỏ cần làm trong ngày.",
					},
				],
			},
			{
				id: "ch-coffee-2",
				orderIndex: 1,
				title: "Chapter 2: A Friendly Stranger",
				sentences: [
					{
						id: "c2-s1",
						original: "Suddenly, a young traveler asks if the empty chair next to her is free.",
						translation:
							"Bỗng có một chàng khách du lịch trẻ ghé lại, hỏi xem chiếc ghế trống bên cạnh cô đã có ai ngồi chưa.",
					},
					{
						id: "c2-s2",
						original: "Yes, please sit down! Are you visiting this city for the first time?",
						translation: "Trống đấy, cứ ngồi tự nhiên nhé! Cậu mới ghé thành phố này lần đầu à?",
					},
					{
						id: "c2-s3",
						original: "I arrived last night by train, and I love how friendly everyone is here.",
						translation:
							"Mình mới xuống tàu tối qua thôi, thích ghê vì ai ở đây cũng niềm nở, dễ gần.",
					},
					{
						id: "c2-s4",
						original:
							"They talk about favorite books, local food, and hidden places worth exploring.",
						translation:
							"Cả hai rôm rả trò chuyện từ những cuốn sách tâm đắc, món ngon bản địa cho đến mấy góc phố ít người biết nhưng rất đáng ghé thăm.",
					},
				],
			},
		],
	},
	{
		id: "sample-lost-ticket",
		title: "The Lost Train Ticket",
		author: "LinguaFlow Studio",
		description:
			"Tình huống thực tế khi đi du lịch: làm rơi vé tàu sát giờ chạy và cách xử lý gọn gàng tại nhà ga.",
		level: "A2",
		sourceLang: "en",
		targetLang: "vi",
		coverAccent: "emerald",
		isSample: true,
		createdAt: "2026-01-02T00:00:00.000Z",
		chapters: [
			{
				id: "ch-ticket-1",
				orderIndex: 0,
				title: "Chapter 1: Ten Minutes Left",
				sentences: [
					{
						id: "t1-s1",
						original:
							"Daniel reached the crowded station just ten minutes before his train was scheduled to depart.",
						translation:
							"Daniel chạy tới nhà ga đông nghịt người khi chỉ còn đúng mười phút nữa là tàu lăn bánh.",
					},
					{
						id: "t1-s2",
						original:
							"He checked his jacket pockets nervously, but his paper ticket had completely vanished.",
						translation:
							"Anh cuống cuồng lục khắp các túi áo khoác, nhưng tấm vé giấy đã biến đâu mất tăm.",
					},
					{
						id: "t1-s3",
						original:
							"Excuse me, I seem to have misplaced my ticket, yet I still have the confirmation email on my phone.",
						translation:
							"Phiền anh chút ạ, hình như tôi làm rơi mất vé giấy rồi, nhưng vẫn còn giữ email xác nhận đặt vé trong điện thoại đây.",
					},
					{
						id: "t1-s4",
						original:
							"The station attendant smiled calmly and scanned the barcode from his screen within seconds.",
						translation:
							"Anh nhân viên nhà ga mỉm cười trấn an rồi quét gọn mã vạch trên màn hình điện thoại chỉ trong vài giây.",
					},
					{
						id: "t1-s5",
						original: "You are all set, sir — hurry to platform seven before the doors close!",
						translation:
							"Xong xuôi rồi anh nhé — nhanh chân ra sân ga số bảy kẻo cửa tàu đóng mất!",
					},
				],
			},
		],
	},
	{
		id: "sample-midnight-lisbon",
		title: "Midnight in Lisbon",
		author: "LinguaFlow Studio",
		description:
			"Cuộc dạo bước lúc nửa đêm qua những con dốc lát đá ở Lisbon, giàu chất thơ và hình ảnh gợi cảm.",
		level: "B1",
		sourceLang: "en",
		targetLang: "vi",
		coverAccent: "indigo",
		isSample: true,
		createdAt: "2026-01-03T00:00:00.000Z",
		chapters: [
			{
				id: "ch-lisbon-1",
				orderIndex: 0,
				title: "Chapter 1: Lanterns on the Hill",
				sentences: [
					{
						id: "l1-s1",
						original:
							"By midnight, the narrow cobblestone alleys of Alfama had finally fallen silent.",
						translation:
							"Quá nửa đêm, những con hẻm nhỏ lát đá cuội ở khu phố cổ Alfama rốt cuộc cũng chìm vào tĩnh lặng.",
					},
					{
						id: "l1-s2",
						original:
							"Instead of taking a cab back to the hotel, Claire decided to wander uphill on foot.",
						translation:
							"Thay vì gọi taxi về thẳng khách sạn, Claire quyết định thong thả đi bộ ngược con dốc ngắm phố đêm.",
					},
					{
						id: "l1-s3",
						original:
							"From an open balcony above, the mournful melody of a guitar drifted into the night.",
						translation:
							"Từ một khung ban công mở ngỏ phía trên cao, tiếng guitar trầm lắng, da diết lan nhẹ vào khoảng đêm.",
					},
					{
						id: "l1-s4",
						original:
							"She realized that the most memorable moments of a journey rarely appear on any travel itinerary.",
						translation:
							"Cô chợt hiểu ra rằng những khoảnh khắc đáng nhớ nhất của mỗi chuyến đi hiếm khi nằm trong bất kỳ tờ lịch trình nào.",
					},
					{
						id: "l1-s5",
						original:
							"Sometimes you have to slow down and let the city reveal its rhythm at its own pace.",
						translation:
							"Đôi khi ta cần sống chậm lại một nhịp, để thành phố tự mở lòng và kể câu chuyện theo nhịp thở riêng của nó.",
					},
				],
			},
		],
	},
	{
		id: "sample-quiet-habits",
		title: "The Algorithm of Quiet Habits",
		author: "LinguaFlow Studio",
		description:
			"Bài luận ngắn giải thích vì sao 15 phút đọc song ngữ mỗi tối giúp bạn bứt phá ngoại ngữ bền vững.",
		level: "B2",
		sourceLang: "en",
		targetLang: "vi",
		coverAccent: "rose",
		isSample: true,
		createdAt: "2026-01-04T00:00:00.000Z",
		chapters: [
			{
				id: "ch-habits-1",
				orderIndex: 0,
				title: "Chapter 1: Why Immersion Beats Memorization",
				sentences: [
					{
						id: "h1-s1",
						original:
							"Most learners abandon a new language not because they lack talent, but because isolation drains motivation.",
						translation:
							"Phần lớn người học bỏ dở một ngoại ngữ không phải vì kém năng khiếu, mà vì cách học rời rạc, khô khan bào mòn hết hứng thú.",
					},
					{
						id: "h1-s2",
						original:
							"When you encounter a phrase inside a compelling story, your brain binds its meaning to emotion and imagery.",
						translation:
							"Khi bắt gặp một cách diễn đạt giữa câu chuyện cuốn hút, não bộ sẽ tự neo nghĩa của từ vào cảm xúc và khung cảnh sống động.",
					},
					{
						id: "h1-s3",
						original:
							"Fifteen uninterrupted minutes of bilingual reading every evening compounds far more effectively than weekend cramming.",
						translation:
							"Mười lăm phút chuyên tâm đọc song ngữ mỗi tối tạo ra sức mạnh tích lũy vượt xa những buổi cày cuốc nhồi nhét cuối tuần.",
					},
					{
						id: "h1-s4",
						original:
							"Gradually, the friction of translating every word fades away, and comprehension becomes almost effortless.",
						translation:
							"Rồi dần dà, cảm giác khựng lại để dịch từng chữ trong đầu cũng tan biến, nhường chỗ cho sự thông hiểu nhẹ nhàng, tự nhiên.",
					},
				],
			},
		],
	},
];
