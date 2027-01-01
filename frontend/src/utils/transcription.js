export const mergeTranscript = (current, transcript) => {
  const base = String(current || "").trimEnd()
  const next = String(transcript || "").trim()
  if (!next) return base
  return base ? `${base} ${next}` : next
}
