/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            fontFamily: {
                sans: ['"Fira Sans"', 'system-ui', '-apple-system', 'sans-serif'],
                mono: ['"Fira Code"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
            },
            colors: {
                safe: "#10B981",
                warning: "#F59E0B",
                danger: "#EF4444",
                telemetry: {
                    50: "#F0F9FF",
                    400: "#38BDF8",
                    500: "#0EA5E9",
                    600: "#0284C7",
                }
            },
            boxShadow: {
                panel: "0 1px 0 0 rgba(148, 163, 184, 0.08) inset, 0 12px 32px -12px rgba(2, 6, 23, 0.7)",
            }
        },
    },
    plugins: [],
}