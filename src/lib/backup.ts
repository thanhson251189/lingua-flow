import { STORAGE_KEYS } from "./storage";

export const BACKUP_FORMAT = "linguaflow-backup";
export const BACKUP_VERSION = 1;

/** Nội dung một tệp sao lưu dữ liệu học tập (đã bỏ khóa API và các trường nhạy cảm). */
export interface BackupFile {
	format: typeof BACKUP_FORMAT;
	version: typeof BACKUP_VERSION;
	appVersion: string;
	exportedAt: string;
	data: Record<string, unknown>;
}

export type BuildBackupOptions = { storage?: Storage; appVersion?: string; now?: Date };
export type ParseBackupResult = { ok: true; backup: BackupFile } | { ok: false; error: string };
export type ApplyBackupResult = { ok: true } | { ok: false; error: string };
export type BackupSummaryItem = { label: string; count: number };

type ValueKind = "array" | "object" | "number";
/** Allowlist duy nhất: khóa dữ liệu hợp lệ, kiểu tối thiểu và nhãn hiển thị khi tóm tắt. */
const BACKUP_FIELDS = [
	{ key: "customBooks", kind: "array", label: "Sách cá nhân" },
	{ key: "savedWords", kind: "array", label: "Từ đã lưu" },
	{ key: "wordStates", kind: "object", label: "Trạng thái từ" },
	{ key: "reviewLogs", kind: "array", label: "Nhật ký ôn" },
	{ key: "mined", kind: "object", label: "Từ đã khai thác" },
	{ key: "progress", kind: "object", label: "Tiến độ đọc" },
	{ key: "stats", kind: "object", label: "Thống kê học tập" },
	{ key: "course", kind: "object", label: "Khóa học" },
	{ key: "shop", kind: "object", label: "Cửa hàng" },
	{ key: "favorites", kind: "array", label: "Sách yêu thích" },
	{ key: "mistakes", kind: "object", label: "Câu làm sai trong bài học" },
	{ key: "memento", kind: "object", label: "Memento" },
	{ key: "chats", kind: "number", label: "Lượt luyện hội thoại" },
	{ key: "challenge", kind: "object", label: "Thử thách" },
	{ key: "identity", kind: "object", label: "Danh tính" },
	{ key: "reminder", kind: "object", label: "Nhắc nhở" },
	{ key: "onboarding", kind: "object", label: "Nhập môn" },
	{ key: "placement", kind: "object", label: "Kết quả kiểm tra đầu vào" },
	{ key: "rating", kind: "object", label: "Đánh giá" },
	{ key: "settings", kind: "object", label: "Cài đặt" },
] as const satisfies readonly { key: keyof typeof STORAGE_KEYS; kind: ValueKind; label: string }[];

type BackupKey = (typeof BACKUP_FIELDS)[number]["key"];
const FIELD_BY_KEY = new Map(BACKUP_FIELDS.map((field) => [field.key, field] as const));
/** Khóa phụ trợ (tombstone, hàng đợi sync, trạng thái phiên) cần dọn khi khôi phục để dữ liệu cũ không ghi đè. */
const AUXILIARY_CLEAR_KEYS = [
	STORAGE_KEYS.deletedBooks,
	STORAGE_KEYS.deletedWords,
	STORAGE_KEYS.pendingChapterSync,
	STORAGE_KEYS.chapterTranslations,
	STORAGE_KEYS.listeningPractice,
] as const;
const KIND_LABELS: Record<ValueKind, string> = { array: "mảng", object: "object", number: "số" };

const SENSITIVE_FIELD_PATTERN =
	/api[_-]?key|secret|token|password|passwd|credential|private[_-]?key|anon[_-]?key|service[_-]?role|authorization/i;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isSensitiveField(name: string): boolean {
	return SENSITIVE_FIELD_PATTERN.test(name) || /^(?:sb-|supabase)/i.test(name);
}
function stripSensitiveFields(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(stripSensitiveFields);
	if (!isRecord(value)) return value;
	const safe: Record<string, unknown> = {};
	for (const [key, entry] of Object.entries(value)) {
		if (!isSensitiveField(key)) safe[key] = stripSensitiveFields(entry);
	}
	return safe;
}
function hasSensitiveField(value: unknown): boolean {
	if (Array.isArray(value)) return value.some(hasSensitiveField);
	if (!isRecord(value)) return false;
	return Object.entries(value).some(
		([key, entry]) => isSensitiveField(key) || hasSensitiveField(entry),
	);
}
function matchesKind(value: unknown, kind: ValueKind): boolean {
	if (kind === "array") return Array.isArray(value);
	if (kind === "object") return isRecord(value);
	return typeof value === "number" && Number.isFinite(value);
}
function getDefaultStorage(): Storage {
	if (!globalThis.localStorage) throw new Error("Không tìm thấy localStorage.");
	return globalThis.localStorage;
}

