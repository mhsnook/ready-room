#!/usr/bin/env bash
# Checks the state models in spec/, and each module's traces against its
# model (docs/favours.md, docs/threads.md). spock-cli is fetched at this
# version, not installed with the app.
set -euo pipefail
exec npx --yes --package spock-cli@0.18.0 -c '
	set -eu
	spock check spec/ --quiet
	for trace in spec/favours/traces/*.jsonl; do
		spock trace spec/favours/proposed.spock "$trace" --model module_trace
	done
	for trace in spec/threads/traces/*.jsonl; do
		spock trace spec/threads/lifecycle.spock "$trace" --model module_trace
	done
	for trace in spec/threads/item-traces/*.jsonl; do
		spock trace spec/threads/items.spock "$trace" --model module_trace
	done
'
