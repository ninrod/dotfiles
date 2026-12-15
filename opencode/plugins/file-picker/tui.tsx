import { For, Show, createEffect, createMemo, createSignal, onMount } from "solid-js"
import { Plugin, usePlugin, type DialogSelectOption, type DialogSize } from "@opencode/plugin/tui"
import { FilePickerRpc } from "./rpc"
import { searchCamelCaseFiles, searchNormalFiles, splitPath } from "./search"

interface FocusableRef {
  focus?: () => void
}

interface ScrollableRef {
  scrollTop?: number
  scrollTo?: (position: number) => void
}

interface KeyLikeEvent {
  name?: string
  ctrl?: boolean
  shift?: boolean
  meta?: boolean
  preventDefault?: () => void
}

interface MouseLikeEvent {
  button?: number
  isDragging?: boolean
}

type DisplayRow =
  | { kind: "spacer" }
  | { kind: "category"; label: string }
  | { kind: "empty"; message: string }
  | { kind: "option"; option: DialogSelectOption<string>; optionIndex: number }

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

interface FilePickerDialogProps {
  attachedOptions: readonly DialogSelectOption<string>[]
  otherOptions: readonly DialogSelectOption<string>[]
  hasStaged: boolean
  onSelect: (value: string) => void
  onCancel: () => void
  onClearAttached: () => void
}

