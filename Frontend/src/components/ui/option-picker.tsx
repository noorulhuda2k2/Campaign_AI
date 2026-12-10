import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import './option-picker.css'

type OptionPickerProps = {
  options: string[]
  value: string | string[]
  onChange: (value: string | string[]) => void
  placeholder?: string
  multiple?: boolean
  searchable?: boolean
  allowCustom?: boolean
  clearable?: boolean
  required?: boolean
  disabled?: boolean
  loading?: boolean
  ariaLabel?: string
}

export function OptionPicker({
  options,
  value,
  onChange,
  placeholder = 'Select an option',
  multiple = false,
  searchable = true,
  allowCustom = false,
  clearable = true,
  required = false,
  disabled = false,
  loading = false,
  ariaLabel,
}: OptionPickerProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const values = multiple ? (Array.isArray(value) ? value : []) : (typeof value === 'string' && value ? [value] : [])
  const search = query.trim().toLocaleLowerCase()
  const availableOptions = options
  const filteredOptions = search
    ? availableOptions.filter(option => option.toLocaleLowerCase().includes(search))
    : availableOptions
  const canAddCustom = allowCustom && query.trim().length > 0 &&
    !options.some(option => option.toLocaleLowerCase() === query.trim().toLocaleLowerCase()) &&
    !values.some(selected => selected.toLocaleLowerCase() === query.trim().toLocaleLowerCase())

  useEffect(() => {
    function closeOutside(event: globalThis.MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', closeOutside)
    return () => document.removeEventListener('mousedown', closeOutside)
  }, [])

  function choose(option: string) {
    if (multiple) {
      const next = values.includes(option) ? values.filter(item => item !== option) : [...values, option]
      onChange(next)
    } else {
      onChange(option)
      setOpen(false)
    }
    setQuery('')
  }

  function clear(event: ReactMouseEvent<HTMLButtonElement>) {
    event.stopPropagation()
    onChange(multiple ? [] : '')
    setQuery('')
  }

  return (
    <div className={`option-picker ${open ? 'is-open' : ''}`} ref={rootRef}>
      <input
        className="option-picker-validation"
        tabIndex={-1}
        aria-hidden="true"
        required={required}
        disabled={disabled || loading}
        readOnly
        value={values.join(', ')}
        onInvalid={event => {
          event.preventDefault()
          triggerRef.current?.focus()
          setOpen(true)
        }}
      />
      <button
        ref={triggerRef}
        type="button"
        className="option-picker-trigger"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-required={required}
        disabled={disabled || loading}
        onClick={() => setOpen(current => !current)}
      >
        <span className={`option-picker-value ${values.length ? '' : 'is-placeholder'}`}>
          {multiple && values.length
            ? <span className="option-picker-chips">{values.map(item => <span className="option-picker-chip" key={item}>{item}</span>)}</span>
            : values[0] || placeholder}
        </span>
        {loading ? <span className="option-picker-loading">Loading…</span> : <span className="option-picker-chevron">⌄</span>}
      </button>
      {clearable && values.length > 0 && !disabled && !loading && (
        <button type="button" className="option-picker-clear" aria-label="Clear selection" onClick={clear}>×</button>
      )}
      {open && !disabled && !loading && (
        <div className="option-picker-popover">
          {searchable && <input
            autoFocus
            className="option-picker-search"
            aria-label="Search options"
            placeholder="Search options…"
            value={query}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Escape') setOpen(false)
              if (event.key === 'Enter' && canAddCustom) {
                event.preventDefault()
                choose(query.trim())
              }
            }}
          />}
          <div className="option-picker-options" role="listbox" aria-multiselectable={multiple}>
            {filteredOptions.map(option => (
              <button
                type="button"
                role="option"
                aria-selected={values.includes(option)}
                className="option-picker-option"
                key={option}
                onClick={() => choose(option)}
              >
                <span>{multiple && <span className={`option-picker-check ${values.includes(option) ? 'checked' : ''}`}>{values.includes(option) ? '✓' : ''}</span>}{option}</span>
                {!multiple && values.includes(option) && <span>✓</span>}
              </button>
            ))}
            {canAddCustom && <button type="button" className="option-picker-option option-picker-add" onClick={() => choose(query.trim())}>Use “{query.trim()}”</button>}
            {!filteredOptions.length && !canAddCustom && <span className="option-picker-empty">{allowCustom ? 'Type a custom value to add it.' : 'No matching options.'}</span>}
          </div>
          {multiple && <button type="button" className="option-picker-done" onClick={() => { setOpen(false); setQuery('') }}>Done</button>}
        </div>
      )}
    </div>
  )
}

type CustomChoiceFieldProps = Omit<OptionPickerProps, 'options' | 'value' | 'onChange' | 'multiple' | 'allowCustom'> & {
  options: string[]
  value: string
  onChange: (value: string) => void
  customLabel?: string
  customPlaceholder?: string
}

export function CustomChoiceField({
  options,
  value,
  onChange,
  customLabel = 'Custom',
  customPlaceholder = 'Enter a custom value',
  ...pickerProps
}: CustomChoiceFieldProps) {
  const [customSelected, setCustomSelected] = useState(false)
  const custom = !options.includes(value) &&
    (customSelected || value === customLabel || (Boolean(value) && !options.includes(value)))
  const displayValue = custom ? customLabel : value

  return (
    <>
      <OptionPicker
        {...pickerProps}
        options={[...options, customLabel]}
        value={displayValue}
        onChange={selected => {
          const next = String(selected)
          const isCustom = next === customLabel
          setCustomSelected(isCustom)
          onChange(isCustom ? '' : next)
        }}
      />
      {custom && <input
        className="option-picker-custom-input"
        required={pickerProps.required}
        disabled={pickerProps.disabled || pickerProps.loading}
        value={value === customLabel ? '' : value}
        onChange={event => onChange(event.target.value)}
        placeholder={customPlaceholder}
        aria-label={customPlaceholder}
      />}
    </>
  )
}
