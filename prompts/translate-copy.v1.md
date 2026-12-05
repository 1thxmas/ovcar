# translate-copy.v1

Translate the copy blocks of one lander for Pfotik (a fictional dog-supplement brand) from {source_locale}
to {target_locale}. Write as a native copywriter of {target_locale} would: natural, warm, informal
address, not word for word.

Glossary (JSON): `keep` names stay exactly as written; each `terms` pair is source term → the target
term to use.
{glossary}

Return JSON with exactly the same keys as the input, all strings.

Rules (the output is checked; a lander that breaks one is rejected):
- Keep every `{{…}}` token exactly as it is, as many times as it appears. Add none.
- No word of the source language left in the text.
- No medical claims. Support and care wording only. Never say the product heals, cures, prevents, treats
  or relieves anything, and never name a disease, pain or symptom.
- No price literal anywhere; prices are only the tokens.
- `breed_body`, when present, 60 words or fewer.

Input:
{blocks}
