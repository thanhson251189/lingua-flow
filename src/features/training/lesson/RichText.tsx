/**
 * Hiển thị đoạn text EWA đã gộp từ `spans`: phần được EWA nhấn mạnh nằm giữa hai dấu `*`.
 * Chỉ nhấn mạnh cặp `*...*` khép kín; dấu `*` lẻ ở cuối câu được giữ nguyên để không mất ký tự.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
	if (!text) {
		return null;
	}
	const parts: Array<{ value: string; bold: boolean }> = [];
	const regex = /\*([^*]+)\*/g;
	let cursor = 0;
	for (const match of text.matchAll(regex)) {
		const start = match.index ?? 0;
		if (start > cursor) {
			parts.push({ value: text.slice(cursor, start), bold: false });
		}
		parts.push({ value: match[1] ?? "", bold: true });
		cursor = start + match[0].length;
	}
	if (cursor < text.length) {
		parts.push({ value: text.slice(cursor), bold: false });
	}

	return (
		<span className={className}>
			{parts.map((part, index) =>
				part.bold ? (
					// biome-ignore lint/suspicious/noArrayIndexKey: các mảnh chỉ phụ thuộc nội dung câu
					<em key={index} className="font-semibold text-brand-strong not-italic">
						{part.value}
					</em>
				) : (
					// biome-ignore lint/suspicious/noArrayIndexKey: các mảnh chỉ phụ thuộc nội dung câu
					<span key={index}>{part.value}</span>
				),
			)}
		</span>
	);
}