function FilePickerDialog(props: FilePickerDialogProps) {
  const context = usePlugin()
  const [query, setQuery] = createSignal("")
  const [camelCase, setCamelCase] = createSignal(false)
  const [selectedIndex, setSelectedIndex] = createSignal(0)
  const [hoveredIndex, setHoveredIndex] = createSignal<number | null>(null)
  const [checkboxHovered, setCheckboxHovered] = createSignal(false)
  const [clearHovered, setClearHovered] = createSignal(false)

  let inputRef: FocusableRef | undefined
  let scrollRef: ScrollableRef | undefined

  const allOptions = [...props.attachedOptions, ...props.otherOptions]

  onMount(() => {
    queueMicrotask(() => inputRef?.focus?.())
  })

  const accentColor = () =>
    context.theme.text.action?.primary?.base ?? context.theme.text.base
  const selectedBg = () =>
    context.theme.background?.selection ??
    context.theme.background?.action?.primary?.$focused ??
    context.theme.background?.raised?.high
  const selectedFg = () =>
    context.theme.text?.selection ??
    context.theme.text?.action?.primary?.$focused ??
    context.theme.text.base
  const hoverBg = () =>
    context.theme.background?.raised?.high ?? context.theme.background?.raised?.base

  const listHeight = createMemo(() => {
    const termHeight = context.renderer.height || process.stdout.rows || 30
    return Math.max(8, Math.min(20, termHeight - 10))
  })

  const searchState = createMemo(() => {
    if (!camelCase()) {
      const options = searchNormalFiles(query(), allOptions)
      return {
        options,
        defaultSelectedIndex: 0,
        emptyMessage: "No matching files or directories",
        showEmptyBelowAttached: false,
      }
    }

    const res = searchCamelCaseFiles(query(), props.attachedOptions, props.otherOptions)
    const emptyMessage = res.invalidQuery
      ? "camelCaseCode expects letters only (A-Z)"
      : "No matching .kt or .java files"
    return {
      options: res.options,
      defaultSelectedIndex: res.defaultSelectedIndex,
      emptyMessage,
      showEmptyBelowAttached: props.attachedOptions.length > 0 && res.matchedFileCount === 0,
    }
  })

  const displayRows = createMemo<DisplayRow[]>(() => {
    const state = searchState()
    const rows: DisplayRow[] = []
    let lastCategory: string | undefined

    state.options.forEach((option, optionIndex) => {
      if (option.category && option.category !== lastCategory) {
        if (rows.length > 0) {
          rows.push({ kind: "spacer" })
        }
        rows.push({ kind: "category", label: option.category })
        lastCategory = option.category
      }
      rows.push({ kind: "option", option, optionIndex })
    })

    if (state.options.length === 0) {
      rows.push({ kind: "empty", message: state.emptyMessage })
    } else if (state.showEmptyBelowAttached) {
      rows.push({ kind: "spacer" })
      rows.push({ kind: "category", label: "Files" })
      rows.push({ kind: "empty", message: state.emptyMessage })
    }

    return rows
  })

  createEffect(() => {
    const state = searchState()
    const maxIdx = Math.max(0, state.options.length - 1)
    setSelectedIndex(Math.min(state.defaultSelectedIndex, maxIdx))
    setHoveredIndex(null)
  })

  createEffect(() => {
    const rows = displayRows()
    const idx = selectedIndex()
    const visible = listHeight()
    if (!scrollRef?.scrollTo) return

    const rowY = rows.findIndex((row) => row.kind === "option" && row.optionIndex === idx)
    if (rowY < 0) {
      scrollRef.scrollTo(0)
      return
    }

    const currentTop = scrollRef.scrollTop ?? 0
    if (rowY <= 1 && currentTop > 0) {
      scrollRef.scrollTo(0)
    } else if (rowY < currentTop) {
      scrollRef.scrollTo(rowY)
    } else if (rowY >= currentTop + visible) {
      scrollRef.scrollTo(rowY - visible + 1)
    }
  })

  const moveSelection = (delta: number, wrap: boolean) => {
    const count = searchState().options.length
    if (count === 0) return
    setSelectedIndex((prev) => {
      if (wrap) {
        return (prev + delta + count) % count
      }
      return Math.max(0, Math.min(count - 1, prev + delta))
    })
  }

  const confirmSelection = () => {
    const current = searchState().options[selectedIndex()]
    if (!current) return
    props.onSelect(current.value)
  }

  const handleKeyDown = (event: KeyLikeEvent) => {
    if (event.name === "up" || (event.ctrl && event.name === "p")) {
      event.preventDefault?.()
      moveSelection(-1, true)
      return
    }
    if (event.name === "down" || (event.ctrl && event.name === "n")) {
      event.preventDefault?.()
      moveSelection(1, true)
      return
    }
    if (event.name === "pageup") {
      event.preventDefault?.()
      moveSelection(-10, false)
      return
    }
    if (event.name === "pagedown") {
      event.preventDefault?.()
      moveSelection(10, false)
      return
    }
    if (event.name === "return" || event.name === "enter") {
      event.preventDefault?.()
      confirmSelection()
      return
    }
    if (event.name === "escape") {
      event.preventDefault?.()
      props.onCancel()
      return
    }
    if (event.ctrl && event.name === "d" && props.hasStaged) {
      event.preventDefault?.()
      props.onClearAttached()
    }
  }

  return (
    <box
      flexDirection="column"
      width="100%"
      paddingLeft={2}
      paddingRight={2}
      paddingTop={1}
      paddingBottom={1}
    >
      <box
        flexDirection="row"
        justifyContent="space-between"
        alignItems="center"
        width="100%"
        paddingBottom={1}
      >
        <text fg={context.theme.text.base} selectable={false} wrapMode="none">
          Attach file or directory
        </text>
        <box
          flexDirection="row"
          alignItems="center"
          paddingLeft={1}
          paddingRight={1}
          backgroundColor={checkboxHovered() ? hoverBg() : "transparent"}
          onMouseOver={() => setCheckboxHovered(true)}
          onMouseOut={() => setCheckboxHovered(false)}
          onMouseUp={(event: MouseLikeEvent) => {
            if (event.isDragging || (event.button !== undefined && event.button !== 0)) return
            setCamelCase((prev) => !prev)
            queueMicrotask(() => inputRef?.focus?.())
          }}
        >
          <text
            fg={camelCase() ? accentColor() : context.theme.text.muted}
            selectable={false}
            wrapMode="none"
          >
            {camelCase() ? "camelCaseCode [x]" : "camelCaseCode [ ]"}
          </text>
        </box>
      </box>

      <box paddingBottom={1} width="100%">
        <input
          ref={(el: FocusableRef) => {
            inputRef = el
          }}
          focused
          width="100%"
          value={query()}
          placeholder={
            camelCase()
              ? "Search camelCase (.kt/.java), e.g. abc..."
              : "Search files and directories in repository..."
          }
          backgroundColor="transparent"
          focusedBackgroundColor="transparent"
          textColor={context.theme.text.base}
          cursorColor={accentColor()}
          onInput={(next: string) => setQuery(next)}
          onSubmit={() => confirmSelection()}
          onKeyDown={(event: KeyLikeEvent) => handleKeyDown(event)}
        />
      </box>

      <scrollbox
        ref={(el: ScrollableRef) => {
          scrollRef = el
        }}
        width="100%"
        height={listHeight()}
        scrollX={false}
        verticalScrollbarOptions={{ visible: true }}
        horizontalScrollbarOptions={{ visible: false }}
      >
        <For each={displayRows()}>
          {(row) => {
            if (row.kind === "spacer") {
              return <box height={1} width="100%" />
            }
            if (row.kind === "category") {
              return (
                <box height={1} width="100%" paddingLeft={1}>
                  <text fg={accentColor()} selectable={false} wrapMode="none">
                    {row.label}
                  </text>
                </box>
              )
            }
            if (row.kind === "empty") {
              return (
                <box height={1} width="100%" paddingLeft={1}>
                  <text fg={context.theme.text.muted} selectable={false} wrapMode="none">
                    {row.message}
                  </text>
                </box>
              )
            }

            const isSelected = () => selectedIndex() === row.optionIndex
            const isHovered = () => hoveredIndex() === row.optionIndex

            return (
              <box
                flexDirection="row"
                justifyContent="space-between"
                alignItems="center"
                width="100%"
                height={1}
                overflow="hidden"
                paddingLeft={1}
                paddingRight={1}
                backgroundColor={
                  isSelected() ? selectedBg() : isHovered() ? hoverBg() : "transparent"
                }
                onMouseOver={() => setHoveredIndex(row.optionIndex)}
                onMouseOut={() => {
                  if (hoveredIndex() === row.optionIndex) {
                    setHoveredIndex(null)
                  }
                }}
                onMouseUp={(event: MouseLikeEvent) => {
                  if (event.isDragging || (event.button !== undefined && event.button !== 0)) return
                  setSelectedIndex(row.optionIndex)
                  props.onSelect(row.option.value)
                }}
              >
                <box flexDirection="row" flexShrink={1} overflow="hidden" gap={1}>
                  <text
                    fg={isSelected() ? selectedFg() : context.theme.text.base}
                    selectable={false}
                    wrapMode="none"
                  >
                    {row.option.title}
                  </text>
                  <Show when={row.option.description}>
                    <text
                      fg={isSelected() ? selectedFg() : context.theme.text.muted}
                      selectable={false}
                      wrapMode="none"
                      truncate
                    >
                      {row.option.description}
                    </text>
                  </Show>
                </box>
                <Show when={row.option.footer}>
                  <text
                    fg={isSelected() ? selectedFg() : accentColor()}
                    selectable={false}
                    wrapMode="none"
                    flexShrink={0}
                  >
                    {row.option.footer}
                  </text>
                </Show>
              </box>
            )
          }}
        </For>
      </scrollbox>

      <box
        flexDirection="row"
        justifyContent="space-between"
        alignItems="center"
        width="100%"
        paddingTop={1}
      >
        <text fg={context.theme.text.muted} selectable={false} wrapMode="none">
          up/down navigate  enter select  esc close
        </text>
        <Show when={props.hasStaged}>
          <box
            paddingLeft={1}
            paddingRight={1}
            backgroundColor={clearHovered() ? hoverBg() : "transparent"}
            onMouseOver={() => setClearHovered(true)}
            onMouseOut={() => setClearHovered(false)}
            onMouseUp={(event: MouseLikeEvent) => {
              if (event.isDragging || (event.button !== undefined && event.button !== 0)) return
              props.onClearAttached()
            }}
          >
            <text fg={context.theme.text.muted} selectable={false} wrapMode="none">
              ctrl+d Clear attached
            </text>
          </box>
        </Show>
      </box>
    </box>
  )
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

        const selected = await new Promise<string | undefined>((resolve) => {
          let settled = false
          const finish = (value: string | undefined) => {
            if (settled) return
            settled = true
            resolve(value)
          }

          context.ui.dialog.show(
            () => (
              <FilePickerDialog
                attachedOptions={attachedOptions}
                otherOptions={otherOptions}
                hasStaged={staged.length > 0}
                onSelect={(value) => {
                  finish(value)
                  context.ui.dialog.clear()
                }}
                onCancel={() => {
                  finish(undefined)
                  context.ui.dialog.clear()
                }}
                onClearAttached={() => {
                  void rpc
                    .clearFiles({ scope }, { location })
                    .then(() => {
                      setScopeFiles(location.directory, scope, [])
                      finish(undefined)
                      context.ui.dialog.clear()
                      context.ui.toast.show({
                        message: "Cleared attached files",
                        variant: "info",
                        duration: 2000,
                      })
                    })
                    .catch(() => {})
                }}
              />
            ),
            () => {
              finish(undefined)
            },
          )
          context.ui.dialog.set({ size: layout.size, centered: true })
        })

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
