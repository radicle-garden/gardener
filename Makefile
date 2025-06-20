.PHONY: clean
clean:
	rm -rf ./profiles/*
	rm -rf ./systemd/*
	rm garden_app* || true
	for plist in ~/Library/LaunchAgents/*_seed.plist; do \
		if [ -f "$$plist" ]; then \
			echo "Unloading $$plist"; \
			launchctl unload "$$plist" || true; \
			basename=$$(basename "$$plist" .plist); \
			echo "Removing container $$basename-node"; \
			podman rm -v "$$basename-node" || true; \
			rm $$plist; \
		fi \
	done


.PHONY: test
run: clean
	bun run dev

.PHONY: test
test: clean
	bunx playwright test
