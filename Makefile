.PHONY: clean
clean:
	rm -rf ./profiles/* || true
	rm -rf ./systemd/* || true
	rm garden_app* || true
	rm webhooks.sqlite || true
	for plist in ~/Library/LaunchAgents/*_seed.plist; do \
		if [ -f "$$plist" ]; then \
			echo "Unloading $$plist"; \
			launchctl unload "$$plist" || true; \
			basename=$$(basename "$$plist" .plist); \
			launchctl unload "$$basename-broker.plist" || true; \
			echo "Removing container $$basename-node"; \
			podman rm -v "$$basename-node" || true; \
			podman rm -v "$$basename-broker" || true; \
			rm $$plist; \
		fi \
	done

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
