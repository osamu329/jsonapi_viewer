.PHONY: build web run dev-api dev-web

# フロントエンドをビルドしてから、Go のバイナリに埋め込む。
build: web
	go build -o bin/jsonapi-viewer ./cmd/jsonapi-viewer

web:
	cd web && npm ci && npm run build

run: build
	./bin/jsonapi-viewer './testdata/sample/sample-*.json'

# 開発時は2つを別々のターミナルで起動し、http://localhost:5173/ を開く。
dev-api:
	go run ./cmd/jsonapi-viewer './testdata/sample/sample-*.json'

dev-web:
	cd web && npm run dev
