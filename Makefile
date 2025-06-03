clean:
	rm -rf ./profiles/*
	rm -rf ./systemd/*
	rm gardener_app*

run: clean
	npm run dev

test:
	npx playwright test