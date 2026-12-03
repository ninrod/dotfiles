import { For, Show, createEffect, createMemo } from "solid-js"
import { Plugin, type DialogSelectOption, type DialogSize } from "@opencode/plugin/tui"
import { FilePickerRpc } from "./rpc"

const MAX_EMPTY_RESULTS = 200
const MAX_SEARCH_RESULTS = 150

function splitPath(filePath: string): { filename: string; dir: string } {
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

function compressDirPath(dir: string, maxLen: number): string {
  if (!dir) return "."
  if (dir.length <= maxLen) return dir
  if (maxLen <= 6) return dir.slice(0, Math.max(1, maxLen - 3)) + "..."

  const lastSlash = dir.lastIndexOf("/")
  if (lastSlash > 0) {
    const tail = dir.slice(lastSlash) // includes leading "/"
    const maxTail = Math.floor(maxLen * 0.45)
    const keptTail = tail.length <= maxTail ? tail : `/${tail.slice(tail.length - (maxTail - 1))}`
    const prefixBudget = maxLen - keptTail.length - 3
    if (prefixBudget >= 4) {
      const prefix = dir.slice(0, prefixBudget).replace(/\/+$/, "")
      return `${prefix}...${keptTail}`
    }
  }

  const headLen = Math.ceil((maxLen - 3) / 2)
  const tailLen = maxLen - 3 - headLen
  return `${dir.slice(0, headLen)}...${dir.slice(dir.length - tailLen)}`
}

function getDialogLayout(termWidth: number): {
  size: DialogSize
  rowBudget: number
  filenameCol: number
} {
  if (termWidth >= 124) {
    return { size: "xlarge", rowBudget: 106, filenameCol: 26 }
  }
  if (termWidth >= 94) {
    return { size: "large", rowBudget: 78, filenameCol: 22 }
  }
  return { size: "medium", rowBudget: 50, filenameCol: 18 }
}

function formatFileOption(
  filePath: string,
  layout: { rowBudget: number; filenameCol: number },
  extra: { category?: string; footer?: string },
): DialogSelectOption<string> {
  const { filename, dir } = splitPath(filePath)
  const title =
    filename.length < layout.filenameCol ? filename.padEnd(layout.filenameCol) : filename
  const footerReserve = extra.footer ? extra.footer.length + 3 : 0
  const dirMaxLen = Math.max(14, layout.rowBudget - title.length - footerReserve - 2)
  const description = compressDirPath(dir, dirMaxLen)

  return {
    title,
    value: filePath,
    description,
    category: extra.category,
    footer: extra.footer,
  }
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

function searchFiles(
  query: string,
  options: readonly DialogSelectOption<string>[],
): readonly DialogSelectOption<string>[] {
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
  const scored: Array<{ option: DialogSelectOption<string>; score: number }> = []

  for (const option of candidates) {
    const score = scorePath(option.value, tokens, option.category === "Attached")
    if (score >= 0) {
      scored.push({ option, score })
    }
  }

  scored.sort((a, b) => b.score - a.score || a.option.value.localeCompare(b.option.value))
  return scored.slice(0, MAX_SEARCH_RESULTS).map((entry) => entry.option)
}

export default Plugin.define({
  id: "file_picker",
  setup(context) {
    const [state, setState] = context.storage.memory("staged", {
      initial: { byScope: {} as Record<string, string[]> },
    })

    const rpc = context.client.rpc(FilePickerRpc)

    const scopeKey = (directory: string, scope: string) => `${directory}::${scope}`

    const getScopeFiles = (directory: string, scope: string): string[] =>
      state.byScope[scopeKey(directory, scope)] ?? []

    const setScopeFiles = (directory: string, scope: string, files: string[]) => {
      const key = scopeKey(directory, scope)
      setState((draft) => {
        if (files.length === 0) {
          delete draft.byScope[key]
        } else {
          draft.byScope[key] = [...files]
        }
      })
    }

    const getTargetForSession = (sessionID?: string) => {
      if (sessionID) {
        const session = context.data.session.get(sessionID)
        const location = session?.location ?? context.location ?? context.data.location.default()
        return { scope: sessionID, location }
      }
      const location = context.location ?? context.data.location.default()
      return { scope: "home", location }
    }

    const getActiveTarget = () => {
      const route = context.ui.router.current()
      return getTargetForSession(route.type === "session" ? route.sessionID : undefined)
    }

    const syncScope = async (scope: string, location: { directory: string }) => {
      try {
        const res = await rpc.getStaged({ scope }, { location })
        setScopeFiles(location.directory, scope, res.files)
      } catch {
        // Ignore transient RPC errors during startup/reload
      }
    }

    const unsubChanged = rpc.events.on("changed", (event) => {
      const dir = event.location?.directory
      if (!dir) return
      setScopeFiles(dir, event.data.scope, event.data.files)
    })

    let opening = false

    const openFilePicker = async () => {
      if (opening) return
      opening = true
      try {
        const { scope, location } = getActiveTarget()
        const [listed, stagedRes] = await Promise.all([
          rpc.listFiles({}, { location }),
          rpc.getStaged({ scope }, { location }),
        ])

        const staged = stagedRes.files
        setScopeFiles(location.directory, scope, staged)

        if (listed.files.length === 0) {
          context.ui.toast.show({
            message: "No files found in repository",
            variant: "info",
            duration: 2500,
          })
          return
        }

        const termWidth = context.renderer.width || process.stdout.columns || 100
        const layout = getDialogLayout(termWidth)

        const stagedSet = new Set(staged)
        const attachedOptions: DialogSelectOption<string>[] = staged.map((file) =>
          formatFileOption(file, layout, {
            category: "Attached",
            footer: "attached",
          }),
        )
        const unattached = listed.files
          .filter((file) => !stagedSet.has(file))
          .sort((a, b) => {
            const aHidden = a.startsWith(".") ? 1 : 0
            const bHidden = b.startsWith(".") ? 1 : 0
            if (aHidden !== bHidden) return aHidden - bHidden
            return a.localeCompare(b)
          })
        const otherOptions: DialogSelectOption<string>[] = unattached.map((file) =>
          formatFileOption(file, layout, {
            category: staged.length > 0 ? "Files" : undefined,
          }),
        )

        const options = [...attachedOptions, ...otherOptions]

        const actions =
          staged.length > 0
            ? [
                {
                  bind: "ctrl+d",
                  title: "Clear attached",
                  side: "right" as const,
                  selection: "none" as const,
                  onTrigger: () => {
                    void rpc
                      .clearFiles({ scope }, { location })
                      .then(() => {
                        setScopeFiles(location.directory, scope, [])
                        context.ui.dialog.clear()
                        context.ui.toast.show({
                          message: "Cleared attached files",
                          variant: "info",
                          duration: 2000,
                        })
                      })
                      .catch(() => {})
                  },
                },
              ]
            : undefined

        const selectionPromise = context.ui.dialog.select<string>({
          title: "Attach file or directory",
          placeholder: "Search files and directories in repository...",
          options,
          search: searchFiles,
          actions,
        })
        context.ui.dialog.set({ size: layout.size })
        const selected = await selectionPromise

        if (!selected) return

        if (stagedSet.has(selected)) {
          const res = await rpc.removeFile({ scope, path: selected }, { location })
          setScopeFiles(location.directory, scope, res.files)
          context.ui.toast.show({
            message: `Removed ${selected}`,
            variant: "info",
            duration: 2000,
          })
          return
        }

        const res = await rpc.addFile({ scope, path: selected }, { location })
        setScopeFiles(location.directory, scope, res.files)
      } catch (error) {
        context.ui.toast.show({
          title: "File picker error",
          message: error instanceof Error ? error.message : String(error),
          variant: "error",
        })
      } finally {
        opening = false
      }
    }

    context.keymap.layer(() => ({
      mode: "base",
      priority: 20,
      commands: [
        {
          id: "file_picker.open",
          title: "Attach file or directory",
          description: "Select a repository file or directory to attach to the next prompt",
          group: "Prompt",
          bind: "<leader>f",
          palette: true,
          slash: { name: "files" },
          run: () => openFilePicker(),
        },
        {
          id: "file_picker.clear",
          title: "Clear attached files",
          description: "Remove all files staged for the next prompt",
          group: "Prompt",
          palette: true,
          enabled: () => {
            const { scope, location } = getActiveTarget()
            return getScopeFiles(location.directory, scope).length > 0
          },
          run: async () => {
            const { scope, location } = getActiveTarget()
            await rpc.clearFiles({ scope }, { location })
            setScopeFiles(location.directory, scope, [])
            context.ui.toast.show({
              message: "Cleared attached files",
              variant: "info",
              duration: 2000,
            })
          },
        },
      ],
      bindings: ["file_picker.open", "file_picker.clear"],
    }))

    const unsubComposerTop = context.ui.slot({
      append: "session.composer.top",
      render: (input) => {
        const target = createMemo(() => getTargetForSession(input.sessionID))
        createEffect(() => {
          const { scope, location } = target()
          void syncScope(scope, location)
        })
        const files = createMemo(() => {
          const { scope, location } = target()
          return getScopeFiles(location.directory, scope)
        })
        const shortcut = createMemo(
          () => context.keymap.shortcuts("file_picker.open")[0] ?? "<leader>f",
        )

        const accentColor = () =>
          context.theme.text.action?.primary?.base ?? context.theme.text.base

        return (
          <Show when={files().length > 0}>
            <box flexDirection="row" flexWrap="wrap" gap={1} paddingLeft={1} paddingRight={1}>
              <text fg={context.theme.text.muted}>Attached:</text>
              <For each={files()}>
                {(file) => <text fg={accentColor()}>@{file}</text>}
              </For>
              <text fg={context.theme.text.muted}>({shortcut()})</text>
            </box>
          </Show>
        )
      },
    })

    // Fallback indicator on the home screen (where session.composer.top is not mounted)
    const unsubHomePrompt = context.ui.slot({
      append: "prompt.footer.file",
      render: (input) => {
        const target = createMemo(() => getTargetForSession(undefined))
        createEffect(() => {
          if (input.sessionID) return
          const { scope, location } = target()
          void syncScope(scope, location)
        })
        const files = createMemo(() => {
          if (input.sessionID) return []
          const { scope, location } = target()
          return getScopeFiles(location.directory, scope)
        })

        const accentColor = () =>
          context.theme.text.action?.primary?.base ?? context.theme.text.base

        return (
          <Show when={!input.sessionID && files().length > 0}>
            <box flexDirection="row" flexWrap="wrap" gap={1}>
              <text fg={context.theme.text.muted}>Attached:</text>
              <For each={files()}>
                {(file) => <text fg={accentColor()}>@{file}</text>}
              </For>
            </box>
          </Show>
        )
      },
    })

    return () => {
      unsubChanged()
      unsubComposerTop()
      unsubHomePrompt()
    }
  },
})
