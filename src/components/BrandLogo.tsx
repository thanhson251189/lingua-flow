import { useId } from "react";

type BrandLogoSize = "sm" | "md" | "lg";

interface BrandLogoProps {
	size?: BrandLogoSize;
	showWordmark?: boolean;
	subtitle?: string;
	className?: string;
}

const SIZE_STYLES: Record<BrandLogoSize, { icon: string; title: string; gap: string }> = {
	sm: { icon: "h-7 w-7", title: "text-lg", gap: "gap-2" },
	md: { icon: "h-9 w-9", title: "text-xl", gap: "gap-2.5" },
	lg: { icon: "h-11 w-11", title: "text-2xl", gap: "gap-3" },
};

/** Logo vector đồng bộ thương hiệu LinguaFlow cho Header, Sidebar và Onboarding. */
export function BrandLogo({
	size = "md",
	showWordmark = true,
	subtitle,
	className = "",
}: BrandLogoProps) {
	const rawId = useId();
	const safeId = rawId.replace(/:/g, "");
	const bgId = `lf-bg-${safeId}`;
	const glowId = `lf-glow-${safeId}`;
	const styles = SIZE_STYLES[size];

	return (
		<div className={`inline-flex items-center ${styles.gap} ${className}`.trim()}>
			<svg
				viewBox="0 0 512 512"
				fill="none"
				aria-hidden="true"
				className={`${styles.icon} shrink-0 rounded-[22%] shadow-sm shadow-brand/25`}
			>
				<defs>
					<linearGradient id={bgId} x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
						<stop offset="0%" stopColor="#1CC2FF" />
						<stop offset="42%" stopColor="#009FF5" />
						<stop offset="78%" stopColor="#4D6BFF" />
						<stop offset="100%" stopColor="#8B5CF6" />
					</linearGradient>
					<radialGradient id={glowId} cx="24%" cy="18%" r="58%">
						<stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.24" />
						<stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
					</radialGradient>
				</defs>

				<rect width="512" height="512" rx="116" fill={`url(#${bgId})`} />
				<rect width="512" height="512" rx="116" fill={`url(#${glowId})`} />

				<path
					d="M 104 180 C 104 154, 124 140, 150 144 C 192 151, 226 168, 248 194 L 248 364 C 224 340, 188 328, 140 324 C 118 322, 104 308, 104 286 Z"
					fill="#FFFFFF"
				/>
				<path
					d="M 408 180 C 408 154, 388 140, 362 144 C 320 151, 286 168, 264 194 L 264 364 C 288 340, 324 328, 372 324 C 394 322, 408 308, 408 286 Z"
					fill="#DDF4FF"
				/>
				<path
					d="M 138 206 C 166 210, 194 218, 218 228"
					stroke="#009FF5"
					strokeOpacity="0.28"
					strokeWidth="18"
					strokeLinecap="round"
				/>
				<path
					d="M 138 256 C 164 260, 186 266, 206 274"
					stroke="#009FF5"
					strokeOpacity="0.18"
					strokeWidth="18"
					strokeLinecap="round"
				/>
				<path
					d="M 294 228 C 318 218, 346 210, 374 206"
					stroke="#4D6BFF"
					strokeOpacity="0.28"
					strokeWidth="18"
					strokeLinecap="round"
				/>
				<path
					d="M 306 274 C 326 266, 348 260, 374 256"
					stroke="#4D6BFF"
					strokeOpacity="0.18"
					strokeWidth="18"
					strokeLinecap="round"
				/>
				<path
					d="M 154 388 C 192 414, 228 412, 256 392 C 284 372, 320 370, 358 394"
					stroke="#FFFFFF"
					strokeWidth="22"
					strokeLinecap="round"
				/>
				<path
					d="M 256 82 C 260 104, 268 112, 290 116 C 268 120, 260 128, 256 150 C 252 128, 244 120, 222 116 C 244 112, 252 104, 256 82 Z"
					fill="#FFFFFF"
				/>
			</svg>

			{showWordmark && (
				<div className="min-w-0 leading-none">
					<p className={`${styles.title} font-extrabold tracking-tight text-slate-900`}>
						Lingua
						<span className="bg-gradient-to-r from-brand to-indigo-500 bg-clip-text text-transparent">
							Flow
						</span>
					</p>
					{subtitle ? (
						<p className="mt-0.5 truncate text-[10px] font-medium text-slate-400">{subtitle}</p>
					) : null}
				</div>
			)}
		</div>
	);
}
