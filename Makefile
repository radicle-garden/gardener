clean:
	rm -rf ./profiles/*
	rm -rf ./systemd/*
	rm garden_app*

run: clean
	npm run dev

test:
	npx playwright test