// Word lists onbrand uses to read a voice. Plain data, no logic beyond small builders.

// ~600 of the most frequent English words. Anything outside this list that a
// brand repeats is a candidate signature word. Lowercase.
export const COMMON = new Set(`
a able about above across act action actually add after again against age ago agree ahead air all allow almost alone along already also although always am among amount an and another answer any anyone anything appear apply are area around art as ask at available away back bad base be became because become been before began begin behind being believe best better between big bit black body book both bring build business but buy by call came can care carry case cause center certain change check child children city class clear close come company complete could country couple course create current cut data day days deal decide deep design detail did different do does doing done door down during each early easy eat else end enough even ever every everyone everything example expect experience eye face fact family far fast feel few field find fine first five follow food for form found four free friend from front full fun future game gave get give given go goes going good got great group grow had half hand happen hard has have he head hear help her here high him his hold home hope hour house how however idea if important in include including inside instead into is issue it its job just keep kind knew know large last late later lead learn least leave left less let life light like line list little live local long look lose lot love low made main make making man many market matter may me mean meet member might mind minute miss moment money month more most move much must my name need never new next nice night no none nor not nothing now number of off offer often old on once one only open or order other our out over own page part past pay people per perhaps person place plan play point possible power present price problem process product program provide public put question quite rather reach read ready real really reason receive record remember rest result return right room run said same save saw say school second see seem seen sell send sense service set several share she short should show side simple since single six small so social some someone something sometimes soon sort space speak special stand start state stay step still stop story student study such support sure system take talk team tell ten than thank that the their them then there these they thing things think this those though thought three through time to today together too took top toward towards tried true try turn two type under understand until up upon us use used using value very view want was watch water way we week well went were what when where whether which while white who whole why will with within without word work world would write year years yes yet you young your yours
able across actually against already although anything around become behind below beside besides beyond can't couldn't didn't doesn't don't hasn't haven't isn't it's i'm i've i'll i'd let's that's there's they're we're we've we'll won't wouldn't you're you've you'll what's who's here's
also another anyone around away back because before being better between both came come could did each even ever every first from good great have here just know like look made make many more most much must never only other over really right said same should since some still such take than that them then there these they this those three through time under very want well were what when where which while will with would year your
`.trim().split(/\s+/));

// Function words. Used to keep signature phrases meaningful.
export const STOP = new Set(`
a an the and or but nor so yet for of to in on at by with from into onto over under about as than then that this these those it its is are was were be been being am do does did done have has had having i me my mine we us our ours you your yours he him his she her hers they them their theirs what which who whom whose when where why how all any both each few more most other some such no not only own same too very can will just should now there here if because while until up down out off again further once also s t don’t don't
`.trim().split(/\s+/));

// Built-in marketing and AI-writing cliches. Flagged unless the kit allows them.
export const CLICHES = [
  'unlock', 'unlocks', 'unlocking', 'unleash', 'unleashes', 'unleashing', 'elevate', 'elevates', 'elevating',
  'seamless', 'seamlessly', 'cutting-edge', 'game-changer', 'game-changing', 'gamechanger', 'revolutionize',
  'revolutionise', 'revolutionizing', 'revolutionising', 'synergy', 'synergies', 'synergize', 'synergise', 'leverage', 'leverages', 'leveraged', 'leveraging',
  'streamline', 'streamlined', 'turnkey', 'best-of-breed', 'thought leader', 'thought leadership', 'unlocked', 'harnessed',
  'world-class', 'best-in-class', 'next-level', 'empower', 'empowers', 'empowering', 'transformative',
  'supercharge', 'supercharged', 'skyrocket', 'harness', 'harnessing', 'delve', 'delves', 'robust', 'holistic',
  'innovative', 'state-of-the-art', 'unparalleled', 'paradigm', 'disruptive', 'one-stop shop', 'look no further',
  "in today's fast-paced world", "in today's digital landscape", "in today's digital age", 'ever-evolving',
  'ever-changing landscape', 'take it to the next level', 'a testament to', 'embark on a journey',
  'navigate the complexities', 'rest assured', "we've got you covered", 'dive into', 'dive deep', 'deep dive',
  'tapestry', 'meticulously', 'boasts', 'nestled', 'vibrant', 'bustling', 'realm', 'plethora', 'myriad',
  'unlock the power', 'whether you are a', "whether you're a", 'elevate your', 'unlock your',
];

// UK and US spellings. "both" means either form tells you the variant.
// "uk" means only the UK form is a giveaway (the US form is also normal UK English).
function our(stems) {
  const out = [];
  const suffixes = ['', 's', 'ed', 'ing', 'ful', 'fully', 'ite', 'ites', 'able', 'less', 'al', 'ist', 'ists'];
  for (const s of stems) for (const x of suffixes) out.push({ uk: `${s}our${x}`, us: `${s}or${x}`, dir: 'both' });
  return out;
}
function ise(stems) {
  const out = [];
  const suffixes = ['e', 'es', 'ed', 'ing', 'er', 'ers', 'ation', 'ations', 'able'];
  for (const s of stems) for (const x of suffixes) out.push({ uk: `${s}is${x}`, us: `${s}iz${x}`, dir: 'both', fam: 'ize' });
  return out;
}
function re(stems) {
  const out = [];
  for (const s of stems) {
    out.push({ uk: `${s}re`, us: `${s}er`, dir: 'both' });
    out.push({ uk: `${s}res`, us: `${s}ers`, dir: 'both' });
  }
  return out;
}

