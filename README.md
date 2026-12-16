## @starkow/argue

typed argument parser, usually for commands people type in chats (but you're not limited to it by any means)

### why?

- argv parsers are made for `process.argv`. this one is made for a string someone typed with their thumbs
- one object describes the command, the types come out of it. no more `as unknown as string[]`
- the same field works as `--city paris` and as just `paris`
- iphone turned your `--` into `—`? your `"` into `“`? the russian keyboard gave you `«»`? no problemo
- typos get a `did you mean --limit?`
- knows where every value came from in the input, so text formatting (e.g. telegram entities and friends) survives cutting flags out
- subcommands, `--no-x`, `-vvv`, `-abc`, `--`, all the usual stuff
- validation through any standard schema lib (zod, valibot, arktype) or a plain function
- help text from the same definition
- zero dependencies, no node apis inside
- cool stuff👍

> [!NOTE]
> esm-only. commonjs projects on node 22.12+ can just `require()` it

```sh
yarn add @starkow/argue
```

### usage

```ts
import { arg, defineArgs } from '@starkow/argue'

const search = defineArgs({
  query: arg.string().alias('q').rest(),
  sites: arg.string().list().alias('s'),
  safe: arg.bool().optional(),
  limit: arg.int().min(1).default(5).alias('l')
})

const { query, sites, safe, limit } = search.parse('cute cats -s "old reddit",imgur --safe —limit 3')
// query: 'cute cats', sites: ['old reddit', 'imgur'], safe: true, limit: 3
```

the types come straight from the definition:

```ts
{
  query: string | undefined
  sites: string[] | undefined
  safe: boolean | undefined
  limit: number
}
```

need the type somewhere else? `Infer<typeof search>`

#### fields

| builder | gives you | when missing |
|---|---|---|
| `arg.string()` | `string` | `undefined` |
| `arg.number()` | `number` | `undefined` |
| `arg.int()` | whole `number` | `undefined` |
| `arg.bool()` | `boolean`, takes no value | `false` |
| `arg.count()` | how many times it was given (`-vvv` is `3`) | `0` |
| `arg.enum(['png', 'webp'])` | `'png' \| 'webp'`, any case works | `undefined` |
| `arg.text()` | the rest of the input as it was typed | `undefined` |

and the things you can chain onto them:

- `.alias('l', 'max')` - more names. one letter means `-l`, longer means `--max`
- `.default(5)` - value when missing, drops the `| undefined`
- `.required()` - fail when missing, also drops the `| undefined`
- `.optional()` - the other way around: `arg.bool().optional()` is `true`, `false` (`--no-x`) or `undefined`
- `.list(',')` - array; splits on the delimiter **and** collects repeats, so `-s a -s b,c` is `['a', 'b', 'c']`
- `.positional()` - can also be given by position, see below
- `.rest()` - takes every word that's left
- `.min(1)`, `.max(10)` - numbers only
- `.check(value => ..., 'message')` - reject values you don't like
- `.pipe(schema)` - run the value through a standard schema or a function, the type follows
- `.describe('...')` - text for the help

flag names don't care about case, dashes or underscores: `maxResults` answers to `--max-results`, `--maxresults` and `--MAX_RESULTS`, so you don't have to list those as aliases

#### positionals

anything marked `.positional()` takes a word by its place, and still works as a flag:

```ts
const ban = defineArgs({
  user: arg.string().positional().required(),
  duration: arg.string().positional({ match: /^\d+[mhdw]$/ }),
  reason: arg.text(),
  silent: arg.bool().alias('s')
})

ban.parse('@spammer 7d posting crypto-scam links -s')
// user: '@spammer', duration: '7d', reason: 'posting crypto-scam links', silent: true

ban.parse('--user @spammer --duration 1h')
// user: '@spammer', duration: '1h', reason: undefined, silent: false
```

flags only count when a word **starts** with a dash and a letter, so hyphens inside words (`crypto-scam`) and negative numbers (`--offset -5`) come through untouched

`duration` uses `match`: some words are easier to recognize by their shape than by their place, so it takes the first word that fits, wherever it is. `@spammer being rude 1h` works just as well

`.rest()` takes whatever words are left, joined with spaces (or one item per word, if it's a `.list()`). positionals declared **after** the rest fill from the end, so `cp <sources...> <target>` works out of the box

words with nowhere to go are an error, not something silently dropped

#### text

`arg.text()` is for the free-form part: messages, prompts, code. it keeps the input exactly as typed (quotes, spaces, new lines) and only cuts the flags out:

```ts
const translate = defineArgs({
  to: arg.string().alias('t').default('en'),
  text: arg.text()
})

translate.parse('she said "hi"\n\n  and left -t de')
// text: 'she said "hi"\n\n  and left', to: 'de'
```

when a flag is cut out of the middle, the gap keeps one side's whitespace (the one with more line breaks), so `line one --x\nline two` still has its two lines

#### where flags can go

the second argument of `defineArgs` decides:

```ts
defineArgs(fields, { flags: 'anywhere' }) // default: any word that looks like a flag is one
defineArgs(fields, { flags: 'edges' })    // only at the start and the end of the input
defineArgs(fields, { flags: 'start' })    // only at the start, everything after the first word is text
```

`'edges'` is good for free text where the middle is the user's business, `'start'` is good for code

by default an unknown flag is an error. `unknown: 'text'` treats it as a normal word instead, so `explain git push --force` doesn't blow up:

```ts
defineArgs(fields, { flags: 'edges', unknown: 'text' })
```

and `--` ends flags: `.todo add -- --this stays text`. in `'edges'` and `'start'` it only counts where a flag could go, so a `--` in the middle of the text stays text

#### what people actually type

| typed | what you get |
|---|---|
| `—limit 3`, `–limit 3` | `--limit 3` (phones love replacing `--`) |
| `"new york"`, `'new york'`, `“new york”`, `„new york“`, `«new york»` | one value: `new york` |
| `--city="new york"`, `-s "a b",c` | quotes work after `=` and `,` too |
| `don't stop` | `don't stop`. an apostrophe inside a word isn't a quote |
| `"say \"hi\""`, `"C:\\"` | `say "hi"`, `C:\`. inside quotes a backslash escapes the closing quote and itself |
| `-asl 3` | `-a -s -l 3` when all three letters are known |
| `--no-safe` | `safe: false` |
| `--limit=3`, `--yes=no` | values glued with `=`; booleans take `true/false/yes/no/on/off/1/0` |
| `--limit 1_000` | `1000` |

#### errors

`parse` throws an `ArgsError` with a message that's ready to show to whoever typed the command:

```
unknown flag --limt, did you mean --limit?
--limit needs a whole number (got "abc")
--limit must be at least 1 (got "0")
--format must be one of png, webp (got "pgn"), did you mean png?
unexpected argument "cats", wrap values with spaces in quotes: -q "cute cats"
missing <user>
```

catch it once in your command handler and reply with `error.message`, done. want to word things yourself (or in another language)? everything is on the error:

- `code` - `unknown_flag`, `missing_value`, `invalid_value`, `missing_required`, `unexpected_argument`, `unknown_command`, `missing_command`
- `field` - which field it's about
- `label` - how it was written: `-l`, `--limit` or `<user>`
- `value` - what was typed
- `span` - `{ start, end }` in the input, handy for underlining the bad part
- `suggestion`, `choices` - when there are any

rather not use try/catch? `safeParse` gives you `{ ok: true, value }` or `{ ok: false, error }`

#### keeping the formatting

`parseFull` also tells you where each value came from. pass `offset` when you parse a slice of a bigger string (like a message without its `.command` prefix), and the spans point into the full string:

```ts
const text = '.tr -t de make *this* bold'
const offset = '.tr '.length

const { value, spans } = translate.parseFull(text.slice(offset), { offset })
// spans.text: [{ start: 10, end: 26 }]
```

`remapRanges` moves anything shaped like `{ offset, length }` from the original text into the parsed text. telegram entities are exactly that (and both count in utf-16, like js strings), so the bold above stays on `*this*` even though `-t de` got cut out:

```ts
import { remapRanges } from '@starkow/argue'

const entities = remapRanges(message.entities, spans.text ?? [])
```

ranges that cross a cut get trimmed, ranges fully inside a cut get dropped

#### subcommands

```ts
import { arg, defineArgs, defineCommands } from '@starkow/argue'

const todo = defineCommands({
  list: defineArgs({ all: arg.bool().alias('a') }).alias('ls').describe('show open tasks'),
  add: defineArgs({ task: arg.text().required() }).describe('add a task'),
  done: defineArgs({ id: arg.int().positional().required() }).describe('tick a task off')
}, { default: 'list' })

const command = todo.parse('done 3')

switch (command.name) {
  case 'done':
    command.value.id // number, typescript knows which command it is
    break
}
```

- `todo.parse('')` falls back to `list` because it's the `default`. without a default, an unknown command gets a `did you mean`
- commands can be written as flags too, so `--done=3` and `--ls` work (nice when you're migrating from flag-style commands)
- `defineCommands` inside `defineCommands` nests: `{ name: 'remote', value: { name: 'add', value: { ... } } }`

#### help

```ts
search.help({ name: '.search' })
```

```
usage: .search [query...] [flags]

  [query...], -q, --query <text>  what to look for
  -s, --sites <text,...>
  --[no-]safe
  -l, --limit <int>               default: 5
```

```ts
todo.help({ name: '.todo' })
```

```
usage: .todo [command]

  list, ls [flags]  show open tasks (default)
  add <task...>     add a task
  done <id>         tick a task off
```

`usage()` gives just the first line. for your own formatting (html for telegram, embeds for discord), `fields()` returns every field's flags, placeholder, default, description and so on

#### validation

```ts
import { z } from 'zod'

const image = defineArgs({
  color: arg.string().pipe(z.string().regex(/^#[\da-f]{6}$/i, 'needs a hex color')),
  size: arg.int().min(16).max(2048),
  tag: arg.string().check(tag => /^[\w-]+$/.test(tag), 'letters, digits and hyphens only'),
  when: arg.string().pipe(parseDate) // a function works too: return the value, throw to reject
})
```

steps run in the order you chain them, on every item of a list. schemas have to be sync

## reference

### `defineArgs(fields, options?)`

> describes one command. `options.flags` is `'anywhere' | 'edges' | 'start'`, `options.unknown` is `'error' | 'text'`

returns `Args` with:

- `parse(input, { offset? })` - the values, throws `ArgsError`
- `safeParse(input, { offset? })` - `{ ok: true, value } | { ok: false, error }`
- `parseFull(input, { offset? })` - `{ value, spans }`
- `help({ name? })`, `usage()`, `fields()`
- `alias(...names)`, `describe(text)` - for when it's used as a subcommand

### `defineCommands(commands, { default? })`

> picks a command by its first word, then parses the rest with it

same methods as `Args`. the value is `{ name, value }`

### `remapRanges(ranges, spans)`

> moves `{ offset, length }` ranges from the input into the text made of `spans`

### `tokenize(input)`

> the tokenizer on its own: `{ raw, value, start, end, quoted }[]`

### `ArgsError`

> what `parse` throws. see [errors](#errors)
