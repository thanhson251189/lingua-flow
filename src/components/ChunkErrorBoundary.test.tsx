import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChunkErrorBoundary } from "./ChunkErrorBoundary";

describe("ChunkErrorBoundary", () => {
	it("render children bình thường khi không có lỗi", () => {
		const html = renderToStaticMarkup(
			<ChunkErrorBoundary>
				<p>Nội dung ổn</p>
			</ChunkErrorBoundary>,
		);
		expect(html).toContain("Nội dung ổn");
	});

	it("chuyển sang trạng thái báo lỗi kèm nút Thử lại và Tải lại khi bắt được lỗi", () => {
		const nextState = ChunkErrorBoundary.getDerivedStateFromError();
		expect(nextState).toEqual({ hasError: true });

		const boundary = new ChunkErrorBoundary({
			children: <p>OK</p>,
			fallbackLabel: "Lỗi tải trình đọc",
		});
		boundary.state = { hasError: true, retryCount: 0 };
		const html = renderToStaticMarkup(boundary.render());
		expect(html).toContain("Lỗi tải trình đọc");
		expect(html).toContain("Thử lại");
		expect(html).toContain("Tải lại ứng dụng");
	});

	it("ưu tiên nút Tải lại ứng dụng khi lỗi lặp lại sau lần Thử lại đầu tiên", () => {
		const boundary = new ChunkErrorBoundary({
			children: <p>OK</p>,
			fallbackLabel: "Lỗi tải màn hình",
		});
		boundary.state = { hasError: true, retryCount: 1 };
		const html = renderToStaticMarkup(boundary.render());
		expect(html).toContain("vẫn chưa tải được sau khi thử lại");
		expect(html.indexOf("Tải lại ứng dụng")).toBeLessThan(html.indexOf("Thử lại"));
	});
});