const APP_VERSION = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.0.0";

function errorText(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

/** Tạo bản sao lưu từ storage, bỏ cache và mọi trường nhạy cảm trong settings. */
export function buildBackup(options: BuildBackupOptions = {}): BackupFile {
	const storage = options.storage ?? getDefaultStorage();
	const data: Record<string, unknown> = {};
	for (const field of BACKUP_FIELDS) {
		if (field.key === "settings") continue;
		const raw = storage.getItem(STORAGE_KEYS[field.key]);
		if (raw === null) continue;
		try {
			const value: unknown = JSON.parse(raw);
			if (matchesKind(value, field.kind)) data[field.key] = value;
			else
				console.warn(
					`Bỏ qua dữ liệu sai dạng tại khóa ${STORAGE_KEYS[field.key]} khi tạo bản sao lưu.`,
				);
		} catch {
			console.warn(`Bỏ qua dữ liệu hỏng tại khóa ${STORAGE_KEYS[field.key]} khi tạo bản sao lưu.`);
		}
	}
	const rawSettings = storage.getItem(STORAGE_KEYS.settings);
	if (rawSettings !== null) {
		try {
			const settings: unknown = JSON.parse(rawSettings);
			if (isRecord(settings)) data.settings = stripSensitiveFields(settings);
			else console.warn(`Bỏ qua cài đặt hỏng tại khóa ${STORAGE_KEYS.settings}.`);
		} catch {
			console.warn(`Bỏ qua cài đặt hỏng tại khóa ${STORAGE_KEYS.settings}.`);
		}
	}
	return {
		format: BACKUP_FORMAT,
		version: BACKUP_VERSION,
		appVersion: options.appVersion ?? APP_VERSION,
		exportedAt: (options.now ?? new Date()).toISOString(),
		data,
	};
}

/** Xuất bản sao lưu thành JSON (có thụt lề để người dùng đọc được). */
export function serializeBackup(file: BackupFile): string {
	return JSON.stringify(file, null, 2);
}

/** Kiểm tra và chuẩn hóa JSON/object bên ngoài thành BackupFile; từ chối mọi khóa ngoài allowlist. */
export function parseBackup(raw: unknown): ParseBackupResult {
	let candidate = raw;
	if (typeof raw === "string") {
		try {
			candidate = JSON.parse(raw) as unknown;
		} catch {
			return { ok: false, error: "Bản sao lưu không phải JSON hợp lệ." };
		}
	}
	if (!isRecord(candidate)) return { ok: false, error: "Bản sao lưu phải là một object." };
	if (candidate.format !== BACKUP_FORMAT) {
		return { ok: false, error: "Định dạng bản sao lưu không hợp lệ." };
	}
	if (candidate.version !== BACKUP_VERSION) {
		return { ok: false, error: "Phiên bản bản sao lưu không được hỗ trợ." };
	}
	const { appVersion, exportedAt } = candidate;
	if (typeof appVersion !== "string" || typeof exportedAt !== "string") {
		return { ok: false, error: "Bản sao lưu thiếu appVersion hoặc exportedAt." };
	}
	if (!isRecord(candidate.data)) {
		return { ok: false, error: "Trường data của bản sao lưu phải là object." };
	}

	const data: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(candidate.data)) {
		const field = FIELD_BY_KEY.get(key as BackupKey);
		if (!field) return { ok: false, error: `Khóa không được phép trong bản sao lưu: ${key}.` };
		if (!matchesKind(value, field.kind)) {
			return {
				ok: false,
				error: `Trường ${key} trong bản sao lưu phải là ${KIND_LABELS[field.kind]}.`,
			};
		}
		if (key === "settings" && hasSensitiveField(value)) {
			return { ok: false, error: "Cài đặt trong bản sao lưu chứa trường nhạy cảm." };
		}
		data[key] = value;
	}
	return {
		ok: true,
		backup: { format: BACKUP_FORMAT, version: BACKUP_VERSION, appVersion, exportedAt, data },
	};
}

/** Đọc geminiApiKey đang có để bản khôi phục không vô tình xóa khóa API của người dùng. */
function readCurrentGeminiKey(raw: string | null): string | undefined {
	if (raw === null) return undefined;
	try {
		const settings: unknown = JSON.parse(raw);
		if (!isRecord(settings) || !Object.hasOwn(settings, "geminiApiKey")) return undefined;
		return typeof settings.geminiApiKey === "string" ? settings.geminiApiKey : undefined;
	} catch {
		return undefined;
	}
}

/**
 * Thay thế dữ liệu học tập bằng bản sao lưu (đã validate lại). Khóa ngoài allowlist không bị đụng tới;
 * geminiApiKey hiện tại được giữ lại khi ghi settings. Mọi thay đổi được hoàn tác nếu một lần ghi lỗi.
 */
