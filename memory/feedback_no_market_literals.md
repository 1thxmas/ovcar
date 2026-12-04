# No market literals in code

Rule: no market code string (DE, AT, CH, IT, any case) in src/ outside config, fixtures and tests.
Market behaviour comes from config/markets/*.json.
Why: a new market must be a config commit, not a code change (Italy's commit touches nothing in src/).
Enforced by: tests/architecture.test.ts.
source: brief
