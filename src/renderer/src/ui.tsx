import { useState } from 'react'

export function Icon({ src, size, alt }: { src: string | null; size: number; alt: string }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) return <span className="icon placeholder" style={{ width: size, height: size }} aria-hidden />
  return <img className="icon" src={src} width={size} height={size} alt={alt} loading="lazy" onError={() => setFailed(true)} />
}

const svg = (path: string) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={path} />
  </svg>
)

export const MinimizeGlyph = () => svg('M3 7h8')
export const CloseGlyph = () => svg('M3.5 3.5l7 7M10.5 3.5l-7 7')
export const ChevronGlyph = ({ open }: { open: boolean }) => svg(open ? 'M3.5 5.5L7 9l3.5-3.5' : 'M5.5 3.5L9 7l-3.5 3.5')
