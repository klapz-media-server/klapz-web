import ReactSelect, { components } from 'react-select';
import { useTranslation } from 'react-i18next';
import Icon from '../Icon/Icon';
import styles from './Select.module.css';

/** From this many options, the select takes typing to search them. */
const SEARCH_FROM = 3;

/** The icon of the select (`icon`) before its value. */
function Control({ children, ...props }) {
  const { icon } = props.selectProps;
  return (
    <components.Control {...props}>
      {icon && <Icon name={icon} size={16} className={styles.icon} />}
      {children}
    </components.Control>
  );
}

function DropdownIndicator(props) {
  return (
    <components.DropdownIndicator {...props}>
      <Icon name="chevronDown" size={16} />
    </components.DropdownIndicator>
  );
}

/** An option: its label, then its `hint` faint on the right, and a check when chosen. */
function Option(props) {
  const { data, isSelected } = props;
  return (
    <components.Option {...props}>
      <span className={styles.optionLabel}>{data.label}</span>
      {data.hint && <span className={styles.optionHint}>{data.hint}</span>}
      {isSelected && <Icon name="check" size={16} className={styles.check} />}
    </components.Option>
  );
}

const COMPONENTS = { Control, DropdownIndicator, Option, IndicatorSeparator: null };

/** The option of `options` (flat or in groups) whose value is `value`. */
function findOption(options, value) {
  for (const item of options) {
    if (item.options) {
      const found = findOption(item.options, value);
      if (found) return found;
    } else if (Object.is(item.value, value)) {
      return item;
    }
  }
  return null;
}

function countOptions(options) {
  return options.reduce((n, item) => n + (item.options ? item.options.length : 1), 0);
}

/**
 * The app's one select. `options` are `{ value, label, hint? }`, or `{ label, options }` for
 * a group; `value` is the chosen option's value, any value at all (`null` included), and
 * `onChange(value)` receives the new one. Searchable from 3 options.
 *
 * It looks the same everywhere; it fills a form's field, and keeps its value's width in a row.
 * `icon` shows before the value. `align` (`start`, `end`) sets the side its list lines up with.
 * `id` goes to its input, for a `<label htmlFor>`; else `label` names it. `invalid` and
 * `errorId` tie it to an error shown under it.
 */
export default function Select({
  id,
  label,
  options,
  value,
  onChange,
  icon,
  align = 'start',
  disabled = false,
  invalid = false,
  errorId,
  placeholder,
  className,
}) {
  const { t } = useTranslation();
  const isSearchable = countOptions(options) >= SEARCH_FROM;
  return (
    <ReactSelect
      unstyled
      inputId={id}
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-errormessage={invalid ? errorId : undefined}
      options={options}
      value={findOption(options, value)}
      onChange={(option) => option && onChange(option.value)}
      isSearchable={isSearchable}
      isDisabled={disabled}
      placeholder={placeholder ?? (isSearchable ? t('Search…') : t('Choose…'))}
      noOptionsMessage={() => t('No result')}
      getOptionValue={(option) => String(option.value)}
      components={COMPONENTS}
      icon={icon}
      // Over the page rather than inside the card, so no card's edge cuts the list.
      menuPortalTarget={typeof document === 'undefined' ? null : document.body}
      menuPlacement="auto"
      menuPosition="absolute"
      className={[styles.root, className].filter(Boolean).join(' ')}
      classNames={{
        control: ({ isFocused, isDisabled, menuIsOpen }) =>
          [
            styles.control,
            isFocused && styles.focused,
            menuIsOpen && styles.open,
            isDisabled && styles.disabled,
            invalid && styles.invalid,
          ]
            .filter(Boolean)
            .join(' '),
        valueContainer: () => styles.valueContainer,
        singleValue: () => styles.singleValue,
        placeholder: () => styles.placeholder,
        input: () => styles.input,
        indicatorsContainer: () => styles.indicators,
        dropdownIndicator: ({ selectProps }) => [styles.chevron, selectProps.menuIsOpen && styles.chevronOpen].filter(Boolean).join(' '),
        menuPortal: () => styles.portal,
        menu: () => [styles.menu, styles[`menu-${align}`]].join(' '),
        menuList: () => styles.menuList,
        option: ({ isFocused, isSelected, isDisabled }) =>
          [styles.option, isFocused && styles.optionFocused, isSelected && styles.optionSelected, isDisabled && styles.optionDisabled]
            .filter(Boolean)
            .join(' '),
        group: () => styles.group,
        groupHeading: () => styles.groupHeading,
        noOptionsMessage: () => styles.empty,
      }}
    />
  );
}