export const SPELLING = [
  ...our(['col', 'fav', 'flav', 'hon', 'hum', 'lab', 'neighb', 'behavi', 'harb', 'rum', 'sav', 'vap', 'endeav', 'arm', 'parl']),
  ...ise(['organ', 'recogn', 'real', 'special', 'optim', 'custom', 'personal', 'maxim', 'minim', 'priorit',
    'summar', 'util', 'emphas', 'categor', 'final', 'standard', 'visual', 'memor', 'apolog', 'author', 'civil',
    'critic', 'digit', 'energ', 'familiar', 'global', 'harmon', 'ideal', 'legal', 'local', 'mobil', 'modern',
    'monet', 'normal', 'popular', 'revolution', 'social', 'symbol', 'synchron', 'theor', 'capital', 'character',
    'central', 'commercial', 'contextual', 'conceptual', 'individual', 'stabil', 'sanit', 'jeopard']),
  ...['analy', 'paraly', 'cataly'].flatMap((s) => ['e', 'es', 'ed', 'ing', 'er', 'ers'].map((x) => ({ uk: `${s}s${x}`, us: `${s}z${x}`, dir: 'both' }))),
  ...re(['cent', 'theat', 'fib', 'lit', 'calib', 'somb', 'spect', 'lust', 'sab']),
  { uk: 'centred', us: 'centered', dir: 'both' },
  { uk: 'travelled', us: 'traveled', dir: 'both' }, { uk: 'travelling', us: 'traveling', dir: 'both' },
  { uk: 'traveller', us: 'traveler', dir: 'both' }, { uk: 'travellers', us: 'travelers', dir: 'both' },
  { uk: 'cancelled', us: 'canceled', dir: 'both' }, { uk: 'cancelling', us: 'canceling', dir: 'both' },
  { uk: 'modelled', us: 'modeled', dir: 'both' }, { uk: 'modelling', us: 'modeling', dir: 'both' },
  { uk: 'labelled', us: 'labeled', dir: 'both' }, { uk: 'labelling', us: 'labeling', dir: 'both' },
  { uk: 'fuelled', us: 'fueled', dir: 'both' }, { uk: 'fuelling', us: 'fueling', dir: 'both' },
  { uk: 'counselling', us: 'counseling', dir: 'both' }, { uk: 'counsellor', us: 'counselor', dir: 'both' },
  { uk: 'jewellery', us: 'jewelry', dir: 'both' }, { uk: 'enrolment', us: 'enrollment', dir: 'both' },
  { uk: 'enrolments', us: 'enrollments', dir: 'both' }, { uk: 'fulfil', us: 'fulfill', dir: 'both' },
  { uk: 'fulfilment', us: 'fulfillment', dir: 'both' }, { uk: 'skilful', us: 'skillful', dir: 'both' },
  { uk: 'instalment', us: 'installment', dir: 'both' }, { uk: 'catalogue', us: 'catalog', dir: 'both' },
  { uk: 'catalogues', us: 'catalogs', dir: 'both' }, { uk: 'analogue', us: 'analog', dir: 'both' },
  { uk: 'defence', us: 'defense', dir: 'both' }, { uk: 'offence', us: 'offense', dir: 'both' },
  { uk: 'grey', us: 'gray', dir: 'both' }, { uk: 'manoeuvre', us: 'maneuver', dir: 'both' },
  { uk: 'aluminium', us: 'aluminum', dir: 'both' }, { uk: 'aeroplane', us: 'airplane', dir: 'both' },
  { uk: 'cheque', us: 'check', dir: 'uk' }, { uk: 'licence', us: 'license', dir: 'uk' },
  { uk: 'programme', us: 'program', dir: 'uk' }, { uk: 'programmes', us: 'programs', dir: 'uk' },
  { uk: 'practise', us: 'practice', dir: 'uk' }, { uk: 'practised', us: 'practiced', dir: 'uk' },
  { uk: 'enrol', us: 'enroll', dir: 'both' }, { uk: 'enrols', us: 'enrolls', dir: 'both' },
  { uk: 'ageing', us: 'aging', dir: 'uk' }, { uk: 'learnt', us: 'learned', dir: 'uk' },
  { uk: 'whilst', us: 'while', dir: 'uk' }, { uk: 'amongst', us: 'among', dir: 'uk' },
  { uk: 'mum', us: 'mom', dir: 'both' }, { uk: 'mums', us: 'moms', dir: 'both' },
];

export const SPELLING_UK = new Map(SPELLING.map((p) => [p.uk, p]));
export const SPELLING_US = new Map(SPELLING.filter((p) => p.dir === 'both').map((p) => [p.us, p]));

