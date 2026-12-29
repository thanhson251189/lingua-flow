import { readFileSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
	version: string;
	dependencies?: Record<string, string>;
};

function resolveInstalledVersion(pkgName: string, fallbackRange?: string): string {
	try {
		const pkgJson = JSON.parse(
			readFileSync(new URL(`./node_modules/${pkgName}/package.json`, import.meta.url), "utf8"),
		) as { version?: unknown };
		if (typeof pkgJson.version === "string" && pkgJson.version.trim()) {
			return pkgJson.version.trim();
		}
	} catch {
		// Rơi về phiên bản khai báo trong package.json nếu chưa cài node_modules.
	}
	const fallback = fallbackRange?.replace(/^[~^]/, "").trim();
	return fallback || "3.2.0";
}

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, ".", "VITE_");
	return {
		// GitHub Pages cần base "/<repo>/", còn Capacitor Android và dev dùng "/"
		base: env.VITE_BASE_PATH || "/",
		// Version hiển thị cho trình kiểm tra cập nhật; env cho phép build thử bản cũ hơn.
		define: {
			__APP_VERSION__: JSON.stringify(
				process.env.VITE_APP_VERSION || env.VITE_APP_VERSION || pkg.version,
			),
			__HARPER_VERSION__: JSON.stringify(
				resolveInstalledVersion("harper.js", pkg.dependencies?.["harper.js"]),
			),
		},
		plugins: [react(), tailwindcss()],
		build: {
			rollupOptions: {
				output: {
					manualChunks(id) {
						const normalized = id.replace(/\\/g, "/");
						if (
							normalized.includes("/node_modules/react/") ||
							normalized.includes("/node_modules/react-dom/") ||
							normalized.includes("/node_modules/scheduler/")
						) {
							return "react";
						}
						if (normalized.includes("/node_modules/@supabase/")) {
							return "supabase";
						}
						if (normalized.includes("/node_modules/lucide-react/")) {
							return "icons";
						}
						return undefined;
					},
				},
			},
		},
		// wasm-bindgen-rayon (fsrs-browser) tạo module worker có code-splitting; cần ESM worker.
		worker: { format: "es" },
		server: {
			port: 5173,
			host: true,
			watch: {
				// Bỏ qua thư mục tạm của công cụ sửa file: watcher trên Windows có thể chết
				// với EBUSY khi file tạm bị xoá ngay sau khi ghi.
				ignored: ["**/android/**", "**/.dsh-tmp/**", "**/*.tmpdir/**"],
			},
		},
	};
});
