import { arg, type ArgsErrorCode, defineArgs, defineCommands, type Infer, type StandardSchemaV1 } from '../src/index.js'

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false

const expect = <T extends true>(): T | undefined => undefined

const hexColor = {} as StandardSchemaV1<string, `#${string}`>

const search = defineArgs({
  query: arg.string().alias('q').rest(),
  sites: arg.string().list(),
  safe: arg.bool().optional(),
  sort: arg.bool(),
  verbose: arg.count(),
  limit: arg.int().min(1).default(5),
  key: arg.string().required(),
  format: arg.enum(['png', 'webp']).default('png'),
  kinds: arg.enum(['image', 'video']).list(),
  color: arg.string().pipe(hexColor),
  size: arg.string().pipe(Number).default(1),
  body: arg.text()
})

expect<Equal<Infer<typeof search>, {
  query: string | undefined
  sites: string[] | undefined
  safe: boolean | undefined
  sort: boolean
  verbose: number
  limit: number
  key: string
  format: 'png' | 'webp'
  kinds: Array<'image' | 'video'> | undefined
  color: `#${string}` | undefined
  size: number
  body: string | undefined
}>>()

expect<Equal<ReturnType<typeof search.parse>, Infer<typeof search>>>()

const result = search.safeParse('')

if (result.ok) {
  expect<Equal<typeof result.value.limit, number>>()
} else {
  expect<Equal<typeof result.error.code, ArgsErrorCode>>()
}

const todo = defineCommands({
  list: defineArgs({}),
  add: defineArgs({ key: arg.string().positional().required(), body: arg.text() })
}, { default: 'list' })

const parsed = todo.parse('')

if (parsed.name === 'add') {
  expect<Equal<typeof parsed.value, { key: string, body: string | undefined }>>()
} else {
  expect<Equal<typeof parsed.value, {}>>()
}

const nested = defineCommands({
  remote: defineCommands({ rm: defineArgs({ name: arg.string().positional() }) })
}).parse('remote rm origin')

if (nested.name === 'remote') {
  expect<Equal<typeof nested.value, { readonly name: 'rm', readonly value: { name: string | undefined } }>>()
}

// @ts-expect-error min only exists on numbers
arg.string().min(1)

// @ts-expect-error the default has to be one of the choices
arg.enum(['png', 'webp']).default('gif')

// @ts-expect-error a list default has to be a list
arg.string().list().default('a')

// @ts-expect-error the default command has to exist
defineCommands({ list: defineArgs({}) }, { default: 'nope' })
