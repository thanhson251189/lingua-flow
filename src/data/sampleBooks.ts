import type { Book } from "../types/models";

export const SAMPLE_BOOKS: Book[] = [
	{
		id: "sample-coffee-at-dawn",
		title: "Coffee at Dawn",
		author: "LinguaFlow Studio",
		description:
			"Một buổi sáng yên bình ở quán cà phê góc phố và cuộc trò chuyện bất ngờ bằng tiếng Anh giao tiếp.",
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
							"Mỗi sáng, Maya thức dậy sớm và đi bộ đến một quán cà phê yên tĩnh gần công viên.",
					},
					{
						id: "c1-s2",
						original: "The street is still cool, and the smell of fresh bread fills the warm air.",
						translation:
							"Con phố vẫn còn mát mẻ, và mùi bánh mì mới nướng lan tỏa trong không khí ấm áp.",
					},
					{
						id: "c1-s3",
						original:
							"Good morning! Could I have a hot black coffee and one butter croissant, please?",
						translation:
							"Chào buổi sáng! Cho tôi một ly cà phê đen nóng và một bánh sừng bò bơ nhé?",
					},
					{
						id: "c1-s4",
						original: "Of course, take a seat by the window and I will bring it right away.",
						translation: "Tất nhiên rồi, bạn cứ ngồi bên cửa sổ, tôi sẽ mang ra ngay lập tức.",
					},
					{
						id: "c1-s5",
						original:
							"Maya opens her notebook, listens to soft music, and writes three simple goals for today.",
						translation:
							"Maya mở cuốn sổ tay, lắng nghe bản nhạc nhẹ và viết ba mục tiêu đơn giản cho hôm nay.",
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
							"Bất ngờ, một du khách trẻ hỏi xem chiếc ghế trống bên cạnh cô ấy có ai ngồi chưa.",
					},
					{
						id: "c2-s2",
						original: "Yes, please sit down! Are you visiting this city for the first time?",
						translation:
							"Có chứ, mời bạn ngồi! Bạn đến thăm thành phố này lần đầu tiên phải không?",
					},
					{
						id: "c2-s3",
						original: "I arrived last night by train, and I love how friendly everyone is here.",
						translation:
							"Tôi đến tối qua bằng tàu hỏa, và tôi rất thích sự thân thiện của mọi người ở đây.",
					},
					{
						id: "c2-s4",
						original:
							"They talk about favorite books, local food, and hidden places worth exploring.",
						translation:
							"Họ trò chuyện về những cuốn sách yêu thích, món ăn địa phương và những nơi ít người biết đáng để khám phá.",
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
			"Tình huống thực tế khi đi du lịch: thất lạc vé tàu, hỏi đường và xử lý sự cố trước giờ khởi hành.",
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
							"Daniel đến nhà ga đông đúc chỉ mười phút trước giờ tàu dự kiến khởi hành.",
					},
					{
						id: "t1-s2",
						original:
							"He checked his jacket pockets nervously, but his paper ticket had completely vanished.",
						translation:
							"Anh lo lắng kiểm tra các túi áo khoác, nhưng tấm vé giấy đã biến mất hoàn toàn.",
					},
					{
						id: "t1-s3",
						original:
							"Excuse me, I seem to have misplaced my ticket, yet I still have the confirmation email on my phone.",
						translation:
							"Xin lỗi, hình như tôi làm thất lạc vé rồi, nhưng tôi vẫn còn email xác nhận trên điện thoại.",
					},
					{
						id: "t1-s4",
						original:
							"The station attendant smiled calmly and scanned the barcode from his screen within seconds.",
						translation:
							"Nhân viên nhà ga mỉm cười bình tĩnh và quét mã vạch trên màn hình của anh chỉ trong vài giây.",
					},
					{
						id: "t1-s5",
						original: "You are all set, sir — hurry to platform seven before the doors close!",
						translation:
							"Xong hết rồi thưa anh — hãy nhanh ra sân ga số bảy trước khi cửa đóng nhé!",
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
			"Chuyến tản bộ lúc nửa đêm qua những con dốc lát đá ở Lisbon, giàu thành ngữ và miêu tả tự nhiên.",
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
							"Đến nửa đêm, những con hẻm lát đá cuội hẹp ở khu Alfama cuối cùng cũng chìm vào yên lặng.",
					},
					{
						id: "l1-s2",
						original:
							"Instead of taking a cab back to the hotel, Claire decided to wander uphill on foot.",
						translation:
							"Thay vì bắt taxi về khách sạn, Claire quyết định đi bộ lang thang ngược lên con dốc.",
					},
					{
						id: "l1-s3",
						original:
							"From an open balcony above, the mournful melody of a guitar drifted into the night.",
						translation:
							"Từ một ban công để ngỏ phía trên, giai điệu guitar trầm buồn vang vọng vào màn đêm.",
					},
					{
						id: "l1-s4",
						original:
							"She realized that the most memorable moments of a journey rarely appear on any travel itinerary.",
						translation:
							"Cô nhận ra rằng những khoảnh khắc đáng nhớ nhất của một chuyến đi hiếm khi nằm trong bất kỳ lịch trình du lịch nào.",
					},
					{
						id: "l1-s5",
						original:
							"Sometimes you have to slow down and let the city reveal its rhythm at its own pace.",
						translation:
							"Đôi khi bạn phải sống chậm lại và để thành phố tự bộc lộ nhịp điệu của riêng nó.",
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
			"Bài luận ngắn về cách thói quen đọc 15 phút mỗi ngày tạo ra bước nhảy vọt trong việc học ngoại ngữ.",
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
							"Hầu hết người học bỏ cuộc với một ngôn ngữ mới không phải vì thiếu năng khiếu, mà vì cách học rời rạc làm cạn kiệt động lực.",
					},
					{
						id: "h1-s2",
						original:
							"When you encounter a phrase inside a compelling story, your brain binds its meaning to emotion and imagery.",
						translation:
							"Khi bạn bắt gặp một cụm từ trong một câu chuyện lôi cuốn, não bộ sẽ gắn ý nghĩa của nó với cảm xúc và hình ảnh.",
					},
					{
						id: "h1-s3",
						original:
							"Fifteen uninterrupted minutes of bilingual reading every evening compounds far more effectively than weekend cramming.",
						translation:
							"Mười lăm phút đọc song ngữ không gián đoạn mỗi tối tích lũy hiệu quả hơn rất nhiều so với việc nhồi nhét vào cuối tuần.",
					},
					{
						id: "h1-s4",
						original:
							"Gradually, the friction of translating every word fades away, and comprehension becomes almost effortless.",
						translation:
							"Dần dần, sự gượng gạo khi phải dịch từng từ một biến mất, và việc đọc hiểu trở nên gần như tự nhiên không tốn sức.",
					},
				],
			},
		],
	},
];
