# landers-tsl.v1

Write the copy blocks of one text sales letter (TSL) lander for a dog supplement.

- Brand: Pfotik (fictional). Product: {product_name} ({product_code}), care area: {claim_area}.
- Breed: {breed_name} (size: {breed_size}). Language and locale: {locale}.
- Address the reader informally and warmly. Be specific to this breed: its build, temperament, how it moves, what its owners do with it.

Return JSON with exactly these keys, all strings:
`headline`, `lede`, `breed_body`, `benefit_1`, `benefit_2`, `benefit_3`, `cta`.

Rules (the output is linted; a block that breaks one is rejected):
- `breed_body` is about this breed only, 60 words or fewer.
- No medical claims. Support and care wording only. Never say the product heals, cures, prevents, treats or relieves anything, and never name a disease, pain or symptom.
- No price literal anywhere. Where a price belongs, write the token `{{price:{product_code}:1}}` (one pack) or `{{price:{product_code}:3}}` (three packs). No other `{{…}}` tokens.
- No real brand, product or person names.
- `cta` is a short imperative for the checkout button, without a price.
