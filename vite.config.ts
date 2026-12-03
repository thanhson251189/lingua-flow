import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, ".", "VITE_");
	return {
		// GitHub Pages cần base "/<repo>/", còn Capacitor Android và dev dùng "/"
		base: env.VITE_BASE_PATH || "/",
		plugins: [react(), tailwindcss()],
		server: {
			port: 5173,
			host: true,
			watch: {
				ignored: ["**/android/**"],
			},
		},
	};
});
