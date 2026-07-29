import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 메인 대시보드(frontend/, 기본 5173 포트)와 완전히 분리된 별도 앱이라 포트를 다르게
// 고정한다 — 두 앱을 동시에 띄워놓고 작업할 때 포트가 겹치지 않도록.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
  },
})
