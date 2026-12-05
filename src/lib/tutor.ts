/** Kịch bản hội thoại cho gia sư AI (offline-first, dùng Gemini để nhận xét khi có key). */

export interface TutorStep {
	tutor: string;
	hint: string;
	sampleAnswer: string;
}

export interface TutorScenario {
	id: string;
	title: string;
	description: string;
	level: string;
	steps: TutorStep[];
}

export const TUTOR_SCENARIOS: TutorScenario[] = [
	{
		id: "cafe",
		title: "Gọi món ở quán cà phê",
		description: "Đặt đồ uống, hỏi giá và cảm ơn nhân viên.",
		level: "A1–A2",
		steps: [
			{
				tutor: "Good morning! Welcome to our cafe. What can I get for you today?",
				hint: "Chào và gọi một món đồ uống (ví dụ: a latte, an iced coffee).",
				sampleAnswer: "Good morning! I'd like a latte, please.",
			},
			{
				tutor: "Great choice. Would you like it hot or iced?",
				hint: "Chọn nóng (hot) hoặc đá (iced).",
				sampleAnswer: "I'd like it iced, please.",
			},
			{
				tutor: "Sure. Anything else? A croissant or a piece of cake?",
				hint: "Thêm một món ăn kèm hoặc từ chối lịch sự.",
				sampleAnswer: "No, thank you. That's all for now.",
			},
			{
				tutor: "That will be five dollars. How would you like to pay?",
				hint: "Trả lời cách thanh toán (card / cash).",
				sampleAnswer: "I'll pay by card, please.",
			},
		],
	},
	{
		id: "hobbies",
		title: "Trò chuyện về sở thích",
		description: "Nói về thói quen đọc sách, âm nhạc và cuối tuần.",
		level: "A2–B1",
		steps: [
			{
				tutor: "Hi! What do you usually do in your free time?",
				hint: "Kể một hoạt động bạn thích (reading, playing football...).",
				sampleAnswer: "I usually read books and listen to music in my free time.",
			},
			{
				tutor: "That sounds nice. What kind of books do you enjoy most?",
				hint: "Nêu thể loại sách yêu thích và lý do.",
				sampleAnswer: "I enjoy detective stories because they are exciting.",
			},
			{
				tutor: "Have you read anything interesting recently?",
				hint: "Kể tên một cuốn sách và cảm nhận ngắn.",
				sampleAnswer: "Yes, I read The Alchemist last month. It was inspiring.",
			},
			{
				tutor: "Would you recommend it to a friend? Why?",
				hint: "Đưa ra lời khuyên và lý do.",
				sampleAnswer: "Definitely! It teaches you to follow your dreams.",
			},
		],
	},
	{
		id: "hotel",
		title: "Đặt phòng khách sạn",
		description: "Yêu cầu phòng, hỏi tiện nghi và thời gian trả phòng.",
		level: "A2–B1",
		steps: [
			{
				tutor: "Good evening! How can I help you?",
				hint: "Nói bạn muốn đặt phòng và số đêm.",
				sampleAnswer: "Hi, I'd like to book a room for two nights, please.",
			},
			{
				tutor: "Of course. Would you prefer a single or a double room?",
				hint: "Chọn loại phòng.",
				sampleAnswer: "A double room with a city view, please.",
			},
			{
				tutor: "Would you like a room with breakfast included?",
				hint: "Hỏi rõ bữa sáng có trong giá không và chọn loại phòng.",
				sampleAnswer: "Yes, please. Is breakfast included in the price?",
			},
			{
				tutor: "Breakfast is included. Check-out is at 11 a.m. Is there anything else?",
				hint: "Cảm ơn và xác nhận giờ trả phòng.",
				sampleAnswer: "That's great. So check-out is at 11 a.m., right?",
			},
		],
	},
	{
		id: "interview",
		title: "Phỏng vấn xin việc",
		description: "Giới thiệu bản thân và trả lời câu hỏi tuyển dụng.",
		level: "B1–B2",
		steps: [
			{
				tutor: "Thanks for coming. Could you tell me a little about yourself?",
				hint: "Giới thiệu ngắn: công việc hiện tại, kinh nghiệm, điểm mạnh.",
				sampleAnswer: "I work as a project coordinator and I have three years of experience.",
			},
			{
				tutor: "Why are you interested in this position?",
				hint: "Nêu lý do phù hợp với vị trí.",
				sampleAnswer:
					"I'm interested because the role matches my skills in planning and communication.",
			},
			{
				tutor: "What is your greatest strength?",
				hint: "Một điểm mạnh kèm ví dụ ngắn.",
				sampleAnswer: "My greatest strength is staying calm under pressure.",
			},
			{
				tutor: "Do you have any questions for us?",
				hint: "Hỏi một câu về công việc/đội nhóm.",
				sampleAnswer: "Could you tell me more about the team I would be working with?",
			},
		],
	},
	{
		id: "doctor",
		title: "Đi khám bệnh",
		description: "Mô tả triệu chứng, nghe dặn dò và hỏi cách dùng thuốc.",
		level: "A2–B1",
		steps: [
			{
				tutor: "Good morning. What seems to be the problem?",
				hint: "Nói triệu chứng chính (đau đầu, ho, sốt...).",
				sampleAnswer: "Good morning, doctor. I have a sore throat and a bad cough.",
			},
			{
				tutor: "How long have you had these symptoms?",
				hint: "Nói thời gian bị bệnh (two days, since Monday...).",
				sampleAnswer: "I've had them for about three days.",
			},
			{
				tutor: "Do you have a fever or any pain?",
				hint: "Trả lời có/không kèm mức độ.",
				sampleAnswer: "Yes, I had a mild fever last night.",
			},
			{
				tutor: "I'll prescribe some medicine. Take it twice a day after meals.",
				hint: "Hỏi lại cách dùng thuốc hoặc cảm ơn.",
				sampleAnswer: "Thank you. Should I take it before or after meals?",
			},
		],
	},
	{
		id: "airport",
		title: "Làm thủ tục sân bay",
		description: "Đổi chuyến, hỏi cổng ra máy bay và hành lý.",
		level: "B1–B2",
		steps: [
			{
				tutor: "Good afternoon. May I see your passport and ticket, please?",
				hint: "Chào, đưa giấy tờ và nói điểm đến.",
				sampleAnswer: "Good afternoon. Here you are. I'm flying to Singapore.",
			},
			{
				tutor: "Do you have any bags to check in?",
				hint: "Nói số vali và có hành lý xách tay hay không.",
				sampleAnswer: "Yes, one suitcase to check in, and one small carry-on.",
			},
			{
				tutor: "Your flight is delayed by an hour. Would you like to change it?",
				hint: "Hỏi lựa chọn chuyến khác hoặc giữ chuyến cũ.",
				sampleAnswer: "Could you tell me if there is an earlier flight available?",
			},
			{
				tutor: "Here is your boarding pass. Your gate is B12.",
				hint: "Hỏi lại cổng và giờ lên máy bay.",
				sampleAnswer: "Thank you. What time does boarding start at gate B12?",
			},
		],
	},
];

