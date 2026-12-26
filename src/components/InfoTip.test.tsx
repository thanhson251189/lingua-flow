import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { computeInfoTipPosition, InfoTip } from "./InfoTip";

describe("InfoTip", () => {
	it("clamp vị trí bên trái để không tràn mép phải trên màn hình 360px", () => {
		const pos = computeInfoTipPosition(
			{ top: 100, bottom: 120, left: 320, width: 20 },
			{ width: 360, height: 740 },
		);
		expect(pos.placement).toBe("bottom");
		expect(pos.width).toBe(260);
		expect(pos.left + pos.width).toBeLessThanOrEqual(360 - 12);
		expect(pos.left).toBe(88);
		expect(pos.top).toBe(128);
	});

	it("tự lật lên trên khi nút nằm gần đáy màn hình", () => {
		const pos = computeInfoTipPosition(
			{ top: 650, bottom: 670, left: 40, width: 20 },
			{ width: 390, height: 720 },
		);
		expect(pos.placement).toBe("top");
		expect(pos.top).toBe(642);
	});

	it("render nút InfoTip mặc định đóng kèm nhãn trợ năng", () => {
		const html = renderToStaticMarkup(<InfoTip label="FSRS" text="Giải thích ngắn." />);
		expect(html).toContain('aria-expanded="false"');
		expect(html).toContain('aria-label="Giải thích FSRS"');
	});
});
