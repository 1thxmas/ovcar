# A live ad's name never changes

Rule: the ad name is the creative key. Once an ad is live, its name is frozen; a change is a new ad.
Why: reports grouped by name split a renamed ad's history into two rows and mislead scaling decisions.
Enforced by: trap 7 (renamed_live_ad flag, healed vs as-reported) in src/traps/, and ad_name_history.
source: brief
