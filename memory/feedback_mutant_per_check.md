# Every check has a mutant

Rule: each audit check in src/audit/ has a mutant in src/chaos/ that breaks exactly what it guards.
A test asserts the check kills its mutant. The by-hand buttons reuse the mutants.
Why: a check that has never been seen red proves nothing.
Enforced by: src/audit/audit.test.ts (one kill assertion per check, and a test that every check
id has a mutant).
source: brief
