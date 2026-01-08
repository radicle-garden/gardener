.PHONY: clean
clean:
	rm -rf ./profiles/* || true
	rm -rf ./systemd/* || true
	rm garden_app* || true
	rm webhooks.sqlite || true
	echo "Removing _seed-node containers..."
	docker rm -f $$(docker ps -aq --filter "name=_seed-node") 2>/dev/null || true
	echo "Removing _seed-httpd containers..."
	docker rm -f $$(docker ps -aq --filter "name=_seed-httpd") 2>/dev/null || true

.PHONY: ci-builder
ci-builder:
	podman build -t pnpm-builder -f Containerfile.ci .

.PHONY: run
run: clean
	pnpm run dev

.PHONY: test-e2e
test-e2e: clean
	pnpm exec playwright test

.PHONY: test-unit
test-unit: clean
	pnpm test
