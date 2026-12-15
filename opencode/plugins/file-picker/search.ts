export interface FilePickerOption {
  title: string
  value: string
  description?: string
  category?: string
  footer?: string
}

export const MAX_EMPTY_RESULTS = 200
export const MAX_SEARCH_RESULTS = 150

const CAMEL_CASE_EXT_RE = /\.(kt|java)$/
const CAMEL_CASE_MASK_RE = /^[A-Za-z]+$/

export function splitPath(filePath: string): { filename: string; dir: string } {
  const isDir = filePath.endsWith("/")
  const trimmed = isDir ? filePath.slice(0, -1) : filePath
  const lastSlash = trimmed.lastIndexOf("/")
  if (lastSlash < 0) {
    return { filename: filePath, dir: "" }
  }
  return {
    filename: isDir ? `${trimmed.slice(lastSlash + 1)}/` : trimmed.slice(lastSlash + 1),
    dir: trimmed.slice(0, lastSlash),
  }
}

export function isKotlinOrJavaFile(filePath: string): boolean {
  return !filePath.endsWith("/") && CAMEL_CASE_EXT_RE.test(filePath)
}

export function isValidCamelCaseQuery(query: string): boolean {
  const trimmed = query.trim()
  return trimmed.length === 0 || CAMEL_CASE_MASK_RE.test(trimmed)
}

export function buildCamelCaseRegex(mask: string): RegExp | null {
  const trimmed = mask.trim()
  if (!CAMEL_CASE_MASK_RE.test(trimmed)) return null

  const upper = trimmed.toUpperCase()
  let pattern = "(^|/)"
  for (const initial of upper) {
    pattern += `${initial}[^/\\p{Lu}]*`
  }
  pattern += "(\\p{Lu}[^/]*)?\\.(kt|java)$"
  return new RegExp(pattern, "u")
}

export function compareByFilename(a: string, b: string): number {
  const aBase = splitPath(a).filename.toLowerCase()
  const bBase = splitPath(b).filename.toLowerCase()
  const baseCmp = aBase.localeCompare(bBase)
  if (baseCmp !== 0) return baseCmp
  const lowerPathCmp = a.toLowerCase().localeCompare(b.toLowerCase())
  if (lowerPathCmp !== 0) return lowerPathCmp
  return a.localeCompare(b)
}

function scorePath(filePath: string, tokens: string[], isAttached: boolean): number {
  const lower = filePath.toLowerCase()
  const trimmed = lower.endsWith("/") ? lower.slice(0, -1) : lower
  const lastSlash = trimmed.lastIndexOf("/")
  const base = lastSlash >= 0 ? lower.slice(lastSlash + 1) : lower
  let total = isAttached ? 50 : 0

  for (const token of tokens) {
    const baseIdx = base.indexOf(token)
    if (baseIdx === 0) {
      total += 120 - Math.min(base.length, 40)
      continue
    }
    if (baseIdx > 0) {
      total += 90 - Math.min(baseIdx, 30)
      continue
    }

    const pathIdx = lower.indexOf(token)
    if (pathIdx >= 0) {
      const atBoundary = pathIdx === 0 || lower[pathIdx - 1] === "/"
      total += atBoundary ? 70 : 50
      continue
    }

    // Subsequence fuzzy fallback
    let qi = 0
    let streak = 0
    let bestStreak = 0
    for (let i = 0; i < lower.length && qi < token.length; i++) {
      if (lower[i] === token[qi]) {
        qi++
        streak++
        if (streak > bestStreak) bestStreak = streak
      } else {
        streak = 0
      }
    }
    if (qi < token.length) return -1
    total += 10 + bestStreak * 4
  }

  return total - Math.min(filePath.length * 0.1, 20)
}

export function searchNormalFiles<T extends FilePickerOption>(
  query: string,
  options: readonly T[],
): readonly T[] {
  const trimmed = query.trim().toLowerCase()
  if (!trimmed) {
    return options.slice(0, MAX_EMPTY_RESULTS)
  }

  const dirsOnly = trimmed.endsWith("/")
  const effectiveQuery = dirsOnly ? trimmed.replace(/\/+$/, "").trim() : trimmed
  const candidates = dirsOnly ? options.filter((option) => option.value.endsWith("/")) : options

  if (!effectiveQuery) {
    return candidates.slice(0, MAX_EMPTY_RESULTS)
  }

  const tokens = effectiveQuery.split(/\s+/).filter(Boolean)
  const scored: Array<{ option: T; score: number }> = []

  for (const option of candidates) {
    const score = scorePath(option.value, tokens, option.category === "Attached")
    if (score >= 0) {
      scored.push({ option, score })
    }
  }

  scored.sort((a, b) => b.score - a.score || a.option.value.localeCompare(b.option.value))
  return scored.slice(0, MAX_SEARCH_RESULTS).map((entry) => entry.option)
}

export interface CamelCaseSearchResult<T extends FilePickerOption> {
  options: readonly T[]
  matchedFileCount: number
  defaultSelectedIndex: number
  invalidQuery: boolean
}

export function searchCamelCaseFiles<T extends FilePickerOption>(
  query: string,
  attachedOptions: readonly T[],
  otherOptions: readonly T[],
): CamelCaseSearchResult<T> {
  const trimmed = query.trim()

  if (!trimmed) {
    const codeFiles = otherOptions
      .filter((option) => isKotlinOrJavaFile(option.value))
      .sort((a, b) => compareByFilename(a.value, b.value))
    const remainingBudget = Math.max(0, MAX_EMPTY_RESULTS - attachedOptions.length)
    const visibleFiles = codeFiles.slice(0, remainingBudget)
    return {
      options: [...attachedOptions, ...visibleFiles],
      matchedFileCount: visibleFiles.length,
      defaultSelectedIndex: 0,
      invalidQuery: false,
    }
  }

  const regex = buildCamelCaseRegex(trimmed)
  if (!regex) {
    return {
      options: [...attachedOptions],
      matchedFileCount: 0,
      defaultSelectedIndex: 0,
      invalidQuery: true,
    }
  }

  const matchedFiles = otherOptions
    .filter((option) => isKotlinOrJavaFile(option.value) && regex.test(option.value))
    .sort((a, b) => compareByFilename(a.value, b.value))
    .slice(0, MAX_SEARCH_RESULTS)

  let defaultSelectedIndex = 0
  if (matchedFiles.length > 0) {
    defaultSelectedIndex = attachedOptions.length
  } else {
    const matchedAttachedIdx = attachedOptions.findIndex(
      (option) => isKotlinOrJavaFile(option.value) && regex.test(option.value),
    )
    if (matchedAttachedIdx >= 0) {
      defaultSelectedIndex = matchedAttachedIdx
    }
  }

  return {
    options: [...attachedOptions, ...matchedFiles],
    matchedFileCount: matchedFiles.length,
    defaultSelectedIndex,
    invalidQuery: false,
  }
}
