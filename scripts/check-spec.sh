#!/usr/bin/env bash
# Checks the state models in spec/, and the favours module's traces against
# its model (docs/favours.md). spock-cli is fetched at this version, not
# installed with the app.
set -euo pipefail
exec npx --yes --package spock-cli@0.18.0 -c '
	set -eu
	spock check spec/ --quiet
	for trace in spec/favours/traces/*.jsonl; do
		spock trace spec/favours/proposed.spock "$trace" --model module_trace
	done
'
