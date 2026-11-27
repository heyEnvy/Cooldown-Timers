declare module 'luaparse' {
  // Only the parts scripts/update-data.ts uses.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const luaparse: { parse(code: string, options?: Record<string, unknown>): { body: any[] } }
  export default luaparse
}
