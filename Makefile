.PHONY: run test lint load
run:
	docker compose up --build

test:
	cd backend && npm test

lint:
	find backend/src -name '*.js' -exec node --check {} \;

load:
	@echo 'Load test is not implemented yet.'
	@exit 1
