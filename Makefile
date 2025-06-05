.PHONY: clean
clean:
	rm -rf ./profiles/*
	rm -rf ./systemd/*
	rm garden_app* || true

.PHONY: test
run: clean
	bun run dev

.PHONY: test
test:
	bunx playwright test
