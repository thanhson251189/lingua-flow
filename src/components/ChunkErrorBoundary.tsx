import { Component, type ErrorInfo, type ReactNode } from "react";

interface ChunkErrorBoundaryProps {
	children: ReactNode;
	fallbackLabel?: string;
	onRetry?: () => void;
}

interface ChunkErrorBoundaryState {
	hasError: boolean;
	retryCount: number;
}

/**
 * Bắt lỗi khi tải màn hình lazy (mất mạng tạm thời hoặc hash chunk cũ sau khi deploy mới)
 * để tránh trắng toàn bộ app và cho người dùng nút Thử lại / Tải lại.
 */
export class ChunkErrorBoundary extends Component<
	ChunkErrorBoundaryProps,
	ChunkErrorBoundaryState
> {
	override state: ChunkErrorBoundaryState = { hasError: false, retryCount: 0 };

	static getDerivedStateFromError(): Partial<ChunkErrorBoundaryState> {
		return { hasError: true };
	}

	override componentDidCatch(error: Error, info: ErrorInfo): void {
		console.error("Không tải được màn hình:", error, info.componentStack);
	}

	handleRetry = (): void => {
		this.props.onRetry?.();
		this.setState((prev) => ({ hasError: false, retryCount: prev.retryCount + 1 }));
	};

	handleReload = (): void => {
		if (typeof window !== "undefined") {
			window.location.reload();
		}
	};

	override render(): ReactNode {
		if (!this.state.hasError) {
			return this.props.children;
		}
		const exhaustedRetry = this.state.retryCount > 0;
		return (
			<div
				role="alert"
				className="mx-auto my-8 max-w-md rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80"
			>
				<p className="text-sm font-bold text-slate-900">
					{this.props.fallbackLabel ?? "Không thể tải màn hình này"}
				</p>
				<p className="mt-1.5 text-xs leading-relaxed text-slate-500">
					{exhaustedRetry
						? "Màn hình vẫn chưa tải được sau khi thử lại. Hãy tải lại ứng dụng để nạp phiên bản mới nhất."
						: "Có thể kết nối mạng bị gián đoạn hoặc ứng dụng vừa được cập nhật phiên bản mới."}
				</p>
				<div className="mt-4 flex justify-center gap-2">
					{exhaustedRetry ? (
						<>
							<button
								type="button"
								onClick={this.handleReload}
								className="rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong"
							>
								Tải lại ứng dụng
							</button>
							<button
								type="button"
								onClick={this.handleRetry}
								className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
							>
								Thử lại
							</button>
						</>
					) : (
						<>
							<button
								type="button"
								onClick={this.handleRetry}
								className="rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong"
							>
								Thử lại
							</button>
							<button
								type="button"
								onClick={this.handleReload}
								className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
							>
								Tải lại ứng dụng
							</button>
						</>
					)}
				</div>
			</div>
		);
	}
}