export const HEDGES = new Set([
  'might', 'perhaps', 'possibly', 'probably', 'somewhat', 'fairly', 'arguably', 'generally', 'typically',
  'usually', 'seemingly', 'apparently', 'presumably', 'relatively', 'potentially', 'kind of', 'sort of',
]);

// Words ending in -ly that are not adverbs (or are adverbs nobody would call filler).
export const NOT_ADVERB = new Set([
  'only', 'family', 'early', 'daily', 'weekly', 'monthly', 'yearly', 'hourly', 'nightly', 'quarterly', 'friendly',
  'lovely', 'likely', 'unlikely', 'costly', 'timely', 'lonely', 'silly', 'ugly', 'elderly', 'deadly', 'lively',
  'holy', 'reply', 'apply', 'supply', 'july', 'italy', 'belly', 'jelly', 'rally', 'ally', 'fly', 'butterfly',
  'assembly', 'anomaly', 'curly', 'chilly', 'bully', 'lily', 'emily', 'sally', 'billy', 'molly', 'kelly', 'imply',
  'comply', 'multiply', 'rely', 'orderly', 'homely', 'manly', 'womanly', 'scholarly', 'worldly', 'heavenly',
  'cuddly', 'wobbly', 'bubbly', 'sparkly', 'hilly', 'oily', 'smelly', 'jolly', 'gully', 'rely', 'italy', 'monopoly',
  'ply', 'philly', 'holly', 'dolly', 'supply', 'italy', 'gully',
]);

export const PRONOUN_CONTRACTIONS = /\b(?:i|you|we|they|he|she|it|that|what|there|here|who|let|where|how)['’](?:s|re|ve|ll|d|m)\b|\b\w+n['’]t\b|\b(?:i)['’]m\b/gi;

export const IRREGULAR_PARTICIPLES = new Set([
  'built', 'made', 'done', 'given', 'taken', 'seen', 'known', 'shown', 'written', 'driven', 'chosen', 'held',
  'kept', 'left', 'paid', 'sent', 'sold', 'told', 'found', 'brought', 'bought', 'taught', 'thought', 'caught',
  'won', 'lost', 'run', 'set', 'put', 'cut', 'hit', 'led', 'met', 'read', 'spent', 'grown', 'drawn', 'worn',
  'torn', 'born', 'broken', 'spoken', 'stolen', 'frozen', 'hidden', 'forgotten', 'beaten', 'eaten', 'fallen',
]);

export const NOT_PASSIVE = new Set([
  'interested', 'excited', 'based', 'located', 'tired', 'bored', 'scared', 'worried', 'pleased', 'thrilled',
  'delighted', 'committed', 'dedicated', 'obsessed', 'used', 'supposed', 'married', 'qualified', 'certified',
  'experienced', 'involved', 'prepared', 'determined', 'convinced', 'satisfied', 'surprised', 'amazed',
  'inspired', 'motivated', 'focused', 'stuck', 'done', 'finished', 'gone', 'ready', 'red', 'need', 'feed', 'seed',
  'bed', 'shed', 'speed', 'indeed', 'proud', 'closed', 'open', 'opened', 'connected', 'related', 'designed',
]);

export const IMPERATIVES = new Set(`
add ask bake book bring browse build buy call catch check choose claim come compare contact create discover do don't download drop enjoy enrol enroll explore fill find follow get give go grab head join keep learn let make meet move open order pick plan play pop pour read register reserve save say see send share shop sign skip start stop swap take talk taste tell treat try turn upgrade use visit wake walk watch write
`.trim().split(/\s+/));

export const SMALL_WORDS = new Set(['a', 'an', 'the', 'and', 'or', 'nor', 'but', 'of', 'to', 'in', 'on', 'for', 'at', 'by', 'with', 'as', 'vs', 'via', 'from', 'into', 'per', 'up', 'is']);

export const LIST_OPENERS = new Set([
  'however', 'yes', 'no', 'so', 'well', 'also', 'now', 'then', 'today', 'plus', 'first', 'still', 'sure', 'okay',
  'ok', 'instead', 'meanwhile', 'honestly', 'again', 'but', 'and', 'or', 'oh', 'look', 'listen', 'here', 'there',
  'besides', 'otherwise', 'finally', 'next', 'later', 'sometimes', 'often', 'usually',
]);

export const NUMBER_WORDS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

// The right spelling for a word under a variant, or null when it is already fine.
// "uk-ize" is Oxford spelling: British (colour, centre) but with -ize (organize).
export function respell(word, variant) {
  const w = word.toLowerCase();
  const us = SPELLING_US.get(w);
  const uk = SPELLING_UK.get(w);
  if (variant === 'uk') return us ? us.uk : null;
  if (variant === 'us') return uk ? uk.us : null;
  if (variant === 'uk-ize') {
    if (us && us.fam !== 'ize') return us.uk;
    if (uk && uk.fam === 'ize') return uk.us;
  }
  return null;
}
