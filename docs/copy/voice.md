# Ovčar voice (copy rework, 2026-12-05)

Reader: a CEO and a hiring manager at an e-commerce brand, and later the marketing team (media buyer, email, ops).
They open a link with no context. In 15 seconds they must know: what this is, why it matters to them, what to click.
They know e-commerce: Meta Ads, landing pages, checkout, discount codes, Klaviyo flows, ROAS, "the numbers in Ads Manager don't match Shopify".
They do not know code. No developer word may reach the screen unless a marketer already uses it.

## The one message
Marketing asks for things every week: 25 landing pages, a discount only for new customers, a new country.
Done by hand, each one quietly breaks tracking: sales stop being credited to the right ad, the wrong people get the discount, the new country launches with broken pages.
You don't see it until the money is spent. Ovčar does the same requests so nothing breaks, and shows you both versions side by side, with real numbers.

## Rules
1. Say what happens to the money or the customer, not how the code works. "4 of 25 pages still show the old price" beats "price token unresolved".
2. One idea per sentence. Short sentences. No sentence over ~20 words on a screen.
3. Every button says what it does: verb + object ("Make 25 pages by hand", "Run the check"). No metaphors as button labels.
4. Every result says what it means in one line first ("8 sales would not be credited to any ad"), details after.
5. Before a button: one line on what you will see. After: one line on what it proves.
6. Numbers over adjectives. No "robust", "seamless", "powerful", "fence", "guarantee", "invariant".
7. Use the words e-commerce marketers use (Slovenian marketers mix in English terms; that is fine and normal): landing stran, oglas, kampanja, checkout, popust, koda, nakup, stranka, Meta, Klaviyo, e-mail, ROAS, piksel, UTM.
8. Technical detail (log lines, IDs, check names, event_id, raw payloads) is allowed only inside a closed "Podrobnosti" disclosure.
9. Slovenian: informal singular ("ti"), natural spoken register, no calques from English, no first-person past or conditional. Format "oznaka: število".
10. Never invent a claim the app does not show.

## Jargon map (developer word -> what to say)
- lander / landing -> landing stran
- funnel, stream, slot, slot version -> (hide) "katera landing stran je v oglasu"
- click token, click ID, ovc, fbclid -> "oznaka klika" only if needed; prefer "nakup ostane povezan z oglasom"
- attribution / pripis -> "kateremu oglasu se šteje nakup"
- audit / revizija -> "preverjanje" (pred objavo)
- by hand / na roke -> "Na roke" (keep)
- fenced / z ograjo -> "z Ovčarjem"
- outbox, idempotent, dedup, lease, CAPI event_id -> hide; say "en nakup se v Meti šteje enkrat"
- synthetic / seed data -> "izmišljeni podatki"
- trap / past -> "napaka" or "kje se izgubi nakup"
- Rentgen -> keep the name, explain: "Meta vs. tvoja trgovina: zakaj se številke ne ujemajo"
