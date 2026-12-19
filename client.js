window.__ModuleLoader__.load({
  id: 'dsh-model-hierarchy',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const key = 'dsh-model-hierarchy'
    const messages = {
      zh: { title: '按来源选择', back: '返回来源列表', empty: '没有可用模型', loading: '正在读取模型…', failed: '模型切换失败', retry: '重新加载', saving: '切换中…' },
      en: { title: 'By source', back: 'Back to sources', empty: 'No models available', loading: 'Loading models…', failed: 'Model switch failed', retry: 'Reload', saving: 'Switching…' },
    }
    const css = `
      /* Active only in the root menu that contains our entry. Never hide the trigger,
         the effort row, or the model list DSH opens before a first selection. */
      [data-model-menu][role="menu"]:has([data-model-menu-pane="dsh-model-hierarchy"])
        button[role="menuitem"]:has([data-provider-id][data-model-id]) { display:none }
      [data-model-menu][role="menu"] :is([data-model-menu-pane="dsh-model-hierarchy"],
        :has([data-model-menu-pane="dsh-model-hierarchy"])) { order:-1 }
      .dsh-source-row { display:flex; align-items:center; gap:8px; width:100%; min-width:0; box-sizing:border-box;
        padding:6px 8px; min-height:32px; border:0; border-radius:var(--dsw-radius-sm,8px);
        font:inherit; font-size:13px; text-align:start; color:inherit; background:transparent; cursor:pointer }
      .dsh-source-row:is(:hover,:focus-visible):not(:disabled) { background:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,currentColor 10%,transparent)) }
      .dsh-source-row:disabled { opacity:.55; cursor:default }
      .dsh-source-row span { flex:1; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
      .dsh-source-row small { opacity:.75; font-variant-numeric:tabular-nums }
      .dsh-source-list { overflow:auto; max-height:min(48dvh,340px); min-height:0; overscroll-behavior:contain }
    `

    // Group for display only. A pool route can contain more slashes after the vendor.
    function sources(groups, current) {
      const rows = new Map()
      for (const group of groups) for (const model of group.models) {
        const vendor = group.id === 'xdpool' ? /^([^/]+)\/.+/.exec(model.id)?.[1] : undefined
        const id = JSON.stringify([group.id, vendor])
        if (!rows.has(id)) rows.set(id, { id, provider: group.id, name: group.name || group.id, vendor, models: [] })
        const row = rows.get(id)
        row.models.push(model)
        if (group.id === current?.provider && model.id === current.model) row.active = true
      }
      return [...rows.values()]
    }

    function selection(provider, model, current) {
      const same = current?.provider === provider && current.model === model.id
      const effort = (same ? current.reasoningEffort : undefined) ?? model.reasoning?.defaultEffort
      return { provider, model: model.id, ...(effort === undefined ? {} : { reasoningEffort: effort }) }
    }

    function button(text, props, suffix, meta) {
      return h('button', { type: 'button', role: 'menuitem', className: 'dsh-source-row', title: text, ...props },
        h('span', null, text), meta && h('small', null, meta), suffix && h('b', { 'aria-hidden': true }, suffix))
    }

    return {
      inject: ['slots', 'modelDirectories', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(key, messages), 'model hierarchy translations')
        const t = ctx.locale.bind(key)
        function Entry({ locked, openPane }) {
          const ref = React.useRef(null)
          // DSH's root arrow handler follows DOM order and includes display:none rows.
          // Keep its other shortcuts, but enter and traverse in visible order.
          React.useLayoutEffect(() => {
            const entry = ref.current
            const menu = entry.closest('[data-model-menu][role="menu"]')
            if (!menu) return
            const doc = entry.ownerDocument
            function move(event) {
              if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return
              const fromTrigger = menu.id && event.target.getAttribute?.('aria-controls') === menu.id
              if (!fromTrigger && !menu.contains(event.target)) return
              const enter = fromTrigger && event.key === 'Tab' && !event.shiftKey
              if (!enter && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
              const rows = [entry, ...menu.querySelectorAll('button:is([role=menuitem],[role=menuitemradio],[role=switch])')]
                .filter((el, i) => (!i || el !== entry) && !el.disabled && el.checkVisibility())
              if (!rows.length) return
              const index = rows.indexOf(event.target)
              const up = event.key === 'ArrowUp'
              const next = index < 0 ? (up ? rows.length - 1 : 0) : (index + (up ? -1 : 1) + rows.length) % rows.length
              event.preventDefault()
              event.stopPropagation()
              rows[next].focus()
            }
            doc.addEventListener('keydown', move, true)
            return () => doc.removeEventListener('keydown', move, true)
          }, [])
          return h(React.Fragment, null, h('style', null, css), button(t('title'), {
            ref, disabled: locked, 'data-model-menu-pane': key, 'aria-haspopup': 'menu',
            onClick: () => openPane({ key, title: t('title') }),
          }, '›'))
        }
        function Pane({ directory, locked, dismiss, reportFailure }) {
          const { store } = directory
          const state = React.useSyncExternalStore(store.subscribe, store.getSnapshot)
          const [source, setSource] = React.useState(null)
          const rows = sources(state.groups, state.current)
          const row = rows.find(item => item.id === source)
          const busy = locked || !!state.pending
          const label = item => item.vendor ? `${item.name} · ${item.vendor}` : item.name
          const list = React.useRef(null)
          const previous = React.useRef(null)
          React.useLayoutEffect(() => {
            const el = list.current
            const origin = !row && [...el.querySelectorAll('[data-source]')].find(b => b.dataset.source === previous.current)
            const target = origin || el.querySelector('[data-current=true]') || el.querySelector('button')
            previous.current = row?.id
            target?.focus()
          }, [row?.id, !!rows.length])
          async function choose(model) {
            if (busy || store.getSnapshot().pending) return
            try {
              const result = await directory.select(selection(row.provider, model, state.current))
              if (result.ok) dismiss()
              else reportFailure(result.error.message || t('failed'))
            } catch (error) { reportFailure(error.message || t('failed')) }
          }
          function navigate(event) {
            if (row && ['Escape', 'ArrowLeft'].includes(event.key)) {
              event.preventDefault(); event.stopPropagation(); setSource(null); return
            }
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
            event.preventDefault(); event.stopPropagation()
            const buttons = [...event.currentTarget.querySelectorAll('button:enabled')]
            const i = buttons.indexOf(event.target)
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? -1 : i + (event.key === 'ArrowDown' ? 1 : -1)
            buttons.at(next % buttons.length)?.focus()
          }
          return h('div', { onKeyDown: navigate, style: { minHeight: 0, display: 'flex', flexDirection: 'column' } },
            h('style', null, css),
            row && button('‹  ' + label(row), { onClick: () => setSource(null), title: t('back'), 'aria-label': `${t('back')} · ${label(row)}` }),
            h('div', { ref: list, className: 'dsh-source-list', key: row?.id ?? 'sources' },
              row ? row.models.map(model => {
                const active = row.active && model.id === state.current.model
                return button(model.name || model.id, {
                  key: model.id, role: 'menuitemradio', 'aria-checked': !!active, 'data-current': !!active,
                  disabled: busy, onClick: () => choose(model), title: `${model.name} · ${model.id}`,
                }, active ? '✓' : '', state.pending?.provider === row.provider && state.pending.model === model.id ? t('saving') : null)
              }) : rows.map(item => button(label(item), {
                key: item.id, 'data-source': item.id, 'data-current': !!item.active, onClick: () => setSource(item.id),
              }, '›', `${item.active ? '✓  ' : ''}${item.models.length}`)),
              !rows.length && h('div', { role: 'status' }, state.error || t(state.status === 'loading' ? 'loading' : 'empty')),
              !row && state.failures.map(f => h('div', { key: f.id, role: 'status' }, `${f.name}: ${f.message}`)),
              !row && (state.error || state.failures.length > 0) && button(t('retry'), {
                onClick: () => directory.load().catch(e => reportFailure(e.message)),
              })))
        }
        const options = 'conversation.input.model.options'
        const pane = 'conversation.input.model.pane'
        ctx.slots.inject(options, () => ctx.slots.register({ name: options, id: key, label: () => t('title'), order: -100 }, Entry))
        ctx.slots.inject(pane, () => ctx.slots.register({ name: pane, key,
          inject: sessionId => ({ directory: ctx.modelDirectories.directoryFor(sessionId) }),
        }, Pane))
      },
    }
  },
})