/** Sắp kịch bản gần trình độ người dùng lên đầu (A1–A2, A2–B1, B1–B2...). */
export function scenariosForLevel(level: string): TutorScenario[] {
	const rank = (scenarioLevel: string): number => {
		if (level === "A1" || level === "A2")
			return scenarioLevel.startsWith("A1") ? 0 : scenarioLevel.startsWith("A2") ? 1 : 2;
		if (level === "B1") return scenarioLevel.includes("B1") ? 0 : 1;
		return scenarioLevel.includes("B2") ? 0 : 1;
	};
	return [...TUTOR_SCENARIOS].sort((a, b) => rank(a.level) - rank(b.level));
}

/** Nhận xét offline khi chưa có Gemini key: đánh giá độ dài và gợi ý câu mẫu. */
export function reviewAnswerOffline(answer: string, step: TutorStep): string {
	const words = answer.trim().split(/\s+/).filter(Boolean);
	if (words.length === 0) {
		return "Bạn chưa nhập câu trả lời. Hãy thử diễn đạt theo gợi ý bên dưới.";
	}
	if (words.length < 3) {
		return `Câu trả lời hơi ngắn (${words.length} từ). Hãy thử: “${step.sampleAnswer}”`;
	}
	if (words.length < 7) {
		return `Ổn rồi (${words.length} từ). Có thể nói tự nhiên hơn một chút: “${step.sampleAnswer}”`;
	}
	return `Tốt lắm — bạn đã dùng ${words.length} từ. Câu mẫu để so sánh: “${step.sampleAnswer}”`;
}
