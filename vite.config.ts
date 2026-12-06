import { readFileSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
	version: string;
};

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
		},
		plugins: [react(), tailwindcss()],
		build: {
			rollupOptions: {
				output: {
					manualChunks: {
						react: ["react", "react-dom"],
						supabase: ["@supabase/supabase-js"],
						icons: ["lucide-react"],
					},
				},
			},
		},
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
