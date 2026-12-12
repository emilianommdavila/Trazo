import type { Diagram, Link } from './model'

export function Tips({ prefix }: { prefix: string }) {
  return (
    <defs>
      {['arrow', 'open', 'triangle', 'diamond', 'solidDiamond'].map((k) => (
        <marker
          key={k}
          id={prefix + k}
          markerUnits="userSpaceOnUse"
          markerWidth="20"
          markerHeight="16"
          refX="18"
          refY="8"
          orient="auto-start-reverse"
        >
          <path
            d={
              k.includes('iamond') ? 'M1 8L9 2L18 8L9 14Z' : 'M5 2L18 8L5 14' + (k === 'open' ? '' : 'Z')
            }
            stroke="#78859a"
            strokeWidth="1.4"
            fill={k === 'open' ? 'none' : k === 'diamond' || k === 'triangle' ? 'white' : '#78859a'}
          />
        </marker>
      ))}
    </defs>
  )
}

// Only reroute coincident handles. Explicitly drawn routes keep their endpoints.
export function routes<T extends Link>(links: T[], places: Diagram['places']): T[] {
  const used = new Set<string>()
  const points = new Map(places.map((n) => [n.id, n]))
  return links.map((l) => {
    const a = points.get(l.source)!,
      b = points.get(l.target)!
    const sides = Math.abs(b.x - a.x) > Math.abs(b.y - a.y) ? ['t', 'b', 'l', 'r'] : ['l', 'r', 't', 'b']
    for (const [sourceHandle, targetHandle] of [
      [l.sourceHandle, l.targetHandle],
      ...sides.map((s) => [s, s]),
    ]) {
      const key = [l.source + ':' + sourceHandle, l.target + ':' + targetHandle].sort().join('|')
      if (used.has(key)) continue
      used.add(key)
      return { ...l, sourceHandle, targetHandle }
    }
    return l
  })
}
