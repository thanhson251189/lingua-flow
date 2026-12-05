/**
 * Chuẩn hoá từ giống nhau ở mọi nơi (tra từ, sổ từ, từ điển EWA):
 * chữ thường, bỏ dấu câu/nháy thừa ở hai đầu, đổi nháy cong thành nháy thẳng.
 */
export function normalizeWord(raw: string): string {
	return raw
		.trim()
		.replace(/^[^A-Za-zÀ-ỹ]+|[^A-Za-zÀ-ỹ]+$/g, "")
		.replaceAll("’", "'")
		.toLowerCase();
}
