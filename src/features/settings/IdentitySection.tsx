import { Bell, UserRound } from "lucide-react";
import { useState } from "react";
import { AVATAR_CHOICES, type ProfileIdentity } from "../../lib/identity";
import { isNativeReminderAvailable, requestReminderPermission } from "../../lib/nativeReminder";
import type { ReminderSettings } from "../../lib/reminder";

interface IdentitySectionProps {
	identity: ProfileIdentity;
	onIdentityChange: (identity: ProfileIdentity) => void;
	reminder: ReminderSettings;
	onReminderChange: (settings: ReminderSettings) => void;
}

/** Hồ sơ cá nhân (tên + emoji) và nhắc học trong app. */
export function IdentitySection({
	identity,
	onIdentityChange,
	reminder,
	onReminderChange,
}: IdentitySectionProps) {
	const nativeReminder = isNativeReminderAvailable();
	const [permissionDenied, setPermissionDenied] = useState(false);

	async function handleToggleReminder() {
		const nextEnabled = !reminder.enabled;
		if (nextEnabled && nativeReminder) {
			const granted = await requestReminderPermission();
			setPermissionDenied(!granted);
		} else {
			setPermissionDenied(false);
		}
		onReminderChange({ ...reminder, enabled: nextEnabled });
	}

	async function handleChangeTime(nextTime: string) {
		if (reminder.enabled && nativeReminder) {
			const granted = await requestReminderPermission();
			setPermissionDenied(!granted);
		}
		onReminderChange({ ...reminder, time: nextTime });
	}

	return (
		<>
			<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
				<div className="mb-3 flex items-center gap-2">
					<UserRound className="h-5 w-5 text-brand" />
					<h2 className="text-base font-semibold text-slate-900">Hồ sơ cá nhân</h2>
				</div>
				<label className="block text-xs font-semibold text-slate-500" htmlFor="profile-name">
					Tên hiển thị
				</label>
				<input
					id="profile-name"
					value={identity.name}
					maxLength={24}
					onChange={(event) => onIdentityChange({ ...identity, name: event.target.value })}
					placeholder="Ví dụ: Sơn"
					className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
				/>
				<p className="mt-3 text-xs font-semibold text-slate-500">Ảnh đại diện</p>
				<div className="mt-1 flex flex-wrap gap-1.5">
					{AVATAR_CHOICES.map((emoji) => (
						<button
							key={emoji}
							type="button"
							onClick={() => onIdentityChange({ ...identity, emoji })}
							aria-pressed={identity.emoji === emoji}
							className={`flex h-10 w-10 items-center justify-center rounded-xl text-lg ring-1 transition ${
								identity.emoji === emoji
									? "bg-brand-soft ring-brand"
									: "bg-slate-50 ring-slate-200 hover:bg-slate-100"
							}`}
						>
							{emoji}
						</button>
					))}
				</div>
			</section>

			<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
				<div className="mb-3 flex items-center gap-2">
					<Bell className="h-5 w-5 text-brand" />
					<h2 className="text-base font-semibold text-slate-900">Nhắc học</h2>
				</div>
				<div className="flex items-center justify-between">
					<div>
						<p className="text-sm font-medium text-slate-800">Nhắc mỗi ngày</p>
						<p className="text-[11px] text-slate-500">
							{nativeReminder
								? "Gửi thông báo hệ thống đúng giờ nếu hôm nay bạn chưa học phút nào."
								: "Hiện banner trong app khi hết giờ mà hôm nay chưa học phút nào."}
						</p>
					</div>
					<button
						type="button"
						role="switch"
						aria-checked={reminder.enabled}
						onClick={() => void handleToggleReminder()}
						className={`relative h-6 w-11 shrink-0 rounded-full transition ${
							reminder.enabled ? "bg-brand" : "bg-slate-300"
						}`}
					>
						<span
							className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
								reminder.enabled ? "left-5.5" : "left-0.5"
							}`}
						/>
					</button>
				</div>
				<div className="mt-3 flex items-center gap-2">
					<label className="text-xs font-semibold text-slate-500" htmlFor="reminder-time">
						Giờ nhắc
					</label>
					<input
						id="reminder-time"
						type="time"
						value={reminder.time}
						onChange={(event) => void handleChangeTime(event.target.value || reminder.time)}
						className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm outline-none focus:border-brand"
					/>
				</div>
				{permissionDenied && (
					<p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
						Ứng dụng chưa có quyền gửi thông báo. Hãy bật quyền Thông báo cho LinguaFlow trong Cài
						đặt hệ thống của điện thoại.
					</p>
				)}
			</section>
		</>
	);
}
