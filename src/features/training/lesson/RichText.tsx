/**
 * Hiển thị đoạn text EWA đã gộp từ `spans`: phần được EWA nhấn mạnh nằm giữa hai dấu `*`.
 * Tách theo dấu `*` nên không cần thư viện markdown.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
	if (!text) {
		return null;
	}
	const parts = text.split("*");
	return (
		<span className={className}>
			{parts.map((part, index) =>
				index % 2 === 1 ? (
					// biome-ignore lint/suspicious/noArrayIndexKey: các mảnh chỉ phụ thuộc nội dung câu
					<em key={index} className="font-semibold text-brand-strong not-italic">
						{part}
					</em>
				) : (
					// biome-ignore lint/suspicious/noArrayIndexKey: các mảnh chỉ phụ thuộc nội dung câu
					<span key={index}>{part}</span>
				),
			)}
		</span>
	);
}
