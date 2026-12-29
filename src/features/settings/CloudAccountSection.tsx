import { Cloud, CloudOff, LogOut } from "lucide-react";
import { useState } from "react";
import { isNativePlatform } from "../../lib/platform";
import {
	isAccountSyncAvailable,
	signInWithEmail,
	signOutAccount,
	signUpWithEmail,
} from "../../lib/useAccountSync";

const PUBLIC_WEB_ORIGIN = "https://thanhson251189.github.io/lingua-flow/";

interface CloudAccountSectionProps {
	userEmail: string | null;
	hasApiKey: boolean;
	onSignedOut?: (options?: { clearApiKey?: boolean }) => void;
}

export function CloudAccountSection({
	userEmail,
	hasApiKey,
	onSignedOut,
}: CloudAccountSectionProps) {
	const nativePlatform = isNativePlatform();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [authMessage, setAuthMessage] = useState<{
		tone: "success" | "error" | "info";
		text: string;
	} | null>(null);
	const [authLoading, setAuthLoading] = useState(false);
	const [confirmSignOut, setConfirmSignOut] = useState(false);
	const [clearKeyOnSignOut, setClearKeyOnSignOut] = useState(true);

	async function handleAuth(mode: "signin" | "signup") {
		if (!isAccountSyncAvailable() || !email.trim() || !password.trim()) {
			setAuthMessage({
				tone: "error",
				text: "Nhập đầy đủ email và mật khẩu (tối thiểu 6 ký tự).",
			});
			return;
		}
		setAuthLoading(true);
		setAuthMessage(null);
		try {
			// Android WebView chạy trên https://localhost nên link xác nhận email cần trỏ về trang web công khai.
			const redirectUrl = nativePlatform
				? PUBLIC_WEB_ORIGIN
				: `${window.location.origin}${window.location.pathname}`;
			const { error } =
				mode === "signin"
					? await signInWithEmail(email, password)
					: await signUpWithEmail(email, password, redirectUrl);

			if (error) {
				setAuthMessage({ tone: "error", text: error });
			} else if (mode === "signup") {
				setPassword("");
				setAuthMessage({
					tone: "success",
					text: "Đăng ký thành công! Kiểm tra hộp thư nếu Supabase yêu cầu xác nhận email.",
				});
			} else {
				setPassword("");
				setAuthMessage({
					tone: "success",
					text: "Đăng nhập thành công! Dữ liệu học tập đang được đồng bộ.",
				});
			}
		} catch (error) {
			setAuthMessage({
				tone: "error",
				text:
					error instanceof Error
						? error.message
						: "Không kết nối được máy chủ tài khoản. Kiểm tra mạng rồi thử lại.",
			});
		} finally {
			setAuthLoading(false);
		}
	}

	async function handleSignOut() {
		if (!isAccountSyncAvailable()) {
			return;
		}
		setAuthLoading(true);
		setAuthMessage(null);
		try {
			const { error } = await signOutAccount("global");
			if (error) {
				setAuthMessage({ tone: "error", text: `Đăng xuất thất bại: ${error}` });
				return;
			}
			setPassword("");
			setConfirmSignOut(false);
			onSignedOut?.({ clearApiKey: clearKeyOnSignOut });
			setAuthMessage({
				tone: "info",
				text: "Đã đăng xuất và xóa sạch dữ liệu tài khoản trên máy này.",
			});
		} catch (error) {
			setAuthMessage({
				tone: "error",
				text:
					error instanceof Error
						? error.message
						: "Không thể đăng xuất lúc này. Kiểm tra kết nối mạng rồi thử lại.",
			});
		} finally {
			setAuthLoading(false);
		}
	}

	return (
		<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
			<div className="mb-3 flex items-center gap-2">
				{isAccountSyncAvailable() ? (
					<Cloud className="h-5 w-5 text-emerald-500" />
				) : (
					<CloudOff className="h-5 w-5 text-slate-500" />
				)}
				<h2 className="text-base font-semibold text-slate-900">Đồng bộ tài khoản đám mây</h2>
			</div>

			{!isAccountSyncAvailable() ? (
				<p className="text-xs leading-relaxed text-slate-500">
					Dữ liệu học tập hiện được lưu trực tiếp trên thiết bị này. Tính năng đồng bộ đám mây chưa
					được bật trên bản cài đặt này.
				</p>
			) : userEmail ? (
				<div className="space-y-3">
					<div className="flex items-center justify-between gap-3">
						<div>
							<p className="text-xs text-slate-500">Đã đăng nhập với tài khoản</p>
							<p className="text-sm font-semibold text-slate-900">{userEmail}</p>
						</div>
						<button
							type="button"
							disabled={authLoading}
							onClick={() => {
								setAuthMessage(null);
								setConfirmSignOut((prev) => !prev);
							}}
							className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
						>
							<LogOut className="h-4 w-4" />
							Đăng xuất
						</button>
					</div>
					{confirmSignOut && (
						<div className="space-y-2.5 rounded-2xl bg-amber-50 p-3.5 ring-1 ring-amber-200">
							<p className="text-xs leading-relaxed text-amber-900">
								Đăng xuất sẽ <strong>xóa toàn bộ dữ liệu học trên máy này</strong> (sổ từ, tiến độ
								đọc, XP cục bộ chưa kịp đồng bộ). Bạn có chắc chắn muốn tiếp tục?
							</p>
							{hasApiKey && (
								<label className="flex items-center gap-2 text-xs text-amber-900">
									<input
										type="checkbox"
										checked={clearKeyOnSignOut}
										onChange={(e) => setClearKeyOnSignOut(e.target.checked)}
										className="h-3.5 w-3.5 accent-brand"
									/>
									Xóa luôn Gemini API Key cá nhân khỏi thiết bị này
								</label>
							)}
							<div className="flex gap-2">
								<button
									type="button"
									disabled={authLoading}
									onClick={() => void handleSignOut()}
									className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
								>
									{authLoading ? "Đang đăng xuất..." : "Xác nhận đăng xuất"}
								</button>
								<button
									type="button"
									disabled={authLoading}
									onClick={() => setConfirmSignOut(false)}
									className="rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
								>
									Hủy
								</button>
							</div>
						</div>
					)}
					{authMessage && (
						<p
							className={`rounded-xl px-3 py-2 text-xs ring-1 ${
								authMessage.tone === "success"
									? "bg-emerald-50 text-emerald-700 ring-emerald-200"
									: authMessage.tone === "error"
										? "bg-rose-50 text-rose-700 ring-rose-200"
										: "bg-slate-50 text-slate-700 ring-slate-200"
							}`}
						>
							{authMessage.text}
						</p>
					)}
				</div>
			) : (
				<div className="space-y-3">
					<input
						type="email"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						placeholder="Email"
						className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand"
					/>
					<input
						type="password"
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						placeholder="Mật khẩu"
						className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand"
					/>
					{authMessage && (
						<p
							className={`rounded-xl px-3 py-2 text-xs ${
								authMessage.tone === "success"
									? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
									: authMessage.tone === "error"
										? "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
										: "bg-slate-50 text-slate-700"
							}`}
						>
							{authMessage.text}
						</p>
					)}
					<div className="grid grid-cols-2 gap-2">
						<button
							type="button"
							disabled={authLoading}
							onClick={() => void handleAuth("signin")}
							className="rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
						>
							Đăng nhập
						</button>
						<button
							type="button"
							disabled={authLoading}
							onClick={() => void handleAuth("signup")}
							className="rounded-xl bg-brand py-2.5 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
						>
							Đăng ký mới
						</button>
					</div>
				</div>
			)}
		</section>
	);
}
