import { writeFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// 開発時は `go run ./cmd/jsonapi-viewer` を 8080 で起動しておき、/api をプロキシする。
export default defineConfig({
  plugins: [
    react(),
    {
      // go:embed は dist が空だとビルドできないため、ビルド後も .gitkeep を残す。
      name: 'keep-dist-gitkeep',
      closeBundle() {
        writeFileSync('dist/.gitkeep', '')
      },
    },
  ],
  server: {
    proxy: { '/api': 'http://127.0.0.1:8080' },
  },
})
