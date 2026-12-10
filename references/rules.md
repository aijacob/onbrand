# onbrand rules

Every check `onbrand check` runs, what it measures and how to fix it. Scoring starts at 100: high costs 8, medium 4, low 2, info 0.

Findings carry the line number of the first place the problem appears, so `--format github` (and the GitHub Action) can annotate the exact line in a pull request. In `.docx` and `.pptx` files, lines count paragraphs.

## How metric drift works

`onbrand learn` measures each metric on the whole sample (the **target**) and on ~180-word chunks of it (the **spread**, how much the brand naturally varies). A draft passes a metric when it lands within `target ± tolerance × spread`. Tolerance defaults to 1.5 and lives in the kit.

Severity grows with distance: just outside the range is low, well outside is medium, far outside is high. Only core metrics (sentence length, reading grade, contractions, "you" focus, exclamations, emoji) can reach high.

Metrics need material. Word-rate metrics need about 60 words, sentence metrics 4 sentences, paragraph length 3 paragraphs. Shorter drafts get `OB-X01` and only the word and style rules.

## Rhythm

| Rule | Metric | Measures | Fix when too high / too low |
|---|---|---|---|
| OB-M01 | Sentence length | Mean words per sentence | Split sentences / join some |
| OB-M02 | Sentence rhythm | Spread of sentence lengths. Low means every line is the same length, a common tell of generated copy | Even out / mix short and long |
| OB-M03 | Paragraph length | Mean sentences per paragraph (paragraphs of 6+ words) | Break up / group lines |
| OB-M04 | Reading grade | Flesch-Kincaid grade level | Plainer words, shorter sentences / more precision |
| OB-M05 | Long words | % of words with 3+ syllables | Swap for plain words / use the precise term |

## Tone

| Rule | Metric | Measures | Fix |
|---|---|---|---|
| OB-M06 | Contractions | Pronoun and "n't" contractions per 100 words (possessives don't count) | Write out in full / contract |
| OB-M07 | "You" focus | you, your, yours per 100 words | Talk about the work / talk to the reader |
| OB-M08 | "We" voice | we, our, us per 100 words | Reader first / speak as the team |
| OB-M09 | First person singular | I, me, my per 100 words | Team voice / founder voice |
| OB-M10 | Exclamations | Sentences with "!" per 100 sentences. Skipped when `exclamations: avoid` (OB-C05 covers it) | Calm down / lift it |
| OB-M11 | Questions | Questions per 100 sentences | Say it / ask the reader |
| OB-M12 | Direct calls | % of sentences opening with a verb ("Book", "Try") | Explain / direct |
| OB-M13 | -ly adverbs | per 100 words, excluding adjectives like "friendly" and "daily" | Stronger verbs |
| OB-M14 | Hedging | might, perhaps, possibly, fairly, kind of… per 100 words | Be sure / qualify |
| OB-M15 | Passive voice | % of sentences with a be-verb + past participle | Say who does what |
| OB-M16 | Emoji | per 100 words. Skipped when `emoji: avoid` (OB-C06 covers it) | Fewer / more |

## House style

Conventions are only learned when the samples are consistent (usually 75 to 80% one way, with a minimum amount of evidence). Force one with `conventionsOverride` in the kit.

| Rule | Severity | Checks | Fix |
|---|---|---|---|
| OB-C01 | medium | UK vs US spelling (colour/color, organise/organize, centre/center, travelled/traveled, programme, licence and about 700 word forms). Also Oxford spelling (`uk-ize`): British, but with -ize. Fixable | `onbrand fix` |
| OB-C02 | low | Oxford comma in lists ("a, b, and c" vs "a, b and c") | Add or drop the comma |
| OB-C03 | low | Heading case (Title Case vs Sentence case), headings of 3+ words | Recase |
| OB-C04 | low | Em dashes, spaced en dashes and double hyphens when the brand doesn't use them | Comma, colon or full stop |
| OB-C05 | medium | Any "!" when the brand never uses them | Let the words carry it |
| OB-C06 | medium | Any emoji when the brand never uses them | Remove |
| OB-C07 | low | Small numbers 2 to 9 as digits vs words | Match the house style |

## Words

| Rule | Severity | Checks | Fix |
|---|---|---|---|
| OB-L01 | high | Brand terms in the wrong case or spacing: "Edtech", "ed-tech" and "Ed Tech" for `EdTech`; "roastery club" for `Roastery Club`. Fixable | `onbrand fix` |
| OB-L02 | medium | Words on the kit's `avoid` list | Rewrite the line |
| OB-L03 | low | A word the kit's `prefer` map replaces ("subscribers" when the brand says "members"). Fixable | `onbrand fix` |
| OB-L04 | medium | 70+ stock marketing and AI phrases: unlock, elevate, seamless, cutting-edge, game-changer, world-class, "in today's fast-paced world", "embark on a journey"… Words the brand itself uses (signature words) or lists in `allow` are skipped. Turn off with `"cliches": false` | Say the specific thing |
| OB-L05 | info | A draft of 150+ words that uses none of the brand's signature words | Use the brand's own vocabulary where it fits |

## Scope

| Rule | Severity | Meaning |
|---|---|---|
| OB-X01 | info | Draft too short for rhythm and tone metrics. Only word and style rules ran |
| OB-X02 | medium, high when 25%+ over | With `--channel`: the draft is over the channel's `maxChars` or `maxWords`. Channels named after a platform get its hard limit automatically: X/Twitter 280, SMS 160, Bluesky 300, Threads 500, Instagram 2,200, LinkedIn 3,000, TikTok 4,000, Google Ads headline 30 and description 90 characters |

## Channels

`check --channel instagram` applies that channel's profile from the kit on top of the base voice. A channel can be a plain string (guidance for writers) or an object:

```json
"channels": {
  "Instagram": { "guide": "One idea per post.", "conventions": { "emoji": "allow" }, "maxChars": 600 },
  "Email": { "guide": "Chattier, signed by a person.", "metrics": { "sentenceLength": { "mean": 12, "sd": 4 } } }
}
```

## Skipping copy on purpose

Quoted reviews, legal lines and partner copy shouldn't be held to your voice. In Markdown or HTML:

```html
<!-- onbrand-off -->
> "Best coffee ever!!!" A happy customer
<!-- onbrand-on -->

<!-- onbrand-ignore OB-C05, OB-L04 -->   skips those rules for the whole file
```

`onbrand fix` leaves `onbrand-off` regions untouched too. On the command line, `--ignore OB-C07,OB-M03` does the same for every file.
