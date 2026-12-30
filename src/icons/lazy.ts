/** Functions that bring each icon by its name, for lazy() and dynamic(). names: the ones of each part, so that the browser asks only for the parts in use. */
export function lazyIcons<D, I>(names: readonly string[], load: readonly (() => Promise<{ default: Record<string, D> }>)[], make: (drawing: D) => I): Record<string, () => Promise<{ default: I }>> {
  const made = new Map<string, I>()
  return Object.fromEntries(
    names.flatMap((list, at) =>
      list.split(' ').map((name) => [
        name,
        async () => {
          const icon = made.get(name) ?? make((await load[at]!()).default[name]!)
          made.set(name, icon)
          return { default: icon }
        },
      ]),
    ),
  )
}