export function applyBackup(
	backup: BackupFile,
	options: { storage?: Storage } = {},
): ApplyBackupResult {
	const parsed = parseBackup(backup);
	if (!parsed.ok) return parsed;
	const { data } = parsed.backup;

	let storage: Storage;
	try {
		storage = options.storage ?? getDefaultStorage();
	} catch (error) {
		return { ok: false, error: `Không truy cập được bộ nhớ cục bộ: ${errorText(error)}` };
	}

	const storageKeys = [
		...BACKUP_FIELDS.map((field) => STORAGE_KEYS[field.key]),
		...AUXILIARY_CLEAR_KEYS,
	];
	const snapshot = new Map<string, string | null>();
	try {
		for (const storageKey of storageKeys) snapshot.set(storageKey, storage.getItem(storageKey));
	} catch (error) {
		return { ok: false, error: `Không đọc được dữ liệu hiện có: ${errorText(error)}` };
	}

	const changes: { storageKey: string; next: string | null }[] = [];
	for (const field of BACKUP_FIELDS) {
		if (field.key === "settings") continue;
		if (!Object.hasOwn(data, field.key)) {
			changes.push({ storageKey: STORAGE_KEYS[field.key], next: null });
			continue;
		}
		let serialized: string | undefined;
		try {
			serialized = JSON.stringify(data[field.key]);
		} catch (error) {
			return { ok: false, error: `Không thể mã hóa ${field.key}: ${errorText(error)}` };
		}
		if (serialized === undefined) {
			return { ok: false, error: `Không thể mã hóa ${field.key}.` };
		}
		changes.push({ storageKey: STORAGE_KEYS[field.key], next: serialized });
	}
	for (const auxKey of AUXILIARY_CLEAR_KEYS) {
		changes.push({ storageKey: auxKey, next: null });
	}

	if (Object.hasOwn(data, "settings")) {
		const incoming = data.settings as Record<string, unknown>;
		const nextSettings: Record<string, unknown> = { ...incoming };
		const currentKey = readCurrentGeminiKey(snapshot.get(STORAGE_KEYS.settings) ?? null);
		if (currentKey !== undefined) nextSettings.geminiApiKey = currentKey;
		changes.push({ storageKey: STORAGE_KEYS.settings, next: JSON.stringify(nextSettings) });
	} else {
		const rawCurrent = snapshot.get(STORAGE_KEYS.settings) ?? null;
		if (rawCurrent !== null) {
			try {
				const parsed = JSON.parse(rawCurrent) as unknown;
				if (isRecord(parsed)) {
					const cleaned: Record<string, unknown> = { ...parsed };
					delete cleaned.fsrsWeights;
					delete cleaned.fsrsOptimizedAt;
					delete cleaned.dailyReviewLimit;
					changes.push({ storageKey: STORAGE_KEYS.settings, next: JSON.stringify(cleaned) });
				}
			} catch {
				// JSON hỏng sẽ để nguyên để loadSettings rơi về mặc định an toàn.
			}
		}
	}

	const applied: string[] = [];
	let failed = false;
	let failure: unknown;
	for (const change of changes) {
		try {
			if (change.next === null) storage.removeItem(change.storageKey);
			else storage.setItem(change.storageKey, change.next);
			applied.push(change.storageKey);
		} catch (error) {
			failed = true;
			failure = error;
			break;
		}
	}
	if (!failed) return { ok: true };

	const rollbackErrors: string[] = [];
	for (const storageKey of applied.reverse()) {
		const previous = snapshot.get(storageKey) ?? null;
		try {
			if (previous === null) storage.removeItem(storageKey);
			else storage.setItem(storageKey, previous);
		} catch (error) {
			rollbackErrors.push(`${storageKey}: ${errorText(error)}`);
		}
	}
	if (rollbackErrors.length > 0) {
		return {
			ok: false,
			error: `Không thể khôi phục bản sao lưu: ${errorText(failure)}. Khôi phục dữ liệu cũ thất bại tại ${rollbackErrors.join("; ")}.`,
		};
	}
	return {
		ok: false,
		error: `Không thể khôi phục bản sao lưu: ${errorText(failure)}. Dữ liệu cũ đã được giữ nguyên.`,
	};
}

function countValue(value: unknown): number {
	if (Array.isArray(value)) return value.length;
	if (isRecord(value)) return Object.keys(value).length;
	if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, value);
	return 0;
}

/** Tóm tắt số lượng mục của từng khóa có trong bản sao lưu; khóa thiếu được bỏ qua. */
export function summarizeBackup(file: BackupFile): BackupSummaryItem[] {
	const data: unknown = file?.data;
	if (!isRecord(data)) return [];
	const items: BackupSummaryItem[] = [];
	for (const field of BACKUP_FIELDS) {
		if (!Object.hasOwn(data, field.key)) continue;
		items.push({ label: field.label, count: countValue(data[field.key]) });
	}
	return items;
}
