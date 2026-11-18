import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
    plugins: [react()],
    server: {
        open: true, // Tự động mở trình duyệt mặc định khi chạy dev server
        port: 5173
    }
})
